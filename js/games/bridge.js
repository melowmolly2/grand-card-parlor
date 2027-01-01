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
  id: 'bridge',
  name: 'Minibridge',
  icon: '🌉',
  badge: '24-World PIMC',
  sub: 'Declarer play · Play both South & face-up Dummy (North) to make contract',
  algo: '24-World Void-Consistent PIMC Trick-Taking Solver (Declarer + Dummy Control)',
  rules: 'You are Declarer (South) and also play Dummy (North, laid face-up) against East & West bots. High Card Points (A=4, K=3, Q=2, J=1) set the contract & trump suit (or No Trump). Win at least your target tricks (6 + level) to make the contract!'
};

export const engine = (() => {
  const SEATS = ['South (You)', 'West', 'North (Dummy)', 'East'];
  const state = {
    hands: [[], [], [], []],
    trump: 'NT', // 'S','H','D','C','NT'
    targetTricks: 7,
    contractLabel: '1NT',
    turn: 1, // West leads first
    trick: [],
    tricksWon: [0, 0], // [NS, EW]
    playedSet: new Set(),
    voids: [new Set(), new Set(), new Set(), new Set()],
    phase: 'idle',
    status: 'Click Deal Contract to play Minibridge Declarer Play.',
    timer: null
  };

  function hcp(hand) {
    return hand.reduce((s, c) => s + (c.r === 14 ? 4 : c.r === 13 ? 3 : c.r === 12 ? 2 : c.r === 11 ? 1 : 0), 0);
  }

  function cardPower(c, trump, leadSuit) {
    if (trump !== 'NT' && c.s === trump) return 40 + c.r;
    if (c.s === leadSuit) return 20 + c.r;
    return c.r;
  }

  function legalMoves(hand, leadSuit) {
    if (!leadSuit) return hand.map((_, i) => i);
    const same = [];
    hand.forEach((c, i) => { if (c.s === leadSuit) same.push(i); });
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

  function rolloutChoose(hand, trick, seat, trump) {
    const ls = trick.length ? trick[0].card.s : null;
    const legal = legalMoves(hand, ls);
    if (legal.length === 1) return legal[0];
    const team = seat % 2;
    if (!trick.length) {
      return legal.reduce((a, b) => hand[a].r > hand[b].r ? a : b);
    }
    const curW = trickWinner(trick, trump);
    const curP = Math.max(...trick.map(t => cardPower(t.card, trump, ls)));
    if (curW % 2 === team && trick.length === 3) {
      return legal.reduce((a, b) => cardPower(hand[a], trump, ls) < cardPower(hand[b], trump, ls) ? a : b);
    }
    const winners = legal.filter(i => cardPower(hand[i], trump, ls) > curP);
    if (winners.length) return winners.reduce((a, b) => cardPower(hand[a], trump, ls) < cardPower(hand[b], trump, ls) ? a : b);
    return legal.reduce((a, b) => cardPower(hand[a], trump, ls) < cardPower(hand[b], trump, ls) ? a : b);
  }

  function solvePIMC(seat) {
    const hand = state.hands[seat];
    const ls = state.trick.length ? state.trick[0].card.s : null;
    const legal = legalMoves(hand, ls);
    if (legal.length === 1) return { bestIdx: legal[0], evals: [{ idx: legal[0], card: hand[legal[0]], ev: 0 }] };
    const WORLDS = 18;
    const sizes = state.hands.map(h => h.length);
    const myTeam = seat % 2;
    const scores = new Float64Array(legal.length);

    for (let w = 0; w < WORLDS; w++) {
      const base = sampleVoidConsistentHands(seat, hand, sizes, state.playedSet, state.voids);
      // Dummy (seat 2) is open information!
      if (seat !== 2) base[2] = state.hands[2].slice();
      for (let li = 0; li < legal.length; li++) {
        const hands = base.map(h => h.slice());
        const t = state.trick.map(x => ({ ...x }));
        t.push({ seat, card: hands[seat].splice(legal[li], 1)[0] });
        let cur = (seat + 1) % 4;
        let won = 0;
        while (t.length < 4) {
          const ci = rolloutChoose(hands[cur], t, cur, state.trump);
          t.push({ seat: cur, card: hands[cur].splice(ci, 1)[0] });
          cur = (cur + 1) % 4;
        }
        let leader = trickWinner(t, state.trump);
        if (leader % 2 === myTeam) won++;
        // Roll out up to 5 remaining tricks for speed
        let steps = 0;
        while (hands[leader].length > 0 && steps < 5) {
          const nt = [];
          let s = leader;
          for (let k = 0; k < 4; k++) {
            const ci = rolloutChoose(hands[s], nt, s, state.trump);
            nt.push({ seat: s, card: hands[s].splice(ci, 1)[0] });
            s = (s + 1) % 4;
          }
          leader = trickWinner(nt, state.trump);
          if (leader % 2 === myTeam) won++;
          steps++;
        }
        scores[li] += won;
      }
    }
    const evals = legal.map((idx, li) => ({ idx, card: hand[idx], ev: scores[li] / WORLDS })).sort((a, b) => b.ev - a.ev);
    return { bestIdx: evals[0].idx, evals };
  }

  function deal() {
    clearTimeout(state.timer);
    clearHint();
    // Ensure NS has declarer-worthy hand (>= 21 HCP) so user plays declarer
    let hands;
    for (let tries = 0; tries < 20; tries++) {
      const deck = makeDeck(1);
      hands = [[], [], [], []];
      for (let i = 0; i < 13; i++) for (let s = 0; s < 4; s++) hands[s].push(deck.pop());
      if (hcp(hands[0]) + hcp(hands[2]) >= 21) break;
    }
    for (let s = 0; s < 4; s++) state.hands[s] = sortHandBySuit(hands[s]);
    const nsHcp = hcp(state.hands[0]) + hcp(state.hands[2]);
    // Find 8+ card fit for trump, else NT
    const suitCounts = SUITS.map(su => ({
      su,
      cnt: state.hands[0].filter(c => c.s === su).length + state.hands[2].filter(c => c.s === su).length
    })).sort((a, b) => b.cnt - a.cnt);
    state.trump = suitCounts[0].cnt >= 8 ? suitCounts[0].su : 'NT';
    const level = nsHcp >= 30 ? 4 : nsHcp >= 26 ? 3 : nsHcp >= 23 ? 2 : 1;
    state.targetTricks = 6 + level;
    state.contractLabel = `${level}${state.trump === 'NT' ? 'NT' : SUIT_SYM[state.trump]}`;
    state.trick = [];
    state.tricksWon = [0, 0];
    state.playedSet = new Set();
    state.voids = [new Set(), new Set(), new Set(), new Set()];
    state.turn = 1; // West opening lead
    state.phase = 'play';
    state.status = `Contract: ${state.contractLabel} (Need ${state.targetTricks} tricks · Combined ${nsHcp} HCP). West leads...`;
    Sound.card();
    pushLog(`Minibridge dealt: Contract ${state.contractLabel} (${nsHcp} HCP, target ${state.targetTricks} tricks).`);
    renderActiveGame();
    state.timer = setTimeout(runBotStep, 500);
  }

  function playCard(seat, idx) {
    const hand = state.hands[seat];
    const ls = state.trick.length ? state.trick[0].card.s : null;
    const legal = legalMoves(hand, ls);
    if (!legal.includes(idx)) { if (seat === 0 || seat === 2) showToast('Must follow lead suit.'); return; }
    const [card] = hand.splice(idx, 1);
    if (ls && card.s !== ls) state.voids[seat].add(ls);
    state.playedSet.add(cardKey(card));
    state.trick.push({ seat, card });
    clearHint();
    Sound.card();

    if (state.trick.length === 4) {
      const winner = trickWinner(state.trick, state.trump);
      state.tricksWon[winner % 2]++;
      state.status = `${SEATS[winner]} wins the trick! (NS ${state.tricksWon[0]} / ${state.targetTricks})`;
      renderActiveGame();
      state.timer = setTimeout(() => {
        state.trick = [];
        if (state.hands[0].length === 0) {
          state.phase = 'done';
          const made = state.tricksWon[0] >= state.targetTricks;
          recordResult('bridge', made ? 'win' : 'loss');
          state.status = made
            ? `Contract ${state.contractLabel} MADE! (${state.tricksWon[0]} tricks)`
            : `Contract ${state.contractLabel} DOWN ${state.targetTricks - state.tricksWon[0]} (${state.tricksWon[0]}/${state.targetTricks}).`;
          pushLog(state.status);
          renderActiveGame();
        } else {
          state.turn = winner;
          state.status = (winner === 0 || winner === 2) ? `Your play from ${SEATS[winner]}.` : `${SEATS[winner]} to lead...`;
          renderActiveGame();
          if (state.turn === 1 || state.turn === 3) state.timer = setTimeout(runBotStep, 420);
        }
      }, 600);
    } else {
      state.turn = (seat + 1) % 4;
      state.status = (state.turn === 0 || state.turn === 2) ? `Your play from ${SEATS[state.turn]}.` : `${SEATS[state.turn]} thinking...`;
      renderActiveGame();
      if (state.turn === 1 || state.turn === 3) state.timer = setTimeout(runBotStep, 380);
    }
  }

  function runBotStep() {
    if (state.phase !== 'play' || (state.turn !== 1 && state.turn !== 3)) return;
    const { bestIdx } = solvePIMC(state.turn);
    playCard(state.turn, bestIdx);
  }

  function updateBrain() {
    if (state.phase === 'idle') {
      setBrainMetrics('<div class="text-slate-400">Deal Minibridge to inspect PIMC Declarer Play EV.</div>');
      return;
    }
    let html = `
      <div class="flex justify-between"><span class="text-slate-400">Contract</span><span class="font-bold text-amber-300">${state.contractLabel} (Need ${state.targetTricks})</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Tricks Won</span><span class="font-bold text-emerald-300">NS ${state.tricksWon[0]} – ${state.tricksWon[1]} EW</span></div>
    `;
    if (state.phase === 'play' && (state.turn === 0 || state.turn === 2)) {
      const { evals } = solvePIMC(state.turn);
      html += '<div class="mt-2 pt-2 border-t border-slate-800 space-y-1"><div class="text-[11px] text-slate-400 font-semibold">PIMC Top Plays (' + SEATS[state.turn] + ')</div>' +
        evals.slice(0, 3).map((e, i) => `<div class="flex justify-between ${i === 0 ? 'text-amber-300 font-bold' : 'text-slate-300'}"><span>${cardName(e.card)}</span><span>+${e.ev.toFixed(2)} tricks</span></div>`).join('') + '</div>';
    }
    setBrainMetrics(html);
  }

  function getHint() {
    if (state.phase !== 'play') return { html: 'Click <strong>Deal Contract</strong> to start Minibridge.' };
    if (state.turn !== 0 && state.turn !== 2) return { html: 'Waiting for defenders...' };
    const { bestIdx, evals } = solvePIMC(state.turn);
    return {
      html: `PIMC Optimal Play (${SEATS[state.turn]}): <strong>${cardName(state.hands[state.turn][bestIdx])}</strong> (${evals[0].ev.toFixed(2)} projected tricks).`,
      cardIdx: state.turn === 0 ? bestIdx : null
    };
  }

  function botPlayTurn() {
    if (state.phase !== 'play') { deal(); return; }
    if (state.turn !== 0 && state.turn !== 2) return;
    const { bestIdx } = solvePIMC(state.turn);
    playCard(state.turn, bestIdx);
  }

  function onAction(act, idx) {
    if (act === 'br-deal') deal();
    else if (act === 'br-play-s' && state.phase === 'play' && state.turn === 0) playCard(0, idx);
    else if (act === 'br-play-n' && state.phase === 'play' && state.turn === 2) playCard(2, idx);
  }

  function render() {
    const ls = state.trick.length ? state.trick[0].card.s : null;
    const legalS = state.phase === 'play' && state.turn === 0 ? new Set(legalMoves(state.hands[0], ls)) : new Set();
    const legalN = state.phase === 'play' && state.turn === 2 ? new Set(legalMoves(state.hands[2], ls)) : new Set();

    return `
      <div class="flex flex-col gap-3 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex gap-2 items-center">
            <span class="px-2.5 py-1 rounded-full bg-slate-950/70 border border-emerald-500/30 text-xs">Contract <strong class="text-amber-300">${state.contractLabel}</strong></span>
            <button data-action="br-deal" class="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold">Deal Contract</button>
          </div>
        </div>

        <div class="bg-slate-950/45 border ${state.turn === 2 && state.phase === 'play' ? 'border-amber-400' : 'border-emerald-500/20'} rounded-xl p-2.5">
          <div class="text-[11px] text-amber-300 font-semibold mb-1.5">North (Dummy — Face Up, ${state.hands[2].length} cards)</div>
          <div class="flex flex-wrap justify-center gap-1">
            ${state.hands[2].map((c, i) => renderCard(c, { small: true, playable: legalN.has(i), dim: state.turn === 2 && !legalN.has(i), action: legalN.has(i) ? 'br-play-n' : '', idx: i })).join('')}
          </div>
        </div>

        <div class="flex items-center justify-between gap-2 bg-slate-950/35 border border-emerald-500/20 rounded-2xl px-4 py-3">
          <div class="text-xs text-slate-400">West: <strong>${state.hands[1].length}</strong></div>
          <div class="flex flex-wrap justify-center gap-2 min-h-[84px] items-center">
            ${state.trick.map(t => `<div class="flex flex-col items-center gap-0.5"><span class="text-[10px] text-slate-300">${SEATS[t.seat].split(' ')[0]}</span>${renderCard(t.card, { small: true })}</div>`).join('') || '<span class="text-xs text-slate-500 italic">Waiting for trick</span>'}
          </div>
          <div class="text-xs text-slate-400">East: <strong>${state.hands[3].length}</strong></div>
        </div>

        <div class="${state.turn === 0 && state.phase === 'play' ? 'ring-1 ring-amber-400/50 rounded-xl p-2' : ''}">
          <div class="text-xs text-slate-300 mb-1.5 font-semibold">South (You — ${state.hands[0].length} cards)</div>
          <div class="flex flex-wrap justify-center gap-1.5">
            ${state.hands[0].map((c, i) => renderCard(c, { playable: legalS.has(i), dim: state.turn === 0 && !legalS.has(i), hint: getHintCardIdx() === i, action: legalS.has(i) ? 'br-play-s' : '', idx: i })).join('')}
          </div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
