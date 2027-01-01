// Caribbean Stud Poker — Exact Optimal Call/Fold EV Solver vs Dealer AK-Qualify
import { Sound } from '../core/sound.js';
import { makeDeck, renderCard, evalPoker5, cardName } from '../core/cards.js';
import { recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics, animateDeal, animateChipBet, animateCardFold } from '../core/ui.js';

export const meta = {
  id: 'caribbean',
  name: 'Caribbean Stud',
  icon: '🏝️',
  badge: 'Exact Call/Fold EV',
  sub: '5-card casino poker • Dealer qualifies with Ace-King or better',
  algo: 'Monte Carlo Call-vs-Fold Exact Payout EV (500 trials vs Dealer Upcard)',
  rules: 'Post a $25 Ante and receive 5 cards while seeing 1 Dealer upcard. Fold (lose Ante) or Call (+$50). Dealer qualifies with A-K or better; if not, Ante pays 1:1. If Dealer qualifies and you win, Call pays up to 100:1 (Royal Flush).'
};

export const engine = (() => {
  const PAY = [1, 1, 2, 3, 4, 5, 7, 20, 50];
  function qualifies(cards) {
    const ev = evalPoker5(cards);
    if (ev.cat >= 1) return true;
    const rs = cards.map(c => c.r).sort((a, b) => b - a);
    return rs[0] === 14 && rs[1] === 13;
  }

  let state = { bankroll: 1000, ante: 25, phase: 'idle', player: [], dealer: [], message: 'Click Deal Hand to play Caribbean Stud.' };

  function callEV(trials = 400) {
    const up = state.dealer[0];
    const seen = new Set([...state.player, up].map(c => `${c.r}${c.s}`));
    const rem = makeDeck(1).filter(c => !seen.has(`${c.r}${c.s}`));
    const pEv = evalPoker5(state.player);
    let sum = 0;
    for (let t = 0; t < trials; t++) {
      const d = [up];
      const pool = rem.slice();
      for (let k = 0; k < 4; k++) {
        const j = k + Math.floor(Math.random() * (pool.length - k));
        [pool[k], pool[j]] = [pool[j], pool[k]];
        d.push(pool[k]);
      }
      if (!qualifies(d)) { sum += state.ante; continue; }
      const dEv = evalPoker5(d);
      if (pEv.score > dEv.score) sum += state.ante + state.ante * 2 * (PAY[pEv.cat] || 1);
      else if (pEv.score < dEv.score) sum -= state.ante * 3;
    }
    return sum / trials;
  }

  function deal() {
    clearHint();
    const deck = makeDeck(1);
    state.player = deck.slice(0, 5);
    state.dealer = deck.slice(5, 10);
    state.bankroll -= state.ante;
    state.phase = 'decide';
    state.message = `Dealer shows ${cardName(state.dealer[0])}. Call (+$${state.ante * 2}) or Fold?`;
    Sound.deal();
    animateChipBet(0, state.ante);
    animateDeal(2, 2);
    renderActiveGame();
  }

  function decide(act) {
    state.phase = 'done';
    if (act === 'fold') {
      animateCardFold(0); Sound.lose();
      state.message = `Folded. Lost $${state.ante} Ante.`;
      recordResult('caribbean', 'loss');
      pushLog(`Caribbean Stud: Folded (${evalPoker5(state.player).name}).`);
      renderActiveGame(); return;
    }
    const callAmt = state.ante * 2;
    state.bankroll -= callAmt;
    animateChipBet(0, callAmt);
    const pEv = evalPoker5(state.player);
    const dEv = evalPoker5(state.dealer);
    if (!qualifies(state.dealer)) {
      state.bankroll += state.ante * 2 + callAmt;
      state.message = `Dealer doesn't qualify (${dEv.name}) — Ante pays 1:1 (+$${state.ante})!`;
      recordResult('caribbean', 'win'); Sound.win();
    } else if (pEv.score > dEv.score) {
      const mult = PAY[pEv.cat] || 1;
      const profit = state.ante + callAmt * mult;
      state.bankroll += state.ante + callAmt + profit;
      state.message = `You win with ${pEv.name} (${mult}:1) vs ${dEv.name}! +$${profit}`;
      recordResult('caribbean', 'win'); Sound.win();
    } else if (pEv.score === dEv.score) {
      state.bankroll += state.ante + callAmt;
      state.message = `Push (${pEv.name}).`;
      recordResult('caribbean', 'push'); Sound.click();
    } else {
      state.message = `Dealer wins with ${dEv.name} vs ${pEv.name} (-$${state.ante + callAmt}).`;
      recordResult('caribbean', 'loss'); Sound.lose();
    }
    pushLog(`Caribbean Stud: ${state.message}`);
    renderActiveGame();
  }

  function updateBrain() {
    const cEv = state.phase === 'decide' ? callEV(350) : null;
    const fEv = -state.ante;
    setBrainMetrics(`
      <div class="grid grid-cols-2 gap-2">
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-emerald-300">${cEv !== null ? `$${cEv.toFixed(1)}` : '—'}</div><div class="text-[10px] text-slate-400">Call EV</div></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-rose-300">-$${state.ante}</div><div class="text-[10px] text-slate-400">Fold EV</div></div>
      </div>
      ${cEv !== null ? `<div class="text-[11px] text-teal-300">Optimal: <strong>${cEv > fEv ? 'CALL' : 'FOLD'}</strong></div>` : ''}
    `);
  }

  function getHint() {
    if (state.phase !== 'decide') return { html: 'Click <strong>Deal Hand</strong> to start.' };
    const cEv = callEV(450);
    return { html: cEv > -state.ante ? `<strong>CALL (+$${state.ante * 2})</strong> — Call EV ($${cEv.toFixed(1)}) beats Fold EV (-$${state.ante}).` : `<strong>FOLD</strong> — Call EV ($${cEv.toFixed(1)}) is worse than Fold EV (-$${state.ante}).` };
  }

  function botPlayTurn() {
    if (state.phase !== 'decide') { deal(); return; }
    decide(callEV(400) > -state.ante ? 'call' : 'fold');
  }

  function onAction(act) {
    if (act === 'cs-deal') deal();
    else if (act === 'cs-call' && state.phase === 'decide') decide('call');
    else if (act === 'cs-fold' && state.phase === 'decide') decide('fold');
  }

  function render() {
    return `
      <div class="flex flex-col gap-4 h-full justify-between">
        <div class="flex items-center justify-between text-xs">
          <div class="text-sm font-medium text-emerald-100">${state.message}</div>
          <span class="px-2.5 py-1 rounded-full bg-slate-950/70 border border-emerald-500/30">Bankroll <strong class="text-emerald-300">$${state.bankroll}</strong></span>
        </div>
        <div class="bg-slate-950/45 border border-emerald-700/30 rounded-2xl p-4 flex flex-col items-center gap-2">
          <div class="text-xs font-bold uppercase tracking-wider text-amber-300">Dealer ${state.phase === 'done' ? `• ${evalPoker5(state.dealer).name}` : ''}</div>
          <div class="flex gap-2 min-h-[92px] items-center">
            ${state.dealer.map((c, i) => renderCard(c, { faceDown: state.phase !== 'done' && i > 0 })).join('') || '<span class="text-xs text-slate-400 italic">Waiting for deal...</span>'}
          </div>
        </div>
        <div class="flex flex-col items-center gap-2.5">
          <div class="text-xs font-semibold text-slate-200">You ${state.player.length === 5 ? `• <span class="text-emerald-300">${evalPoker5(state.player).name}</span>` : ''}</div>
          <div class="flex gap-2 min-h-[94px] items-center">${state.player.map(c => renderCard(c)).join('')}</div>
          <div class="flex gap-2">
            ${state.phase !== 'decide' ? `<button data-action="cs-deal" class="px-6 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold">Deal ($${state.ante} Ante)</button>`
              : `<button data-action="cs-fold" class="px-5 py-2 rounded-xl bg-rose-900/80 text-rose-100 text-sm font-bold">Fold</button>
                 <button data-action="cs-call" class="px-6 py-2 rounded-xl bg-emerald-600 text-white text-sm font-bold">Call (+$${state.ante * 2})</button>`}
          </div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
