// Yukon Solitaire — 7 Tableau Columns, Move Any Face-Up Stack onto Alternating-Color Rank+1, Build 4 Foundations
import { Sound } from '../core/sound.js';
import { makeDeck, renderCard, cardName, SUIT_SYM, isRed } from '../core/cards.js';
import { recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics } from '../core/ui.js';

export const meta = {
  id: 'yukon',
  name: 'Yukon Solitaire',
  icon: '🏔️',
  badge: 'Stack-Move Solver',
  sub: 'All 52 cards dealt to 7 columns • Move any face-up group regardless of sequence',
  algo: 'Foundation-Priority & Hidden-Card Uncover Heuristic Solver',
  rules: 'No stock pile — all 52 cards are dealt into 7 columns! Unlike Klondike, you may pick up ANY face-up card together with every card on top of it (even if unsorted) and drop it onto a column whose bottom card is opposite color and 1 rank higher. Kings fill empty columns.'
};

export const engine = (() => {
  const F_SUITS = ['S', 'H', 'D', 'C'];
  const yRank = r => (r === 14 ? 1 : r);

  let state = {
    cols: [[], [], [], [], [], [], []],
    found: { S: [], H: [], D: [], C: [] },
    sel: null, moves: 0, phase: 'idle', status: 'Click New Deal to play Yukon Solitaire.'
  };

  function newGame() {
    clearHint();
    const deck = makeDeck(1);
    state.cols = Array.from({ length: 7 }, () => []);
    state.found = { S: [], H: [], D: [], C: [] };
    let p = 0;
    for (let c = 0; c < 7; c++) {
      const down = c;
      const up = c === 0 ? 1 : 5;
      for (let k = 0; k < down; k++) state.cols[c].push({ ...deck[p++], up: false });
      for (let k = 0; k < up; k++) state.cols[c].push({ ...deck[p++], up: true });
    }
    state.sel = null; state.moves = 0; state.phase = 'play';
    state.status = 'Click any face-up card to select its stack, then click a destination column or Foundation.';
    Sound.deal(); renderActiveGame();
  }

  function canToFound(card) {
    const f = state.found[card.s];
    return yRank(card.r) === f.length + 1;
  }

  function canToCol(card, colIdx) {
    const dest = state.cols[colIdx];
    if (!dest.length) return yRank(card.r) === 13;
    const top = dest[dest.length - 1];
    return top.up && isRed(top) !== isRed(card) && yRank(top.r) === yRank(card.r) + 1;
  }

  function flipTops() {
    for (const col of state.cols) if (col.length && !col[col.length - 1].up) col[col.length - 1].up = true;
  }

  function checkWin() {
    const total = F_SUITS.reduce((s, k) => s + state.found[k].length, 0);
    if (total === 52) {
      state.phase = 'done';
      state.status = `🏔️ Yukon Solitaire Solved in ${state.moves} moves!`;
      recordResult('yukon', 'win'); Sound.win(); pushLog(`Yukon Solved (${state.moves} moves)!`);
    }
  }

  function findBestMove() {
    // 1. Foundation move
    for (let c = 0; c < 7; c++) {
      const col = state.cols[c];
      if (col.length && canToFound(col[col.length - 1])) return { type: 'found', fromC: c };
    }
    // 2. Uncover hidden card or move King to empty
    for (let c = 0; c < 7; c++) {
      const col = state.cols[c];
      for (let i = 0; i < col.length; i++) {
        if (!col[i].up) continue;
        const uncovers = i > 0 && !col[i - 1].up;
        for (let d = 0; d < 7; d++) {
          if (d === c) continue;
          if (!canToCol(col[i], d)) continue;
          if (uncovers || (i === 0 && state.cols[d].length > 0)) return { type: 'col', fromC: c, fromI: i, toC: d };
        }
      }
    }
    return null;
  }

  function updateBrain() {
    const done = F_SUITS.reduce((s, k) => s + state.found[k].length, 0);
    setBrainMetrics(`
      <div class="grid grid-cols-2 gap-2">
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-emerald-300">${done} / 52</div><div class="text-[10px] text-slate-400">Foundations</div></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-amber-300">${state.moves}</div><div class="text-[10px] text-slate-400">Moves</div></div>
      </div>
    `);
  }

  function getHint() {
    if (state.phase !== 'play') return { html: 'Click <strong>New Deal</strong>.' };
    const m = findBestMove();
    if (!m) return { html: 'No obvious uncover move — try rearranging stacks to free a hidden card.' };
    if (m.type === 'found') {
      const card = state.cols[m.fromC][state.cols[m.fromC].length - 1];
      return { html: `Send <strong>${cardName(card)}</strong> to Foundation!` };
    }
    return { html: `Move <strong>${cardName(state.cols[m.fromC][m.fromI])}</strong> (Col ${m.fromC + 1}) → Col ${m.toC + 1}.` };
  }

  function botPlayTurn() {
    if (state.phase !== 'play') { newGame(); return; }
    const m = findBestMove();
    if (!m) return;
    if (m.type === 'found') {
      const c = state.cols[m.fromC].pop();
      state.found[c.s].push(c); state.moves++; flipTops(); Sound.card(); checkWin(); renderActiveGame();
    } else {
      const moved = state.cols[m.fromC].splice(m.fromI);
      state.cols[m.toC].push(...moved); state.moves++; flipTops(); Sound.card(); renderActiveGame();
    }
  }

  function onAction(act, idx) {
    if (act === 'yk-new') newGame();
    else if (act === 'yk-card' && state.phase === 'play') {
      const c = Math.floor(idx / 100), i = idx % 100;
      const card = state.cols[c]?.[i];
      if (!card || !card.up) return;
      if (!state.sel) {
        if (i === state.cols[c].length - 1 && canToFound(card)) {
          state.cols[c].pop(); state.found[card.s].push(card); state.moves++; flipTops(); Sound.card(); checkWin(); renderActiveGame(); return;
        }
        state.sel = { c, i }; Sound.click(); renderActiveGame(); return;
      }
      if (state.sel.c === c && state.sel.i === i) { state.sel = null; renderActiveGame(); return; }
      const moving = state.cols[state.sel.c][state.sel.i];
      if (canToCol(moving, c)) {
        const grp = state.cols[state.sel.c].splice(state.sel.i);
        state.cols[c].push(...grp); state.moves++; state.sel = null; flipTops(); Sound.card(); renderActiveGame();
      } else {
        state.sel = { c, i }; Sound.click(); renderActiveGame();
      }
    } else if (act === 'yk-empty' && state.phase === 'play' && state.sel) {
      const moving = state.cols[state.sel.c][state.sel.i];
      if (canToCol(moving, idx)) {
        const grp = state.cols[state.sel.c].splice(state.sel.i);
        state.cols[idx].push(...grp); state.moves++; state.sel = null; flipTops(); Sound.card(); renderActiveGame();
      }
    }
  }

  function render() {
    return `
      <div class="flex flex-col gap-3 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex items-center gap-2">
            ${F_SUITS.map(s => `<span class="px-2 py-1 rounded bg-slate-950/70 border border-slate-700 text-xs font-bold">${SUIT_SYM[s]} ${state.found[s].length}</span>`).join('')}
            <button data-action="yk-new" class="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold">New Deal</button>
          </div>
        </div>
        <div class="grid grid-cols-7 gap-1 sm:gap-2 items-start min-h-[320px]">
          ${state.cols.map((col, ci) => `
            <div class="flex flex-col items-center solitaire-col-tight min-h-[120px]">
              ${col.length ? col.map((card, i) => renderCard(card, {
                small: true, faceDown: !card.up, playable: card.up,
                selected: state.sel && state.sel.c === ci && state.sel.i === i,
                action: card.up ? 'yk-card' : '', idx: ci * 100 + i
              })).join('') : `<button data-action="yk-empty" data-idx="${ci}" class="w-11 h-16 rounded-lg border border-dashed border-emerald-500/40 text-[10px] text-emerald-300/60">K</button>`}
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
