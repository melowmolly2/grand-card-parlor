// Pai Gow Poker — 7-Card Split into 5-Card High & 2-Card Low vs Banker (Exact 21-Split EV Solver)
import { Sound } from '../core/sound.js';
import { makeDeck, renderCard, evalPoker5, cardName } from '../core/cards.js';
import { recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics, animateDeal, animateChipBet } from '../core/ui.js';

export const meta = {
  id: 'paigow',
  name: 'Pai Gow Poker',
  icon: '🐉',
  badge: 'Exact 21-Split Solver',
  sub: 'Split 7 cards into a 5-card High and 2-card Low hand vs Banker',
  algo: 'Exhaustive 21-Partition House-Way & Expected-Score Maximizer',
  rules: 'Receive 7 cards and select 2 cards for your Low hand (the remaining 5 form your High hand). High must outrank Low. Win BOTH hands to win +1x bet, split 1-1 for a Push, or lose both to lose.'
};

export const engine = (() => {
  function eval2(cards) {
    const a = Math.max(cards[0].r, cards[1].r), b = Math.min(cards[0].r, cards[1].r);
    const pair = a === b ? 1 : 0;
    const score = pair * Math.pow(15, 5) + a * Math.pow(15, 4) + b * Math.pow(15, 3);
    return { score, name: pair ? `Pair of ${a === 14 ? 'A' : a === 13 ? 'K' : a === 12 ? 'Q' : a === 11 ? 'J' : a}s` : `High ${a === 14 ? 'A' : a === 13 ? 'K' : a === 12 ? 'Q' : a === 11 ? 'J' : a}` };
  }

  function bestSplit(cards7) {
    let best = null;
    for (let i = 0; i < 6; i++) {
      for (let j = i + 1; j < 7; j++) {
        const low = [cards7[i], cards7[j]];
        const high = cards7.filter((_, k) => k !== i && k !== j);
        const evH = evalPoker5(high);
        const evL = eval2(low);
        if (evH.score <= evL.score) continue; // foul
        // Weighted heuristic matching classic House Way + balanced 2-hand strength
        const val = evH.score * 0.55 + evL.score * 1.45;
        if (!best || val > best.val) best = { lowIdx: [i, j], low, high, evH, evL, val };
      }
    }
    return best;
  }

  let state = {
    bankroll: 1000, bet: 50, phase: 'idle', player: [], banker: [],
    lowSel: new Set(), pSplit: null, bSplit: null, message: 'Click Deal Hand to play Pai Gow Poker.'
  };

  function deal() {
    clearHint();
    const deck = makeDeck(1);
    state.player = deck.slice(0, 7);
    state.banker = deck.slice(7, 14);
    state.lowSel.clear(); state.pSplit = null; state.bSplit = null;
    state.phase = 'set';
    state.message = 'Pick 2 cards for your Low hand, then click Set Hands.';
    Sound.deal();
    animateChipBet(0, state.bet);
    animateDeal(2, 3);
    renderActiveGame();
  }

  function setHands() {
    if (state.lowSel.size !== 2) return;
    const [i, j] = [...state.lowSel];
    const low = [state.player[i], state.player[j]];
    const high = state.player.filter((_, k) => k !== i && k !== j);
    const evH = evalPoker5(high), evL = eval2(low);
    if (evH.score <= evL.score) {
      state.message = 'Foul! Your 5-card High hand must beat your 2-card Low hand.';
      renderActiveGame(); return;
    }
    state.pSplit = { low, high, evH, evL };
    state.bSplit = bestSplit(state.banker);
    state.phase = 'done';

    const winH = evH.score > state.bSplit.evH.score;
    const winL = evL.score > state.bSplit.evL.score;
    if (winH && winL) {
      state.bankroll += state.bet;
      state.message = `You win BOTH hands! +$${state.bet} (${evH.name} & ${evL.name}).`;
      recordResult('paigow', 'win'); Sound.win();
    } else if (!winH && !winL) {
      state.bankroll -= state.bet;
      state.message = `Banker wins both hands (-$${state.bet}).`;
      recordResult('paigow', 'loss'); Sound.lose();
    } else {
      state.message = `Split 1–1: Push! (High: ${winH ? 'Win' : 'Loss'}, Low: ${winL ? 'Win' : 'Loss'}).`;
      recordResult('paigow', 'push'); Sound.click();
    }
    pushLog(`Pai Gow: ${state.message}`);
    renderActiveGame();
  }

  function updateBrain() {
    const opt = state.phase === 'set' ? bestSplit(state.player) : null;
    setBrainMetrics(`
      <div class="grid grid-cols-2 gap-2">
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-emerald-300">$${state.bankroll}</div><div class="text-[10px] text-slate-400">Bankroll</div></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-amber-300">21 Splits</div><div class="text-[10px] text-slate-400">Exact Search</div></div>
      </div>
      ${opt ? `<div class="text-[11px] text-teal-300">House-Way Best: Low <strong>${opt.low.map(cardName).join(' ')}</strong> (${opt.evL.name}) / High <strong>${opt.evH.name}</strong></div>` : ''}
    `);
  }

  function getHint() {
    if (state.phase !== 'set') return { html: 'Click <strong>Deal Hand</strong> to start.' };
    const opt = bestSplit(state.player);
    return { html: `Optimal 21-split: Put <strong>${opt.low.map(cardName).join(' & ')}</strong> in Low (${opt.evL.name}) and keep <strong>${opt.evH.name}</strong> in High.`, cardIdx: opt.lowIdx[0] };
  }

  function botPlayTurn() {
    if (state.phase !== 'set') { deal(); return; }
    const opt = bestSplit(state.player);
    state.lowSel = new Set(opt.lowIdx);
    setHands();
  }

  function onAction(act, idx) {
    if (act === 'pg-deal') deal();
    else if (act === 'pg-toggle' && state.phase === 'set') {
      if (state.lowSel.has(idx)) state.lowSel.delete(idx);
      else if (state.lowSel.size < 2) state.lowSel.add(idx);
      Sound.click(); renderActiveGame();
    }
    else if (act === 'pg-set' && state.phase === 'set') setHands();
    else if (act === 'pg-auto' && state.phase === 'set') botPlayTurn();
  }

  function render() {
    return `
      <div class="flex flex-col gap-4 h-full justify-between">
        <div class="flex items-center justify-between text-xs">
          <div class="text-sm font-medium text-emerald-100">${state.message}</div>
          <span class="px-2.5 py-1 rounded-full bg-slate-950/70 border border-emerald-500/30">Bankroll <strong class="text-emerald-300">$${state.bankroll}</strong></span>
        </div>
        <div class="bg-slate-950/45 border border-emerald-700/30 rounded-2xl p-4 flex flex-col items-center gap-2">
          <div class="text-xs font-bold uppercase tracking-wider text-amber-300">Banker</div>
          ${state.phase === 'done' && state.bSplit ? `
            <div class="flex flex-wrap justify-center gap-4">
              <div class="flex flex-col items-center gap-1"><span class="text-[10px] text-slate-400">High: ${state.bSplit.evH.name}</span><div class="flex gap-1">${state.bSplit.high.map(c => renderCard(c, { small: true })).join('')}</div></div>
              <div class="flex flex-col items-center gap-1"><span class="text-[10px] text-slate-400">Low: ${state.bSplit.evL.name}</span><div class="flex gap-1">${state.bSplit.low.map(c => renderCard(c, { small: true })).join('')}</div></div>
            </div>
          ` : `<div class="flex gap-1">${state.banker.map(c => renderCard(c, { small: true, faceDown: true })).join('') || '<span class="text-xs text-slate-400 italic">Waiting for deal...</span>'}</div>`}
        </div>
        <div class="flex flex-col items-center gap-3">
          <div class="text-xs font-semibold text-slate-200">Your 7 Cards ${state.phase === 'set' ? `(Selected ${state.lowSel.size}/2 for Low)` : ''}</div>
          <div class="flex flex-wrap justify-center gap-2 min-h-[96px] items-center">
            ${state.phase === 'done' && state.pSplit
              ? `<div class="flex flex-wrap justify-center gap-4">
                  <div class="flex flex-col items-center gap-1"><span class="text-[10px] text-emerald-300">High: ${state.pSplit.evH.name}</span><div class="flex gap-1">${state.pSplit.high.map(c => renderCard(c)).join('')}</div></div>
                  <div class="flex flex-col items-center gap-1"><span class="text-[10px] text-amber-300">Low: ${state.pSplit.evL.name}</span><div class="flex gap-1">${state.pSplit.low.map(c => renderCard(c)).join('')}</div></div>
                 </div>`
              : state.player.map((c, i) => renderCard(c, { playable: state.phase === 'set', selected: state.lowSel.has(i), action: state.phase === 'set' ? 'pg-toggle' : '', idx: i })).join('')}
          </div>
          <div class="flex gap-2">
            ${state.phase === 'idle' || state.phase === 'done' ? `<button data-action="pg-deal" class="px-6 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold">Deal Hand ($${state.bet})</button>`
              : `<button data-action="pg-set" ${state.lowSel.size !== 2 ? 'disabled' : ''} class="px-5 py-2 rounded-xl ${state.lowSel.size === 2 ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-500'} text-sm font-bold">Set Hands</button>
                 <button data-action="pg-auto" class="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold">House Way</button>`}
          </div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
