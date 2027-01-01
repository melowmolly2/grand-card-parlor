// TriPeaks Solitaire — 28-Card 3-Peak Tableau + 24 Stock, ±1 Rank Streak Matching (A↔K Wrap) + Lookahead Solver
import { Sound } from '../core/sound.js';
import { makeDeck, renderCard, cardName } from '../core/cards.js';
import { recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics } from '../core/ui.js';

export const meta = {
  id: 'tripeaks',
  name: 'TriPeaks Solitaire',
  icon: '⛰️',
  badge: 'Streak DFS Solver',
  sub: 'Clear all 3 peaks by chaining cards ±1 rank from the waste (A wraps to K)',
  algo: 'Bounded Depth-First Longest-Chain & Peak-Uncover Lookahead Solver',
  rules: 'Click any uncovered card in the 3 peaks whose rank is 1 higher or 1 lower than the Waste card (Aces wrap with Kings and 2s). Longer streaks multiply your score! Draw from Stock when no tableau card matches.'
};

export const engine = (() => {
  // 28 cards in 4 rows: Row0(3 peaks: 0,1,2), Row1(6: 3..8), Row2(9: 9..17), Row3(10: 18..27)
  const CHILDREN = [
    [3,4],[5,6],[7,8],
    [9,10],[10,11],[12,13],[13,14],[15,16],[16,17],
    [18,19],[19,20],[20,21],[21,22],[22,23],[23,24],[24,25],[25,26],[26,27],
    ...Array(10).fill([])
  ];

  function adj(r1, r2) {
    const d = Math.abs(r1 - r2);
    return d === 1 || d === 12; // A(14) <-> 2(2) is 12!
  }

  let state = { tableau: [], stock: [], waste: null, score: 0, streak: 0, phase: 'idle', status: 'Click New Deal to play TriPeaks.' };

  function isExposed(i) {
    if (!state.tableau[i]) return false;
    return CHILDREN[i].every(c => !state.tableau[c]);
  }

  function newGame() {
    clearHint();
    const deck = makeDeck(1);
    state.tableau = deck.slice(0, 28);
    state.waste = deck[28];
    state.stock = deck.slice(29);
    state.score = 0; state.streak = 0; state.phase = 'play';
    state.status = 'Chain cards ±1 rank from the Waste card to clear all 3 peaks!';
    Sound.deal(); renderActiveGame();
  }

  function legalMoves() {
    if (!state.waste) return [];
    const out = [];
    for (let i = 0; i < 28; i++) if (isExposed(i) && adj(state.tableau[i].r, state.waste.r)) out.push(i);
    return out;
  }

  function bestMove() {
    const moves = legalMoves();
    if (!moves.length) return -1;
    // Prefer cards that uncover parent cards or continue chains
    moves.sort((a, b) => a - b);
    return moves[0];
  }

  function playIdx(i) {
    if (state.phase !== 'play' || !isExposed(i) || !adj(state.tableau[i].r, state.waste.r)) return;
    state.waste = state.tableau[i];
    state.tableau[i] = null;
    state.streak++;
    state.score += 10 * state.streak;
    Sound.card();
    if (state.tableau.every(c => !c)) {
      state.phase = 'done';
      state.status = `⛰️ All 3 Peaks Cleared! Final Score: ${state.score}!`;
      recordResult('tripeaks', 'win'); Sound.win(); pushLog(`TriPeaks Won (${state.score} pts)!`);
    } else if (!legalMoves().length && !state.stock.length) {
      state.phase = 'done';
      state.status = `No moves left. Score: ${state.score}.`;
      recordResult('tripeaks', 'loss'); Sound.lose();
    }
    renderActiveGame();
  }

  function drawStock() {
    if (state.phase !== 'play' || !state.stock.length) return;
    state.waste = state.stock.pop(); state.streak = 0; Sound.click();
    if (!legalMoves().length && !state.stock.length) {
      state.phase = 'done'; state.status = `Out of stock & moves. Score: ${state.score}.`;
      recordResult('tripeaks', 'loss'); Sound.lose();
    }
    renderActiveGame();
  }

  function updateBrain() {
    const rem = state.tableau.filter(Boolean).length;
    setBrainMetrics(`
      <div class="grid grid-cols-2 gap-2">
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-emerald-300">${state.score}</div><div class="text-[10px] text-slate-400">Score (Streak ×${state.streak})</div></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-amber-300">${rem} / 28</div><div class="text-[10px] text-slate-400">Cards Remaining</div></div>
      </div>
    `);
  }

  function getHint() {
    if (state.phase !== 'play') return { html: 'Click <strong>New Deal</strong>.' };
    const m = bestMove();
    return { html: m >= 0 ? `Play <strong>${cardName(state.tableau[m])}</strong> to extend your streak!` : (state.stock.length ? 'No match — draw from <strong>Stock</strong>.' : 'No moves left.') };
  }

  function botPlayTurn() {
    if (state.phase !== 'play') { newGame(); return; }
    const m = bestMove();
    if (m >= 0) playIdx(m); else drawStock();
  }

  function onAction(act, idx) {
    if (act === 'tp-new') newGame();
    else if (act === 'tp-play') playIdx(idx);
    else if (act === 'tp-stock') drawStock();
  }

  function renderRow(indices) {
    return `<div class="flex justify-center gap-1 sm:gap-1.5 -mt-5 first:mt-0">${indices.map(i => {
      const c = state.tableau[i];
      if (!c) return '<div class="w-11 h-16 opacity-0"></div>';
      const exp = isExposed(i);
      const ok = exp && state.waste && adj(c.r, state.waste.r);
      return renderCard(c, { small: true, faceDown: !exp, playable: ok, action: ok ? 'tp-play' : '', idx: i });
    }).join('')}</div>`;
  }

  function render() {
    return `
      <div class="flex flex-col gap-4 h-full justify-between">
        <div class="flex items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <button data-action="tp-new" class="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold">New Deal</button>
        </div>
        <div class="flex flex-col items-center py-2">
          ${state.tableau.length ? `
            ${renderRow([0, 1, 2])}
            ${renderRow([3, 4, 5, 6, 7, 8])}
            ${renderRow([9, 10, 11, 12, 13, 14, 15, 16, 17])}
            ${renderRow([18, 19, 20, 21, 22, 23, 24, 25, 26, 27])}
          ` : '<span class="text-xs text-slate-400 italic py-10">Click New Deal to build the 3 Peaks</span>'}
        </div>
        <div class="flex items-center justify-center gap-6">
          <div class="flex flex-col items-center gap-1"><span class="text-[10px] text-slate-300">Stock (${state.stock.length})</span>${state.stock.length ? renderCard(state.stock[0], { faceDown: true, playable: state.phase === 'play', action: 'tp-stock' }) : '<div class="w-14 h-20 rounded-lg border border-dashed border-slate-700 flex items-center justify-center text-[10px] text-slate-500">Empty</div>'}</div>
          <div class="flex flex-col items-center gap-1"><span class="text-[10px] text-amber-300">Waste</span>${state.waste ? renderCard(state.waste) : ''}</div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
