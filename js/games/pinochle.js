// Pinochle — 4P Partnership 48-Card Double (9..A) Deck, Automatic Melds (Pinochle/Marriages/Runs) + Trick Play
import { Sound } from '../core/sound.js';
import { makeDeck, renderCard, cardName, SUITS, SUIT_SYM, isRed } from '../core/cards.js';
import {
  recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics,
  renderOvalTable, animateDeal, animateCardFlight
} from '../core/ui.js';

export const meta = {
  id: 'pinochle',
  name: 'Pinochle',
  icon: '🎺',
  badge: 'Meld + Counter AI',
  sub: '48-card double 9–A deck • Melds (Pinochle Q♠J♦, Marriages, Runs) + Counters',
  algo: 'Meld-Point Evaluator + Counter-Tracking Trick Solver',
  rules: '48-card deck (two copies each of 9, 10, J, Q, K, A). Rank order: A > 10 > K > Q > J > 9. Melds score before play (Pinochle Q♠+J♦ = 40, Trump Marriage = 40, Plain Marriage = 20, Trump Run = 150). Counters (A, 10, K) score 10 pts each during tricks.'
};

export const engine = (() => {
  const ORD = { 14: 6, 10: 5, 13: 4, 12: 3, 11: 2, 9: 1 };
  const SEATS = ['You', 'West', 'North', 'East'];

  function scoreMelds(hand, trump) {
    let pts = 0; const list = [];
    const has = (r, s) => hand.filter(c => c.r === r && c.s === s).length;
    const pin = Math.min(has(12, 'S'), has(11, 'D'));
    if (pin >= 2) { pts += 300; list.push('Double Pinochle (300)'); }
    else if (pin === 1) { pts += 40; list.push('Pinochle (40)'); }
    if (has(14, trump) && has(10, trump) && has(13, trump) && has(12, trump) && has(11, trump)) { pts += 150; list.push('Trump Run (150)'); }
    for (const s of SUITS) {
      const m = Math.min(has(13, s), has(12, s));
      if (m) { const p = (s === trump ? 40 : 20) * m; pts += p; list.push(`${s === trump ? 'Royal ' : ''}Marriage ${SUIT_SYM[s]} (${p})`); }
    }
    return { pts, list };
  }

  let state = {
    hands: [[], [], [], []], trump: 'S', trick: [], turn: 0, pts: [0, 0],
    meldInfo: '', phase: 'idle', status: 'Click Deal Hand to play Pinochle.', timer: null
  };

  function cPow(c, ls) { return (c.s === state.trump ? 100 : c.s === ls ? 50 : 0) + ORD[c.r]; }
  function isCounter(c) { return c.r === 14 || c.r === 10 || c.r === 13; }
  function legalIdx(h) {
    if (!state.trick.length) return h.map((_, i) => i);
    const ls = state.trick[0].card.s;
    const f = h.map((c, i) => c.s === ls ? i : -1).filter(i => i >= 0);
    if (f.length) return f;
    const tr = h.map((c, i) => c.s === state.trump ? i : -1).filter(i => i >= 0);
    return tr.length ? tr : h.map((_, i) => i);
  }

  function newGame() {
    clearTimeout(state.timer); clearHint();
    const deck = makeDeck(2, 9);
    state.hands = [0, 1, 2, 3].map(i => deck.slice(i * 12, i * 12 + 12));
    // Choose highest-meld trump for You
    let bestT = 'S', bestM = -1;
    for (const s of SUITS) { const sc = scoreMelds(state.hands[0], s).pts; if (sc > bestM) { bestM = sc; bestT = s; } }
    state.trump = bestT;
    const m0 = scoreMelds(state.hands[0], bestT).pts + scoreMelds(state.hands[2], bestT).pts;
    const m1 = scoreMelds(state.hands[1], bestT).pts + scoreMelds(state.hands[3], bestT).pts;
    state.pts = [m0, m1];
    state.meldInfo = `Melds: NS ${m0} vs EW ${m1}`;
    state.trick = []; state.turn = 0; state.phase = 'play';
    state.status = `Trump ${SUIT_SYM[state.trump]} • ${state.meldInfo}. Your lead!`;
    pushLog(`Pinochle dealt (Trump ${SUIT_SYM[state.trump]}). ${state.meldInfo}.`);
    Sound.deal(); renderActiveGame(); animateDeal(4, 2);
  }

  function bestIdx(seat) {
    const h = state.hands[seat]; const leg = legalIdx(h);
    if (!state.trick.length) { leg.sort((a, b) => ORD[h[b].r] - ORD[h[a].r]); return leg[0]; }
    const ls = state.trick[0].card.s;
    const top = Math.max(...state.trick.map(t => cPow(t.card, ls)));
    const w = leg.filter(i => cPow(h[i], ls) > top);
    if (w.length) { w.sort((a, b) => cPow(h[a], ls) - cPow(h[b], ls)); return w[0]; }
    leg.sort((a, b) => (isCounter(h[a]) ? 1 : 0) - (isCounter(h[b]) ? 1 : 0) || ORD[h[a].r] - ORD[h[b].r]);
    return leg[0];
  }

  function playCard(seat, idx) {
    const c = state.hands[seat].splice(idx, 1)[0];
    if (!c) return;
    state.trick.push({ seat, card: c });
    Sound.card(); animateCardFlight(seat, cardName(c), isRed(c));
    if (state.trick.length === 4) {
      const ls = state.trick[0].card.s;
      const win = state.trick.reduce((a, b) => cPow(b.card, ls) > cPow(a.card, ls) ? b : a);
      const pts = state.trick.filter(t => isCounter(t.card)).length * 10 + (state.hands[0].length === 0 ? 10 : 0);
      state.pts[win.seat % 2] += pts;
      state.trick = []; state.turn = win.seat;
      if (state.hands[0].length === 0) {
        state.phase = 'done';
        const won = state.pts[0] >= state.pts[1];
        state.status = `${won ? '🎺 NS Wins Pinochle' : 'EW Wins Pinochle'} (${state.pts[0]} – ${state.pts[1]})!`;
        recordResult('pinochle', won ? 'win' : 'loss');
        if (won) Sound.win(); else Sound.lose();
        renderActiveGame(); return;
      }
      state.status = `${SEATS[win.seat]} won trick (+${pts} pts).`;
      renderActiveGame();
      if (state.turn !== 0) state.timer = setTimeout(runBot, 560);
      return;
    }
    state.turn = (seat + 1) % 4;
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBot, 540);
  }

  function runBot() { if (state.phase === 'play' && state.turn !== 0) playCard(state.turn, bestIdx(state.turn)); }

  function updateBrain() {
    setBrainMetrics(`
      <div class="grid grid-cols-2 gap-2">
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-emerald-300">${state.pts[0]} – ${state.pts[1]}</div><div class="text-[10px] text-slate-400">NS vs EW Score</div></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-amber-300">${SUIT_SYM[state.trump]}</div><div class="text-[10px] text-slate-400">Trump Suit</div></div>
      </div>
    `);
  }

  function getHint() {
    if (state.phase !== 'play') return { html: 'Click <strong>Deal Hand</strong>.' };
    if (state.turn !== 0) return { html: 'Wait for bots.' };
    const i = bestIdx(0);
    return { html: `Play <strong>${cardName(state.hands[0][i])}</strong>.`, cardIdx: i };
  }

  function botPlayTurn() {
    if (state.phase !== 'play') { newGame(); return; }
    if (state.turn === 0) playCard(0, bestIdx(0));
  }

  function onAction(act, idx) {
    if (act === 'pn-new') newGame();
    else if (act === 'pn-play' && state.phase === 'play' && state.turn === 0) {
      if (legalIdx(state.hands[0]).includes(idx)) playCard(0, idx);
    }
  }

  function render() {
    const leg = state.phase === 'play' && state.turn === 0 ? new Set(legalIdx(state.hands[0])) : new Set();
    return `
      <div class="flex flex-col gap-3.5 h-full justify-between">
        <div class="flex items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <button data-action="pn-new" class="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold">New Hand</button>
        </div>
        ${renderOvalTable({
          seats: [1, 2, 3].map(s => ({ seatIdx: s, name: SEATS[s], sub: `${state.hands[s]?.length || 0} cards`, active: state.phase === 'play' && state.turn === s })),
          centerHtml: state.trick.length ? `<div class="flex gap-1.5">${state.trick.map(t => renderCard(t.card, { small: true })).join('')}</div>` : `<span class="text-xs text-amber-300">Trump ${SUIT_SYM[state.trump]} · NS ${state.pts[0]} – EW ${state.pts[1]}</span>`
        })}
        <div class="flex flex-col items-center gap-2">
          <div class="flex flex-wrap justify-center card-overlap min-h-[94px] items-center">
            ${(state.hands[0] || []).map((c, i) => renderCard(c, { playable: leg.has(i), dim: state.phase === 'play' && state.turn === 0 && !leg.has(i), action: leg.has(i) ? 'pn-play' : '', idx: i })).join('')}
          </div>
          ${state.phase !== 'play' ? `<button data-action="pn-new" class="px-6 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold">Deal Hand</button>` : ''}
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
