import { Sound } from '../core/sound.js';
import {
  SUITS, SUIT_SYM, SUIT_ORDER, RANK_LABEL,
  makeDeck, shuffle, cardKey, cardName, isRed,
  sortHandBySuit, renderCard, sampleVoidConsistentHands
} from '../core/cards.js';
import {
  getHintCardIdx, recordResult, pushLog, showToast,
  showHint, clearHint, renderActiveGame, setBrainMetrics
} from '../core/ui.js';

export const meta = {
  id: 'euchre',
  name: 'Euchre',
  icon: '⚜️',
  badge: '24-World Bower PIMC',
  sub: '2v2 24-card partnership trick-taking · Right & Left Bowers',
  algo: '24-World Void-Consistent PIMC + Right/Left Bower Bidding & Rollout Policy',
  rules: '24-card deck (9–A). You & North vs. East & West. Bid to name Trump from the upcard (Round 1) or any other suit (Round 2). Right Bower (J of trump) is highest, Left Bower (J of same color) is 2nd highest and counts as Trump suit! Makers score +1 (3–4 tricks) or +2 (5 tricks); Defenders score +2 for a Euchre (3+ tricks).'
};

export const engine = (() => {
  const SEATS = ['You', 'East', 'North (Partner)', 'West'];
  const SAME_COLOR = { S: 'C', C: 'S', H: 'D', D: 'H' };

  const state = {
    hands: [[], [], [], []],
    upcard: null,
    dealer: 3,
    turn: 0,
    trump: null,
    makerTeam: null, // 0 = You/North, 1 = East/West
    bidRound: 1,
    phase: 'idle', // idle | bid1 | bid2 | dealerDiscard | play | done
    trick: [],
    tricksWon: [0, 0],
    score: [0, 0],
    playedSet: new Set(),
    voids: [new Set(), new Set(), new Set(), new Set()],
    status: 'Click Deal Hand to start Euchre (first to 10 pts).',
    timer: null
  };

  function effSuit(c, trump) {
    if (!trump) return c.s;
    if (c.r === 11 && c.s === SAME_COLOR[trump]) return trump;
    return c.s;
  }

  function cardPower(c, trump, leadSuit) {
    if (c.r === 11 && c.s === trump) return 100; // Right Bower
    if (c.r === 11 && c.s === SAME_COLOR[trump]) return 99; // Left Bower
    const es = effSuit(c, trump);
    if (es === trump) return 50 + c.r;
    if (es === leadSuit) return 20 + c.r;
    return c.r;
  }

  function legalMoves(hand, leadSuit, trump) {
    if (!leadSuit) return hand.map((_, i) => i);
    const matching = [];
    hand.forEach((c, i) => { if (effSuit(c, trump) === leadSuit) matching.push(i); });
    return matching.length ? matching : hand.map((_, i) => i);
  }

  function handStrengthForTrump(hand, suit) {
    let pts = 0;
    for (const c of hand) {
      if (c.r === 11 && c.s === suit) pts += 4.2;
      else if (c.r === 11 && c.s === SAME_COLOR[suit]) pts += 3.3;
      else if (c.s === suit) pts += (c.r === 14 ? 2.6 : c.r === 13 ? 1.9 : c.r === 12 ? 1.4 : 0.9);
      else if (c.r === 14) pts += 1.3;
    }
    return pts;
  }

  function trickWinner(trick, trump) {
    const leadSuit = effSuit(trick[0].card, trump);
    let best = trick[0];
    let bestP = cardPower(best.card, trump, leadSuit);
    for (let i = 1; i < trick.length; i++) {
      const p = cardPower(trick[i].card, trump, leadSuit);
      if (p > bestP) { bestP = p; best = trick[i]; }
    }
    return best.seat;
  }

  function rolloutChooseCard(hand, trick, seat, trump) {
    const leadSuit = trick.length ? effSuit(trick[0].card, trump) : null;
    const legal = legalMoves(hand, leadSuit, trump);
    if (legal.length === 1) return legal[0];
    const team = seat % 2;
    if (!trick.length) {
      // Lead highest trump or off-suit Ace
      let best = legal[0], bestScore = -999;
      for (const i of legal) {
        const c = hand[i];
        const s = (c.r === 11 && c.s === trump) ? 30 : (c.r === 14 && effSuit(c, trump) !== trump) ? 25 : cardPower(c, trump, effSuit(c, trump));
        if (s > bestScore) { bestScore = s; best = i; }
      }
      return best;
    }
    const curWin = trickWinner(trick, trump);
    const partnerWinning = (curWin % 2) === team;
    if (partnerWinning && trick.length === 3) {
      // Duck lowest
      return legal.reduce((a, b) => cardPower(hand[a], trump, leadSuit) < cardPower(hand[b], trump, leadSuit) ? a : b);
    }
    const curBestP = Math.max(...trick.map(t => cardPower(t.card, trump, leadSuit)));
    const winners = legal.filter(i => cardPower(hand[i], trump, leadSuit) > curBestP);
    if (winners.length) {
      return winners.reduce((a, b) => cardPower(hand[a], trump, leadSuit) < cardPower(hand[b], trump, leadSuit) ? a : b);
    }
    return legal.reduce((a, b) => cardPower(hand[a], trump, leadSuit) < cardPower(hand[b], trump, leadSuit) ? a : b);
  }

  function solvePIMC(seat) {
    const hand = state.hands[seat];
    const leadSuit = state.trick.length ? effSuit(state.trick[0].card, state.trump) : null;
    const legal = legalMoves(hand, leadSuit, state.trump);
    if (legal.length === 1) return { bestIdx: legal[0], evals: [{ idx: legal[0], card: hand[legal[0]], ev: 0 }] };

    const WORLDS = 24;
    const handSizes = state.hands.map(h => h.length);
    const myTeam = seat % 2;
    const scores = new Float64Array(legal.length);

    for (let w = 0; w < WORLDS; w++) {
      const baseHands = sampleVoidConsistentHands(seat, hand, handSizes, state.playedSet, state.voids, 9);
      for (let li = 0; li < legal.length; li++) {
        const hands = baseHands.map(h => h.slice());
        const simTrick = state.trick.map(t => ({ ...t }));
        const card = hands[seat].splice(legal[li], 1)[0];
        simTrick.push({ seat, card });
        let curTurn = (seat + 1) % 4;
        let myTricks = 0;

        while (simTrick.length < 4) {
          const ci = rolloutChooseCard(hands[curTurn], simTrick, curTurn, state.trump);
          simTrick.push({ seat: curTurn, card: hands[curTurn].splice(ci, 1)[0] });
          curTurn = (curTurn + 1) % 4;
        }
        let leader = trickWinner(simTrick, state.trump);
        if (leader % 2 === myTeam) myTricks++;

        while (hands[leader].length > 0) {
          const t = [];
          let s = leader;
          for (let k = 0; k < 4; k++) {
            const ci = rolloutChooseCard(hands[s], t, s, state.trump);
            t.push({ seat: s, card: hands[s].splice(ci, 1)[0] });
            s = (s + 1) % 4;
          }
          leader = trickWinner(t, state.trump);
          if (leader % 2 === myTeam) myTricks++;
        }
        scores[li] += myTricks;
      }
    }

    const evals = legal.map((idx, li) => ({ idx, card: hand[idx], ev: scores[li] / WORLDS }))
      .sort((a, b) => b.ev - a.ev);
    return { bestIdx: evals[0].idx, evals };
  }

  function dealHand() {
    clearTimeout(state.timer);
    clearHint();
    const deck = makeDeck(1, 9);
    state.hands = [[], [], [], []];
    for (let i = 0; i < 5; i++) for (let s = 0; s < 4; s++) state.hands[s].push(deck.pop());
    for (let s = 0; s < 4; s++) state.hands[s] = sortHandBySuit(state.hands[s]);
    state.upcard = deck.pop();
    state.dealer = (state.dealer + 1) % 4;
    state.turn = (state.dealer + 1) % 4;
    state.trump = null;
    state.makerTeam = null;
    state.bidRound = 1;
    state.trick = [];
    state.tricksWon = [0, 0];
    state.playedSet = new Set();
    state.voids = [new Set(), new Set(), new Set(), new Set()];
    state.phase = 'bid1';
    state.status = `Upcard is ${cardName(state.upcard)}. ${SEATS[state.turn]} to Order Up or Pass.`;
    Sound.card();
    pushLog(`Euchre hand dealt. Upcard: ${cardName(state.upcard)}, Dealer: ${SEATS[state.dealer]}.`);
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBotStep, 500);
  }

  function orderUp(seat) {
    state.trump = state.upcard.s;
    state.makerTeam = seat % 2;
    pushLog(`${SEATS[seat]} ordered up ${SUIT_SYM[state.trump]} (Trump)!`);
    state.hands[state.dealer].push(state.upcard);
    if (state.dealer === 0) {
      state.phase = 'dealerDiscard';
      state.turn = 0;
      state.status = `You picked up ${cardName(state.upcard)}. Click 1 card to discard.`;
      renderActiveGame();
    } else {
      // Bot dealer drops weakest non-trump
      const h = state.hands[state.dealer];
      let dropIdx = 0, minP = 999;
      h.forEach((c, i) => { const p = cardPower(c, state.trump, 'X'); if (p < minP) { minP = p; dropIdx = i; } });
      h.splice(dropIdx, 1);
      startTrickPlay();
    }
  }

  function callTrump2(seat, suit) {
    state.trump = suit;
    state.makerTeam = seat % 2;
    pushLog(`${SEATS[seat]} called ${SUIT_SYM[suit]} as Trump!`);
    startTrickPlay();
  }

  function passBid(seat) {
    pushLog(`${SEATS[seat]} passed.`);
    if (seat === state.dealer) {
      if (state.bidRound === 1) {
        state.bidRound = 2;
        state.phase = 'bid2';
        state.turn = (state.dealer + 1) % 4;
        state.status = `Round 2 Bidding: Call any suit other than ${SUIT_SYM[state.upcard.s]} or Pass.`;
      } else {
        // Stick the dealer: pick best other suit
        const others = SUITS.filter(s => s !== state.upcard.s);
        const bestS = others.sort((a, b) => handStrengthForTrump(state.hands[seat], b) - handStrengthForTrump(state.hands[seat], a))[0];
        callTrump2(seat, bestS);
        return;
      }
    } else {
      state.turn = (seat + 1) % 4;
      state.status = `${SEATS[state.turn]} to bid...`;
    }
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBotStep, 450);
  }

  function startTrickPlay() {
    state.phase = 'play';
    state.turn = (state.dealer + 1) % 4;
    state.trick = [];
    state.status = `Trump is ${SUIT_SYM[state.trump]} (Makers: ${state.makerTeam === 0 ? 'You & North' : 'East & West'}). ${SEATS[state.turn]} leads.`;
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBotStep, 450);
  }

  function playCard(seat, idx) {
    const hand = state.hands[seat];
    const leadSuit = state.trick.length ? effSuit(state.trick[0].card, state.trump) : null;
    const legal = legalMoves(hand, leadSuit, state.trump);
    if (!legal.includes(idx)) { if (seat === 0) showToast('Must follow lead suit (remember Left Bower is Trump!).'); return; }
    const [card] = hand.splice(idx, 1);
    if (leadSuit && effSuit(card, state.trump) !== leadSuit) state.voids[seat].add(leadSuit);
    state.playedSet.add(cardKey(card));
    state.trick.push({ seat, card });
    clearHint();
    Sound.card();

    if (state.trick.length === 4) {
      const winner = trickWinner(state.trick, state.trump);
      state.tricksWon[winner % 2]++;
      state.status = `${SEATS[winner]} won the trick!`;
      renderActiveGame();
      state.timer = setTimeout(() => {
        state.trick = [];
        if (state.hands[0].length === 0) finishHand();
        else {
          state.turn = winner;
          state.status = `${SEATS[winner]} leads next trick.`;
          renderActiveGame();
          if (state.turn !== 0) state.timer = setTimeout(runBotStep, 450);
        }
      }, 650);
    } else {
      state.turn = (seat + 1) % 4;
      renderActiveGame();
      if (state.turn !== 0) state.timer = setTimeout(runBotStep, 420);
    }
  }

  function finishHand() {
    state.phase = 'done';
    const makerTricks = state.tricksWon[state.makerTeam];
    let msg = '';
    if (makerTricks === 5) {
      state.score[state.makerTeam] += 2;
      msg = `March! ${state.makerTeam === 0 ? 'You & North' : 'East & West'} took all 5 tricks (+2 pts).`;
    } else if (makerTricks >= 3) {
      state.score[state.makerTeam] += 1;
      msg = `${state.makerTeam === 0 ? 'You & North' : 'East & West'} made trump (${makerTricks} tricks, +1 pt).`;
    } else {
      const def = 1 - state.makerTeam;
      state.score[def] += 2;
      msg = `EUCHRED! ${def === 0 ? 'You & North' : 'East & West'} stopped the makers (+2 pts)!`;
    }
    const weWonHand = (makerTricks >= 3 && state.makerTeam === 0) || (makerTricks < 3 && state.makerTeam === 1);
    recordResult('euchre', weWonHand ? 'win' : 'loss');
    state.status = msg;
    pushLog(`Euchre hand ended: ${msg} Score ${state.score[0]}-${state.score[1]}.`);
    renderActiveGame();
  }

  function runBotStep() {
    const s = state.turn;
    if (state.phase === 'bid1') {
      const str = handStrengthForTrump(state.hands[s], state.upcard.s) + (s % 2 === state.dealer % 2 ? 1.1 : -0.6);
      if (str >= 7.2) orderUp(s);
      else passBid(s);
    } else if (state.phase === 'bid2') {
      const others = SUITS.filter(su => su !== state.upcard.s);
      const best = others.map(su => ({ su, str: handStrengthForTrump(state.hands[s], su) })).sort((a, b) => b.str - a.str)[0];
      if (best.str >= 7.4 || s === state.dealer) callTrump2(s, best.su);
      else passBid(s);
    } else if (state.phase === 'play') {
      const { bestIdx } = solvePIMC(s);
      playCard(s, bestIdx);
    }
  }

  function updateBrain() {
    if (state.phase === 'idle') {
      setBrainMetrics('<div class="text-slate-400">Deal Euchre to inspect Bower-aware Bidding & 24-World PIMC Trick EV.</div>');
      return;
    }
    let html = `
      <div class="flex justify-between"><span class="text-slate-400">Match Score</span><span class="font-bold text-amber-300">Us ${state.score[0]} – ${state.score[1]} Them</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Trump</span><span class="font-bold text-emerald-300">${state.trump ? SUIT_SYM[state.trump] : 'Bidding'}</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Tricks Won</span><span class="font-bold">Us ${state.tricksWon[0]} – ${state.tricksWon[1]} Them</span></div>
    `;
    if (state.phase === 'play' && state.turn === 0) {
      const { evals } = solvePIMC(0);
      html += '<div class="mt-2 pt-2 border-t border-slate-800 space-y-1"><div class="text-[11px] text-slate-400 font-semibold">24-World PIMC Expected Remaining Tricks</div>' +
        evals.slice(0, 4).map((e, i) => `<div class="flex justify-between ${i === 0 ? 'text-amber-300 font-bold' : 'text-slate-300'}"><span>${cardName(e.card)}</span><span>${e.ev.toFixed(2)} tricks</span></div>`).join('') + '</div>';
    }
    setBrainMetrics(html);
  }

  function getHint() {
    if (state.phase === 'idle' || state.phase === 'done') return { html: 'Click <strong>Deal Hand</strong> to start Euchre.' };
    if (state.turn !== 0) return { html: 'Waiting for bots...' };
    if (state.phase === 'bid1') {
      const str = handStrengthForTrump(state.hands[0], state.upcard.s);
      return { html: str >= 7.0 ? `Optimal Bid: <strong>Order Up ${SUIT_SYM[state.upcard.s]}</strong> (hand strength ${str.toFixed(1)}).` : `Optimal Bid: <strong>Pass</strong> (strength ${str.toFixed(1)} < 7.0).` };
    }
    if (state.phase === 'bid2') {
      const others = SUITS.filter(s => s !== state.upcard.s);
      const best = others.map(s => ({ s, str: handStrengthForTrump(state.hands[0], s) })).sort((a, b) => b.str - a.str)[0];
      return { html: best.str >= 7.2 || state.dealer === 0 ? `Optimal Bid: <strong>Call ${SUIT_SYM[best.s]}</strong> (strength ${best.str.toFixed(1)}).` : `Optimal Bid: <strong>Pass</strong>.` };
    }
    if (state.phase === 'dealerDiscard') {
      let dropIdx = 0, minP = 999;
      state.hands[0].forEach((c, i) => { const p = cardPower(c, state.trump, 'X'); if (p < minP) { minP = p; dropIdx = i; } });
      return { html: `Optimal Discard: <strong>${cardName(state.hands[0][dropIdx])}</strong> (lowest off-suit card).`, cardIdx: dropIdx };
    }
    const { bestIdx, evals } = solvePIMC(0);
    return { html: `24-World PIMC Optimal Play: <strong>${cardName(state.hands[0][bestIdx])}</strong> (${evals[0].ev.toFixed(2)} expected tricks).`, cardIdx: bestIdx };
  }

  function botPlayTurn() {
    if (state.phase === 'idle' || state.phase === 'done') { dealHand(); return; }
    if (state.turn !== 0) return;
    if (state.phase === 'bid1') {
      if (handStrengthForTrump(state.hands[0], state.upcard.s) >= 7.0) orderUp(0);
      else passBid(0);
    } else if (state.phase === 'bid2') {
      const others = SUITS.filter(s => s !== state.upcard.s);
      const best = others.map(s => ({ s, str: handStrengthForTrump(state.hands[0], s) })).sort((a, b) => b.str - a.str)[0];
      if (best.str >= 7.2 || state.dealer === 0) callTrump2(0, best.s);
      else passBid(0);
    } else if (state.phase === 'dealerDiscard') {
      let dropIdx = 0, minP = 999;
      state.hands[0].forEach((c, i) => { const p = cardPower(c, state.trump, 'X'); if (p < minP) { minP = p; dropIdx = i; } });
      state.hands[0].splice(dropIdx, 1);
      startTrickPlay();
    } else if (state.phase === 'play') {
      const { bestIdx } = solvePIMC(0);
      playCard(0, bestIdx);
    }
  }

  function onAction(act, idx) {
    if (act === 'eu-deal') dealHand();
    else if (act === 'eu-order' && state.phase === 'bid1' && state.turn === 0) orderUp(0);
    else if (act === 'eu-pass' && (state.phase === 'bid1' || state.phase === 'bid2') && state.turn === 0) passBid(0);
    else if (act.startsWith('eu-call-') && state.phase === 'bid2' && state.turn === 0) callTrump2(0, act.slice(-1));
    else if (act === 'eu-play' && state.turn === 0) {
      if (state.phase === 'dealerDiscard') {
        state.hands[0].splice(idx, 1);
        startTrickPlay();
      } else if (state.phase === 'play') playCard(0, idx);
    }
  }

  function render() {
    const leadSuit = state.trick.length ? effSuit(state.trick[0].card, state.trump) : null;
    const legal = state.phase === 'play' && state.turn === 0 ? new Set(legalMoves(state.hands[0], leadSuit, state.trump)) : new Set();

    const trickHtml = state.trick.length
      ? state.trick.map(t => `<div class="flex flex-col items-center gap-1"><span class="text-[10px] text-slate-300 font-semibold">${SEATS[t.seat]}</span>${renderCard(t.card, { small: true })}</div>`).join('')
      : (state.phase === 'bid1' || state.phase === 'bid2') && state.upcard
        ? `<div class="flex flex-col items-center gap-1"><span class="text-[10px] text-amber-300 font-semibold uppercase">Upcard</span>${renderCard(state.upcard, { small: true })}</div>`
        : '<div class="text-xs text-slate-400 italic py-6">Waiting for lead...</div>';

    let controls = '';
    if (state.phase === 'idle' || state.phase === 'done') {
      controls = `<button data-action="eu-deal" class="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold">Deal Hand</button>`;
    } else if (state.phase === 'bid1' && state.turn === 0) {
      controls = `
        <button data-action="eu-order" class="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold">Order Up ${SUIT_SYM[state.upcard.s]}</button>
        <button data-action="eu-pass" class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold">Pass</button>
      `;
    } else if (state.phase === 'bid2' && state.turn === 0) {
      const others = SUITS.filter(s => s !== state.upcard.s);
      controls = others.map(s => `<button data-action="eu-call-${s}" class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-amber-400/30 text-sm font-bold ${s === 'H' || s === 'D' ? 'text-rose-400' : 'text-slate-100'}">Call ${SUIT_SYM[s]}</button>`).join('') +
        (state.dealer !== 0 ? `<button data-action="eu-pass" class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold">Pass</button>` : '');
    }

    return `
      <div class="flex flex-col gap-4 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex gap-2 text-xs">
            <span class="px-2.5 py-1 rounded-full bg-slate-950/70 border border-emerald-500/30">Score <strong class="text-amber-300">${state.score[0]}–${state.score[1]}</strong></span>
            <span class="px-2.5 py-1 rounded-full bg-slate-950/70 border border-emerald-500/30">Trump <strong>${state.trump ? SUIT_SYM[state.trump] : '—'}</strong></span>
            <span class="px-2.5 py-1 rounded-full bg-slate-950/70 border border-emerald-500/30">Tricks <strong>${state.tricksWon[0]}–${state.tricksWon[1]}</strong></span>
          </div>
        </div>

        <div class="grid grid-cols-3 gap-2 text-center text-xs">
          ${[1, 2, 3].map(s => `<div class="bg-slate-950/55 border ${state.turn === s ? 'border-amber-400' : 'border-emerald-500/20'} rounded-xl py-2 px-2"><div class="font-bold text-slate-200">${SEATS[s]}</div><div class="text-slate-400">${state.hands[s].length} cards ${state.dealer === s ? '· Dealer' : ''}</div></div>`).join('')}
        </div>

        <div class="flex flex-col items-center justify-center gap-3 py-4 bg-slate-950/35 rounded-2xl border border-emerald-500/20">
          <div class="flex flex-wrap justify-center gap-3">${trickHtml}</div>
          ${controls ? `<div class="flex flex-wrap justify-center gap-2 mt-1">${controls}</div>` : ''}
        </div>

        <div>
          <div class="text-xs text-slate-300 mb-2 font-semibold">Your Hand (${state.hands[0].length}) ${state.dealer === 0 ? '· Dealer' : ''}</div>
          <div class="flex flex-wrap justify-center gap-2">
            ${state.hands[0].map((c, i) => {
              const playable = (state.phase === 'dealerDiscard' && state.turn === 0) || (state.phase === 'play' && state.turn === 0 && legal.has(i));
              const dim = state.phase === 'play' && state.turn === 0 && !legal.has(i);
              return renderCard(c, { playable, dim, hint: getHintCardIdx() === i, action: playable ? 'eu-play' : '', idx: i });
            }).join('')}
          </div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
