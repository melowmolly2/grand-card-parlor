// Belote / Coinche — 4P French Partnership 32-Card Trick-Taking (J=20, 9=14, A=11, 10=10, K=4, Q=3)
import { Sound } from '../core/sound.js';
import { makeDeck, renderCard, cardName, SUITS, SUIT_SYM, isRed } from '../core/cards.js';
import {
  recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics,
  renderOvalTable, animateDeal, animateCardFlight
} from '../core/ui.js';

export const meta = {
  id: 'belote',
  name: 'Belote / Coinche',
  icon: '⚜️',
  badge: 'Trump-Point AI',
  sub: '4P French 32-card partnership • Trump J (20) & 9 (14) • 162 total points',
  algo: 'Partnership Point-Value & Trump-Control Trick Solver',
  rules: '32-card deck (7–A), You & North vs East & West. Trump ranks J (20), 9 (14), A (11), 10 (10), K (4), Q (3), 8, 7. Follow suit or trump if void. Last trick scores +10 Dix de Der. First partnership to outscore the other wins the hand.'
};

export const engine = (() => {
  const TRUMP_PTS = { 11: 20, 9: 14, 14: 11, 10: 10, 13: 4, 12: 3, 8: 0, 7: 0 };
  const PLAIN_PTS = { 14: 11, 10: 10, 13: 4, 12: 3, 11: 2, 9: 0, 8: 0, 7: 0 };
  const TRUMP_ORD = { 11: 8, 9: 7, 14: 6, 10: 5, 13: 4, 12: 3, 8: 2, 7: 1 };
  const PLAIN_ORD = { 14: 8, 10: 7, 13: 6, 12: 5, 11: 4, 9: 3, 8: 2, 7: 1 };
  const SEATS = ['You', 'West', 'North', 'East'];

  let state = {
    hands: [[], [], [], []], trump: 'H', trick: [], turn: 0, pts: [0, 0],
    phase: 'idle', status: 'Click Deal Hand to play Belote.', timer: null
  };

  function cardPts(c) { return c.s === state.trump ? TRUMP_PTS[c.r] : PLAIN_PTS[c.r]; }
  function cardStr(c, leadSuit) {
    if (c.s === state.trump) return 100 + TRUMP_ORD[c.r];
    if (c.s === leadSuit) return 50 + PLAIN_ORD[c.r];
    return PLAIN_ORD[c.r];
  }
  function legalIdx(hand) {
    if (!state.trick.length) return hand.map((_, i) => i);
    const ls = state.trick[0].card.s;
    const follow = hand.map((c, i) => c.s === ls ? i : -1).filter(i => i >= 0);
    if (follow.length) return follow;
    const tr = hand.map((c, i) => c.s === state.trump ? i : -1).filter(i => i >= 0);
    return tr.length ? tr : hand.map((_, i) => i);
  }

  function newGame() {
    clearTimeout(state.timer); clearHint();
    const deck = makeDeck(1, 7);
    state.hands = [0, 1, 2, 3].map(i => deck.slice(i * 8, i * 8 + 8));
    state.trump = SUITS[Math.floor(Math.random() * 4)];
    state.trick = []; state.pts = [0, 0]; state.turn = 0; state.phase = 'play';
    state.status = `Trump is ${SUIT_SYM[state.trump]}! Your lead.`;
    Sound.deal(); renderActiveGame(); animateDeal(4, 2);
  }

  function bestIdx(seat) {
    const h = state.hands[seat];
    const leg = legalIdx(h);
    if (!state.trick.length) {
      leg.sort((a, b) => cardPts(h[b]) - cardPts(h[a]));
      return leg[0];
    }
    const ls = state.trick[0].card.s;
    const curBest = Math.max(...state.trick.map(t => cardStr(t.card, ls)));
    const winners = leg.filter(i => cardStr(h[i], ls) > curBest);
    if (winners.length) { winners.sort((a, b) => cardStr(h[a], ls) - cardStr(h[b], ls)); return winners[0]; }
    leg.sort((a, b) => cardPts(h[a]) - cardPts(h[b]));
    return leg[0];
  }

  function playCard(seat, idx) {
    const c = state.hands[seat].splice(idx, 1)[0];
    if (!c) return;
    state.trick.push({ seat, card: c });
    Sound.card(); animateCardFlight(seat, cardName(c), isRed(c));
    if (state.trick.length === 4) {
      const ls = state.trick[0].card.s;
      const win = state.trick.reduce((a, b) => cardStr(b.card, ls) > cardStr(a.card, ls) ? b : a);
      const tPts = state.trick.reduce((s, t) => s + cardPts(t.card), 0) + (state.hands[0].length === 0 ? 10 : 0);
      state.pts[win.seat % 2] += tPts;
      pushLog(`${SEATS[win.seat]} won trick (+${tPts} pts).`);
      state.trick = []; state.turn = win.seat;
      if (state.hands[0].length === 0) {
        state.phase = 'done';
        const won = state.pts[0] >= state.pts[1];
        state.status = `${won ? '⚜️ You & North win' : 'East & West win'} (${state.pts[0]} – ${state.pts[1]})!`;
        recordResult('belote', won ? 'win' : 'loss');
        if (won) Sound.win(); else Sound.lose();
        renderActiveGame(); return;
      }
      state.status = `${SEATS[win.seat]} leads next trick (Trump ${SUIT_SYM[state.trump]}).`;
      renderActiveGame();
      if (state.turn !== 0) state.timer = setTimeout(runBot, 600);
      return;
    }
    state.turn = (seat + 1) % 4;
    state.status = state.turn === 0 ? `Your turn (Trump ${SUIT_SYM[state.trump]}).` : `${SEATS[state.turn]} thinking...`;
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBot, 560);
  }

  function runBot() {
    if (state.phase !== 'play' || state.turn === 0) return;
    playCard(state.turn, bestIdx(state.turn));
  }

  function updateBrain() {
    setBrainMetrics(`
      <div class="grid grid-cols-2 gap-2">
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-emerald-300">${state.pts[0]} – ${state.pts[1]}</div><div class="text-[10px] text-slate-400">NS vs EW Points</div></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-amber-300">${SUIT_SYM[state.trump]}</div><div class="text-[10px] text-slate-400">Trump (J=20, 9=14)</div></div>
      </div>
    `);
  }

  function getHint() {
    if (state.phase !== 'play') return { html: 'Click <strong>Deal Hand</strong>.' };
    if (state.turn !== 0) return { html: 'Wait for bots.' };
    const i = bestIdx(0);
    return { html: `Optimal Belote play: <strong>${cardName(state.hands[0][i])}</strong> (${cardPts(state.hands[0][i])} pts).`, cardIdx: i };
  }

  function botPlayTurn() {
    if (state.phase !== 'play') { newGame(); return; }
    if (state.turn === 0) playCard(0, bestIdx(0));
  }

  function onAction(act, idx) {
    if (act === 'bl-new') newGame();
    else if (act === 'bl-play' && state.phase === 'play' && state.turn === 0) {
      if (legalIdx(state.hands[0]).includes(idx)) playCard(0, idx);
    }
  }

  function render() {
    const leg = state.phase === 'play' && state.turn === 0 ? new Set(legalIdx(state.hands[0])) : new Set();
    return `
      <div class="flex flex-col gap-3.5 h-full justify-between">
        <div class="flex items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <button data-action="bl-new" class="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold">New Hand</button>
        </div>
        ${renderOvalTable({
          seats: [1, 2, 3].map(s => ({ seatIdx: s, name: SEATS[s], sub: `${state.hands[s]?.length || 0} cards`, active: state.phase === 'play' && state.turn === s })),
          centerHtml: state.trick.length ? `<div class="flex gap-1.5">${state.trick.map(t => `<div class="flex flex-col items-center">${renderCard(t.card, { small: true })}<span class="text-[9px] text-slate-300 mt-0.5">${SEATS[t.seat]}</span></div>`).join('')}</div>` : `<span class="text-xs text-amber-300">Trump: ${SUIT_SYM[state.trump]} · NS ${state.pts[0]} vs EW ${state.pts[1]}</span>`
        })}
        <div class="flex flex-col items-center gap-2">
          <div class="flex flex-wrap justify-center gap-1.5 min-h-[94px] items-center">
            ${(state.hands[0] || []).map((c, i) => renderCard(c, { playable: leg.has(i), dim: state.phase === 'play' && state.turn === 0 && !leg.has(i), action: leg.has(i) ? 'bl-play' : '', idx: i })).join('')}
          </div>
          ${state.phase !== 'play' ? `<button data-action="bl-new" class="px-6 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold">Deal Hand</button>` : ''}
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
