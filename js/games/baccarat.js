import { Sound } from '../core/sound.js';
import {
  SUITS, SUIT_SYM, SUIT_ORDER, RANK_LABEL,
  makeDeck, shuffle, cardKey, cardName, isRed,
  sortHandBySuit, sortHandByRank, renderCard,
  sampleVoidConsistentHands, POKER_NAMES, evalPoker5, evalPoker3
} from '../core/cards.js';
import {
  getHintCardIdx, recordResult, pushLog, showToast,
  showHint, clearHint, renderActiveGame, setBrainMetrics
} from '../core/ui.js';

export const meta = {
      id: 'baccarat',
      name: 'Baccarat',
      icon: '💎',
      badge: 'Live Shoe EV',
      sub: '8-Deck Punto Banco • Automatic 3rd-Card Tableau • Live Composition EV',
      algo: '8-Deck Live Shoe Composition EV Simulator',
      rules: `
        <p><strong>Rules:</strong> Standard 8-deck Punto Banco Baccarat. Bet on Banker (0.95:1), Player (1:1), or Tie (8:1). Closest hand total mod 10 to 9 wins; 3rd-card drawing follows the exact casino tableau automatically.</p>
        <p><strong>EV-Maximizing Bot:</strong> Runs 3,000 live shoe-weighted Punto Banco trials from the exact remaining cards in the 8-deck shoe to compute live Banker, Player, and Tie EVs—detecting rare late-shoe composition flips.</p>
      `
    };

