import { Sound } from '../core/sound.js';
import { makeDeck, renderCard, evalPoker5 } from '../core/cards.js';
import {
  recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics,
  renderOvalTable, animateDeal, animateBoardDeal, animateCardFold, animateChipBet, animatePotSweep
} from '../core/ui.js';

export const meta = {
  id: 'omaha',
  name: 'Omaha Hold’em (PLO)',
  icon: '💎',
  badge: 'Multi-Way 60-Combo PLO',
  sub: '2–6 player Pot-Limit Omaha · Exact 2 hole + 3 board cards',
  algo: 'Exact 60-Combo PLO Evaluator + Multi-Way Monte Carlo Equity & Pot-Odds EV (2P–6P)',
  rules: '2 to 6 players get 4 private hole cards and share 5 community cards. You MUST use exactly 2 hole cards and exactly 3 board cards. Pot-Limit betting across Preflop, Flop, Turn, and River.'
};

export const engine = (() => {
  const BOT_NAMES = ['East Bot', 'North Bot', 'West Bot', 'Bot 4', 'Bot 5'];
  const state = {
    playerCount: 3,
    deck: [],
    player: [],
    bots: [], // [{ name, cards, folded, action }]
    board: [],
    pot: 0,
    bankroll: 1000,
    toCall: 0,
    street: 0,
    phase: 'idle',
    status: 'Choose 2P–6P and click Deal PLO.'
  };

  function evalPLO(hole4, board) {
    if (board.length < 3) return { score: 0, name: 'Preflop' };
    let best = null;
    for (let h1 = 0; h1 < 4; h1++)
      for (let h2 = h1 + 1; h2 < 4; h2++)
        for (let b1 = 0; b1 < board.length; b1++)
          for (let b2 = b1 + 1; b2 < board.length; b2++)
            for (let b3 = b2 + 1; b3 < board.length; b3++) {
              const ev = evalPoker5([hole4[h1], hole4[h2], board[b1], board[b2], board[b3]]);
              if (!best || ev.score > best.score) best = ev;
            }
    return best;
  }

  function estimateEquity(hole4, board, numOpp = 1, trials = 240) {
    const tCount = numOpp >= 4 ? Math.min(trials, 120) : trials;
    const used = new Set([...hole4, ...board].map(c => `${c.r}${c.s}`));
    const rem = makeDeck(1).filter(c => !used.has(`${c.r}${c.s}`));
    let wins = 0, ties = 0;
    const needBoard = 5 - board.length;
    const needTotal = numOpp * 4 + needBoard;
    for (let t = 0; t < tCount; t++) {
      const pool = rem.slice();
      for (let k = 0; k < needTotal; k++) {
        const j = k + Math.floor(Math.random() * (pool.length - k));
        [pool[k], pool[j]] = [pool[j], pool[k]];
      }
      const fullBoard = [...board, ...pool.slice(numOpp * 4, needTotal)];
      const myS = evalPLO(hole4, fullBoard).score;
      let bestOpp = -1;
      for (let o = 0; o < numOpp; o++) {
        const s = evalPLO(pool.slice(o * 4, o * 4 + 4), fullBoard).score;
        if (s > bestOpp) bestOpp = s;
      }
      if (myS > bestOpp) wins++; else if (myS === bestOpp) ties++;
    }
    return (wins + 0.5 * ties) / tCount;
  }

  function botsOpenStreet() {
    state.toCall = 0;
    const active = state.bots.filter(b => !b.folded);
    const fair = 1 / (active.length + 1);
    const halfPot = Math.max(20, Math.round(state.pot * 0.5 / 10) * 10);
    for (const b of active) {
      const seatIdx = state.bots.indexOf(b) + 1;
      const eq = estimateEquity(b.cards, state.board, active.length, 180);
      if (state.toCall === 0 && (eq >= fair * 1.35 || (eq < fair * 0.7 && Math.random() < 0.14))) {
        const bet = eq >= fair * 1.7 ? Math.min(state.pot, halfPot * 2) : halfPot;
        state.pot += bet;
        state.toCall = bet;
        b.action = `Bet $${bet}`;
        animateChipBet(seatIdx, bet);
      } else if (state.toCall > 0) {
        if (eq >= state.toCall / (state.pot + state.toCall) - 0.05) {
          state.pot += state.toCall;
          b.action = `Called $${state.toCall}`;
          animateChipBet(seatIdx, state.toCall);
        } else {
          b.folded = true;
          b.action = 'Folded';
          animateCardFold(seatIdx);
        }
      } else {
        b.action = 'Checked';
      }
    }
    const stName = ['Preflop', 'Flop', 'Turn', 'River'][state.street];
    state.status = state.toCall ? `${stName}: $${state.toCall} to call.` : `${stName}: Checked to you.`;
  }

  function deal() {
    clearHint();
    state.deck = makeDeck(1);
    state.player = state.deck.splice(0, 4);
    state.bots = [];
    for (let i = 0; i < state.playerCount - 1; i++) {
      state.bots.push({ name: BOT_NAMES[i], cards: state.deck.splice(0, 4), folded: false, action: 'In' });
    }
    state.board = [];
    state.bankroll -= 20;
    state.pot = 20 * state.playerCount;
    state.street = 0;
    state.phase = 'act';
    Sound.card();
    botsOpenStreet();
    renderActiveGame();
    animateDeal(state.playerCount, 2);
  }

  function advanceStreet() {
    if (state.bots.every(b => b.folded)) {
      state.bankroll += state.pot;
      state.phase = 'done';
      recordResult('omaha', 'win');
      state.status = `All bots folded! You win $${state.pot}!`;
      renderActiveGame();
      return;
    }
    state.street++;
    if (state.street === 1) { state.board.push(state.deck.pop(), state.deck.pop(), state.deck.pop()); animateBoardDeal(3); }
    else if (state.street === 2 || state.street === 3) { state.board.push(state.deck.pop()); animateBoardDeal(1); }
    else { showdown(); return; }
    Sound.card();
    botsOpenStreet();
    renderActiveGame();
  }

  function showdown() {
    const pe = evalPLO(state.player, state.board);
    let bestScore = pe.score, winners = ['You'];
    for (const b of state.bots.filter(x => !x.folded)) {
      const be = evalPLO(b.cards, state.board);
      if (be.score > bestScore) { bestScore = be.score; winners = [b.name]; }
      else if (be.score === bestScore) winners.push(b.name);
    }
    state.phase = 'done';
    if (winners.includes('You')) {
      const share = Math.floor(state.pot / winners.length);
      state.bankroll += share;
      animatePotSweep(0, share);
      recordResult('omaha', winners.length === 1 ? 'win' : 'tie');
      state.status = winners.length === 1 ? `You win $${state.pot} with ${pe.name}!` : `Split pot ($${share}) with ${winners.join(', ')}!`;
    } else {
      const wIdx = state.bots.findIndex(b => b.name === winners[0]) + 1;
      animatePotSweep(wIdx || 1, state.pot);
      recordResult('omaha', 'loss');
      state.status = `${winners.join(' & ')} won $${state.pot} (Your hand: ${pe.name}).`;
    }
    pushLog(`PLO (${state.playerCount}P) Showdown: ${state.status}`);
    renderActiveGame();
  }

  function userAct(kind) {
    if (state.phase !== 'act') return;
    clearHint();
    if (kind === 'fold') {
      animateCardFold(0);
      state.phase = 'done';
      recordResult('omaha', 'loss');
      state.status = `You folded. Pot $${state.pot} goes to table.`;
      renderActiveGame();
      return;
    }
    if (kind === 'call') {
      const paid = state.toCall;
      state.bankroll -= paid;
      state.pot += paid;
      state.toCall = 0;
      if (paid > 0) animateChipBet(0, paid);
      Sound.chip();
      advanceStreet();
      return;
    }
    const raiseSize = Math.max(40, Math.round(state.pot * 0.75 / 10) * 10);
    const totalPay = state.toCall + raiseSize;
    state.bankroll -= totalPay;
    state.pot += totalPay;
    animateChipBet(0, totalPay);
    Sound.chip();
    const active = state.bots.filter(b => !b.folded);
    for (const b of active) {
      const eq = estimateEquity(b.cards, state.board, active.length, 180);
      const odds = raiseSize / (state.pot + raiseSize);
      if (eq < odds - 0.05) { b.folded = true; b.action = 'Folded'; }
      else { state.pot += raiseSize; b.action = `Called $${raiseSize}`; }
    }
    state.toCall = 0;
    advanceStreet();
  }

  function bestUserEV() {
    const activeCnt = Math.max(1, state.bots.filter(b => !b.folded).length);
    const eq = estimateEquity(state.player, state.board, activeCnt, 240);
    const callEV = eq * (state.pot + state.toCall) - state.toCall;
    const betSz = Math.max(40, Math.round(state.pot * 0.75 / 10) * 10);
    const raiseEV = 0.25 * state.pot + 0.75 * (eq * (state.pot + (state.toCall + betSz) * (activeCnt + 1)) - (state.toCall + betSz));
    let best = 'Fold';
    if (state.toCall === 0) best = raiseEV > eq * state.pot ? 'Bet Pot' : 'Check';
    else if (raiseEV > callEV && raiseEV > 0) best = 'Raise Pot';
    else if (callEV > 0) best = 'Call';
    return { eq, callEV, raiseEV, best };
  }

  function updateBrain() {
    if (state.phase !== 'act') {
      setBrainMetrics(`<div class="flex justify-between"><span class="text-slate-400">Table Size</span><span class="font-bold text-amber-300">${state.playerCount} Players</span></div><div class="flex justify-between"><span class="text-slate-400">Bankroll</span><span class="font-bold">$${state.bankroll}</span></div>`);
      return;
    }
    const { eq, callEV, raiseEV, best } = bestUserEV();
    setBrainMetrics(`
      <div class="flex justify-between"><span class="text-slate-400">Multi-Way PLO Eq</span><span class="font-bold text-amber-300">${(eq * 100).toFixed(1)}%</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Call / Raise EV</span><span class="font-bold">$${callEV.toFixed(0)} / $${raiseEV.toFixed(0)}</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Optimal Action</span><span class="font-bold text-emerald-300">${best}</span></div>
    `);
  }

  function getHint() {
    if (state.phase !== 'act') return { html: 'Click <strong>Deal PLO</strong> to start.' };
    const { eq, best } = bestUserEV();
    return { html: `Optimal PLO EV: <strong>${best}</strong> (multi-way equity ${(eq * 100).toFixed(1)}%).` };
  }

  function botPlayTurn() {
    if (state.phase !== 'act') { deal(); return; }
    const { best } = bestUserEV();
    if (best === 'Fold') userAct('fold');
    else if (best.includes('Bet') || best.includes('Raise')) userAct('raise');
    else userAct('call');
  }

  function onAction(act, idx) {
    if (act === 'om-deal') deal();
    else if (act === 'om-seats') { state.playerCount = idx; deal(); }
    else if (act === 'om-call') userAct('call');
    else if (act === 'om-raise') userAct('raise');
    else if (act === 'om-fold') userAct('fold');
  }

  function render() {
    const myHand = state.board.length >= 3 && state.player.length ? evalPLO(state.player, state.board).name : '4 Hole Cards';
    const seatPills = [2, 3, 4, 6].map(n => `<button data-action="om-seats" data-idx="${n}" class="px-2 py-1 rounded text-[11px] font-bold ${state.playerCount === n ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}">${n}P</button>`).join('');

    return `
      <div class="flex flex-col gap-3.5 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex items-center gap-1.5 text-xs">
            ${seatPills}
            <span class="px-2.5 py-1 rounded-full bg-slate-950/70 border border-emerald-500/30">Pot <strong class="text-emerald-300">$${state.pot}</strong></span>
            <span class="px-2.5 py-1 rounded-full bg-slate-950/70 border border-emerald-500/30"><strong class="text-amber-300">$${state.bankroll}</strong></span>
          </div>
        </div>

        ${renderOvalTable({
          seats: state.bots.map(b => ({
            name: b.name,
            sub: `<span class="text-amber-300">${state.phase === 'done' && !b.folded && state.board.length >= 3 ? evalPLO(b.cards, state.board).name : b.action}</span>`,
            extra: `<div class="flex justify-center gap-0.5 mt-1">${b.cards.map(c => renderCard(c, { small: true, faceDown: state.phase === 'act' || b.folded })).join('')}</div>`,
            dim: b.folded
          })),
          centerHtml: `
            <div class="px-3 py-0.5 rounded-full bg-slate-950/75 border border-amber-400/40 text-[11px] text-amber-300 font-semibold">POT $${state.pot} · Use Exactly 3</div>
            <div class="flex flex-wrap justify-center gap-1.5 min-h-[90px] items-center">
              ${state.board.map(c => renderCard(c)).join('') || '<span class="text-xs text-emerald-200/60 italic">Preflop — no board yet</span>'}
            </div>
          `
        })}

        <div class="flex flex-col items-center gap-2.5">
          <div class="text-xs text-slate-200 font-semibold">Your Hand (Use Exactly 2) — <span class="text-emerald-300">${myHand}</span></div>
          <div class="flex gap-2 min-h-[94px]">${state.player.map(c => renderCard(c)).join('')}</div>
          <div class="flex flex-wrap justify-center gap-2">
            ${state.phase === 'act' ? `
              <button data-action="om-call" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold">${state.toCall ? `Call $${state.toCall}` : 'Check'}</button>
              <button data-action="om-raise" class="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold">${state.toCall ? 'Raise Pot' : 'Bet Pot'}</button>
              <button data-action="om-fold" class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold">Fold</button>
            ` : `<button data-action="om-deal" class="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold">Deal PLO ($20 Blind)</button>`}
          </div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
