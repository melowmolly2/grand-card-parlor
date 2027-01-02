// L.A.M.A. — 2P-5P Push-Your-Luck Shedding (Cards 1-6 + Llama = 10 pts)
import { Sound } from '../core/sound.js';
import { shuffle } from '../core/cards.js';
import {
  recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics,
  renderOvalTable, animateDeal
} from '../core/ui.js';

export const meta = {
  id: 'lama',
  name: 'L.A.M.A.',
  icon: '🦙',
  badge: 'Quit-EV Solver',
  sub: '2P–5P • Cards 1–6 + Llama (10 pts) • Quit early or go out to drop a penalty chip!',
  algo: 'Optimal Stopping & Unique-Rank Penalty EV Solver',
  rules: 'Play a card equal to or 1 higher than the discard pile (6 → 🦙 → 1), Draw 1 card, or Quit the round. Remaining cards score once per UNIQUE rank (1–6 = face value, 🦙 = 10). If you empty your hand, you discard 1 chip (even a 10-point chip)! Lowest score wins!'
};

export const engine = (() => {
  const RANKS = [1, 2, 3, 4, 5, 6, 10]; // 10 = Llama
  const label = r => r === 10 ? '🦙' : String(r);
  const canPlay = (c, top) => c === top || (top === 10 ? c === 1 : (top === 6 ? c === 10 : c === top + 1));

  function handPenalty(hand) {
    return [...new Set(hand)].reduce((s, r) => s + r, 0);
  }

  let state = {
    playerCount: 4, seats: [], deck: [], top: 1, turn: 0, phase: 'idle',
    status: 'Click New Game to play L.A.M.A.!', timer: null
  };

  function newGame(n = state.playerCount) {
    clearTimeout(state.timer); clearHint();
    state.playerCount = Math.max(2, Math.min(5, Number(n) || 4));
    const deck = shuffle(RANKS.flatMap(r => Array(8).fill(r)));
    state.seats = Array.from({ length: state.playerCount }, (_, i) => ({
      idx: i, name: i === 0 ? 'You' : `Bot ${i}`,
      hand: deck.splice(0, 6).sort((a, b) => a - b),
      score: 0, quit: false
    }));
    state.deck = deck;
    state.top = state.deck.pop();
    state.turn = 0; state.phase = 'play';
    state.status = `Top card is ${label(state.top)} — play, draw, or quit!`;
    Sound.deal();
    pushLog(`L.A.M.A. (${state.playerCount}P) dealt — lowest unique-rank penalty wins!`);
    renderActiveGame();
    animateDeal(state.playerCount, 2);
  }

  function finishRound(emptiedIdx = -1) {
    state.phase = 'done';
    state.seats.forEach(s => {
      if (s.idx === emptiedIdx) {
        s.score = Math.max(0, s.score - (s.score >= 10 ? 10 : 1));
      } else {
        s.score += handPenalty(s.hand);
      }
    });
    const ranked = [...state.seats].sort((a, b) => a.score - b.score);
    const w = ranked[0];
    state.status = w.idx === 0 ? `🏆 You won L.A.M.A.! (${w.score} pts)` : `${w.name} won (${w.score} pts · You: ${state.seats[0].score} pts).`;
    recordResult('lama', w.idx === 0 ? 'win' : 'loss');
    if (w.idx === 0) Sound.win(); else Sound.lose();
    renderActiveGame();
  }

  function nextTurn() {
    if (state.seats.every(s => s.quit)) { finishRound(-1); return; }
    for (let k = 1; k <= state.playerCount; k++) {
      const i = (state.turn + k) % state.playerCount;
      if (!state.seats[i].quit) { state.turn = i; break; }
    }
    state.status = state.turn === 0 ? `Your turn (Top: ${label(state.top)}).` : `${state.seats[state.turn].name} thinking...`;
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBot, 540);
  }

  function play(seatIdx, handIdx) {
    const s = state.seats[seatIdx];
    const c = s.hand[handIdx];
    if (!canPlay(c, state.top)) return;
    s.hand.splice(handIdx, 1);
    state.top = c;
    Sound.card();
    pushLog(`${s.name} played ${label(c)}.`);
    if (s.hand.length === 0) { finishRound(seatIdx); return; }
    nextTurn();
  }

  function draw(seatIdx) {
    if (!state.deck.length) { state.seats[seatIdx].quit = true; nextTurn(); return; }
    const s = state.seats[seatIdx];
    s.hand.push(state.deck.pop());
    s.hand.sort((a, b) => a - b);
    Sound.card();
    pushLog(`${s.name} drew a card.`);
    nextTurn();
  }

  function quit(seatIdx) {
    state.seats[seatIdx].quit = true;
    pushLog(`${state.seats[seatIdx].name} quit the round (${handPenalty(state.seats[seatIdx].hand)} pts).`);
    nextTurn();
  }

  function expectedDrawPenalty(seat) {
    const curPen = handPenalty(seat.hand);
    if (!state.deck.length) return curPen + 99;
    const heldSet = new Set(seat.hand);
    const minOppHand = Math.min(...state.seats.filter(o => o.idx !== seat.idx && !o.quit).map(o => o.hand.length), 6);
    const endRisk = Math.min(0.85, 0.25 + (6 - minOppHand) * 0.12);
    let sumNewPen = 0;
    for (const c of state.deck) {
      if (heldSet.has(c)) sumNewPen += curPen;
      else if (canPlay(c, state.top)) sumNewPen += curPen + c * (endRisk * 0.45);
      else sumNewPen += curPen + c * endRisk;
    }
    return sumNewPen / state.deck.length;
  }

  function bestPlayIndex(hand) {
    let best = -1, bestScore = -1e9;
    for (let i = 0; i < hand.length; i++) {
      const c = hand[i];
      if (!canPlay(c, state.top)) continue;
      const copies = hand.filter(x => x === c).length;
      // Prefer shedding unique high ranks (Llama=10, 6, 5...) to drop hand penalty immediately!
      const sc = (copies === 1 ? c * 2.2 : c * 0.8) + (c === state.top ? 0.5 : 0);
      if (sc > bestScore) { bestScore = sc; best = i; }
    }
    return best;
  }

  function runBot() {
    if (state.phase !== 'play' || state.turn === 0) return;
    const s = state.seats[state.turn];
    const pi = bestPlayIndex(s.hand);
    if (pi >= 0) { play(s.idx, pi); return; }
    const quitPen = handPenalty(s.hand);
    const drawEv = expectedDrawPenalty(s);
    if (quitPen <= drawEv - 0.8 || !state.deck.length) quit(s.idx);
    else draw(s.idx);
  }

  function updateBrain() {
    const me = state.seats[0];
    const qPen = me ? handPenalty(me.hand) : 0;
    const dEv = me && state.deck.length ? expectedDrawPenalty(me).toFixed(1) : '—';
    setBrainMetrics(`
      <div class="grid grid-cols-2 gap-2">
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-amber-300">${qPen} pts</div><div class="text-[10px] text-slate-400">Quit Penalty Now</div></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-sky-300">${dEv} pts</div><div class="text-[10px] text-slate-400">Expected Draw EV</div></div>
      </div>
    `);
  }

  function getHint() {
    if (state.phase !== 'play') return { html: 'Click <strong>New Game</strong>.' };
    const me = state.seats[0];
    const pi = bestPlayIndex(me.hand);
    if (pi >= 0) return { html: `Play <strong>${label(me.hand[pi])}</strong> to shed maximum unique-rank penalty!`, cardIdx: pi };
    const q = handPenalty(me.hand), d = expectedDrawPenalty(me);
    return { html: q <= d - 0.8 ? `<strong>Quit</strong> (${q} pts) beats Drawing (EV ${d.toFixed(1)} pts)!` : `<strong>Draw</strong> (EV ${d.toFixed(1)} pts vs Quit ${q} pts).` };
  }

  function botPlayTurn() {
    if (state.phase === 'idle' || state.phase === 'done') { newGame(); return; }
    if (state.turn !== 0) return;
    const me = state.seats[0];
    const pi = bestPlayIndex(me.hand);
    if (pi >= 0) play(0, pi);
    else if (handPenalty(me.hand) <= expectedDrawPenalty(me) - 0.8) quit(0);
    else draw(0);
  }

  function onAction(a, idx) {
    if (a === 'lm-new') newGame();
    else if (a === 'lm-seats') newGame(idx);
    else if (a === 'lm-play') play(0, Number(idx));
    else if (a === 'lm-draw') draw(0);
    else if (a === 'lm-quit') quit(0);
  }

  function render() {
    const me = state.seats[0] || { hand: [], score: 0, quit: false };
    const bots = state.seats.slice(1);
    const pills = [2, 3, 4, 5].map(n => `<button data-action="lm-seats" data-idx="${n}" class="px-2 py-1 rounded text-[11px] font-bold ${state.playerCount === n ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}">${n}P</button>`).join('');
    return `
      <div class="flex flex-col gap-3 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex items-center gap-1.5">${pills}<button data-action="lm-new" class="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold">New Game</button></div>
        </div>
        ${renderOvalTable({
          seats: bots.map(b => ({ seatIdx: b.idx, name: b.name, sub: `${b.hand.length}c · ${b.score}pt${b.quit ? ' (QUIT)' : ''}`, active: !b.quit && state.turn === b.idx, dim: b.quit })),
          centerHtml: `<div class="flex flex-col items-center gap-2"><div class="w-20 h-28 rounded-2xl bg-gradient-to-b from-fuchsia-500 to-purple-800 border-4 border-white text-white flex items-center justify-center text-4xl font-black shadow-2xl">${label(state.top)}</div><div class="text-[11px] text-slate-300">Deck: ${state.deck.length}</div></div>`
        })}
        <div class="flex flex-col items-center gap-2">
          <div class="flex flex-wrap justify-center gap-1.5 min-h-[76px] items-center">
            ${me.hand.map((c, i) => {
              const ok = state.phase === 'play' && state.turn === 0 && canPlay(c, state.top);
              return `<button data-action="${ok ? 'lm-play' : ''}" data-idx="${i}" class="w-12 h-18 py-4 rounded-xl border-2 text-lg font-black ${ok ? 'bg-amber-400 border-white text-slate-950 hover:-translate-y-1 cursor-pointer' : 'bg-slate-800 border-slate-600 text-slate-300 opacity-75'} transition">${label(c)}</button>`;
            }).join('')}
          </div>
          <div class="flex gap-2">
            ${state.phase === 'idle' || state.phase === 'done'
              ? `<button data-action="lm-new" class="px-6 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold">Deal New Game</button>`
              : state.turn === 0
                ? `<button data-action="lm-draw" class="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold">Draw Card</button><button data-action="lm-quit" class="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold">Quit (${handPenalty(me.hand)} pts)</button>`
                : '<span class="text-xs text-slate-400 italic">Bots playing...</span>'}
          </div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
