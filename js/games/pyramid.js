// Pyramid Solitaire — 7-Row 28-Card Pyramid + Stock/Waste, Pair Cards Summing to 13 (or Single Kings)
import { Sound } from '../core/sound.js';
import { makeDeck, renderCard, cardName } from '../core/cards.js';
import { recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics } from '../core/ui.js';

export const meta = {
  id: 'pyramid',
  name: 'Pyramid Solitaire',
  icon: '🔺',
  badge: 'Sum-13 Solver',
  sub: 'Clear the 7-row pyramid by pairing exposed cards that sum to 13 (Kings clear solo)',
  algo: 'Pyramid Pair-Removal & Uncover-Priority Solver',
  rules: 'Select any two uncovered cards (from the Pyramid or Waste) whose values sum to 13 (A=1, J=11, Q=12). Kings (13) are removed with a single click! Clear all 28 pyramid cards to win.'
};

export const engine = (() => {
  const pVal = r => (r === 14 ? 1 : r);
  let state = { pyr: [], stock: [], waste: [], sel: null, score: 0, phase: 'idle', status: 'Click New Deal to play Pyramid Solitaire.' };

  function rowOf(i) { let r = 0, t = 0; while (t + r + 1 <= i) { t += r + 1; r++; } return { r, c: i - t }; }
  function idxAt(r, c) { return (r * (r + 1)) / 2 + c; }
  function isFree(i) {
    if (!state.pyr[i]) return false;
    const { r, c } = rowOf(i);
    if (r === 6) return true;
    return !state.pyr[idxAt(r + 1, c)] && !state.pyr[idxAt(r + 1, c + 1)];
  }

  function newGame() {
    clearHint();
    const deck = makeDeck(1);
    state.pyr = deck.slice(0, 28);
    state.stock = deck.slice(28);
    state.waste = []; state.sel = null; state.score = 0; state.phase = 'play';
    state.status = 'Pair any two exposed cards summing to 13, or click a King (13) directly!';
    Sound.deal(); renderActiveGame();
  }

  function cardAt(loc) { return loc === 'waste' ? state.waste[state.waste.length - 1] : state.pyr[loc]; }
  function removeLoc(loc) { if (loc === 'waste') state.waste.pop(); else state.pyr[loc] = null; }

  function findMove() {
    const free = [];
    for (let i = 0; i < 28; i++) if (isFree(i)) free.push(i);
    if (state.waste.length) free.push('waste');
    for (const a of free) if (pVal(cardAt(a).r) === 13) return [a];
    for (let i = 0; i < free.length; i++)
      for (let j = i + 1; j < free.length; j++)
        if (pVal(cardAt(free[i]).r) + pVal(cardAt(free[j]).r) === 13) return [free[i], free[j]];
    return null;
  }

  function clickLoc(loc) {
    if (state.phase !== 'play') return;
    const c = cardAt(loc);
    if (!c) return;
    if (pVal(c.r) === 13) {
      removeLoc(loc); state.sel = null; state.score += 20; Sound.card(); checkEnd(); renderActiveGame(); return;
    }
    if (state.sel === null) { state.sel = loc; Sound.click(); renderActiveGame(); return; }
    if (state.sel === loc) { state.sel = null; Sound.click(); renderActiveGame(); return; }
    const prev = cardAt(state.sel);
    if (prev && pVal(prev.r) + pVal(c.r) === 13) {
      removeLoc(state.sel); removeLoc(loc); state.sel = null; state.score += 25; Sound.win(); checkEnd();
    } else {
      state.sel = loc; Sound.click();
    }
    renderActiveGame();
  }

  function checkEnd() {
    if (state.pyr.every(c => !c)) {
      state.phase = 'done'; state.status = `🔺 Pyramid Cleared! Final Score: ${state.score}!`;
      recordResult('pyramid', 'win'); pushLog(`Pyramid Solitaire Won (${state.score} pts)!`);
    } else if (!findMove() && !state.stock.length) {
      state.phase = 'done'; state.status = `No pairs left. Score: ${state.score}.`;
      recordResult('pyramid', 'loss'); Sound.lose();
    }
  }

  function drawStock() {
    if (state.phase !== 'play' || !state.stock.length) return;
    state.waste.push(state.stock.pop()); state.sel = null; Sound.click(); checkEnd(); renderActiveGame();
  }

  function updateBrain() {
    const rem = state.pyr.filter(Boolean).length;
    setBrainMetrics(`
      <div class="grid grid-cols-2 gap-2">
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-emerald-300">${state.score}</div><div class="text-[10px] text-slate-400">Score</div></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-amber-300">${rem} / 28</div><div class="text-[10px] text-slate-400">Pyramid Cards</div></div>
      </div>
    `);
  }

  function getHint() {
    if (state.phase !== 'play') return { html: 'Click <strong>New Deal</strong>.' };
    const m = findMove();
    if (!m) return { html: state.stock.length ? 'No sum-13 pair available — draw from <strong>Stock</strong>.' : 'No moves left.' };
    return { html: m.length === 1 ? `Remove King: <strong>${cardName(cardAt(m[0]))}</strong>.` : `Pair <strong>${cardName(cardAt(m[0]))} + ${cardName(cardAt(m[1]))}</strong> = 13!` };
  }

  function botPlayTurn() {
    if (state.phase !== 'play') { newGame(); return; }
    const m = findMove();
    if (!m) { drawStock(); return; }
    if (m.length === 1) clickLoc(m[0]);
    else { state.sel = m[0]; clickLoc(m[1]); }
  }

  function onAction(act, idx) {
    if (act === 'py-new') newGame();
    else if (act === 'py-card' && isFree(idx)) clickLoc(idx);
    else if (act === 'py-waste' && state.waste.length) clickLoc('waste');
    else if (act === 'py-stock') drawStock();
  }

  function render() {
    const rows = [];
    for (let r = 0; r < 7; r++) {
      const cells = [];
      for (let c = 0; c <= r; c++) {
        const i = idxAt(r, c);
        const card = state.pyr[i];
        cells.push(card ? renderCard(card, { small: true, playable: isFree(i), selected: state.sel === i, dim: !isFree(i), action: isFree(i) ? 'py-card' : '', idx: i }) : '<div class="w-11 h-16 opacity-0"></div>');
      }
      rows.push(`<div class="flex justify-center gap-1 -mt-7 first:mt-0">${cells.join('')}</div>`);
    }
    const topW = state.waste[state.waste.length - 1];
    return `
      <div class="flex flex-col gap-3 h-full justify-between">
        <div class="flex items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <button data-action="py-new" class="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold">New Deal</button>
        </div>
        <div class="flex flex-col items-center py-2">${state.pyr.length ? rows.join('') : '<span class="text-xs text-slate-400 italic py-10">Click New Deal to build the Pyramid</span>'}</div>
        <div class="flex items-center justify-center gap-6">
          <div class="flex flex-col items-center gap-1"><span class="text-[10px] text-slate-300">Stock (${state.stock.length})</span>${state.stock.length ? renderCard(state.stock[0], { faceDown: true, playable: state.phase === 'play', action: 'py-stock' }) : '<div class="w-14 h-20 rounded-lg border border-dashed border-slate-700 flex items-center justify-center text-[10px] text-slate-500">Empty</div>'}</div>
          <div class="flex flex-col items-center gap-1"><span class="text-[10px] text-amber-300">Waste (${state.waste.length})</span>${topW ? renderCard(topW, { playable: state.phase === 'play', selected: state.sel === 'waste', action: 'py-waste' }) : '<div class="w-14 h-20 rounded-lg border border-dashed border-slate-700"></div>'}</div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
