// Wizard — 4P Escalating-Hand Exact-Bid Trick-Taking (4 Wizards + 4 Jesters + Trump)
import { Sound } from '../core/sound.js';
import { shuffle, SUITS, SUIT_SYM, isRed } from '../core/cards.js';
import {
  recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics,
  renderOvalTable, animateDeal, animateCardFlight
} from '../core/ui.js';

export const meta = {
  id: 'wizard',
  name: 'Wizard',
  icon: '🧙',
  badge: 'Exact-Bid Trick EV',
  sub: '4P escalating-hand exact-bid trick-taker • 4 Wizards (always win) & 4 Jesters (always lose)',
  algo: 'Trump-Adjusted Exact-Bid & Overtrick-Avoidance EV Solver',
  rules: '60-card deck: 52 standard cards plus 4 Wizards (🧙 always win the trick; first Wizard played wins) and 4 Jesters (🃏 always lose). Each round deals 1 more card (Rounds 1–10). Bid the exact number of tricks you will win: hit your bid for +20 + 10×tricks; miss by k for −10×k!'
};

export const engine = (() => {
  const RANK_LABEL = { 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10', 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };

  let state = {
    round: 1,
    maxRounds: 10,
    hands: [[], [], [], []],
    trumpSuit: null,
    trumpCard: null,
    bids: [null, null, null, null],
    tricks: [0, 0, 0, 0],
    scores: [0, 0, 0, 0],
    trick: [], // [{ seat, card }]
    turn: 0,
    phase: 'idle', // idle | bid | play | round-over | done
    status: 'Click Start Game to play Wizard!',
    timer: null
  };

  function makeDeck() {
    const d = [];
    for (const s of SUITS) {
      for (let r = 2; r <= 14; r++) d.push({ type: 'std', suit: s, rank: r });
    }
    for (let i = 0; i < 4; i++) {
      d.push({ type: 'wizard', suit: 'W', rank: 99 });
      d.push({ type: 'jester', suit: 'J', rank: 0 });
    }
    return shuffle(d);
  }

  function cardText(c) {
    if (c.type === 'wizard') return '🧙 W';
    if (c.type === 'jester') return '🃏 J';
    return `${RANK_LABEL[c.rank]}${SUIT_SYM[c.suit]}`;
  }

  function estimateBid(hand, trump) {
    let ev = 0;
    for (const c of hand) {
      if (c.type === 'wizard') ev += 0.96;
      else if (c.type === 'jester') ev += 0.0;
      else if (trump && c.suit === trump) {
        if (c.rank >= 13) ev += 0.82;
        else if (c.rank >= 10) ev += 0.55;
        else ev += 0.28;
      } else {
        if (c.rank === 14) ev += 0.62;
        else if (c.rank === 13) ev += 0.32;
        else if (c.rank === 12) ev += 0.12;
      }
    }
    return Math.max(0, Math.min(hand.length, Math.round(ev)));
  }

  function startRound(r, resetScores = false) {
    clearTimeout(state.timer); clearHint();
    if (resetScores) state.scores = [0, 0, 0, 0];
    state.round = r;
    const deck = makeDeck();
    state.hands = Array.from({ length: 4 }, () => {
      const h = deck.splice(0, r);
      h.sort((a, b) => (a.type === 'wizard' ? 2 : a.type === 'jester' ? -1 : 0) - (b.type === 'wizard' ? 2 : b.type === 'jester' ? -1 : 0) || a.suit.localeCompare(b.suit) || a.rank - b.rank);
      return h;
    });
    state.trumpCard = deck.pop() || null;
    if (!state.trumpCard || state.trumpCard.type === 'jester') state.trumpSuit = null;
    else if (state.trumpCard.type === 'wizard') state.trumpSuit = SUITS[Math.floor(Math.random() * 4)];
    else state.trumpSuit = state.trumpCard.suit;

    state.bids = [null, null, null, null];
    state.tricks = [0, 0, 0, 0];
    state.trick = [];
    state.phase = 'bid';
    // Bots submit bids immediately; human bids via buttons
    for (let i = 1; i < 4; i++) state.bids[i] = estimateBid(state.hands[i], state.trumpSuit);
    state.turn = 0;
    state.status = `Round ${r}/${state.maxRounds} — Trump: ${state.trumpSuit ? SUIT_SYM[state.trumpSuit] : 'None'}. Place your exact bid (0–${r})!`;
    Sound.deal();
    pushLog(`🧙 Wizard Round ${r}: Trump is ${state.trumpSuit ? SUIT_SYM[state.trumpSuit] : 'No Trump'}.`);
    renderActiveGame();
    animateDeal(4, Math.min(4, r));
  }

  function leadSuitOf(trick) {
    for (const p of trick) {
      if (p.card.type === 'wizard') return null;
      if (p.card.type === 'std') return p.card.suit;
    }
    return null;
  }

  function isLegal(hand, idx) {
    const c = hand[idx];
    if (!c) return false;
    if (c.type === 'wizard' || c.type === 'jester') return true;
    const ls = leadSuitOf(state.trick);
    if (!ls) return true;
    const hasSuit = hand.some(x => x.type === 'std' && x.suit === ls);
    return !hasSuit || c.suit === ls;
  }

  function trickWinner(trick) {
    const firstWiz = trick.find(p => p.card.type === 'wizard');
    if (firstWiz) return firstWiz.seat;
    const ls = leadSuitOf(trick);
    if (!ls) return trick[0].seat; // all Jesters → first Jester wins
    let best = null;
    for (const p of trick) {
      if (p.card.type !== 'std') continue;
      const isT = state.trumpSuit && p.card.suit === state.trumpSuit;
      if (!best) { best = p; continue; }
      const bestT = state.trumpSuit && best.card.suit === state.trumpSuit;
      if (isT && !bestT) best = p;
      else if (isT && bestT && p.card.rank > best.card.rank) best = p;
      else if (!isT && !bestT && p.card.suit === ls && p.card.rank > best.card.rank) best = p;
    }
    return best ? best.seat : trick[0].seat;
  }

  function submitBid(b) {
    if (state.phase !== 'bid') return;
    state.bids[0] = Math.max(0, Math.min(state.round, Number(b) || 0));
    state.phase = 'play';
    state.turn = (state.round - 1) % 4;
    Sound.chip();
    pushLog(`Bids — You: ${state.bids[0]}, Bot 1: ${state.bids[1]}, Bot 2: ${state.bids[2]}, Bot 3: ${state.bids[3]}`);
    state.status = state.turn === 0 ? 'Your lead! Play a card.' : `Bot ${state.turn} leads...`;
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBot, 560);
  }

  function playCard(seatIdx, cardIdx) {
    if (state.phase !== 'play' || state.turn !== seatIdx) return;
    const h = state.hands[seatIdx];
    if (!isLegal(h, cardIdx)) return;
    const card = h.splice(cardIdx, 1)[0];
    state.trick.push({ seat: seatIdx, card });
    animateCardFlight(seatIdx, cardText(card), card.type === 'wizard');
    Sound.card();

    if (state.trick.length === 4) {
      const w = trickWinner(state.trick);
      state.tricks[w]++;
      pushLog(`Trick won by ${w === 0 ? 'You' : `Bot ${w}`} (${state.tricks[w]}/${state.bids[w]}).`);
      state.trick = [];
      if (state.hands[0].length === 0) {
        // Score round
        for (let i = 0; i < 4; i++) {
          const diff = Math.abs(state.tricks[i] - state.bids[i]);
          const delta = diff === 0 ? 20 + 10 * state.bids[i] : -10 * diff;
          state.scores[i] += delta;
        }
        const myDiff = Math.abs(state.tricks[0] - state.bids[0]);
        if (state.round >= state.maxRounds) {
          state.phase = 'done';
          const top = Math.max(...state.scores);
          const won = state.scores[0] === top;
          state.status = won ? `🏆 You won Wizard with ${state.scores[0]} pts!` : `🧙 Match complete! Your score: ${state.scores[0]} (Leader: ${top}).`;
          recordResult('wizard', won ? 'win' : 'loss');
          if (won) Sound.win(); else Sound.lose();
        } else {
          state.phase = 'round-over';
          state.status = `Round ${state.round} scored! You ${myDiff === 0 ? `hit your bid (+${20 + 10 * state.bids[0]})` : `missed by ${myDiff} (−${10 * myDiff})`}.`;
          if (myDiff === 0) Sound.win(); else Sound.lose();
        }
        renderActiveGame();
        return;
      }
      state.turn = w;
      state.status = w === 0 ? 'You won the trick! Lead next.' : `Bot ${w} won the trick...`;
      renderActiveGame();
      if (w !== 0) state.timer = setTimeout(runBot, 600);
      return;
    }

    state.turn = (seatIdx + 1) % 4;
    state.status = state.turn === 0 ? 'Your turn to follow!' : `Bot ${state.turn} playing...`;
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBot, 540);
  }

  function bestWizardCard(seatIdx) {
    const h = state.hands[seatIdx];
    const legal = h.map((c, i) => ({ c, i })).filter(x => isLegal(h, x.i));
    const needWin = state.tricks[seatIdx] < state.bids[seatIdx];
    let bestIdx = legal[0].i, bestVal = -1e9;
    for (const { c, i } of legal) {
      const sim = [...state.trick, { seat: seatIdx, card: c }];
      const winsNow = trickWinner(sim) === seatIdx;
      let val = 0;
      if (needWin) {
        if (winsNow) val = 40 - (c.type === 'wizard' ? 15 : c.rank); // win cheaply!
        else val = c.type === 'jester' ? 8 : (15 - c.rank); // dump low loser
      } else {
        // Avoid overtricks!
        if (!winsNow) val = 45 + (c.type === 'jester' ? 10 : c.rank); // safely shed high cards
        else val = -40 - (c.type === 'wizard' ? 20 : c.rank);
      }
      if (val > bestVal) { bestVal = val; bestIdx = i; }
    }
    return bestIdx;
  }

  function runBot() {
    if (state.phase !== 'play' || state.turn === 0) return;
    playCard(state.turn, bestWizardCard(state.turn));
  }

  function updateBrain() {
    const est = state.hands[0].length ? estimateBid(state.hands[0], state.trumpSuit) : 0;
    setBrainMetrics(`
      <div class="grid grid-cols-2 gap-2">
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-amber-300">R${state.round}/${state.maxRounds} · ${state.trumpSuit ? SUIT_SYM[state.trumpSuit] : 'No Trump'}</div><div class="text-[10px] text-slate-400">Round & Trump</div></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-emerald-300">${state.phase === 'bid' ? `Bid ${est}` : `${state.tricks[0]} / ${state.bids[0] ?? '–'}`}</div><div class="text-[10px] text-slate-400">${state.phase === 'bid' ? 'Solver Bid EV' : 'Tricks / Bid'}</div></div>
      </div>
    `);
  }

  function getHint() {
    if (state.phase === 'bid') return { html: `Optimal exact bid: <strong>${estimateBid(state.hands[0], state.trumpSuit)}</strong> tricks.` };
    if (state.phase === 'round-over') return { html: 'Click <strong>Next Round</strong>.' };
    if (state.phase !== 'play') return { html: 'Click <strong>New Match</strong>.' };
    if (state.turn !== 0) return { html: 'Wait for bots.' };
    const i = bestWizardCard(0);
    return { html: `Optimal EV card: <strong>${cardText(state.hands[0][i])}</strong>.`, cardIdx: i };
  }

  function botPlayTurn() {
    if (state.phase === 'idle' || state.phase === 'done') { startRound(1, true); return; }
    if (state.phase === 'round-over') { startRound(state.round + 1, false); return; }
    if (state.phase === 'bid') { submitBid(estimateBid(state.hands[0], state.trumpSuit)); return; }
    if (state.turn === 0) playCard(0, bestWizardCard(0));
  }

  function onAction(a, idx) {
    if (a === 'wz-new') startRound(1, true);
    else if (a === 'wz-next') startRound(state.round + 1, false);
    else if (a === 'wz-bid') submitBid(idx);
    else if (a === 'wz-play') playCard(0, idx);
  }

  function render() {
    const myHand = state.hands[0] || [];
    return `
      <div class="flex flex-col gap-3 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex items-center gap-2">
            <span class="text-[11px] font-bold text-amber-300">Your Score: ${state.scores[0]}</span>
            <button data-action="wz-new" class="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold">New Match</button>
          </div>
        </div>
        ${renderOvalTable({
          seats: [1, 2, 3].map(i => ({
            seatIdx: i,
            name: `Bot ${i}`,
            badge: `<span class="px-1 rounded bg-slate-800 text-amber-300 text-[9px] font-bold">${state.scores[i]} pts</span>`,
            sub: `Bid ${state.bids[i] ?? '–'} · Won ${state.tricks[i]}`,
            active: state.phase === 'play' && state.turn === i
          })),
          centerHtml: `
            <div class="flex flex-col items-center gap-2">
              <div class="text-[10px] font-bold uppercase text-amber-300">Round ${state.round} · Trump: ${state.trumpSuit ? SUIT_SYM[state.trumpSuit] : 'None'}</div>
              <div class="flex gap-1.5 min-h-[42px] items-center">
                ${state.trick.length ? state.trick.map(p => `<div class="px-2.5 py-1.5 rounded-lg bg-white text-slate-950 font-black text-xs shadow border ${p.card.type === 'std' && isRed(p.card.suit) ? 'text-rose-600' : ''}">${cardText(p.card)}</div>`).join('') : '<span class="text-xs text-emerald-200/70">Awaiting lead...</span>'}
              </div>
            </div>
          `
        })}
        <div class="flex flex-col items-center gap-2">
          <div class="flex flex-wrap justify-center gap-1.5 min-h-[68px] items-center">
            ${myHand.map((c, i) => {
              const ok = state.phase === 'play' && state.turn === 0 && isLegal(myHand, i);
              const cls = c.type === 'wizard' ? 'bg-gradient-to-b from-indigo-500 to-purple-800 text-white border-indigo-300'
                : c.type === 'jester' ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 border-amber-100'
                : `bg-white ${isRed(c.suit) ? 'text-rose-600' : 'text-slate-900'} border-slate-300`;
              return `<button data-action="${ok ? 'wz-play' : ''}" data-idx="${i}" class="px-3 py-3 rounded-xl border-2 font-black text-sm shadow transition ${cls} ${ok ? 'hover:-translate-y-1.5 cursor-pointer' : 'opacity-65'}">${cardText(c)}</button>`;
            }).join('')}
          </div>
          <div class="flex flex-wrap justify-center gap-1.5">
            ${state.phase === 'idle' || state.phase === 'done'
              ? `<button data-action="wz-new" class="px-6 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold">Start Wizard Match</button>`
              : state.phase === 'round-over'
                ? `<button data-action="wz-next" class="px-6 py-2 rounded-xl bg-emerald-500 text-slate-950 text-sm font-bold">Deal Round ${state.round + 1}</button>`
                : state.phase === 'bid'
                  ? Array.from({ length: state.round + 1 }, (_, b) => `<button data-action="wz-bid" data-idx="${b}" class="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black">Bid ${b}</button>`).join('')
                  : `<span class="text-xs text-slate-300">Your Bid: <strong>${state.bids[0]}</strong> · Won: <strong>${state.tricks[0]}</strong></span>`}
          </div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
