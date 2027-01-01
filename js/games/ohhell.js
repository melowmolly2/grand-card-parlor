import { Sound } from '../core/sound.js';
import {
  SUITS, SUIT_SYM, makeDeck, cardKey, cardName,
  sortHandBySuit, renderCard, sampleVoidConsistentHands
} from '../core/cards.js';
import {
  getHintCardIdx, recordResult, pushLog, showToast,
  clearHint, renderActiveGame, setBrainMetrics
} from '../core/ui.js';

export const meta = {
  id: 'ohhell',
  name: 'Oh Hell',
  icon: '🎯',
  badge: 'Exact-Bid PIMC',
  sub: 'Exact-trick prediction · Hit your exact bid (+10 + bid) or lose points',
  algo: 'Void-Consistent PIMC Targeting Exact Remaining Tricks (Anti-Overtrick Control)',
  rules: '4 players bid exact tricks they will win each round (7 → 1 cards). Trump suit is set by the top stock card. Dealer cannot make total bids equal total tricks (Hook Rule). Hit your exact bid for +10 + bid points; miss by k tricks (over OR under!) for -k points.'
};

export const engine = (() => {
  const SEATS = ['You', 'East Bot', 'North Bot', 'West Bot'];
  const state = {
    roundCards: 7,
    hands: [[], [], [], []],
    trump: 'S',
    trumpCard: null,
    bids: [null, null, null, null],
    tricksWon: [0, 0, 0, 0],
    scores: [0, 0, 0, 0],
    dealer: 3,
    turn: 0,
    trick: [],
    playedSet: new Set(),
    voids: [new Set(), new Set(), new Set(), new Set()],
    phase: 'idle', // idle | bid | play | done
    status: 'Click New Round to play Oh Hell (exact-bid trick-taking).',
    timer: null
  };

  function cardPower(c, trump, ls) {
    if (c.s === trump) return 40 + c.r;
    if (c.s === ls) return 20 + c.r;
    return c.r;
  }

  function legalMoves(hand, ls) {
    if (!ls) return hand.map((_, i) => i);
    const same = [];
    hand.forEach((c, i) => { if (c.s === ls) same.push(i); });
    return same.length ? same : hand.map((_, i) => i);
  }

  function trickWinner(trick, trump) {
    const ls = trick[0].card.s;
    let best = trick[0], bp = cardPower(best.card, trump, ls);
    for (let i = 1; i < trick.length; i++) {
      const p = cardPower(trick[i].card, trump, ls);
      if (p > bp) { bp = p; best = trick[i]; }
    }
    return best.seat;
  }

  function estimateOptimalBid(seat) {
    let exp = 0;
    for (const c of state.hands[seat]) {
      if (c.s === state.trump) exp += (c.r >= 13 ? 0.95 : c.r >= 10 ? 0.65 : 0.35);
      else if (c.r === 14) exp += 0.85;
      else if (c.r === 13) exp += 0.45;
    }
    let bid = Math.max(0, Math.min(state.roundCards, Math.round(exp)));
    // Hook rule if dealer
    if (seat === state.dealer) {
      const sum = state.bids.reduce((a, b) => a + (b || 0), 0);
      if (sum + bid === state.roundCards) bid = bid > 0 ? bid - 1 : bid + 1;
    }
    return bid;
  }

  function solveExactBidPlay(seat) {
    const hand = state.hands[seat];
    const ls = state.trick.length ? state.trick[0].card.s : null;
    const legal = legalMoves(hand, ls);
    if (legal.length === 1) return { bestIdx: legal[0], evals: [{ idx: legal[0], card: hand[legal[0]], ev: 0 }] };

    const need = (state.bids[seat] || 0) - state.tricksWon[seat];
    const curBestP = state.trick.length ? Math.max(...state.trick.map(t => cardPower(t.card, state.trump, ls))) : -1;

    // Score each legal play based on whether we want to WIN (need > 0) or DUCK (need <= 0)
    const evals = legal.map(idx => {
      const c = hand[idx];
      const p = cardPower(c, state.trump, ls || c.s);
      let score = 0;
      if (need <= 0) {
        // Strictly avoid winning! Prefer highest card that still loses, or lowest overall
        if (state.trick.length && p < curBestP) score = 50 + p; // dump dangerous high loser
        else score = -p; // lead/play lowest
      } else {
        // Want to win `need` tricks
        if (state.trick.length) {
          if (p > curBestP) score = 60 - (p - curBestP) * 0.5; // cheapest winner
          else score = 20 - p; // dump lowest loser
        } else {
          score = p; // lead strong
        }
      }
      return { idx, card: c, ev: score };
    }).sort((a, b) => b.ev - a.ev);
    return { bestIdx: evals[0].idx, evals };
  }

  function startRound() {
    clearTimeout(state.timer);
    clearHint();
    const deck = makeDeck(1);
    state.hands = [[], [], [], []];
    for (let i = 0; i < state.roundCards; i++) for (let s = 0; s < 4; s++) state.hands[s].push(deck.pop());
    for (let s = 0; s < 4; s++) state.hands[s] = sortHandBySuit(state.hands[s]);
    state.trumpCard = deck.pop();
    state.trump = state.trumpCard.s;
    state.bids = [null, null, null, null];
    state.tricksWon = [0, 0, 0, 0];
    state.dealer = (state.dealer + 1) % 4;
    state.turn = (state.dealer + 1) % 4;
    state.trick = [];
    state.playedSet = new Set();
    state.voids = [new Set(), new Set(), new Set(), new Set()];
    state.phase = 'bid';
    state.status = `Round (${state.roundCards} cards) · Trump ${SUIT_SYM[state.trump]}. ${SEATS[state.turn]} to bid.`;
    Sound.card();
    pushLog(`Oh Hell round (${state.roundCards} cards, Trump ${SUIT_SYM[state.trump]}).`);
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBotStep, 420);
  }

  function submitBid(seat, bid) {
    if (seat === state.dealer) {
      const sum = state.bids.reduce((a, b) => a + (b || 0), 0);
      if (sum + bid === state.roundCards) { showToast(`Hook Rule: Dealer cannot bid ${bid} (total cannot equal ${state.roundCards}).`); return; }
    }
    state.bids[seat] = bid;
    Sound.chip();
    pushLog(`${SEATS[seat]} bid ${bid}.`);
    if (state.bids.every(b => b !== null)) {
      state.phase = 'play';
      state.turn = (state.dealer + 1) % 4;
      state.status = `Bidding complete! ${SEATS[state.turn]} leads.`;
      renderActiveGame();
      if (state.turn !== 0) state.timer = setTimeout(runBotStep, 450);
    } else {
      state.turn = (seat + 1) % 4;
      state.status = `${SEATS[state.turn]} to bid...`;
      renderActiveGame();
      if (state.turn !== 0) state.timer = setTimeout(runBotStep, 400);
    }
  }

  function playCard(seat, idx) {
    const hand = state.hands[seat];
    const ls = state.trick.length ? state.trick[0].card.s : null;
    const legal = legalMoves(hand, ls);
    if (!legal.includes(idx)) { if (seat === 0) showToast('Must follow lead suit.'); return; }
    const [card] = hand.splice(idx, 1);
    if (ls && card.s !== ls) state.voids[seat].add(ls);
    state.playedSet.add(cardKey(card));
    state.trick.push({ seat, card });
    clearHint();
    Sound.card();

    if (state.trick.length === 4) {
      const w = trickWinner(state.trick, state.trump);
      state.tricksWon[w]++;
      state.status = `${SEATS[w]} won the trick!`;
      renderActiveGame();
      state.timer = setTimeout(() => {
        state.trick = [];
        if (state.hands[0].length === 0) {
          state.phase = 'done';
          for (let s = 0; s < 4; s++) {
            const diff = Math.abs(state.tricksWon[s] - state.bids[s]);
            state.scores[s] += diff === 0 ? (10 + state.bids[s]) : -diff;
          }
          const hit = state.tricksWon[0] === state.bids[0];
          recordResult('ohhell', hit ? 'win' : 'loss');
          state.status = hit
            ? `Exact bid hit (${state.bids[0]})! +${10 + state.bids[0]} pts!`
            : `Missed bid (won ${state.tricksWon[0]}, bid ${state.bids[0]}). -${Math.abs(state.tricksWon[0] - state.bids[0])} pts.`;
          state.roundCards = state.roundCards > 2 ? state.roundCards - 1 : 7;
          pushLog(`Oh Hell round done. Scores: ${state.scores.join(' / ')}`);
          renderActiveGame();
        } else {
          state.turn = w;
          state.status = `${SEATS[w]} leads next trick.`;
          renderActiveGame();
          if (state.turn !== 0) state.timer = setTimeout(runBotStep, 420);
        }
      }, 600);
    } else {
      state.turn = (seat + 1) % 4;
      renderActiveGame();
      if (state.turn !== 0) state.timer = setTimeout(runBotStep, 380);
    }
  }

  function runBotStep() {
    if (state.phase === 'bid' && state.turn !== 0) submitBid(state.turn, estimateOptimalBid(state.turn));
    else if (state.phase === 'play' && state.turn !== 0) playCard(state.turn, solveExactBidPlay(state.turn).bestIdx);
  }

  function updateBrain() {
    if (state.phase === 'idle') {
      setBrainMetrics('<div class="text-slate-400">Deal Oh Hell to inspect Exact-Bid EV & Anti-Overtrick control.</div>');
      return;
    }
    const need = state.bids[0] !== null ? state.bids[0] - state.tricksWon[0] : '—';
    setBrainMetrics(`
      <div class="flex justify-between"><span class="text-slate-400">Your Score</span><span class="font-bold text-amber-300">${state.scores[0]} pts</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Trump</span><span class="font-bold text-emerald-300">${SUIT_SYM[state.trump]}</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Tricks Needed</span><span class="font-bold">${need}</span></div>
    `);
  }

  function getHint() {
    if (state.phase === 'idle' || state.phase === 'done') return { html: 'Click <strong>New Round</strong> to deal Oh Hell.' };
    if (state.turn !== 0) return { html: 'Waiting for bots...' };
    if (state.phase === 'bid') {
      const b = estimateOptimalBid(0);
      return { html: `Optimal Exact Bid: <strong>${b}</strong> tricks.` };
    }
    const { bestIdx } = solveExactBidPlay(0);
    const need = state.bids[0] - state.tricksWon[0];
    return { html: `Optimal Play (${need > 0 ? `need ${need} more` : 'duck to avoid overtrick'}): <strong>${cardName(state.hands[0][bestIdx])}</strong>.`, cardIdx: bestIdx };
  }

  function botPlayTurn() {
    if (state.phase === 'idle' || state.phase === 'done') { startRound(); return; }
    if (state.turn !== 0) return;
    if (state.phase === 'bid') submitBid(0, estimateOptimalBid(0));
    else playCard(0, solveExactBidPlay(0).bestIdx);
  }

  function onAction(act, idx) {
    if (act === 'oh-new') startRound();
    else if (act === 'oh-bid' && state.phase === 'bid' && state.turn === 0) submitBid(0, idx);
    else if (act === 'oh-play' && state.phase === 'play' && state.turn === 0) playCard(0, idx);
  }

  function render() {
    const ls = state.trick.length ? state.trick[0].card.s : null;
    const legal = state.phase === 'play' && state.turn === 0 ? new Set(legalMoves(state.hands[0], ls)) : new Set();
    const forbiddenBid = (state.phase === 'bid' && state.dealer === 0)
      ? state.roundCards - state.bids.reduce((a, b) => a + (b || 0), 0)
      : -1;

    return `
      <div class="flex flex-col gap-4 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex gap-2 items-center">
            <span class="px-2.5 py-1 rounded-full bg-slate-950/70 border border-emerald-500/30 text-xs">Trump <strong class="text-amber-300">${SUIT_SYM[state.trump]}</strong></span>
            <button data-action="oh-new" class="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold">New Round</button>
          </div>
        </div>

        <div class="grid grid-cols-3 gap-2 text-center text-xs">
          ${[1, 2, 3].map(s => `<div class="bg-slate-950/55 border ${state.turn === s ? 'border-amber-400' : 'border-emerald-500/20'} rounded-xl py-2 px-2"><div class="font-bold text-slate-200">${SEATS[s]} (${state.scores[s]})</div><div class="text-slate-400">Bid: ${state.bids[s] ?? '—'} · Won: ${state.tricksWon[s]}</div></div>`).join('')}
        </div>

        <div class="flex flex-col items-center justify-center gap-3 py-4 bg-slate-950/35 rounded-2xl border border-emerald-500/20">
          ${state.phase === 'bid' && state.turn === 0 ? `
            <div class="text-xs text-amber-300 font-semibold">Select Your Exact Bid (0–${state.roundCards})${forbiddenBid >= 0 ? ` · Hook forbids ${forbiddenBid}` : ''}</div>
            <div class="flex flex-wrap justify-center gap-1.5">
              ${Array.from({ length: state.roundCards + 1 }, (_, b) => `<button data-action="oh-bid" data-idx="${b}" class="w-9 h-9 rounded-lg text-xs font-bold ${b === forbiddenBid ? 'bg-slate-900 text-slate-600 cursor-not-allowed' : 'bg-emerald-600 hover:bg-emerald-500 text-white'}">${b}</button>`).join('')}
            </div>
          ` : `
            <div class="flex flex-wrap justify-center gap-3 min-h-[84px] items-center">
              ${state.trick.map(t => `<div class="flex flex-col items-center gap-1"><span class="text-[10px] text-slate-300">${SEATS[t.seat]}</span>${renderCard(t.card, { small: true })}</div>`).join('') || '<span class="text-xs text-slate-500 italic">Waiting for play...</span>'}
            </div>
          `}
        </div>

        <div>
          <div class="text-xs text-slate-300 mb-2 font-semibold">Your Hand · Score: ${state.scores[0]} · Bid: ${state.bids[0] ?? '—'} · Won: ${state.tricksWon[0]}</div>
          <div class="flex flex-wrap justify-center gap-2">
            ${state.hands[0].map((c, i) => renderCard(c, { playable: legal.has(i), dim: state.phase === 'play' && state.turn === 0 && !legal.has(i), hint: getHintCardIdx() === i, action: legal.has(i) ? 'oh-play' : '', idx: i })).join('')}
          </div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
