// Skat — 3P German 32-Card Trick-Taking (Jacks are Permanent Top Trumps, 120 Card Points, 61+ Wins)
import { Sound } from '../core/sound.js';
import { makeDeck, renderCard, cardName, SUITS, SUIT_SYM, isRed } from '../core/cards.js';
import {
  recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics,
  renderOvalTable, animateDeal, animateCardFlight
} from '../core/ui.js';

export const meta = {
  id: 'skat',
  name: 'Skat',
  icon: '🦅',
  badge: '3P Jack-Trump AI',
  sub: '3-player German classic • 4 Jacks are top trumps • Reach 61+ of 120 points',
  algo: 'Skat Soloist-vs-Defenders Point-Value & Jack-Control Solver',
  rules: '32-card deck (7–A), 10 cards each + 2-card Skat. All 4 Jacks are permanent top trumps (J♣ > J♠ > J♥ > J♦), followed by trump suit A-10-K-Q-9-8-7. Card points: A=11, 10=10, K=4, Q=3, J=2 (120 total). Soloist (You) needs 61+ points to win!'
};

export const engine = (() => {
  const PTS = { 14: 11, 10: 10, 13: 4, 12: 3, 11: 2, 9: 0, 8: 0, 7: 0 };
  const JACK_ORD = { C: 4, S: 3, H: 2, D: 1 };
  const ORD = { 14: 7, 10: 6, 13: 5, 12: 4, 9: 3, 8: 2, 7: 1 };

  let state = {
    hands: [[], [], []], skat: [], trump: 'S', trick: [], turn: 0, pts: [0, 0],
    phase: 'idle', status: 'Click Deal Hand to play Skat (Soloist vs 2 Defenders).', timer: null
  };

  function isTrump(c) { return c.r === 11 || c.s === state.trump; }
  function effSuit(c) { return isTrump(c) ? 'TRUMP' : c.s; }
  function cPower(c, leadEff) {
    if (c.r === 11) return 200 + JACK_ORD[c.s];
    if (c.s === state.trump) return 100 + ORD[c.r];
    if (c.s === leadEff) return 50 + ORD[c.r];
    return ORD[c.r];
  }
  function legalIdx(hand) {
    if (!state.trick.length) return hand.map((_, i) => i);
    const le = effSuit(state.trick[0].card);
    const m = hand.map((c, i) => effSuit(c) === le ? i : -1).filter(i => i >= 0);
    return m.length ? m : hand.map((_, i) => i);
  }

  function newGame() {
    clearTimeout(state.timer); clearHint();
    const deck = makeDeck(1, 7);
    state.hands = [deck.slice(0, 10), deck.slice(10, 20), deck.slice(20, 30)];
    state.skat = deck.slice(30, 32);
    // Pick best trump suit for Soloist (seat 0)
    const counts = { S: 0, H: 0, D: 0, C: 0 };
    state.hands[0].forEach(c => { if (c.r !== 11) counts[c.s]++; });
    state.trump = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
    state.trick = []; state.pts = [state.skat.reduce((s, c) => s + PTS[c.r], 0), 0];
    state.turn = 0; state.phase = 'play';
    state.status = `You are Soloist (Trump ${SUIT_SYM[state.trump]}, Skat +${state.pts[0]} pts). Reach 61+!`;
    Sound.deal(); renderActiveGame(); animateDeal(3, 2);
  }

  function bestIdx(seat) {
    const h = state.hands[seat];
    const leg = legalIdx(h);
    if (!state.trick.length) { leg.sort((a, b) => cPower(h[b], 'TRUMP') - cPower(h[a], 'TRUMP')); return leg[0]; }
    const le = effSuit(state.trick[0].card);
    const top = Math.max(...state.trick.map(t => cPower(t.card, le)));
    const w = leg.filter(i => cPower(h[i], le) > top);
    if (w.length) { w.sort((a, b) => cPower(h[a], le) - cPower(h[b], le)); return w[0]; }
    leg.sort((a, b) => PTS[h[a].r] - PTS[h[b].r]);
    return leg[0];
  }

  function playCard(seat, idx) {
    const c = state.hands[seat].splice(idx, 1)[0];
    if (!c) return;
    state.trick.push({ seat, card: c });
    Sound.card(); animateCardFlight(seat, cardName(c), isRed(c));
    if (state.trick.length === 3) {
      const le = effSuit(state.trick[0].card);
      const win = state.trick.reduce((a, b) => cPower(b.card, le) > cPower(a.card, le) ? b : a);
      const p = state.trick.reduce((s, t) => s + PTS[t.card.r], 0);
      state.pts[win.seat === 0 ? 0 : 1] += p;
      state.trick = []; state.turn = win.seat;
      if (state.hands[0].length === 0) {
        state.phase = 'done';
        const won = state.pts[0] >= 61;
        state.status = won ? `🦅 Soloist wins Skat with ${state.pts[0]} pts!` : `Defenders hold you to ${state.pts[0]} pts (needed 61).`;
        recordResult('skat', won ? 'win' : 'loss');
        if (won) Sound.win(); else Sound.lose();
        pushLog(`Skat: ${state.status}`);
        renderActiveGame(); return;
      }
      state.status = `${win.seat === 0 ? 'You' : `Bot ${win.seat}`} won trick (+${p} pts).`;
      renderActiveGame();
      if (state.turn !== 0) state.timer = setTimeout(runBot, 580);
      return;
    }
    state.turn = (seat + 1) % 3;
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBot, 560);
  }

  function runBot() { if (state.phase === 'play' && state.turn !== 0) playCard(state.turn, bestIdx(state.turn)); }

  function updateBrain() {
    setBrainMetrics(`
      <div class="grid grid-cols-2 gap-2">
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-emerald-300">${state.pts[0]} / 61</div><div class="text-[10px] text-slate-400">Soloist Points</div></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-amber-300">J + ${SUIT_SYM[state.trump]}</div><div class="text-[10px] text-slate-400">Trumps</div></div>
      </div>
    `);
  }

  function getHint() {
    if (state.phase !== 'play') return { html: 'Click <strong>Deal Hand</strong>.' };
    if (state.turn !== 0) return { html: 'Wait for defenders.' };
    const i = bestIdx(0);
    return { html: `Play <strong>${cardName(state.hands[0][i])}</strong> (${PTS[state.hands[0][i].r]} pts).`, cardIdx: i };
  }

  function botPlayTurn() {
    if (state.phase !== 'play') { newGame(); return; }
    if (state.turn === 0) playCard(0, bestIdx(0));
  }

  function onAction(act, idx) {
    if (act === 'sk-new') newGame();
    else if (act === 'sk-play' && state.phase === 'play' && state.turn === 0) {
      if (legalIdx(state.hands[0]).includes(idx)) playCard(0, idx);
    }
  }

  function render() {
    const leg = state.phase === 'play' && state.turn === 0 ? new Set(legalIdx(state.hands[0])) : new Set();
    return `
      <div class="flex flex-col gap-3.5 h-full justify-between">
        <div class="flex items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <button data-action="sk-new" class="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold">New Hand</button>
        </div>
        ${renderOvalTable({
          seats: [1, 2].map(b => ({ seatIdx: b, name: `Defender ${b}`, sub: `${state.hands[b]?.length || 0} cards`, active: state.phase === 'play' && state.turn === b })),
          centerHtml: state.trick.length ? `<div class="flex gap-1.5">${state.trick.map(t => renderCard(t.card, { small: true })).join('')}</div>` : `<span class="text-xs text-amber-300">Trumps: All Jacks + ${SUIT_SYM[state.trump]} · Soloist ${state.pts[0]} pts</span>`
        })}
        <div class="flex flex-col items-center gap-2">
          <div class="flex flex-wrap justify-center card-overlap min-h-[94px] items-center">
            ${(state.hands[0] || []).map((c, i) => renderCard(c, { playable: leg.has(i), dim: state.phase === 'play' && state.turn === 0 && !leg.has(i), action: leg.has(i) ? 'sk-play' : '', idx: i })).join('')}
          </div>
          ${state.phase !== 'play' ? `<button data-action="sk-new" class="px-6 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold">Deal Hand</button>` : ''}
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