export const engine = (() => {
    const state = {
      shoe: makeDeck(8), bankroll: 1000, bet: 25, side: 'Banker',
      pCards: [], bCards: [], evs: { Banker: -0.0106, Player: -0.0124, Tie: -0.1436 },
      message: 'Choose Banker, Player, or Tie and click Deal.'
    };

    function bacVal(r) { return r === 14 ? 1 : r >= 10 ? 0 : r; }
    function handTot(cards) { return cards.reduce((s, c) => s + bacVal(c.r), 0) % 10; }

    function drawCard() {
      if (state.shoe.length < 30) { state.shoe = makeDeck(8); pushLog('Baccarat: Reshuffled fresh 8-deck shoe.'); }
      return state.shoe.pop();
    }

    // Live 8-deck composition EV simulator (3000 fast trials on exact remaining shoe)
    function computeLiveEV() {
      const counts = new Int16Array(10);
      for (const c of state.shoe) counts[bacVal(c.r)]++;
      const total = state.shoe.length;
      if (total < 12) return { Banker: -0.0106, Player: -0.0124, Tie: -0.1436 };

      // Build flat value array for fast uniform index sampling without replacement
      const vals = new Uint8Array(total);
      let k = 0;
      for (let v = 0; v <= 9; v++) for (let c = 0; c < counts[v]; c++) vals[k++] = v;

      let bW = 0, pW = 0, ties = 0;
      const T = 3000;
      for (let t = 0; t < T; t++) {
        // Sample 6 cards without replacement via partial Fisher-Yates
        for (let i = 0; i < 6; i++) {
          const j = i + ((Math.random() * (total - i)) | 0);
          const tmp = vals[i]; vals[i] = vals[j]; vals[j] = tmp;
        }
        let pT = (vals[0] + vals[2]) % 10;
        let bT = (vals[1] + vals[3]) % 10;
        let idx = 4;
        if (pT < 8 && bT < 8) {
          let p3 = -1;
          if (pT <= 5) { p3 = vals[idx++]; pT = (pT + p3) % 10; }
          let bDraws = false;
          if (p3 === -1) bDraws = (bT <= 5);
          else if (bT <= 2) bDraws = true;
          else if (bT === 3) bDraws = (p3 !== 8);
          else if (bT === 4) bDraws = (p3 >= 2 && p3 <= 7);
          else if (bT === 5) bDraws = (p3 >= 4 && p3 <= 7);
          else if (bT === 6) bDraws = (p3 === 6 || p3 === 7);
          if (bDraws) bT = (bT + vals[idx++]) % 10;
        }
        if (bT > pT) bW++; else if (pT > bT) pW++; else ties++;
      }
      const pB = bW / T, pP = pW / T, pTie = ties / T;
      return {
        Banker: pB * 0.95 - pP,
        Player: pP - pB,
        Tie: pTie * 8 - (1 - pTie)
      };
    }

    function deal() {
      clearHint();
      if (state.bankroll < state.bet) { state.bankroll = 1000; showToast('Bankroll refilled to $1,000!'); }
      Sound.card();
      state.bankroll -= state.bet;
      state.pCards = [drawCard(), drawCard()];
      state.bCards = [drawCard(), drawCard()];
      let pT = handTot(state.pCards), bT = handTot(state.bCards);

      if (pT < 8 && bT < 8) {
        let p3 = -1;
        if (pT <= 5) { const c = drawCard(); state.pCards.push(c); p3 = bacVal(c.r); pT = handTot(state.pCards); }
        let bDraws = false;
        if (p3 === -1) bDraws = (bT <= 5);
        else if (bT <= 2) bDraws = true;
        else if (bT === 3) bDraws = (p3 !== 8);
        else if (bT === 4) bDraws = (p3 >= 2 && p3 <= 7);
        else if (bT === 5) bDraws = (p3 >= 4 && p3 <= 7);
        else if (bT === 6) bDraws = (p3 === 6 || p3 === 7);
        if (bDraws) { state.bCards.push(drawCard()); bT = handTot(state.bCards); }
      }

      const winner = bT > pT ? 'Banker' : pT > bT ? 'Player' : 'Tie';
      if (winner === state.side) {
        const payout = winner === 'Tie' ? state.bet * 9 : winner === 'Banker' ? Math.floor(state.bet * 1.95) : state.bet * 2;
        state.bankroll += payout;
        state.message = `${winner} wins (${bT} vs ${pT})! You won +$${payout - state.bet}.`;
        recordResult('baccarat', 'win');
      } else if (winner === 'Tie' && state.side !== 'Tie') {
        state.bankroll += state.bet;
        state.message = `Tie (${bT}–${pT})! Bet pushed.`;
        recordResult('baccarat', 'tie');
      } else {
        state.message = `${winner} wins (${bT} vs ${pT}). You lost $${state.bet}.`;
        recordResult('baccarat', 'loss');
      }
      state.evs = computeLiveEV();
      pushLog(`Baccarat: ${winner} (${bT}-${pT}) | Live EV B:${(state.evs.Banker*100).toFixed(2)}% P:${(state.evs.Player*100).toFixed(2)}%`);
      updateBrain(); renderActiveGame();
    }

    function updateBrain() {
      const sorted = Object.entries(state.evs).sort((a, b) => b[1] - a[1]);
      const rows = sorted.map(([k, v], i) => `
        <div class="flex justify-between px-2 py-1.5 rounded ${i === 0 ? 'bg-emerald-500/20 text-emerald-200 font-semibold' : 'bg-slate-950/60 text-slate-300'}">
          <span>${i === 0 ? '★ ' : ''}${k}</span>
          <span class="font-mono-code ${v >= 0 ? 'text-emerald-300' : 'text-rose-300'}">${v >= 0 ? '+' : ''}${(v * 100).toFixed(2)}% EV</span>
        </div>
      `).join('');
      setBrainMetrics(`
        <div class="text-[11px] bg-slate-950/70 border border-slate-800 rounded-lg px-2.5 py-1.5 flex justify-between">
          <span class="text-slate-400">8-Deck Shoe Remaining:</span><span class="font-mono-code text-white font-bold">${state.shoe.length} cards</span>
        </div>
        <div class="space-y-1.5">${rows}</div>
      `);
    }

    function getHint() {
      const best = Object.entries(state.evs).sort((a, b) => b[1] - a[1])[0];
      showHint(`<strong>Live Shoe Max-EV Bet: ${best[0]}</strong> (EV: <strong>${(best[1]*100).toFixed(2)}%</strong> based on ${state.shoe.length} remaining cards).`);
    }

    function botPlayTurn() {
      state.side = Object.entries(state.evs).sort((a, b) => b[1] - a[1])[0][0];
      deal();
    }

    function render() {
      const pT = state.pCards.length ? handTot(state.pCards) : '—';
      const bT = state.bCards.length ? handTot(state.bCards) : '—';
      return `
        <div class="flex items-center justify-between text-xs text-emerald-100 border-b border-emerald-500/20 pb-3">
          <div>Bankroll: <span class="text-amber-300 font-extrabold text-sm">$${state.bankroll}</span></div>
          <div class="text-emerald-200 font-medium text-center">${state.message}</div>
          <div>Bet: <span class="text-white font-bold">$${state.bet} (${state.side})</span></div>
        </div>
        <div class="grid grid-cols-2 gap-4 my-6 items-center">
          <div class="flex flex-col items-center gap-2 bg-emerald-950/40 rounded-2xl p-4 border border-emerald-500/20">
            <div class="text-xs font-bold uppercase text-sky-300">Player &bull; ${pT}</div>
            <div class="flex items-center card-overlap min-h-[98px]">${state.pCards.length ? state.pCards.map(c => renderCard(c)).join('') : '<span class="text-xs text-slate-400 italic self-center">—</span>'}</div>
          </div>
          <div class="flex flex-col items-center gap-2 bg-emerald-950/40 rounded-2xl p-4 border border-emerald-500/20">
            <div class="text-xs font-bold uppercase text-rose-300">Banker &bull; ${bT}</div>
            <div class="flex items-center card-overlap min-h-[98px]">${state.bCards.length ? state.bCards.map(c => renderCard(c)).join('') : '<span class="text-xs text-slate-400 italic self-center">—</span>'}</div>
          </div>
        </div>
        <div class="pt-3 border-t border-emerald-500/20 flex flex-wrap justify-center gap-2">
          ${['Banker', 'Player', 'Tie'].map(s => `<button data-action="bac-side" data-val="${s}" class="px-4 py-2 rounded-xl text-xs font-bold border transition ${state.side === s ? 'bg-amber-400 text-slate-950 border-amber-300 shadow' : 'bg-slate-900/80 text-slate-200 border-slate-700 hover:bg-slate-800'}">${s} ${s==='Banker'?'(0.95:1)':s==='Player'?'(1:1)':'(8:1)'}</button>`).join('')}
          <button data-action="bac-deal" class="ml-2 px-6 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm shadow-lg transition">Deal Hand</button>
        </div>
      `;
    }

    function onAction(action, val) {
      if (action === 'bac-side') { state.side = val; Sound.chip(); renderActiveGame(); }
      else if (action === 'bac-deal') deal();
    }

    return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
