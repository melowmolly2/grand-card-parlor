import { Sound } from '../core/sound.js';
import {
  SUITS, SUIT_SYM, RANK_LABEL,
  makeDeck, cardName, isRed, renderCard
} from '../core/cards.js';
import {
  recordResult, pushLog, showToast,
  showHint, clearHint, renderActiveGame, setBrainMetrics
} from '../core/ui.js';

export const meta = {
  id: 'klondike',
  name: 'Klondike Solitaire',
  icon: '🏔️',
  badge: 'Lookahead Auto-Solver',
  sub: 'Classic Draw-1 Solitaire · 7 tableau columns & 4 foundations',
  algo: 'Priority Lookahead Solver (Safe Foundation Promotion, Hidden-Card Reveal Maximization & Cycle Detection)',
  rules: 'Build 4 Foundations up by suit from Ace to King. Build Tableau columns down in alternating colors (red on black). Empty columns accept Kings only. Click Stock to draw 1 card to Waste. Click a card to select, then click destination column or foundation.'
};

export const engine = (() => {
  const state = {
    tableau: [[], [], [], [], [], [], []], // { c, up }
    foundations: { S: [], H: [], D: [], C: [] },
    stock: [],
    waste: [],
    selected: null, // { src: 'waste'|'tab', col, idx }
    moves: 0,
    phase: 'idle', // idle | playing | done
    status: 'Click New Deal to start Klondike Solitaire (Draw 1).',
    recentMoves: []
  };

  function rankVal(r) { return r === 14 ? 1 : r; } // Ace = 1, 2..13(K)

  function canMoveToFoundation(card) {
    const pile = state.foundations[card.s];
    return rankVal(card.r) === pile.length + 1;
  }

  function canMoveToTableau(card, col) {
    const pile = state.tableau[col];
    if (!pile.length) return rankVal(card.r) === 13; // King only
    const top = pile[pile.length - 1];
    return top.up && isRed(card) !== isRed(top.c) && rankVal(card.r) === rankVal(top.c.r) - 1;
  }

  function newDeal() {
    clearHint();
    const deck = makeDeck(1);
    state.tableau = [[], [], [], [], [], [], []];
    for (let col = 0; col < 7; col++) {
      for (let row = 0; row <= col; row++) {
        state.tableau[col].push({ c: deck.pop(), up: row === col });
      }
    }
    state.foundations = { S: [], H: [], D: [], C: [] };
    state.stock = deck;
    state.waste = [];
    state.selected = null;
    state.moves = 0;
    state.recentMoves = [];
    state.phase = 'playing';
    state.status = 'Build all 4 Foundations (A → K) by suit.';
    Sound.card();
    pushLog('Klondike Solitaire dealt (Draw 1).');
    renderActiveGame();
  }

  function checkWin() {
    const total = SUITS.reduce((s, su) => s + state.foundations[su].length, 0);
    if (total === 52) {
      state.phase = 'done';
      recordResult('klondike', 'win');
      state.status = `Victory! Completed all 4 foundations in ${state.moves} moves!`;
      pushLog(`Klondike solved in ${state.moves} moves!`);
      return true;
    }
    return false;
  }

  function flipExposed() {
    for (let col = 0; col < 7; col++) {
      const pile = state.tableau[col];
      if (pile.length && !pile[pile.length - 1].up) pile[pile.length - 1].up = true;
    }
  }

  function drawStock() {
    if (state.phase !== 'playing') return;
    state.selected = null;
    if (state.stock.length > 0) {
      state.waste.push(state.stock.pop());
      state.moves++;
      Sound.card();
    } else if (state.waste.length > 0) {
      state.stock = state.waste.reverse();
      state.waste = [];
      state.moves++;
      Sound.click();
    }
    clearHint();
    renderActiveGame();
  }

  function executeMove(move) {
    state.selected = null;
    clearHint();
    if (move.type === 'draw') { drawStock(); return; }
    let movingCards = [];
    if (move.src === 'waste') {
      movingCards = [state.waste.pop()];
    } else if (move.src === 'tab') {
      movingCards = state.tableau[move.col].splice(move.idx).map(x => x.c);
    }

    if (move.dest === 'found') {
      state.foundations[movingCards[0].s].push(movingCards[0]);
      Sound.chip();
    } else if (move.dest === 'tab') {
      for (const c of movingCards) state.tableau[move.toCol].push({ c, up: true });
      Sound.card();
    }
    flipExposed();
    state.moves++;
    state.recentMoves.push(move.sig || '');
    if (state.recentMoves.length > 16) state.recentMoves.shift();
    checkWin();
    renderActiveGame();
  }

  function enumerateSolverMoves() {
    const moves = [];
    const minOppFound = (c) => {
      const opp = isRed(c) ? ['S', 'C'] : ['H', 'D'];
      return Math.min(state.foundations[opp[0]].length, state.foundations[opp[1]].length);
    };

    // 1. Waste -> Foundation
    if (state.waste.length) {
      const c = state.waste[state.waste.length - 1];
      if (canMoveToFoundation(c)) {
        const safe = rankVal(c.r) <= 2 || rankVal(c.r) <= minOppFound(c) + 1;
        moves.push({ type: 'move', src: 'waste', dest: 'found', score: safe ? 100 : 75, desc: `Move ${cardName(c)} (Waste) → Foundation`, sig: `w-f-${c.id}` });
      }
      // Waste -> Tableau
      for (let to = 0; to < 7; to++) {
        if (canMoveToTableau(c, to)) {
          moves.push({ type: 'move', src: 'waste', dest: 'tab', toCol: to, score: 52, desc: `Move ${cardName(c)} (Waste) → Col ${to + 1}`, sig: `w-t${to}-${c.id}` });
        }
      }
    }

    // 2. Tableau -> Foundation & Tableau -> Tableau
    for (let col = 0; col < 7; col++) {
      const pile = state.tableau[col];
      if (!pile.length) continue;
      const top = pile[pile.length - 1].c;
      if (canMoveToFoundation(top)) {
        const reveals = pile.length >= 2 && !pile[pile.length - 2].up;
        const safe = rankVal(top.r) <= 2 || rankVal(top.r) <= minOppFound(top) + 1;
        moves.push({ type: 'move', src: 'tab', col, idx: pile.length - 1, dest: 'found', score: (safe ? 98 : 72) + (reveals ? 12 : 0), desc: `Move ${cardName(top)} (Col ${col + 1}) → Foundation`, sig: `t${col}-f-${top.id}` });
      }

      // First face-up index in this column (moving full face-up stack avoids pointless partial splits)
      const firstUp = pile.findIndex(x => x.up);
      if (firstUp === -1) continue;
      const leadCard = pile[firstUp].c;
      const revealsHidden = firstUp > 0;
      const hiddenCount = firstUp;

      for (let to = 0; to < 7; to++) {
        if (to === col) continue;
        if (!canMoveToTableau(leadCard, to)) continue;
        // Skip moving a King from bottom of an empty-below column to another empty column
        if (rankVal(leadCard.r) === 13 && firstUp === 0 && state.tableau[to].length === 0) continue;
        // Only move if it reveals a hidden card OR clears a column for a King
        if (!revealsHidden && state.tableau[to].length > 0 && rankVal(leadCard.r) !== 13) continue;

        const sig = `t${col}-t${to}-${leadCard.id}`;
        const repeatPen = state.recentMoves.includes(sig) ? -80 : 0;
        const score = (revealsHidden ? 82 + hiddenCount * 4 : 35) + repeatPen;
        moves.push({ type: 'move', src: 'tab', col, idx: firstUp, dest: 'tab', toCol: to, score, desc: `Move ${cardName(leadCard)} (Col ${col + 1}) → Col ${to + 1}`, sig });
      }
    }

    // 3. Draw Stock / Recycle
    if (state.stock.length > 0 || state.waste.length > 0) {
      moves.push({ type: 'draw', score: 20, desc: state.stock.length ? 'Draw from Stock' : 'Recycle Waste into Stock', sig: 'draw' });
    }

    moves.sort((a, b) => b.score - a.score);
    return moves;
  }

  function autoMoveSafeFoundations() {
    let moved = 0;
    while (true) {
      let did = false;
      if (state.waste.length && canMoveToFoundation(state.waste[state.waste.length - 1])) {
        executeMove({ type: 'move', src: 'waste', dest: 'found' });
        moved++; did = true;
      }
      for (let col = 0; col < 7; col++) {
        const pile = state.tableau[col];
        if (pile.length && pile[pile.length - 1].up && canMoveToFoundation(pile[pile.length - 1].c)) {
          executeMove({ type: 'move', src: 'tab', col, idx: pile.length - 1, dest: 'found' });
          moved++; did = true;
        }
      }
      if (!did || state.phase === 'done') break;
    }
    if (!moved) showToast('No cards currently eligible for Foundation.');
  }

  function updateBrain() {
    if (state.phase === 'idle') {
      setBrainMetrics('<div class="text-slate-400">Deal Klondike to inspect Lookahead Solver Priorities.</div>');
      return;
    }
    const foundTotal = SUITS.reduce((s, su) => s + state.foundations[su].length, 0);
    const hidden = state.tableau.reduce((s, col) => s + col.filter(x => !x.up).length, 0);
    const moves = enumerateSolverMoves().slice(0, 3);
    setBrainMetrics(`
      <div class="flex justify-between"><span class="text-slate-400">Foundations</span><span class="font-bold text-amber-300">${foundTotal} / 52</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Hidden Cards Left</span><span class="font-bold text-emerald-300">${hidden}</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Moves</span><span class="font-bold">${state.moves}</span></div>
      <div class="mt-2 pt-2 border-t border-slate-800 space-y-1">
        <div class="text-[11px] text-slate-400 font-semibold">Top Solver Moves</div>
        ${moves.map((m, i) => `<div class="flex justify-between text-xs ${i === 0 ? 'text-amber-300 font-bold' : 'text-slate-300'}"><span class="truncate pr-2">${m.desc}</span><span>${m.score}</span></div>`).join('')}
      </div>
    `);
  }

  function getHint() {
    if (state.phase !== 'playing') return { html: 'Click <strong>New Deal</strong> to start Klondike.' };
    const moves = enumerateSolverMoves();
    if (!moves.length) return { html: 'No legal moves remaining. Try a New Deal.' };
    return { html: `Optimal Lookahead Move: <strong>${moves[0].desc}</strong> (priority ${moves[0].score}).` };
  }

  function botPlayTurn() {
    if (state.phase !== 'playing') { newDeal(); return; }
    const moves = enumerateSolverMoves();
    if (moves.length) {
      pushLog(`Solitaire Bot: ${moves[0].desc}`);
      executeMove(moves[0]);
    }
  }

  function handleSelectOrMove(src, col, idx) {
    if (state.phase !== 'playing') return;
    if (!state.selected) {
      if (src === 'waste' && state.waste.length) {
        state.selected = { src: 'waste' };
      } else if (src === 'tab' && state.tableau[col][idx]?.up) {
        state.selected = { src: 'tab', col, idx };
      }
      Sound.click();
      renderActiveGame();
      return;
    }

    // Clicking destination
    const sel = state.selected;
    if (src === 'found') {
      const card = sel.src === 'waste'
        ? state.waste[state.waste.length - 1]
        : (sel.idx === state.tableau[sel.col].length - 1 ? state.tableau[sel.col][sel.idx].c : null);
      if (card && canMoveToFoundation(card)) {
        executeMove({ type: 'move', src: sel.src, col: sel.col, idx: sel.idx, dest: 'found' });
        return;
      }
    } else if (src === 'tab') {
      const leadCard = sel.src === 'waste' ? state.waste[state.waste.length - 1] : state.tableau[sel.col][sel.idx].c;
      if (!(sel.src === 'tab' && sel.col === col) && canMoveToTableau(leadCard, col)) {
        executeMove({ type: 'move', src: sel.src, col: sel.col, idx: sel.idx, dest: 'tab', toCol: col });
        return;
      }
    }

    // Otherwise deselect or switch selection
    if (src === 'waste' && state.waste.length && sel.src !== 'waste') state.selected = { src: 'waste' };
    else if (src === 'tab' && state.tableau[col][idx]?.up && !(sel.src === 'tab' && sel.col === col && sel.idx === idx)) state.selected = { src: 'tab', col, idx };
    else state.selected = null;
    renderActiveGame();
  }

  function onAction(act, idx) {
    if (act === 'kl-new') newDeal();
    else if (act === 'kl-draw') drawStock();
    else if (act === 'kl-auto') autoMoveSafeFoundations();
    else if (act === 'kl-waste') handleSelectOrMove('waste', -1, -1);
    else if (act.startsWith('kl-found-')) handleSelectOrMove('found', -1, -1);
    else if (act.startsWith('kl-tab-')) {
      const col = Number(act.split('-')[2]);
      handleSelectOrMove('tab', col, idx);
    }
  }

  function render() {
    const wasteTop = state.waste.length ? state.waste[state.waste.length - 1] : null;
    const sel = state.selected;

    const foundationsHtml = SUITS.map(su => {
      const pile = state.foundations[su];
      const top = pile.length ? pile[pile.length - 1] : null;
      return `
        <div data-action="kl-found-${su}" class="cursor-pointer flex flex-col items-center">
          ${top ? renderCard(top, { small: true, playable: true, action: `kl-found-${su}` }) : `<div data-action="kl-found-${su}" class="w-[54px] h-[76px] rounded-lg border-2 border-dashed border-emerald-400/35 bg-slate-950/40 flex items-center justify-center text-xl ${su === 'H' || su === 'D' ? 'text-rose-400/60' : 'text-slate-300/60'}">${SUIT_SYM[su]}</div>`}
        </div>
      `;
    }).join('');

    const tableauHtml = state.tableau.map((pile, col) => `
      <div class="solitaire-col flex flex-col items-center min-h-[120px]">
        ${pile.length === 0
          ? `<div data-action="kl-tab-${col}" data-idx="0" class="w-[54px] h-[76px] rounded-lg border-2 border-dashed border-emerald-500/25 bg-slate-950/30 flex items-center justify-center text-xs text-slate-500 cursor-pointer">K</div>`
          : pile.map((item, row) => {
              const isSel = sel && sel.src === 'tab' && sel.col === col && row >= sel.idx;
              return renderCard(item.c, {
                faceDown: !item.up,
                small: true,
                playable: item.up,
                selected: isSel,
                action: item.up ? `kl-tab-${col}` : '',
                idx: row
              });
            }).join('')}
      </div>
    `).join('');

    return `
      <div class="flex flex-col gap-4 h-full">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex gap-2">
            ${state.phase === 'playing' ? `<button data-action="kl-auto" class="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold">Auto Foundation</button>` : ''}
            <button data-action="kl-new" class="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold">New Deal</button>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-4 bg-slate-950/35 border border-emerald-500/20 rounded-2xl p-3">
          <div class="flex items-center gap-3">
            <div class="flex flex-col items-center gap-1">
              <span class="text-[10px] text-slate-400 uppercase font-semibold">Stock (${state.stock.length})</span>
              ${state.stock.length
                ? renderCard(state.stock[0], { faceDown: true, small: true, playable: true, action: 'kl-draw' })
                : `<div data-action="kl-draw" class="w-[54px] h-[76px] rounded-lg border-2 border-dashed border-amber-400/40 bg-slate-950/50 flex items-center justify-center text-xs text-amber-300 font-bold cursor-pointer">↺</div>`}
            </div>
            <div class="flex flex-col items-center gap-1">
              <span class="text-[10px] text-slate-400 uppercase font-semibold">Waste</span>
              ${wasteTop
                ? renderCard(wasteTop, { small: true, playable: true, selected: sel?.src === 'waste', action: 'kl-waste' })
                : `<div class="w-[54px] h-[76px] rounded-lg border border-dashed border-slate-700 bg-slate-950/30"></div>`}
            </div>
          </div>
          <div class="flex items-center gap-2">${foundationsHtml}</div>
        </div>

        <div class="grid grid-cols-7 gap-1.5 sm:gap-2 flex-1 items-start pt-1">
          ${tableauHtml}
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
