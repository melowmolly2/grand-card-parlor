import { Sound } from '../core/sound.js';
import {
  SUIT_SYM, shuffle, cardName, renderCard
} from '../core/cards.js';
import {
  recordResult, pushLog, showToast,
  clearHint, renderActiveGame, setBrainMetrics
} from '../core/ui.js';

export const meta = {
  id: 'spider',
  name: 'Spider Solitaire',
  icon: '🕷️',
  badge: 'Sequence Lookahead Bot',
  sub: '104-card 10-column solitaire · 1-Suit & 2-Suit modes + auto-clearing K→A runs',
  algo: 'Lookahead Sequence-Building & Hidden-Card Reveal Solver',
  rules: 'Build descending sequences (K → A) across 10 columns. You may place any card onto a card 1 rank higher, and move same-suit descending runs together. Complete a same-suit K→A run to clear it automatically (8 runs wins!). Click Stock to deal 10 new cards.'
};

export const engine = (() => {
  const state = {
    suitMode: 1, // 1 or 2 suits
    cols: Array.from({ length: 10 }, () => []), // { c, up }
    stock: [],
    completed: 0,
    selected: null, // { col, idx }
    moves: 0,
    phase: 'idle',
    status: 'Click New Deal to play Spider Solitaire.'
  };

  function rv(r) { return r === 14 ? 1 : r; } // A=1..K=13

  function makeSpiderDeck(suitMode) {
    const suits = suitMode === 1 ? ['S','S','S','S','S','S','S','S'] : ['S','S','S','S','H','H','H','H'];
    const d = [];
    let uid = 0;
    for (const s of suits) {
      for (let r = 2; r <= 14; r++) d.push({ r, s, id: `${r}${s}_${uid++}` });
    }
    return shuffle(d);
  }

  function isMovableRun(col, idx) {
    const p = state.cols[col];
    if (!p[idx] || !p[idx].up) return false;
    for (let i = idx; i < p.length - 1; i++) {
      if (p[i].c.s !== p[i + 1].c.s || rv(p[i].c.r) !== rv(p[i + 1].c.r) + 1) return false;
    }
    return true;
  }

  function canDrop(card, toCol) {
    const p = state.cols[toCol];
    if (!p.length) return true;
    return rv(p[p.length - 1].c.r) === rv(card.r) + 1;
  }

  function checkCompletedRuns() {
    for (let col = 0; col < 10; col++) {
      const p = state.cols[col];
      if (p.length < 13) continue;
      const start = p.length - 13;
      const suit = p[start].c.s;
      let ok = true;
      for (let k = 0; k < 13; k++) {
        const it = p[start + k];
        if (!it.up || it.c.s !== suit || rv(it.c.r) !== 13 - k) { ok = false; break; }
      }
      if (ok) {
        p.splice(start, 13);
        if (p.length && !p[p.length - 1].up) p[p.length - 1].up = true;
        state.completed++;
        Sound.win();
        pushLog(`Completed K→A ${SUIT_SYM[suit]} run! (${state.completed}/8)`);
        if (state.completed === 8) {
          state.phase = 'done';
          recordResult('spider', 'win');
          state.status = `Victory! Cleared all 8 Spider runs in ${state.moves} moves!`;
        }
      }
    }
  }

  function newDeal() {
    clearHint();
    const deck = makeSpiderDeck(state.suitMode);
    state.cols = Array.from({ length: 10 }, () => []);
    for (let i = 0; i < 54; i++) {
      const col = i % 10;
      const isLast = (col < 4 && state.cols[col].length === 5) || (col >= 4 && state.cols[col].length === 4);
      state.cols[col].push({ c: deck.pop(), up: isLast });
    }
    state.stock = deck; // 50 cards (5 deals of 10)
    state.completed = 0;
    state.selected = null;
    state.moves = 0;
    state.phase = 'playing';
    state.status = `Spider (${state.suitMode}-Suit): Build 8 K→A same-suit runs.`;
    Sound.card();
    pushLog(`Spider Solitaire (${state.suitMode}-Suit) dealt.`);
    renderActiveGame();
  }

  function dealStockRow() {
    if (state.phase !== 'playing' || state.stock.length < 10) return;
    if (state.cols.some(c => c.length === 0)) { showToast('Fill all empty columns before dealing from Stock.'); return; }
    for (let col = 0; col < 10; col++) state.cols[col].push({ c: state.stock.pop(), up: true });
    state.selected = null;
    state.moves++;
    clearHint();
    Sound.card();
    checkCompletedRuns();
    renderActiveGame();
  }

  function execMove(fromCol, fromIdx, toCol) {
    const moving = state.cols[fromCol].splice(fromIdx);
    for (const it of moving) state.cols[toCol].push(it);
    const src = state.cols[fromCol];
    if (src.length && !src[src.length - 1].up) src[src.length - 1].up = true;
    state.selected = null;
    state.moves++;
    clearHint();
    Sound.card();
    checkCompletedRuns();
    renderActiveGame();
  }

  function enumerateMoves() {
    const moves = [];
    for (let col = 0; col < 10; col++) {
      const p = state.cols[col];
      if (!p.length) continue;
      // Find topmost start of movable tail run
      let idx = p.length - 1;
      while (idx > 0 && p[idx - 1].up && p[idx - 1].c.s === p[idx].c.s && rv(p[idx - 1].c.r) === rv(p[idx].c.r) + 1) idx--;
      const lead = p[idx].c;
      const revealsHidden = idx > 0 && !p[idx - 1].up;
      const clearsCol = idx === 0;

      for (let to = 0; to < 10; to++) {
        if (to === col || !canDrop(lead, to)) continue;
        const dst = state.cols[to];
        if (clearsCol && dst.length === 0) continue; // pointless move to empty
        const sameSuit = dst.length > 0 && dst[dst.length - 1].c.s === lead.s;
        const score = (sameSuit ? 70 : 30) + (revealsHidden ? 35 : 0) + (clearsCol ? 20 : 0) + (dst.length === 0 ? -10 : 0);
        moves.push({ type: 'move', fromCol: col, fromIdx: idx, toCol: to, score, desc: `Col ${col + 1} (${cardName(lead)}) → Col ${to + 1}` });
      }
    }
    if (state.stock.length >= 10 && !state.cols.some(c => c.length === 0)) {
      moves.push({ type: 'deal', score: 15, desc: 'Deal 10 cards from Stock' });
    }
    moves.sort((a, b) => b.score - a.score);
    return moves;
  }

  function handleClick(col, idx) {
    if (state.phase !== 'playing') return;
    if (!state.selected) {
      if (state.cols[col].length && isMovableRun(col, idx)) {
        state.selected = { col, idx };
        Sound.click();
        renderActiveGame();
      }
      return;
    }
    const sel = state.selected;
    if (sel.col !== col && canDrop(state.cols[sel.col][sel.idx].c, col)) {
      execMove(sel.col, sel.idx, col);
      return;
    }
    state.selected = null;
    renderActiveGame();
  }

  function updateBrain() {
    if (state.phase === 'idle') {
      setBrainMetrics('<div class="text-slate-400">Deal Spider Solitaire to inspect Sequence Lookahead priorities.</div>');
      return;
    }
    const top = enumerateMoves().slice(0, 3);
    setBrainMetrics(`
      <div class="flex justify-between"><span class="text-slate-400">Completed Runs</span><span class="font-bold text-amber-300">${state.completed} / 8</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Stock Deals Left</span><span class="font-bold text-emerald-300">${Math.floor(state.stock.length / 10)}</span></div>
      <div class="mt-2 pt-2 border-t border-slate-800 space-y-1">
        ${top.map((m, i) => `<div class="flex justify-between text-xs ${i === 0 ? 'text-amber-300 font-bold' : 'text-slate-300'}"><span>${m.desc}</span><span>${m.score}</span></div>`).join('')}
      </div>
    `);
  }

  function getHint() {
    if (state.phase !== 'playing') return { html: 'Click <strong>New Deal</strong> to start Spider.' };
    const m = enumerateMoves()[0];
    return m ? { html: `Optimal Sequence Move: <strong>${m.desc}</strong> (priority ${m.score}).` } : { html: 'No legal moves available.' };
  }

  function botPlayTurn() {
    if (state.phase !== 'playing') { newDeal(); return; }
    const m = enumerateMoves()[0];
    if (!m) return;
    pushLog(`Spider Bot: ${m.desc}`);
    if (m.type === 'deal') dealStockRow();
    else execMove(m.fromCol, m.fromIdx, m.toCol);
  }

  function onAction(act, idx) {
    if (act === 'sp-new') newDeal();
    else if (act === 'sp-mode') { state.suitMode = state.suitMode === 1 ? 2 : 1; newDeal(); }
    else if (act === 'sp-deal') dealStockRow();
    else if (act.startsWith('sp-col-')) handleClick(Number(act.split('-')[2]), idx);
  }

  function render() {
    const sel = state.selected;
    return `
      <div class="flex flex-col gap-3 h-full">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex gap-2">
            <button data-action="sp-mode" class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold">${state.suitMode}-Suit Mode</button>
            ${state.phase === 'playing' && state.stock.length >= 10 ? `<button data-action="sp-deal" class="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold">Deal 10 (${Math.floor(state.stock.length / 10)})</button>` : ''}
            <button data-action="sp-new" class="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold">New Deal</button>
          </div>
        </div>

        <div class="grid grid-cols-5 sm:grid-cols-10 gap-1 flex-1 items-start pt-1">
          ${state.cols.map((pile, col) => `
            <div class="solitaire-col-tight flex flex-col items-center min-h-[110px]">
              ${pile.length === 0
                ? `<div data-action="sp-col-${col}" data-idx="0" class="w-[46px] h-[68px] rounded-lg border-2 border-dashed border-emerald-500/25 bg-slate-950/30 cursor-pointer"></div>`
                : pile.map((it, row) => {
                    const isSel = sel && sel.col === col && row >= sel.idx;
                    return renderCard(it.c, {
                      faceDown: !it.up,
                      small: true,
                      playable: it.up,
                      selected: isSel,
                      action: it.up ? `sp-col-${col}` : '',
                      idx: row
                    });
                  }).join('')}
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
