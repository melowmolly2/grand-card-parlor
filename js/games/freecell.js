import { Sound } from '../core/sound.js';
import {
  SUITS, SUIT_SYM, makeDeck, cardName, isRed, renderCard
} from '../core/cards.js';
import {
  recordResult, pushLog, showToast,
  clearHint, renderActiveGame, setBrainMetrics
} from '../core/ui.js';

export const meta = {
  id: 'freecell',
  name: 'FreeCell',
  icon: '🧩',
  badge: 'Best-First Solver',
  sub: 'Full-information solitaire · 4 free cells, 4 foundations & 8 cascades',
  algo: 'Priority Best-First Lookahead Auto-Solver (Safe Foundation Promotion + Buried-Card Uncovering)',
  rules: 'All 52 cards are dealt face-up into 8 cascades. Build 4 Foundations up by suit (A → K). Build cascades down in alternating colors. Use the 4 Free Cells as temporary single-card storage. Click a card to select, then click any cascade, free cell, or foundation.'
};

export const engine = (() => {
  const state = {
    cascades: [[], [], [], [], [], [], [], []],
    free: [null, null, null, null],
    foundations: { S: [], H: [], D: [], C: [] },
    selected: null, // { src: 'cas'|'free', idx }
    moves: 0,
    phase: 'idle',
    recentSigs: [],
    status: 'Click New Deal to play FreeCell.'
  };

  function rv(r) { return r === 14 ? 1 : r; } // A=1..K=13
  function canFound(c) { return rv(c.r) === state.foundations[c.s].length + 1; }
  function canCas(c, col) {
    const p = state.cascades[col];
    if (!p.length) return true;
    const top = p[p.length - 1];
    return isRed(c) !== isRed(top) && rv(c.r) === rv(top.r) - 1;
  }

  function newDeal() {
    clearHint();
    const deck = makeDeck(1);
    state.cascades = [[], [], [], [], [], [], [], []];
    deck.forEach((c, i) => state.cascades[i % 8].push(c));
    state.free = [null, null, null, null];
    state.foundations = { S: [], H: [], D: [], C: [] };
    state.selected = null;
    state.moves = 0;
    state.recentSigs = [];
    state.phase = 'playing';
    state.status = 'Move all 52 cards to Foundations (A → K).';
    Sound.card();
    pushLog('FreeCell dealt (52 cards face-up across 8 cascades).');
    renderActiveGame();
  }

  function checkWin() {
    const total = SUITS.reduce((s, su) => s + state.foundations[su].length, 0);
    if (total === 52) {
      state.phase = 'done';
      recordResult('freecell', 'win');
      state.status = `Solved FreeCell in ${state.moves} moves!`;
      pushLog(`FreeCell solved in ${state.moves} moves!`);
      return true;
    }
    return false;
  }

  function execMove(m) {
    state.selected = null;
    clearHint();
    let card;
    if (m.src === 'free') { card = state.free[m.from]; state.free[m.from] = null; }
    else { card = state.cascades[m.from].pop(); }

    if (m.dest === 'found') { state.foundations[card.s].push(card); Sound.chip(); }
    else if (m.dest === 'free') { state.free[m.to] = card; Sound.card(); }
    else { state.cascades[m.to].push(card); Sound.card(); }

    state.moves++;
    state.recentSigs.push(m.sig || '');
    if (state.recentSigs.length > 14) state.recentSigs.shift();
    checkWin();
    renderActiveGame();
  }

  function enumerateMoves() {
    const moves = [];
    const emptyFree = state.free.findIndex(x => x === null);

    // From free cells
    state.free.forEach((c, fi) => {
      if (!c) return;
      if (canFound(c)) moves.push({ src: 'free', from: fi, dest: 'found', score: 110, desc: `Free ${fi + 1} (${cardName(c)}) → Foundation`, sig: `f${fi}-F-${c.id}` });
      for (let col = 0; col < 8; col++) {
        if (canCas(c, col)) {
          const nonEmpty = state.cascades[col].length > 0;
          const sig = `f${fi}-c${col}-${c.id}`;
          moves.push({ src: 'free', from: fi, dest: 'cas', to: col, score: (nonEmpty ? 72 : 30) - (state.recentSigs.includes(sig) ? 90 : 0), desc: `Free ${fi + 1} (${cardName(c)}) → Col ${col + 1}`, sig });
        }
      }
    });

    // From cascades
    for (let col = 0; col < 8; col++) {
      const p = state.cascades[col];
      if (!p.length) continue;
      const c = p[p.length - 1];
      if (canFound(c)) moves.push({ src: 'cas', from: col, dest: 'found', score: 105, desc: `Col ${col + 1} (${cardName(c)}) → Foundation`, sig: `c${col}-F-${c.id}` });

      for (let to = 0; to < 8; to++) {
        if (to === col || !canCas(c, to)) continue;
        // Avoid pointless empty->empty
        if (p.length === 1 && state.cascades[to].length === 0) continue;
        const uncoversFound = p.length >= 2 && canFound(p[p.length - 2]);
        const buildsSeq = state.cascades[to].length > 0;
        const sig = `c${col}-c${to}-${c.id}`;
        const sc = (uncoversFound ? 88 : buildsSeq ? 62 : 28) - (state.recentSigs.includes(sig) ? 90 : 0);
        moves.push({ src: 'cas', from: col, dest: 'cas', to, score: sc, desc: `Col ${col + 1} (${cardName(c)}) → Col ${to + 1}`, sig });
      }
      if (emptyFree !== -1) {
        const uncoversFound = p.length >= 2 && canFound(p[p.length - 2]);
        const sig = `c${col}-f${emptyFree}-${c.id}`;
        moves.push({ src: 'cas', from: col, dest: 'free', to: emptyFree, score: (uncoversFound ? 80 : 18) - (state.recentSigs.includes(sig) ? 90 : 0), desc: `Col ${col + 1} (${cardName(c)}) → Free ${emptyFree + 1}`, sig });
      }
    }
    moves.sort((a, b) => b.score - a.score);
    return moves;
  }

  function autoFoundations() {
    let n = 0;
    while (state.phase === 'playing') {
      let moved = false;
      for (let i = 0; i < 4; i++) {
        if (state.free[i] && canFound(state.free[i])) { execMove({ src: 'free', from: i, dest: 'found' }); moved = true; n++; }
      }
      for (let col = 0; col < 8; col++) {
        const p = state.cascades[col];
        if (p.length && canFound(p[p.length - 1])) { execMove({ src: 'cas', from: col, dest: 'found' }); moved = true; n++; }
      }
      if (!moved) break;
    }
    if (!n) showToast('No cards eligible for Foundation right now.');
  }

  function handleClick(kind, idx) {
    if (state.phase !== 'playing') return;
    if (!state.selected) {
      if (kind === 'free' && state.free[idx]) state.selected = { src: 'free', idx };
      else if (kind === 'cas' && state.cascades[idx].length) state.selected = { src: 'cas', idx };
      Sound.click();
      renderActiveGame();
      return;
    }
    const sel = state.selected;
    const card = sel.src === 'free' ? state.free[sel.idx] : state.cascades[sel.idx][state.cascades[sel.idx].length - 1];
    if (kind === 'found' && card && canFound(card)) {
      execMove({ src: sel.src, from: sel.idx, dest: 'found' });
      return;
    }
    if (kind === 'free' && state.free[idx] === null && card) {
      execMove({ src: sel.src, from: sel.idx, dest: 'free', to: idx });
      return;
    }
    if (kind === 'cas' && !(sel.src === 'cas' && sel.idx === idx) && card && canCas(card, idx)) {
      execMove({ src: sel.src, from: sel.idx, dest: 'cas', to: idx });
      return;
    }
    state.selected = null;
    renderActiveGame();
  }

  function updateBrain() {
    if (state.phase === 'idle') {
      setBrainMetrics('<div class="text-slate-400">Deal FreeCell to inspect Best-First Solver priorities.</div>');
      return;
    }
    const foundTotal = SUITS.reduce((s, su) => s + state.foundations[su].length, 0);
    const openCells = state.free.filter(x => x === null).length;
    const top = enumerateMoves().slice(0, 3);
    setBrainMetrics(`
      <div class="flex justify-between"><span class="text-slate-400">Foundations</span><span class="font-bold text-amber-300">${foundTotal} / 52</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Open Free Cells</span><span class="font-bold text-emerald-300">${openCells} / 4</span></div>
      <div class="mt-2 pt-2 border-t border-slate-800 space-y-1">
        ${top.map((m, i) => `<div class="flex justify-between text-xs ${i === 0 ? 'text-amber-300 font-bold' : 'text-slate-300'}"><span class="truncate pr-2">${m.desc}</span><span>${m.score}</span></div>`).join('')}
      </div>
    `);
  }

  function getHint() {
    if (state.phase !== 'playing') return { html: 'Click <strong>New Deal</strong> to start FreeCell.' };
    const m = enumerateMoves()[0];
    return m ? { html: `Best-First Move: <strong>${m.desc}</strong> (priority ${m.score}).` } : { html: 'No legal moves left.' };
  }

  function botPlayTurn() {
    if (state.phase !== 'playing') { newDeal(); return; }
    const m = enumerateMoves()[0];
    if (m) { pushLog(`FreeCell Bot: ${m.desc}`); execMove(m); }
  }

  function onAction(act, idx) {
    if (act === 'fc-new') newDeal();
    else if (act === 'fc-auto') autoFoundations();
    else if (act === 'fc-free') handleClick('free', idx);
    else if (act === 'fc-found') handleClick('found', idx);
    else if (act === 'fc-cas') handleClick('cas', idx);
  }

  function render() {
    const sel = state.selected;
    return `
      <div class="flex flex-col gap-3 h-full">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex gap-2">
            ${state.phase === 'playing' ? `<button data-action="fc-auto" class="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold">Auto Foundation</button>` : ''}
            <button data-action="fc-new" class="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold">New Deal</button>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-3 bg-slate-950/35 border border-emerald-500/20 rounded-2xl p-2.5">
          <div class="flex gap-1.5">
            ${state.free.map((c, i) => c
              ? renderCard(c, { small: true, playable: true, selected: sel?.src === 'free' && sel.idx === i, action: 'fc-free', idx: i })
              : `<div data-action="fc-free" data-idx="${i}" class="w-[52px] h-[74px] rounded-lg border-2 border-dashed border-slate-600 bg-slate-950/40 flex items-center justify-center text-[10px] text-slate-500 cursor-pointer">FREE</div>`).join('')}
          </div>
          <div class="flex gap-1.5">
            ${SUITS.map((su, i) => {
              const p = state.foundations[su];
              const top = p.length ? p[p.length - 1] : null;
              return top
                ? renderCard(top, { small: true, playable: true, action: 'fc-found', idx: i })
                : `<div data-action="fc-found" data-idx="${i}" class="w-[52px] h-[74px] rounded-lg border-2 border-dashed border-emerald-400/40 bg-slate-950/40 flex items-center justify-center text-lg ${su === 'H' || su === 'D' ? 'text-rose-400/60' : 'text-slate-300/60'} cursor-pointer">${SUIT_SYM[su]}</div>`;
            }).join('')}
          </div>
        </div>

        <div class="grid grid-cols-4 sm:grid-cols-8 gap-1.5 flex-1 items-start">
          ${state.cascades.map((pile, col) => `
            <div class="solitaire-col-tight flex flex-col items-center min-h-[110px]">
              ${pile.length === 0
                ? `<div data-action="fc-cas" data-idx="${col}" class="w-[52px] h-[74px] rounded-lg border-2 border-dashed border-emerald-500/25 bg-slate-950/30 cursor-pointer"></div>`
                : pile.map((c, row) => {
                    const isTop = row === pile.length - 1;
                    return renderCard(c, {
                      small: true,
                      playable: isTop,
                      selected: isTop && sel?.src === 'cas' && sel.idx === col,
                      action: isTop ? 'fc-cas' : '',
                      idx: col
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
