// Short Deck (6+ Hold'em) — 36-Card Deck (6..A), Flush > Full House, A-6-7-8-9 Straight, 2P-6P Oval Table + $0 Lockout
import { Sound } from '../core/sound.js';
import { SUITS, shuffle, renderCard, cardName } from '../core/cards.js';
import {
  recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics,
  renderOvalTable, animateDeal, animateBoardDeal, animateCardFold, animateChipBet, animatePotSweep
} from '../core/ui.js';

export const meta = {
  id: 'shortdeck',
  name: 'Short Deck (6+)',
  icon: '⚡',
  badge: '6+ Hold\'em EV',
  sub: '36-card deck (6–A) • Flush beats Full House • $0 lockout',
  algo: '6+ Multi-Way Monte Carlo Equity (400 trials) + $EV Maximization',
  rules: 'Cards 2–5 are removed (36-card deck). Ace plays low in A-6-7-8-9 straights. Because flushes are rarer than full houses in a 36-card deck, Flush beats Full House! Everyone antes $10, button posts $20. Players hitting $0 are locked out.'
};

export const engine = (() => {
  const SD_NAMES = ['High Card','One Pair','Two Pair','Three of a Kind','Straight','Full House','Flush','Four of a Kind','Straight Flush'];

  function makeShortDeck() {
    const out = [];
    let uid = 0;
    for (const s of SUITS) for (let r = 6; r <= 14; r++) out.push({ r, s, id: `${r}${s}_${uid++}` });
    return shuffle(out);
  }

  function evalSD5(cards) {
    const ranks = cards.map(c => c.r).sort((a, b) => b - a);
    const flush = cards.every(c => c.s === cards[0].s);
    const uniq = [...new Set(ranks)];
    let straight = false, sh = ranks[0];
    if (uniq.length === 5) {
      if (ranks[0] - ranks[4] === 4) { straight = true; sh = ranks[0]; }
      else if (ranks[0] === 14 && ranks[1] === 9 && ranks[4] === 6) { straight = true; sh = 9; }
    }
    const freq = {};
    for (const r of ranks) freq[r] = (freq[r] || 0) + 1;
    const g = Object.entries(freq).map(([r, cnt]) => ({ r: Number(r), cnt })).sort((a, b) => b.cnt - a.cnt || b.r - a.r);

    // Flush (cat 6) beats Full House (cat 5) in Short Deck!
    let cat = 0, tie = ranks;
    if (straight && flush) { cat = 8; tie = [sh]; }
    else if (g[0].cnt === 4) { cat = 7; tie = [g[0].r, g[1].r]; }
    else if (flush) { cat = 6; tie = ranks; }
    else if (g[0].cnt === 3 && g[1].cnt === 2) { cat = 5; tie = [g[0].r, g[1].r]; }
    else if (straight) { cat = 4; tie = [sh]; }
    else if (g[0].cnt === 3) { cat = 3; tie = [g[0].r, g[1].r, g[2].r]; }
    else if (g[0].cnt === 2 && g[1].cnt === 2) { cat = 2; tie = [g[0].r, g[1].r, g[2].r]; }
    else if (g[0].cnt === 2) { cat = 1; tie = [g[0].r, g[1].r, g[2].r, g[3].r]; }

    let score = cat * Math.pow(15, 5);
    for (let i = 0; i < tie.length; i++) score += tie[i] * Math.pow(15, 4 - i);
    return { score, cat, name: SD_NAMES[cat] };
  }

  function evalSD7(cards) {
    let best = { score: -1, cat: 0, name: '' };
    const n = cards.length;
    for (let a = 0; a < n - 4; a++)
      for (let b = a + 1; b < n - 3; b++)
        for (let c = b + 1; c < n - 2; c++)
          for (let d = c + 1; d < n - 1; d++)
            for (let e = d + 1; e < n; e++) {
              const r = evalSD5([cards[a], cards[b], cards[c], cards[d], cards[e]]);
              if (r.score > best.score) best = r;
            }
    return best;
  }

  function mcEquity(hole, board, numOpp, trials = 400) {
    const used = new Set([...hole, ...board].map(c => `${c.r}${c.s}`));
    const rem = makeShortDeck().filter(c => !used.has(`${c.r}${c.s}`));
    const needB = 5 - board.length;
    const needT = numOpp * 2 + needB;
    let wins = 0, ties = 0;
    for (let t = 0; t < trials; t++) {
      const pool = rem.slice();
      for (let i = 0; i < needT; i++) {
        const j = i + Math.floor(Math.random() * (pool.length - i));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      const fb = board.concat(pool.slice(numOpp * 2, needT));
      const myS = evalSD7(hole.concat(fb)).score;
      let bestOpp = -1;
      for (let o = 0; o < numOpp; o++) {
        const sc = evalSD7([pool[o * 2], pool[o * 2 + 1], ...fb]).score;
        if (sc > bestOpp) bestOpp = sc;
      }
      if (myS > bestOpp) wins++;
      else if (myS === bestOpp) ties++;
    }
    return (wins + 0.5 * ties) / trials;
  }

  let state = {
    playerCount: 4, seats: [], deck: [], board: [],
    pot: 0, currentBet: 0, button: 0, street: 'idle', turn: 0,
    message: 'Click Deal Hand to start 6+ Short Deck Hold\'em.', lastBot: null, timer: null
  };

  function initSeats(n) {
    state.playerCount = Math.max(2, Math.min(6, Number(n) || 4));
    state.seats = Array.from({ length: state.playerCount }, (_, i) => ({
      idx: i, name: i === 0 ? 'You' : `Bot ${i}`,
      stack: 1000, hand: [], bet: 0, contrib: 0, folded: false, allIn: false, acted: false, eliminated: false, lastAction: ''
    }));
    state.button = 0; state.board = []; state.pot = 0; state.street = 'idle'; state.lastBot = null;
  }
  initSeats(4);

  function living() { return state.seats.filter(s => !s.eliminated); }
  function inHand() { return state.seats.filter(s => !s.eliminated && !s.folded); }
  function able() { return state.seats.filter(s => !s.eliminated && !s.folded && !s.allIn); }
  function nextFrom(from, pred) {
    const n = state.seats.length;
    for (let k = 1; k <= n; k++) { const i = (from + k) % n; if (pred(state.seats[i])) return i; }
    return -1;
  }

  function postChips(seat, amt) {
    const paid = Math.min(seat.stack, Math.max(0, amt));
    seat.stack -= paid; seat.bet += paid; seat.contrib += paid; state.pot += paid;
    if (seat.stack === 0) seat.allIn = true;
    return paid;
  }

  function markElims() {
    for (const s of state.seats) {
      if (!s.eliminated && s.stack <= 0) {
        s.eliminated = true; s.stack = 0; s.lastAction = 'OUT ($0)';
        pushLog(`🔒 ${s.name} hit $0 and is locked out.`);
      }
    }
    const surv = living();
    if (surv.length <= 1) {
      state.street = 'gameover';
      const ch = surv[0];
      state.message = ch ? `🏆 ${ch.name} wins the Short Deck table ($${ch.stack})!` : 'Table finished.';
      return true;
    }
    return false;
  }

  function dealHand() {
    clearTimeout(state.timer); clearHint();
    if (living().length <= 1) initSeats(state.playerCount);
    state.deck = makeShortDeck();
    state.board = []; state.pot = 0; state.currentBet = 0; state.street = 'preflop'; state.lastBot = null;
    state.button = nextFrom(state.button, s => !s.eliminated);
    if (state.button === -1) state.button = 0;

    for (const s of state.seats) {
      s.hand = []; s.bet = 0; s.contrib = 0; s.folded = s.eliminated; s.allIn = false; s.acted = false;
      s.lastAction = s.eliminated ? 'OUT ($0)' : '';
    }
    const surv = living();
    for (const s of surv) {
      s.hand = [state.deck.pop(), state.deck.pop()];
      const a = postChips(s, 10);
      if (a) animateChipBet(s.idx, a);
    }
    // Button posts extra $10 blind
    const btn = state.seats[state.button];
    const extra = postChips(btn, 10);
    if (extra) { btn.lastAction = 'Btn Ante $20'; animateChipBet(btn.idx, extra); }
    state.currentBet = btn.bet;

    state.turn = nextFrom(state.button, s => !s.eliminated && !s.folded && !s.allIn);
    if (state.turn === -1) { runout(); return; }
    state.message = `6+ Short Deck (${surv.length} active) • ${state.seats[state.turn].name} to act.`;
    Sound.deal();
    pushLog(`Short Deck dealt (${surv.length} players). Ante $10, Btn $20.`);
    renderActiveGame();
    animateDeal(surv.map(s => s.idx), 2);
    if (state.turn !== 0) state.timer = setTimeout(runBotTurn, 720);
  }

  function computeEV(seatIdx) {
    const s = state.seats[seatIdx];
    const opp = Math.max(1, inHand().length - 1);
    const eq = mcEquity(s.hand, state.board, opp, opp >= 4 ? 300 : 420);
    const toCall = Math.max(0, state.currentBet - s.bet);
    const callAmt = Math.min(toCall, s.stack);
    const pot = state.pot;
    const cands = [];
    if (callAmt > 0) cands.push({ action: 'fold', amt: 0, ev: 0, label: 'Fold' });
    if (callAmt === 0) cands.push({ action: 'check', amt: 0, ev: eq * pot, label: 'Check' });
    else cands.push({ action: 'call', amt: callAmt, ev: eq * (pot + callAmt) - callAmt, label: `Call $${callAmt}` });
    if (s.stack > callAmt + 10) {
      const half = Math.min(s.stack, callAmt + Math.max(20, Math.round(pot * 0.5 / 10) * 10));
      const full = Math.min(s.stack, callAmt + Math.max(20, pot));
      const fe = Math.max(0.08, 0.34 / Math.sqrt(opp));
      cands.push({ action: 'raise', amt: half, ev: fe * pot + (1 - fe) * (eq * (pot + half * 2) - half), label: `Raise $${half}` });
      if (full > half) cands.push({ action: 'raise', amt: full, ev: (fe * 1.2) * pot + (1 - fe * 1.2) * (eq * (pot + full * 2) - full), label: `Pot $${full}` });
    }
    cands.sort((a, b) => b.ev - a.ev);
    return { ...cands[0], eq, opp, cands };
  }

  function runout() {
    while (state.board.length < 5) state.board.push(state.deck.pop());
    doShowdown();
  }

  function doShowdown() {
    state.street = 'showdown';
    const rem = inHand();
    if (rem.length === 1) {
      const w = rem[0];
      w.stack += state.pot; animatePotSweep(w.idx, state.pot);
      state.message = `${w.name} wins $${state.pot} (uncontested).`;
      if (!state.seats[0].eliminated) recordResult('shortdeck', w.idx === 0 ? 'win' : 'loss');
      markElims(); renderActiveGame(); return;
    }
    const evals = rem.map(s => ({ seat: s, ev: evalSD7(s.hand.concat(state.board)) }));
    evals.sort((a, b) => b.ev.score - a.ev.score);
    const top = evals[0].ev.score;
    const winners = evals.filter(x => x.ev.score === top);
    const share = Math.floor(state.pot / winners.length);
    winners.forEach(w => { w.seat.stack += share; animatePotSweep(w.seat.idx, share); });
    state.message = `${winners.map(w => w.seat.name).join(' & ')} win $${state.pot} with ${winners[0].ev.name}!`;
    if (!state.seats[0].eliminated) {
      const meWon = winners.some(w => w.seat.idx === 0);
      recordResult('shortdeck', meWon ? (winners.length > 1 ? 'push' : 'win') : 'loss');
    }
    Sound.win();
    pushLog(`Showdown: ${state.message}`);
    markElims(); renderActiveGame();
  }

  function nextStreet() {
    for (const s of state.seats) { s.bet = 0; s.acted = false; if (!s.folded && !s.eliminated) s.lastAction = ''; }
    state.currentBet = 0;
    let dealt = 0;
    if (state.street === 'preflop') { state.board.push(state.deck.pop(), state.deck.pop(), state.deck.pop()); state.street = 'flop'; dealt = 3; }
    else if (state.street === 'flop') { state.board.push(state.deck.pop()); state.street = 'turn'; dealt = 1; }
    else if (state.street === 'turn') { state.board.push(state.deck.pop()); state.street = 'river'; dealt = 1; }
    else { doShowdown(); return; }
    Sound.deal();
    if (dealt) animateBoardDeal(dealt);
    if (able().length <= 1) { runout(); return; }
    state.turn = nextFrom(state.button, s => !s.eliminated && !s.folded && !s.allIn);
    state.message = `${state.street.toUpperCase()} dealt • ${state.seats[state.turn].name} to act.`;
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBotTurn, 720);
  }

  function applyAction(seatIdx, act, amt = 0) {
    clearHint();
    const s = state.seats[seatIdx];
    const toCall = Math.max(0, state.currentBet - s.bet);
    if (act === 'fold') {
      s.folded = true; s.acted = true; s.lastAction = 'Folded';
      Sound.click(); animateCardFold(seatIdx); pushLog(`${s.name} folded.`);
    } else if (act === 'check') {
      s.acted = true; s.lastAction = 'Checked'; Sound.click();
    } else if (act === 'call') {
      const p = postChips(s, toCall); s.acted = true; s.lastAction = s.allIn ? `All-In $${p}` : `Called $${p}`;
      Sound.chip(); if (p) animateChipBet(seatIdx, p);
    } else if (act === 'raise') {
      const p = postChips(s, Math.max(toCall, amt)); s.acted = true;
      if (s.bet > state.currentBet) {
        state.currentBet = s.bet;
        for (const o of state.seats) if (o.idx !== seatIdx && !o.folded && !o.allIn && !o.eliminated) o.acted = false;
      }
      s.lastAction = s.allIn ? `All-In $${p}` : `Bet $${p}`;
      Sound.chip(); if (p) animateChipBet(seatIdx, p);
    }

    if (inHand().length <= 1) { doShowdown(); return; }
    const ab = able();
    const done = ab.length === 0 || (ab.length === 1 && ab[0].bet >= state.currentBet && ab[0].acted) || ab.every(x => x.acted && x.bet === state.currentBet);
    if (done) { nextStreet(); return; }
    state.turn = nextFrom(seatIdx, x => !x.eliminated && !x.folded && !x.allIn);
    state.message = `${state.seats[state.turn].name} to act...`;
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBotTurn, 680);
  }

  function runBotTurn() {
    if (state.street === 'idle' || state.street === 'showdown' || state.street === 'gameover' || state.turn === 0) return;
    const d = computeEV(state.turn);
    state.lastBot = { name: state.seats[state.turn].name, label: d.label, eq: (d.eq * 100).toFixed(1), ev: d.ev.toFixed(1) };
    applyAction(state.turn, d.action, d.amt);
  }

  function updateBrain() {
    const me = state.seats[0];
    const opp = Math.max(1, inHand().length - (me.folded || me.eliminated ? 0 : 1));
    const eq = (!me.eliminated && !me.folded && me.hand.length === 2) ? `${(mcEquity(me.hand, state.board, opp, 240) * 100).toFixed(1)}%` : '—';
    setBrainMetrics(`
      <div class="grid grid-cols-2 gap-2">
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-emerald-300">${eq}</div><div class="text-[10px] text-slate-400">6+ Equity vs ${opp}</div></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-amber-300">$${state.pot}</div><div class="text-[10px] text-slate-400">Pot (Flush &gt; FH)</div></div>
      </div>
      ${state.lastBot ? `<div class="text-[11px] text-slate-300">Last Bot (${state.lastBot.name}): <strong class="text-amber-300">${state.lastBot.label}</strong> (Eq ${state.lastBot.eq}%, EV $${state.lastBot.ev})</div>` : ''}
    `);
  }

  function getHint() {
    if (state.street === 'gameover') return { html: 'Tournament over — click <strong>New Tournament</strong>.' };
    if (state.street === 'idle' || state.street === 'showdown') return { html: 'Click <strong>Deal / Next Hand</strong> to continue.' };
    if (state.seats[0].eliminated) return { html: 'You are locked out at $0. Watch bots or click Reset Table.' };
    if (state.turn !== 0) return { html: 'Wait for bots to finish acting.' };
    const d = computeEV(0);
    return { html: `Optimal 6+ move: <strong>${d.label}</strong> (Equity ${(d.eq * 100).toFixed(1)}%, EV $${d.ev.toFixed(1)}).` };
  }

  function botPlayTurn() {
    if (state.street === 'gameover') { initSeats(state.playerCount); dealHand(); return; }
    if (state.street === 'idle' || state.street === 'showdown') { dealHand(); return; }
    if (state.turn !== 0 || state.seats[0].eliminated) return;
    const d = computeEV(0);
    applyAction(0, d.action, d.amt);
  }

  function onAction(act, idx) {
    if (act === 'sd-deal') dealHand();
    else if (act === 'sd-reset') { clearTimeout(state.timer); initSeats(state.playerCount); dealHand(); }
    else if (act === 'sd-seats') { clearTimeout(state.timer); initSeats(idx); dealHand(); }
    else if (state.turn !== 0 || state.seats[0].eliminated || state.street === 'idle' || state.street === 'showdown' || state.street === 'gameover') return;
    else if (act === 'sd-fold') applyAction(0, 'fold');
    else if (act === 'sd-check') applyAction(0, 'check');
    else if (act === 'sd-call') applyAction(0, 'call');
    else if (act === 'sd-bet-pot') applyAction(0, 'raise', Math.max(0, state.currentBet - state.seats[0].bet) + Math.max(20, state.pot));
    else if (act === 'sd-allin') applyAction(0, 'raise', state.seats[0].stack);
  }

  function render() {
    const me = state.seats[0];
    const bots = state.seats.slice(1);
    const toCall = Math.max(0, state.currentBet - me.bet);
    const callAmt = Math.min(toCall, me.stack);
    const myTurn = state.street !== 'idle' && state.street !== 'showdown' && state.street !== 'gameover' && state.turn === 0 && !me.folded && !me.allIn && !me.eliminated;
    const pills = [2, 3, 4, 6].map(n => `<button data-action="sd-seats" data-idx="${n}" class="px-2 py-1 rounded text-[11px] font-bold ${state.playerCount === n ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}">${n}P</button>`).join('');
    const handName = !me.eliminated && me.hand.length && state.board.length >= 3 ? evalSD7(me.hand.concat(state.board)).name : '';
    return `
      <div class="flex flex-col gap-3.5 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.message}</div>
          <div class="flex items-center gap-1.5 text-xs">${pills}<span class="px-2.5 py-1 rounded-full bg-slate-950/70 border border-amber-400/40">POT <strong class="text-amber-300">$${state.pot}</strong></span></div>
        </div>
        ${renderOvalTable({
          seats: bots.map(b => ({
            seatIdx: b.idx, name: b.name,
            badge: b.eliminated ? '<span class="px-1 rounded bg-rose-600/80 text-white text-[9px] font-black">🔒 OUT</span>' : (state.button === b.idx ? '<span class="px-1 rounded-full bg-amber-400 text-slate-950 text-[9px] font-black">D</span>' : ''),
            sub: b.eliminated ? '<span class="text-rose-400 font-semibold">BUSTED ($0)</span>' : `<span class="text-emerald-300">$${b.stack}</span>${b.lastAction ? ` · <span class="text-amber-300">${b.lastAction}</span>` : ''}`,
            extra: !b.eliminated && b.hand.length ? `<div class="flex justify-center gap-1 mt-1">${b.hand.map(c => renderCard(c, { small: true, faceDown: (state.street !== 'showdown' && state.street !== 'gameover') || b.folded })).join('')}</div>` : '',
            active: !b.eliminated && state.turn === b.idx && state.street !== 'showdown' && state.street !== 'gameover',
            dim: b.eliminated || b.folded
          })),
          centerHtml: `
            <div class="px-3 py-0.5 rounded-full bg-slate-950/75 border border-amber-400/40 text-xs">6+ DECK · POT <strong class="text-amber-300">$${state.pot}</strong> · <span class="uppercase text-[10px] text-slate-300">${state.street}</span></div>
            <div class="flex flex-wrap justify-center gap-1.5 min-h-[90px] items-center">${state.board.map(c => renderCard(c)).join('') || '<span class="text-xs text-emerald-200/60 italic">Waiting for Flop...</span>'}</div>
          `
        })}
        <div class="flex flex-col items-center gap-2.5">
          <div class="text-xs text-slate-200 font-semibold flex items-center gap-2">
            <span>You (${me.eliminated ? '<span class="text-rose-400">🔒 BUSTED $0</span>' : `$${me.stack}`})</span>
            ${handName ? `<span class="text-emerald-300">• ${handName}</span>` : ''}
          </div>
          <div class="flex gap-2 min-h-[94px] items-center">${me.eliminated ? '<div class="px-4 py-2 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs font-semibold">🔒 Locked out at $0</div>' : me.hand.map(c => renderCard(c, { dim: me.folded })).join('')}</div>
          <div class="flex flex-wrap justify-center gap-2">
            ${state.street === 'gameover' ? `<button data-action="sd-reset" class="px-6 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold">🏆 New Tournament ($1000 All)</button>`
              : state.street === 'idle' || state.street === 'showdown' ? `<button data-action="sd-deal" class="px-6 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold">${state.street === 'idle' ? 'Deal Hand' : 'Next Hand'}</button>`
              : myTurn ? `
                <button data-action="sd-fold" class="px-4 py-2 rounded-xl bg-rose-900/80 text-rose-100 text-xs font-bold">Fold</button>
                ${toCall === 0 ? `<button data-action="sd-check" class="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">Check</button>` : `<button data-action="sd-call" class="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">Call $${callAmt}</button>`}
                ${me.stack > toCall + 10 ? `<button data-action="sd-bet-pot" class="px-3.5 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold">Bet Pot</button><button data-action="sd-allin" class="px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold">All-In $${me.stack}</button>` : ''}
              ` : '<span class="text-xs text-slate-400 italic">Bots acting...</span>'}
          </div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
