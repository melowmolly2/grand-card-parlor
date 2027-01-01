import { Sound } from '../core/sound.js';
import {
  makeDeck, cardName, renderCard, evalPoker5
} from '../core/cards.js';
import {
  recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics,
  renderOvalTable, animateDeal, animateBoardDeal, animateCardFold, animateChipBet, animatePotSweep
} from '../core/ui.js';

export const meta = {
  id: 'holdem',
  name: 'Texas Hold’em',
  icon: '♠️',
  badge: 'Multi-Way $EV Solver',
  sub: '2P–8P No-Limit Ring Table · Rotating blinds, side pots & multi-way EV bots',
  algo: 'Multi-Way Monte Carlo Equity + Fold-Equity / Multi-Sizing $EV Maximization (2P–8P)',
  rules: 'No-Limit Texas Hold’em for 2, 3, 4, 6, or 8 players ($10/$20 blinds, rotating dealer button). Play yourself against up to 7 EV-maximizing bots, or click Watch Bots to spectate an N-bot poker table. Full multi-way side-pot showdown supported.'
};

export const engine = (() => {
  const NAMES = ['You', 'Bot 1', 'Bot 2', 'Bot 3', 'Bot 4', 'Bot 5', 'Bot 6', 'Bot 7'];
  const state = {
    playerCount: 4, // 2, 3, 4, 6, or 8
    seats: [],
    deck: [],
    board: [],
    pot: 0,
    currentBet: 0,
    button: 0,
    turn: 0,
    street: 'idle', // idle | preflop | flop | turn | river | showdown
    message: 'Choose 2P / 3P / 4P / 6P / 8P and click Deal Hand.',
    lastBotAnalysis: null,
    timer: null
  };

  function initSeats(n) {
    state.playerCount = n;
    state.seats = Array.from({ length: n }, (_, i) => ({
      idx: i,
      name: NAMES[i],
      stack: 1000,
      hand: [],
      bet: 0,
      totalBet: 0,
      folded: false,
      allIn: false,
      eliminated: false,
      acted: false,
      lastAction: ''
    }));
    state.button = 0;
  }

  initSeats(4);

  function eval7(cards) {
    let best = null;
    const n = cards.length;
    for (let a = 0; a < n; a++)
      for (let b = a + 1; b < n; b++)
        for (let c = b + 1; c < n; c++)
          for (let d = c + 1; d < n; d++)
            for (let e = d + 1; e < n; e++) {
              const ev = evalPoker5([cards[a], cards[b], cards[c], cards[d], cards[e]]);
              if (!best || ev.score > best.score) best = ev;
            }
    return best;
  }

  function mcEquityMulti(hole, board, numOpp, trials = 600) {
    const used = new Set([...hole, ...board].map(c => `${c.r}${c.s}`));
    const rem = makeDeck(1).filter(c => !used.has(`${c.r}${c.s}`));
    const needBoard = 5 - board.length;
    const needTotal = numOpp * 2 + needBoard;
    let wins = 0, ties = 0;

    for (let t = 0; t < trials; t++) {
      const pool = rem.slice();
      for (let k = 0; k < needTotal; k++) {
        const j = k + Math.floor(Math.random() * (pool.length - k));
        [pool[k], pool[j]] = [pool[j], pool[k]];
      }
      const fullBoard = board.concat(pool.slice(numOpp * 2, needTotal));
      const myScore = eval7(hole.concat(fullBoard)).score;
      let bestOpp = -1;
      for (let o = 0; o < numOpp; o++) {
        const s = eval7([pool[o * 2], pool[o * 2 + 1], ...fullBoard]).score;
        if (s > bestOpp) bestOpp = s;
      }
      if (myScore > bestOpp) wins++;
      else if (myScore === bestOpp) ties++;
    }
    return (wins + 0.5 * ties) / trials;
  }

  function computeEVOptimalAction(seatIdx) {
    const s = state.seats[seatIdx];
    const activeOpp = Math.max(1, state.seats.filter(x => x.idx !== seatIdx && !x.folded).length);
    const toCall = Math.max(0, state.currentBet - s.bet);
    const callAmt = Math.min(toCall, s.stack);
    const eq = mcEquityMulti(s.hand, state.board, activeOpp, activeOpp >= 4 ? 420 : 600);
    const pot = state.pot;
    const potOdds = callAmt > 0 ? callAmt / (pot + callAmt) : 0;

    const options = [];
    if (toCall === 0) {
      options.push({ action: 'check', amt: 0, label: 'Check', ev: eq * pot });
    } else {
      options.push({ action: 'fold', amt: 0, label: 'Fold', ev: 0 });
      options.push({ action: 'call', amt: callAmt, label: `Call $${callAmt}`, ev: eq * (pot + callAmt) - callAmt });
    }

    const canRaise = s.stack > toCall + 10 && state.seats.some(x => x.idx !== seatIdx && !x.folded && !x.allIn);
    if (canRaise) {
      const sizes = [
        { name: 'Half-Pot', extra: Math.max(20, Math.round(pot * 0.55 / 10) * 10) },
        { name: 'Pot', extra: Math.max(20, Math.round(pot / 10) * 10) }
      ];
      if (s.stack <= pot * 1.8 && s.stack > toCall + 20) {
        sizes.push({ name: 'All-In', extra: s.stack - toCall });
      }
      for (const sz of sizes) {
        const putIn = Math.min(s.stack, toCall + sz.extra);
        if (putIn <= toCall + 10) continue;
        const extra = putIn - toCall;
        const baseFE = extra / (pot + toCall + extra);
        const foldEq = Math.max(0.05, Math.min(0.62, Math.pow(baseFE, 0.7 + 0.25 * (activeOpp - 1))));
        const eqVsCall = Math.max(0.05, eq * 0.88);
        const evBet = foldEq * pot + (1 - foldEq) * (eqVsCall * (pot + putIn + extra * Math.min(2, activeOpp)) - putIn);
        options.push({
          action: 'raise',
          amt: putIn,
          label: `${toCall > 0 ? 'Raise' : 'Bet'} $${putIn} (${sz.name})`,
          ev: evBet
        });
      }
    }

    options.sort((a, b) => b.ev - a.ev);
    const best = options[0];
    return {
      action: best.action,
      amt: best.amt,
      eq,
      potOdds,
      options,
      reason: `${best.label} (EV $${best.ev >= 0 ? '+' : ''}${best.ev.toFixed(1)}, Eq ${(eq * 100).toFixed(1)}% vs ${activeOpp})`
    };
  }

  function postChips(seat, amt) {
    const paid = Math.min(Math.max(0, amt), seat.stack);
    seat.stack -= paid;
    seat.bet += paid;
    seat.totalBet += paid;
    state.pot += paid;
    if (seat.stack === 0) seat.allIn = true;
    if (seat.bet > state.currentBet) state.currentBet = seat.bet;
    if (paid > 0) animateChipBet(seat.idx, paid);
    return paid;
  }

  function nextLivingSeat(fromIdx) {
    const n = state.seats.length;
    for (let step = 1; step <= n; step++) {
      const idx = (fromIdx + step) % n;
      if (!state.seats[idx].eliminated) return idx;
    }
    return -1;
  }

  function nextAbleSeat(fromIdx) {
    const n = state.seats.length;
    for (let step = 1; step <= n; step++) {
      const idx = (fromIdx + step) % n;
      const s = state.seats[idx];
      if (!s.eliminated && !s.folded && !s.allIn) return idx;
    }
    return -1;
  }

  function isStreetComplete() {
    const alive = state.seats.filter(s => !s.eliminated && !s.folded);
    if (alive.length <= 1) return true;
    const canAct = alive.filter(s => !s.allIn);
    if (canAct.length === 0) return true;
    if (canAct.length === 1 && canAct[0].bet >= state.currentBet) return true;
    return canAct.every(s => s.acted && s.bet === state.currentBet);
  }

  function markEliminations() {
    for (const s of state.seats) {
      if (!s.eliminated && s.stack <= 0) {
        s.eliminated = true;
        s.folded = true;
        s.hand = [];
        s.lastAction = 'BUSTED';
        pushLog(`🔒 ${s.name} hit $0 and is locked out of the table!`);
      }
    }
    const survivors = state.seats.filter(s => !s.eliminated);
    if (survivors.length === 1) {
      state.street = 'gameover';
      state.message = `🏆 ${survivors[0].name} won the entire table! All other players busted out.`;
      pushLog(state.message);
      return true;
    }
    return false;
  }

  function dealHand() {
    clearTimeout(state.timer);
    clearHint();
    let survivors = state.seats.filter(s => !s.eliminated && s.stack > 0);
    if (survivors.length <= 1) {
      initSeats(state.playerCount);
      survivors = state.seats;
    }
    for (const s of state.seats) {
      s.hand = []; s.bet = 0; s.totalBet = 0; s.allIn = false; s.acted = false;
      if (s.eliminated) {
        s.folded = true;
        s.lastAction = 'BUSTED';
      } else {
        s.folded = false;
        s.lastAction = '';
      }
    }
    state.deck = makeDeck(1);
    state.board = [];
    state.pot = 0;
    state.currentBet = 0;
    state.button = nextLivingSeat(state.button);
    for (const s of survivors) s.hand = [state.deck.pop(), state.deck.pop()];

    const sbIdx = survivors.length === 2 ? state.button : nextLivingSeat(state.button);
    const bbIdx = nextLivingSeat(sbIdx);
    const sbPaid = postChips(state.seats[sbIdx], 10);
    state.seats[sbIdx].lastAction = state.seats[sbIdx].allIn ? `All-In $${sbPaid}` : `SB $${sbPaid}`;
    const bbPaid = postChips(state.seats[bbIdx], 20);
    state.seats[bbIdx].lastAction = state.seats[bbIdx].allIn ? `All-In $${bbPaid}` : `BB $${bbPaid}`;

    state.street = 'preflop';
    Sound.card();
    animateDeal(survivors.map(s => s.idx), 2);

    if (isStreetComplete()) {
      advanceStreet();
      return;
    }
    state.turn = nextAbleSeat(bbIdx);
    if (state.turn === -1) {
      advanceStreet();
      return;
    }
    state.message = `${survivors.length} players remaining (${state.seats[sbIdx].name} SB, ${state.seats[bbIdx].name} BB). ${state.seats[state.turn].name} to act.`;
    pushLog(`Hold'em (${survivors.length} active) dealt. Blinds $10/$20.`);
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBotTurn, 760);
  }

  function advanceStreet() {
    const alive = state.seats.filter(s => !s.eliminated && !s.folded);
    if (alive.length === 1) {
      const w = alive[0];
      w.stack += state.pot;
      animatePotSweep(w.idx, state.pot);
      state.street = 'showdown';
      state.message = `${w.name} wins $${state.pot} (everyone else folded)!`;
      if (!state.seats[0].eliminated) recordResult('holdem', w.idx === 0 ? 'win' : 'loss');
      pushLog(`Hold'em: ${state.message}`);
      markEliminations();
      renderActiveGame();
      return;
    }

    for (const s of state.seats) {
      s.bet = 0; s.acted = false;
      if (!s.eliminated && !s.folded && !s.allIn) s.lastAction = '';
    }
    state.currentBet = 0;

    let dealtCount = 0;
    if (state.street === 'preflop') { state.street = 'flop'; state.board.push(state.deck.pop(), state.deck.pop(), state.deck.pop()); dealtCount = 3; }
    else if (state.street === 'flop') { state.street = 'turn'; state.board.push(state.deck.pop()); dealtCount = 1; }
    else if (state.street === 'turn') { state.street = 'river'; state.board.push(state.deck.pop()); dealtCount = 1; }
    else { doShowdown(); return; }
    Sound.card();
    animateBoardDeal(dealtCount);

    // If fewer than 2 players can still bet, auto-runout remaining board straight to showdown
    const canAct = alive.filter(s => !s.allIn);
    if (canAct.length < 2) {
      const remNeed = 5 - state.board.length;
      while (state.board.length < 5) state.board.push(state.deck.pop());
      if (remNeed > 0) animateBoardDeal(remNeed);
      doShowdown();
      return;
    }

    state.turn = nextAbleSeat(state.button);
    state.message = `${state.street.toUpperCase()} dealt. ${state.seats[state.turn].name} to act.`;
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBotTurn, 760);
  }

  function doShowdown() {
    state.street = 'showdown';
    const alive = state.seats.filter(s => !s.eliminated && !s.folded);
    const evals = new Map();
    for (const s of alive) evals.set(s.idx, eval7(s.hand.concat(state.board)));

    // Exact multi-way side-pot payout by totalBet tiers
    const tiers = [...new Set(state.seats.filter(s => s.totalBet > 0).map(s => s.totalBet))].sort((a, b) => a - b);
    let prevTier = 0;
    const wonBy = new Map();
    for (const tier of tiers) {
      let slicePot = 0;
      for (const s of state.seats) {
        if (s.totalBet > prevTier) slicePot += Math.min(s.totalBet, tier) - prevTier;
      }
      const eligible = alive.filter(s => s.totalBet >= tier);
      if (eligible.length && slicePot > 0) {
        let bestScore = -1;
        for (const s of eligible) bestScore = Math.max(bestScore, evals.get(s.idx).score);
        const winners = eligible.filter(s => evals.get(s.idx).score === bestScore);
        const share = Math.floor(slicePot / winners.length);
        let rem = slicePot - share * winners.length;
        for (const w of winners) {
          const add = share + (rem > 0 ? 1 : 0);
          if (rem > 0) rem--;
          w.stack += add;
          wonBy.set(w.idx, (wonBy.get(w.idx) || 0) + add);
        }
      }
      prevTier = tier;
    }

    const myWin = wonBy.get(0) || 0;
    const winnerSummary = [...wonBy.entries()].map(([i, amt]) => `${state.seats[i].name} (+$${amt}, ${evals.get(i).name})`).join(' · ');
    state.message = `Showdown: ${winnerSummary}`;
    if (!state.seats[0].eliminated) {
      if (myWin > state.seats[0].totalBet) recordResult('holdem', 'win');
      else if (myWin > 0 && myWin === state.seats[0].totalBet) recordResult('holdem', 'tie');
      else recordResult('holdem', 'loss');
    }
    for (const [winIdx, winAmt] of wonBy.entries()) animatePotSweep(winIdx, winAmt);
    pushLog(`Hold'em Showdown: ${winnerSummary}`);
    markEliminations();
    renderActiveGame();
  }

  function applyAction(seatIdx, kind, raiseAmt = 0) {
    const s = state.seats[seatIdx];
    const toCall = Math.max(0, state.currentBet - s.bet);

    if (kind === 'fold') {
      s.folded = true; s.acted = true; s.lastAction = 'Folded';
      Sound.click();
      animateCardFold(seatIdx);
      pushLog(`${s.name} folded.`);
    } else if (kind === 'check' && toCall === 0) {
      s.acted = true; s.lastAction = 'Checked';
      Sound.click();
    } else if (kind === 'call') {
      const paid = postChips(s, toCall);
      s.acted = true; s.lastAction = s.allIn ? `All-In $${paid}` : `Called $${paid}`;
      Sound.chip();
    } else {
      const prevBet = state.currentBet;
      const paid = postChips(s, raiseAmt);
      const raised = s.bet > prevBet;
      if (raised) {
        for (const o of state.seats) if (o.idx !== seatIdx && !o.folded && !o.allIn) o.acted = false;
      }
      s.acted = true;
      s.lastAction = s.allIn ? `All-In $${paid}` : raised ? `Raised $${paid}` : `Called $${paid}`;
      Sound.chip();
      pushLog(`${s.name} ${s.lastAction}.`);
    }

    if (isStreetComplete()) {
      advanceStreet();
      return;
    }
    state.turn = nextAbleSeat(seatIdx);
    if (state.turn === -1) { advanceStreet(); return; }
    state.message = `${state.seats[state.turn].name} to act...`;
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBotTurn, 680);
  }

  function runBotTurn() {
    if (state.street === 'idle' || state.street === 'showdown' || state.street === 'gameover' || state.turn === 0) return;
    const dec = computeEVOptimalAction(state.turn);
    state.lastBotAnalysis = { seat: state.seats[state.turn].name, ...dec };
    applyAction(state.turn, dec.action, dec.amt);
  }

  function updateBrain() {
    const aliveCount = state.seats.filter(s => !s.eliminated).length;
    if (state.street === 'idle' || state.street === 'showdown' || state.street === 'gameover') {
      setBrainMetrics(`
        <div class="flex justify-between"><span class="text-slate-400">Players Remaining</span><span class="font-bold text-amber-300">${aliveCount} / ${state.playerCount}</span></div>
        <div class="flex justify-between"><span class="text-slate-400">Your Stack</span><span class="font-bold ${state.seats[0].eliminated ? 'text-rose-400' : 'text-emerald-300'}">${state.seats[0].eliminated ? 'BUSTED ($0)' : `$${state.seats[0].stack}`}</span></div>
      `);
      return;
    }
    const my = state.seats[0];
    const activeOpp = Math.max(1, state.seats.filter(x => x.idx !== 0 && !x.eliminated && !x.folded).length);
    const toCall = Math.max(0, state.currentBet - my.bet);
    const potOdds = toCall > 0 ? ((toCall / (state.pot + toCall)) * 100).toFixed(1) : '0.0';
    const eq = (!my.eliminated && !my.folded && my.hand.length === 2)
      ? (mcEquityMulti(my.hand, state.board, activeOpp, 360) * 100).toFixed(1)
      : (my.eliminated ? 'Locked Out' : 'Folded');
    const bInfo = state.lastBotAnalysis;
    setBrainMetrics(`
      <div class="grid grid-cols-2 gap-2 text-center">
        <div class="bg-slate-950/80 border border-slate-800 rounded-lg p-2">
          <div class="text-sm font-bold text-emerald-300">${eq}${eq === 'Folded' || eq === 'Locked Out' ? '' : '%'}</div>
          <div class="text-[10px] text-slate-400">Eq vs ${activeOpp} Opp</div>
        </div>
        <div class="bg-slate-950/80 border border-slate-800 rounded-lg p-2">
          <div class="text-sm font-bold text-amber-300">${potOdds}%</div>
          <div class="text-[10px] text-slate-400">Pot Odds</div>
        </div>
      </div>
      ${bInfo ? `<div class="mt-2 pt-2 border-t border-slate-800 text-xs text-slate-300"><span class="text-slate-400">Last Bot (${bInfo.seat}):</span> ${bInfo.reason}</div>` : ''}
    `);
  }

  function getHint() {
    if (state.street === 'gameover') return { html: 'Tournament complete! Click <strong>New Tournament</strong> to reset all stacks.' };
    if (state.street === 'idle' || state.street === 'showdown') return { html: 'Click <strong>Deal Hand</strong> to start.' };
    if (state.seats[0].eliminated) return { html: 'You busted out ($0). Watch remaining bots finish or click <strong>Reset Table</strong>.' };
    if (state.turn !== 0) return { html: 'Waiting for bots to act...' };
    const dec = computeEVOptimalAction(0);
    return { html: `Multi-Way $EV Optimal: <strong>${dec.reason}</strong>.` };
  }

  function botPlayTurn() {
    if (state.street === 'gameover') { initSeats(state.playerCount); dealHand(); return; }
    if (state.street === 'idle' || state.street === 'showdown') { dealHand(); return; }
    if (state.turn !== 0 || state.seats[0].eliminated) return;
    const dec = computeEVOptimalAction(0);
    applyAction(0, dec.action, dec.amt);
  }

  function onAction(act, idx) {
    if (act === 'he-deal') dealHand();
    else if (act === 'he-reset') { clearTimeout(state.timer); initSeats(state.playerCount); dealHand(); }
    else if (act === 'he-seats') { clearTimeout(state.timer); initSeats(idx); dealHand(); }
    else if (state.turn !== 0 || state.seats[0].eliminated || state.street === 'idle' || state.street === 'showdown' || state.street === 'gameover') return;
    else if (act === 'he-fold') applyAction(0, 'fold');
    else if (act === 'he-check') applyAction(0, 'check');
    else if (act === 'he-call') applyAction(0, 'call');
    else if (act === 'he-bet-half') {
      const toCall = Math.max(0, state.currentBet - state.seats[0].bet);
      applyAction(0, 'raise', toCall + Math.max(20, Math.round(state.pot * 0.5 / 10) * 10));
    } else if (act === 'he-bet-pot') {
      const toCall = Math.max(0, state.currentBet - state.seats[0].bet);
      applyAction(0, 'raise', toCall + Math.max(20, state.pot));
    } else if (act === 'he-allin') {
      applyAction(0, 'raise', state.seats[0].stack);
    }
  }

  function render() {
    const me = state.seats[0];
    const bots = state.seats.slice(1);
    const toCall = Math.max(0, state.currentBet - me.bet);
    const callAmt = Math.min(toCall, me.stack);
    const myTurn = state.street !== 'idle' && state.street !== 'showdown' && state.turn === 0 && !me.folded && !me.allIn;
    const seatPills = [2, 3, 4, 6, 8].map(n => `<button data-action="he-seats" data-idx="${n}" class="px-2 py-1 rounded text-[11px] font-bold ${state.playerCount === n ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}">${n}P</button>`).join('');
    const myHandName = me.hand.length && state.board.length >= 3 ? eval7(me.hand.concat(state.board)).name : '';

    return `
      <div class="flex flex-col gap-3.5 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.message}</div>
          <div class="flex flex-wrap items-center gap-1.5 text-xs">
            ${seatPills}
            <span class="px-2.5 py-1 rounded-full bg-slate-950/70 border border-amber-400/40">POT <strong class="text-amber-300">$${state.pot}</strong></span>
          </div>
        </div>

        ${renderOvalTable({
          seats: bots.map(b => ({
            seatIdx: b.idx,
            name: b.name,
            badge: b.eliminated
              ? '<span class="px-1 rounded bg-rose-600/80 text-white text-[9px] font-black">🔒 OUT</span>'
              : (state.button === b.idx ? '<span class="px-1 rounded-full bg-amber-400 text-slate-950 text-[9px] font-black">D</span>' : ''),
            sub: b.eliminated
              ? '<span class="text-rose-400 font-semibold">BUSTED ($0)</span>'
              : `<span class="text-emerald-300">$${b.stack}</span>${b.lastAction ? ` · <span class="text-amber-300">${b.lastAction}</span>` : ''}`,
            extra: !b.eliminated && b.hand.length ? `<div class="flex justify-center gap-1 mt-1">${b.hand.map(c => renderCard(c, { small: true, faceDown: (state.street !== 'showdown' && state.street !== 'gameover') || b.folded })).join('')}</div>` : '',
            active: !b.eliminated && state.turn === b.idx && state.street !== 'showdown' && state.street !== 'gameover',
            dim: b.eliminated || b.folded
          })),
          centerHtml: `
            <div class="px-3 py-0.5 rounded-full bg-slate-950/75 border border-amber-400/40 text-xs">POT <strong class="text-amber-300">$${state.pot}</strong> · <span class="text-slate-300 uppercase text-[10px]">${state.street}</span></div>
            <div class="flex flex-wrap justify-center gap-1.5 min-h-[90px] items-center">
              ${state.board.map(c => renderCard(c)).join('') || '<span class="text-xs text-emerald-200/60 italic">Waiting for Flop...</span>'}
            </div>
          `
        })}

        <div class="flex flex-col items-center gap-2.5">
          <div class="text-xs text-slate-200 font-semibold flex items-center gap-2">
            <span>You (${me.eliminated ? '<span class="text-rose-400">🔒 BUSTED $0</span>' : `$${me.stack}`}) ${!me.eliminated && state.button === 0 ? '<span class="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black">D</span>' : ''}</span>
            ${me.bet ? `<span class="text-amber-300">Bet $${me.bet}</span>` : ''}
            ${myHandName ? `<span class="text-emerald-300">• ${myHandName}</span>` : ''}
          </div>
          <div class="flex gap-2 min-h-[94px] items-center">
            ${me.eliminated
              ? '<div class="px-4 py-2 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs font-semibold">🔒 Locked out at $0 — remaining bots continue playing</div>'
              : me.hand.map(c => renderCard(c, { dim: me.folded })).join('')}
          </div>
          <div class="flex flex-wrap justify-center gap-2">
            ${state.street === 'gameover'
              ? `<button data-action="he-reset" class="px-6 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold">🏆 New Tournament ($1000 All)</button>`
              : state.street === 'idle' || state.street === 'showdown'
                ? `<button data-action="he-deal" class="px-6 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold">${state.street === 'idle' ? 'Deal Hand' : (me.eliminated ? 'Next Hand (Watch Remaining Bots)' : 'Next Hand')}</button>
                   ${me.eliminated ? `<button data-action="he-reset" class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold">Reset Table</button>` : ''}`
                : myTurn ? `
                  <button data-action="he-fold" class="px-4 py-2 rounded-xl bg-rose-900/80 hover:bg-rose-800 border border-rose-500/40 text-rose-100 text-xs font-bold">Fold</button>
                  ${toCall === 0
                    ? `<button data-action="he-check" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold">Check</button>`
                    : `<button data-action="he-call" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold">Call $${callAmt}</button>`}
                  ${me.stack > toCall + 10 ? `
                    <button data-action="he-bet-half" class="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold">${toCall ? 'Raise' : 'Bet'} ½ Pot</button>
                    <button data-action="he-bet-pot" class="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold">${toCall ? 'Raise' : 'Bet'} Pot</button>
                    <button data-action="he-allin" class="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold">All-In $${me.stack}</button>
                  ` : ''}
                ` : '<span class="text-xs text-slate-400 italic">Bots acting...</span>'}
          </div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
