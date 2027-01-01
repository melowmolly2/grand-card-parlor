// Rummy 500 — 2P-4P Oval Table, Draw from Stock or Discard, Lay Down Sets & Runs, Score Melds minus Deadwood
import { Sound } from '../core/sound.js';
import { makeDeck, renderCard, cardName, sortHandByRank, isRed } from '../core/cards.js';
import {
  recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics,
  renderOvalTable, animateDeal, animateCardFlight
} from '../core/ui.js';

export const meta = {
  id: 'rummy500',
  name: 'Rummy 500',
  icon: '📚',
  badge: 'Meld-EV Solver',
  sub: '2P–4P classic Rummy • Draw stock/discard, meld sets & runs, score points',
  algo: 'Set/Run Meld Extractor & Deadwood Minimization Solver',
  rules: 'Draw from Stock or the Discard pile, lay down valid Melds (3+ of a kind or 3+ suited sequence) for points (A=15, Face/10=10, 2–9=5), and discard 1 card to end your turn. Round ends when a player empties their hand or stock runs out.'
};

export const engine = (() => {
  const cPts = c => (c.r === 14 ? 15 : c.r >= 10 ? 10 : 5);
  function isValidMeld(cards) {
    if (cards.length < 3) return false;
    if (cards.every(c => c.r === cards[0].r)) return true;
    if (cards.every(c => c.s === cards[0].s)) {
      const s = cards.slice().sort((a, b) => a.r - b.r);
      for (let i = 1; i < s.length; i++) if (s[i].r !== s[i - 1].r + 1) return false;
      return true;
    }
    return false;
  }

  function findFirstMeld(hand) {
    const byR = {};
    for (const c of hand) (byR[c.r] ||= []).push(c);
    for (const g of Object.values(byR)) if (g.length >= 3) return g.slice(0, 3);
    const byS = { S: [], H: [], D: [], C: [] };
    for (const c of hand) byS[c.s].push(c);
    for (const arr of Object.values(byS)) {
      arr.sort((a, b) => a.r - b.r);
      for (let i = 0; i <= arr.length - 3; i++) {
        if (arr[i + 1].r === arr[i].r + 1 && arr[i + 2].r === arr[i].r + 2) return [arr[i], arr[i + 1], arr[i + 2]];
      }
    }
    return null;
  }

  let state = {
    playerCount: 2, hands: [], melds: [], scores: [], stock: [], discard: [],
    turn: 0, phase: 'idle', step: 'draw', selected: new Set(),
    status: 'Click New Game to play Rummy 500.', timer: null
  };

  function newGame(n = state.playerCount) {
    clearTimeout(state.timer); clearHint();
    state.playerCount = Math.max(2, Math.min(4, Number(n) || 2));
    const deck = makeDeck(1);
    const per = state.playerCount === 2 ? 10 : 7;
    state.hands = Array.from({ length: state.playerCount }, (_, i) => sortHandByRank(deck.slice(i * per, (i + 1) * per)));
    state.stock = deck.slice(state.playerCount * per);
    state.discard = [state.stock.pop()];
    state.melds = Array.from({ length: state.playerCount }, () => []);
    state.scores = Array(state.playerCount).fill(0);
    state.turn = 0; state.phase = 'play'; state.step = 'draw'; state.selected.clear();
    state.status = 'Your turn — draw from Stock or Discard.';
    Sound.deal(); renderActiveGame(); animateDeal(state.playerCount, 2);
  }

  function finishRound() {
    state.phase = 'done';
    const totals = state.hands.map((h, i) => {
      const mPts = state.melds[i].flat().reduce((s, c) => s + cPts(c), 0);
      const dead = h.reduce((s, c) => s + cPts(c), 0);
      state.scores[i] = mPts - dead;
      return { i, pts: state.scores[i] };
    });
    totals.sort((a, b) => b.pts - a.pts);
    const win = totals[0].i === 0;
    state.status = `Round over! ${totals[0].i === 0 ? 'You win' : `Bot ${totals[0].i} wins`} (${totals.map(t => `${t.i === 0 ? 'You' : `B${t.i}`}: ${t.pts}`).join(', ')}).`;
    recordResult('rummy500', win ? 'win' : 'loss');
    if (win) Sound.win(); else Sound.lose();
    pushLog(`Rummy 500: ${state.status}`);
    renderActiveGame();
  }

  function doDraw(seat, fromDiscard) {
    const c = fromDiscard && state.discard.length ? state.discard.pop() : state.stock.pop();
    if (!c) { finishRound(); return; }
    state.hands[seat] = sortHandByRank([...state.hands[seat], c]);
    Sound.card(); animateCardFlight(seat, '', false, true);
    state.step = 'meld';
    if (seat === 0) { state.status = 'Select 3+ cards to Meld, or select 1 card to Discard.'; renderActiveGame(); }
  }

  function doDiscard(seat, cardIdx) {
    const c = state.hands[seat].splice(cardIdx, 1)[0];
    if (!c) return;
    state.discard.push(c); state.selected.clear();
    Sound.card(); animateCardFlight(seat, cardName(c), isRed(c));
    if (!state.hands[seat].length || !state.stock.length) { finishRound(); return; }
    state.turn = (seat + 1) % state.playerCount;
    state.step = 'draw';
    state.status = state.turn === 0 ? 'Your turn — draw from Stock or Discard.' : `Bot ${state.turn} thinking...`;
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBot, 600);
  }

  function runBot() {
    if (state.phase !== 'play' || state.turn === 0) return;
    const s = state.turn;
    const top = state.discard[state.discard.length - 1];
    const takeDisc = top && findFirstMeld([...state.hands[s], top]) !== null;
    doDraw(s, takeDisc);
    if (state.phase !== 'play') return;
    let m;
    while ((m = findFirstMeld(state.hands[s])) && state.hands[s].length > m.length) {
      const ids = new Set(m.map(c => c.id));
      state.hands[s] = state.hands[s].filter(c => !ids.has(c.id));
      state.melds[s].push(m);
      pushLog(`Bot ${s} melded ${m.map(cardName).join(' ')}`);
    }
    // Discard highest deadwood card
    let hi = 0;
    state.hands[s].forEach((c, i) => { if (cPts(c) > cPts(state.hands[s][hi])) hi = i; });
    doDiscard(s, hi);
  }

  function updateBrain() {
    const m = state.phase === 'play' ? findFirstMeld(state.hands[0] || []) : null;
    const myPts = (state.melds[0] || []).flat().reduce((s, c) => s + cPts(c), 0);
    setBrainMetrics(`
      <div class="grid grid-cols-2 gap-2">
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-emerald-300">${myPts} pts</div><div class="text-[10px] text-slate-400">Your Melded Pts</div></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-amber-300">${state.stock.length}</div><div class="text-[10px] text-slate-400">Stock Left</div></div>
      </div>
      ${m ? `<div class="text-[11px] text-teal-300">Ready Meld: <strong>${m.map(cardName).join(' ')}</strong></div>` : ''}
    `);
  }

  function getHint() {
    if (state.phase !== 'play') return { html: 'Click <strong>New Game</strong>.' };
    if (state.turn !== 0) return { html: 'Wait for bots.' };
    if (state.step === 'draw') {
      const top = state.discard[state.discard.length - 1];
      const ok = top && findFirstMeld([...state.hands[0], top]);
      return { html: ok ? `Draw <strong>${cardName(top)}</strong> from Discard to complete a meld!` : 'Draw from <strong>Stock</strong>.' };
    }
    const m = findFirstMeld(state.hands[0]);
    if (m) return { html: `Meld <strong>${m.map(cardName).join(' ')}</strong> (+${m.reduce((s, c) => s + cPts(c), 0)} pts)!` };
    return { html: `Discard highest deadwood card (<strong>${cardName(state.hands[0][state.hands[0].length - 1])}</strong>).` };
  }

  function botPlayTurn() {
    if (state.phase !== 'play') { newGame(); return; }
    if (state.turn !== 0) return;
    if (state.step === 'draw') {
      const top = state.discard[state.discard.length - 1];
      doDraw(0, Boolean(top && findFirstMeld([...state.hands[0], top])));
      return;
    }
    const m = findFirstMeld(state.hands[0]);
    if (m && state.hands[0].length > m.length) {
      const ids = new Set(m.map(c => c.id));
      state.hands[0] = state.hands[0].filter(c => !ids.has(c.id));
      state.melds[0].push(m);
      renderActiveGame(); return;
    }
    doDiscard(0, state.hands[0].length - 1);
  }

  function onAction(act, idx) {
    if (act === 'r5-new') newGame();
    else if (act === 'r5-seats') newGame(idx);
    else if (act === 'r5-stock' && state.phase === 'play' && state.turn === 0 && state.step === 'draw') doDraw(0, false);
    else if (act === 'r5-disc' && state.phase === 'play' && state.turn === 0 && state.step === 'draw') doDraw(0, true);
    else if (act === 'r5-sel' && state.phase === 'play' && state.turn === 0 && state.step === 'meld') {
      if (state.selected.has(idx)) state.selected.delete(idx); else state.selected.add(idx);
      Sound.click(); renderActiveGame();
    } else if (act === 'r5-meld' && state.phase === 'play' && state.turn === 0 && state.step === 'meld') {
      const ch = [...state.selected].map(i => state.hands[0][i]).filter(Boolean);
      if (isValidMeld(ch)) {
        const ids = new Set(ch.map(c => c.id));
        state.hands[0] = state.hands[0].filter(c => !ids.has(c.id));
        state.melds[0].push(ch); state.selected.clear(); Sound.win();
        if (!state.hands[0].length) { finishRound(); return; }
        renderActiveGame();
      } else { state.status = 'Invalid meld (need 3+ of a kind or 3+ suited run).'; renderActiveGame(); }
    } else if (act === 'r5-throw' && state.phase === 'play' && state.turn === 0 && state.step === 'meld') {
      if (state.selected.size === 1) doDiscard(0, [...state.selected][0]);
    }
  }

  function render() {
    const pills = [2, 3, 4].map(n => `<button data-action="r5-seats" data-idx="${n}" class="px-2 py-1 rounded text-[11px] font-bold ${state.playerCount === n ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}">${n}P</button>`).join('');
    const bots = Array.from({ length: state.playerCount - 1 }, (_, i) => i + 1);
    const topD = state.discard[state.discard.length - 1];
    return `
      <div class="flex flex-col gap-3.5 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex items-center gap-1.5">${pills}<button data-action="r5-new" class="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold">New Game</button></div>
        </div>
        ${renderOvalTable({
          seats: bots.map(b => ({ seatIdx: b, name: `Bot ${b}`, sub: `${state.hands[b]?.length || 0} cards · ${state.melds[b]?.length || 0} melds`, active: state.phase === 'play' && state.turn === b })),
          centerHtml: `<div class="flex items-center gap-4">
            <div class="flex flex-col items-center gap-1"><span class="text-[10px] text-slate-300">Stock (${state.stock.length})</span>${state.stock.length ? renderCard(state.stock[0], { small: true, faceDown: true, playable: state.turn === 0 && state.step === 'draw', action: 'r5-stock' }) : '<span class="text-xs text-slate-500">Empty</span>'}</div>
            <div class="flex flex-col items-center gap-1"><span class="text-[10px] text-amber-300">Discard</span>${topD ? renderCard(topD, { small: true, playable: state.turn === 0 && state.step === 'draw', action: 'r5-disc' }) : '<span class="text-xs text-slate-500">Empty</span>'}</div>
          </div>`
        })}
        <div class="flex flex-col items-center gap-2">
          <div class="flex flex-wrap justify-center card-overlap min-h-[94px] items-center">
            ${(state.hands[0] || []).map((c, i) => renderCard(c, { playable: state.phase === 'play' && state.turn === 0 && state.step === 'meld', selected: state.selected.has(i), action: 'r5-sel', idx: i })).join('')}
          </div>
          <div class="flex gap-2">
            ${state.phase !== 'play' ? `<button data-action="r5-new" class="px-6 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold">Deal New Game</button>`
              : state.turn === 0 && state.step === 'meld' ? `<button data-action="r5-meld" class="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">Lay Meld (${state.selected.size})</button><button data-action="r5-throw" ${state.selected.size !== 1 ? 'disabled' : ''} class="px-4 py-2 rounded-xl ${state.selected.size === 1 ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-500'} text-xs font-bold">Discard Selected</button>`
              : ''}
          </div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
