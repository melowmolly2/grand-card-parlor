import { Sound } from '../core/sound.js';
import {
  SUITS, SUIT_SYM, SUIT_ORDER, RANK_LABEL,
  makeDeck, shuffle, cardKey, cardName, isRed,
  sortHandBySuit, sortHandByRank, renderCard,
  sampleVoidConsistentHands, POKER_NAMES, evalPoker5, evalPoker3
} from '../core/cards.js';
import {
  getHintCardIdx, recordResult, pushLog, showToast,
  showHint, clearHint, renderActiveGame, setBrainMetrics
} from '../core/ui.js';

export const meta = {
      id: 'hearts',
      name: 'Hearts',
      icon: '♥️',
      badge: 'PIMC Rollout EV',
      sub: '4-Player Trick-Taking • Void-Consistent Determinization + Multi-Trick EV Search',
      algo: 'PIMC (24 Void-Consistent Worlds × Multi-Trick EV)',
      rules: `
        <p><strong>Rules:</strong> 4 players, 13 cards each. Pass 3 cards (Left/Right/Across/Keep cycle). 2♣ leads Trick 1. Follow suit if able. Hearts cannot be led until broken; no points on Trick 1. Each Heart = 1 pt, Q♠ = 13 pts. Shooting the Moon gives +26 to opponents.</p>
        <p><strong>EV-Maximizing Bot:</strong> Tracks all played cards and inferred suit voids per seat, samples 24 void-consistent opponent hand determinizations, simulates multi-trick rollouts for every legal move, and plays the card that minimizes expected penalty points (including Shoot-the-Moon swings).</p>
      `
    };

export const engine = (() => {
    const NAMES = ['You', 'West Bot', 'North Bot', 'East Bot'];
    const PASS_DIRS = ['Left', 'Right', 'Across', 'Keep'];
    const state = {
      hands: [[], [], [], []],
      scores: [0, 0, 0, 0],
      roundPts: [0, 0, 0, 0],
      roundNum: 0,
      passSelected: [],
      trick: [],
      leadSeat: 0,
      turnSeat: 0,
      heartsBroken: false,
      trickNum: 0,
      voids: [new Set(), new Set(), new Set(), new Set()],
      playedSet: new Set(),
      qsPlayed: false,
      lastPIMC: [],
      phase: 'idle',
      message: 'Deal a 4-player Hearts hand.'
    };

    function isPointCard(c) { return c.s === 'H' || (c.s === 'S' && c.r === 12); }
    function cardPoints(c) { return c.s === 'H' ? 1 : (c.s === 'S' && c.r === 12) ? 13 : 0; }

    function deal() {
      clearHint(); Sound.card();
      const d = makeDeck(1);
      state.hands = [0,1,2,3].map(i => sortHandBySuit(d.slice(i*13, (i+1)*13)));
      state.roundPts = [0, 0, 0, 0];
      state.trick = [];
      state.heartsBroken = false;
      state.trickNum = 0;
      state.voids = [new Set(), new Set(), new Set(), new Set()];
      state.playedSet = new Set();
      state.qsPlayed = false;
      state.passSelected = [];
      state.lastPIMC = [];

      const passDir = PASS_DIRS[state.roundNum % 4];
      state.roundNum++;
      if (passDir === 'Keep') startPlay();
      else {
        state.phase = 'pass';
        state.message = `Select 3 cards to pass ${passDir}.`;
        updateBrain(); renderActiveGame();
      }
    }

    function botChoosePass(hand) {
      const scored = hand.map((c, i) => {
        let danger = c.r;
        if (c.s === 'S' && c.r === 12) danger += 50;
        if (c.s === 'S' && c.r >= 13) danger += 35;
        if (c.s === 'H') danger += 12 + c.r;
        return { i, danger };
      }).sort((a, b) => b.danger - a.danger);
      return scored.slice(0, 3).map(x => x.i).sort((a, b) => b - a);
    }

    function executePass() {
      if (state.passSelected.length !== 3) return;
      Sound.card();
      const dir = PASS_DIRS[(state.roundNum - 1) % 4];
      const offset = dir === 'Left' ? 1 : dir === 'Right' ? 3 : 2;
      const toPass = [[], [], [], []];
      state.passSelected.slice().sort((a, b) => b - a).forEach(i => toPass[0].push(state.hands[0].splice(i, 1)[0]));
      for (let s = 1; s < 4; s++) botChoosePass(state.hands[s]).forEach(i => toPass[s].push(state.hands[s].splice(i, 1)[0]));
      for (let s = 0; s < 4; s++) {
        const target = (s + offset) % 4;
        state.hands[target] = sortHandBySuit(state.hands[target].concat(toPass[s]));
      }
      state.passSelected = [];
      pushLog(`Hearts: Passed 3 cards ${dir}.`);
      startPlay();
    }

    function startPlay() {
      state.phase = 'play';
      for (let s = 0; s < 4; s++) {
        if (state.hands[s].some(c => c.s === 'C' && c.r === 2)) { state.leadSeat = s; state.turnSeat = s; break; }
      }
      state.message = `${NAMES[state.leadSeat]} leads with 2♣.`;
      updateBrain(); renderActiveGame();
      if (state.turnSeat !== 0) setTimeout(botStep, 620);
    }

    function legalFor(hand, trick, trickNum, heartsBroken) {
      if (trickNum === 0 && trick.length === 0) {
        const i = hand.findIndex(c => c.s === 'C' && c.r === 2);
        return i >= 0 ? [i] : [0];
      }
      if (trick.length > 0) {
        const ledSuit = trick[0].card.s;
        const follow = [];
        for (let i = 0; i < hand.length; i++) if (hand[i].s === ledSuit) follow.push(i);
        if (follow.length) return follow;
        if (trickNum === 0) {
          const nonPts = [];
          for (let i = 0; i < hand.length; i++) if (!isPointCard(hand[i])) nonPts.push(i);
          if (nonPts.length) return nonPts;
        }
        return hand.map((_, i) => i);
      }
      if (!heartsBroken) {
        const nonH = [];
        for (let i = 0; i < hand.length; i++) if (hand[i].s !== 'H') nonH.push(i);
        if (nonH.length) return nonH;
      }
      return hand.map((_, i) => i);
    }

    function legalIndices(seat) {
      return legalFor(state.hands[seat], state.trick, state.trickNum, state.heartsBroken);
    }

    // Fast rollout policy used inside PIMC worlds
    function fastHeartsPolicy(hand, trick, trickNum, heartsBroken, qsOut) {
      const legals = legalFor(hand, trick, trickNum, heartsBroken);
      if (legals.length === 1) return legals[0];
      if (trick.length === 0) {
        let best = legals[0], bestSc = Infinity;
        for (const i of legals) {
          const c = hand[i];
          let sc = c.r + (c.s === 'H' ? 7 : 0) + (c.s === 'S' && c.r >= 12 && qsOut ? 22 : 0);
          if (sc < bestSc) { bestSc = sc; best = i; }
        }
        return best;
      }
      const led = trick[0].card.s;
      if (hand[legals[0]].s === led) {
        let hi = 0;
        for (const t of trick) if (t.card.s === led && t.card.r > hi) hi = t.card.r;
        let under = -1;
        for (const i of legals) if (hand[i].r < hi && (under < 0 || hand[i].r > hand[under].r)) under = i;
        if (under >= 0) return under;
        return legals[0];
      }
      let best = legals[0], bestDump = -1;
      for (const i of legals) {
        const c = hand[i];
        const v = (c.s === 'S' && c.r === 12) ? 1000 : (c.s === 'S' && c.r >= 13 && qsOut) ? 500 + c.r : c.s === 'H' ? 200 + c.r : c.r;
        if (v > bestDump) { bestDump = v; best = i; }
      }
      return best;
    }

    // PIMC EV-Maximizing Move Selector (samples 24 void-consistent worlds & runs multi-trick rollouts)
    function choosePIMCMove(seat) {
      const hand = state.hands[seat];
      const legals = legalIndices(seat);
      if (legals.length === 1) return { idx: legals[0], evals: [{ card: hand[legals[0]], evPts: 0 }] };

      const WORLDS = 80;
      const LOOKAHEAD_TRICKS = Math.min(6, 13 - state.trickNum);
      const handSizes = state.hands.map(h => h.length);
      const totals = new Float64Array(legals.length);

      for (let w = 0; w < WORLDS; w++) {
        const detHands = sampleVoidConsistentHands(seat, hand, handSizes, state.playedSet, state.voids);
        for (let m = 0; m < legals.length; m++) {
          const simH = detHands.map(h => h.slice());
          const simTrick = state.trick.map(t => ({ seat: t.seat, card: t.card }));
          const simPts = state.roundPts.slice();
          let broken = state.heartsBroken;
          let qsOut = !state.qsPlayed;
          let tNum = state.trickNum;

          // Play candidate move m
          const [chosen] = simH[seat].splice(legals[m], 1);
          if (chosen.s === 'H') broken = true;
          if (chosen.s === 'S' && chosen.r === 12) qsOut = false;
          simTrick.push({ seat, card: chosen });
          let curSeat = (seat + 1) % 4;

          for (let tr = 0; tr < LOOKAHEAD_TRICKS && tNum < 13; tr++) {
            while (simTrick.length < 4) {
              const pi = fastHeartsPolicy(simH[curSeat], simTrick, tNum, broken, qsOut);
              const [pc] = simH[curSeat].splice(pi, 1);
              if (pc.s === 'H') broken = true;
              if (pc.s === 'S' && pc.r === 12) qsOut = false;
              simTrick.push({ seat: curSeat, card: pc });
              curSeat = (curSeat + 1) % 4;
            }
            const led = simTrick[0].card.s;
            let win = simTrick[0], pts = 0;
            for (const t of simTrick) {
              pts += cardPoints(t.card);
              if (t.card.s === led && t.card.r > win.card.r) win = t;
            }
            simPts[win.seat] += pts;
            simTrick.length = 0;
            tNum++;
            curSeat = win.seat;
          }

          // Penalty cost for `seat` (accounting for Shoot-the-Moon!)
          let myCost = simPts[seat] - state.roundPts[seat];
          const oppMoon = simPts.findIndex((p, s) => s !== seat && p === 26);
          if (oppMoon >= 0) myCost += 26;
          else if (simPts[seat] === 26) myCost = -26;
          totals[m] += myCost;
        }
      }

      const evals = legals.map((idx, m) => ({ idx, card: hand[idx], evPts: totals[m] / WORLDS }))
                          .sort((a, b) => a.evPts - b.evPts);
      state.lastPIMC = evals.slice(0, 4);
      return { idx: evals[0].idx, evals };
    }

    function playCard(seat, idx) {
      const [card] = state.hands[seat].splice(idx, 1);
      state.playedSet.add(cardKey(card));
      if (state.trick.length > 0 && card.s !== state.trick[0].card.s) state.voids[seat].add(state.trick[0].card.s);
      if (card.s === 'H') state.heartsBroken = true;
      if (card.s === 'S' && card.r === 12) state.qsPlayed = true;
      state.trick.push({ seat, card });
      Sound.card();

      if (state.trick.length < 4) {
        state.turnSeat = (seat + 1) % 4;
        updateBrain(); renderActiveGame();
        if (state.turnSeat !== 0) setTimeout(botStep, 580);
      } else {
        renderActiveGame();
        setTimeout(resolveTrick, 720);
      }
    }

    function resolveTrick() {
      const ledSuit = state.trick[0].card.s;
      let winT = state.trick[0], pts = 0;
      for (const t of state.trick) {
        pts += cardPoints(t.card);
        if (t.card.s === ledSuit && t.card.r > winT.card.r) winT = t;
      }
      state.roundPts[winT.seat] += pts;
      state.trickNum++;
      pushLog(`Hearts T${state.trickNum}: ${NAMES[winT.seat]} won (${pts} pts) with ${cardName(winT.card)}`);
      state.trick = [];
      state.leadSeat = winT.seat;
      state.turnSeat = winT.seat;

      if (state.trickNum >= 13) {
        const mooner = state.roundPts.findIndex(p => p === 26);
        if (mooner >= 0) {
          for (let s = 0; s < 4; s++) state.scores[s] += (s === mooner ? 0 : 26);
          state.message = `${NAMES[mooner]} SHOT THE MOON! Everyone else +26 pts!`;
        } else {
          for (let s = 0; s < 4; s++) state.scores[s] += state.roundPts[s];
          state.message = `Round complete! You took ${state.roundPts[0]} pts.`;
        }
        state.phase = 'round-end';
        recordResult('hearts', state.roundPts[0] === Math.min(...state.roundPts) ? 'win' : 'loss');
        updateBrain(); renderActiveGame(); return;
      }
      state.message = `${NAMES[winT.seat]} won the trick and leads next.`;
      updateBrain(); renderActiveGame();
      if (state.turnSeat !== 0) setTimeout(botStep, 620);
    }

    function botStep() {
      if (state.phase !== 'play' || state.turnSeat === 0) return;
      const { idx } = choosePIMCMove(state.turnSeat);
      playCard(state.turnSeat, idx);
    }

    function updateBrain() {
      const voidRows = [1, 2, 3].map(s => `<div class="flex justify-between"><span>${NAMES[s]} voids:</span><span class="font-mono-code text-amber-300">${[...state.voids[s]].map(x => SUIT_SYM[x]).join(' ') || 'None'}</span></div>`).join('');
      const pimcRows = state.lastPIMC.length ? state.lastPIMC.map((e, i) => `
        <div class="flex justify-between px-2 py-1 rounded ${i === 0 ? 'bg-emerald-500/20 text-emerald-200 font-semibold' : 'bg-slate-950/60 text-slate-300'}">
          <span>${i === 0 ? '★ ' : ''}${cardName(e.card)}</span>
          <span class="font-mono-code">E[pts] ${e.evPts.toFixed(2)}</span>
        </div>
      `).join('') : '<div class="text-slate-400">Play a card to inspect 24-world PIMC EVs.</div>';

      setBrainMetrics(`
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5 text-[11px] space-y-1">
          <div class="text-slate-400 font-semibold uppercase">Inferred Voids (Q♠: ${state.qsPlayed ? 'Out' : 'Live'})</div>
          ${voidRows}
        </div>
        <div class="space-y-1">
          <div class="text-[11px] font-semibold text-slate-400 uppercase">Last PIMC Search (24 Worlds)</div>
          ${pimcRows}
        </div>
      `);
    }

    function getHint() {
      if (state.phase === 'pass') {
        const idxs = botChoosePass(state.hands[0]);
        showHint(`<strong>Optimal Pass:</strong> ${idxs.map(i => cardName(state.hands[0][i])).join(', ')}.`);
      } else if (state.phase === 'play' && state.turnSeat === 0) {
        const { idx, evals } = choosePIMCMove(0);
        showHint(`<strong>PIMC Min-Penalty Move: ${cardName(state.hands[0][idx])}</strong> (Expected penalty: <strong>${evals[0].evPts.toFixed(2)} pts</strong> across 24 void-consistent worlds).`, idx);
      } else showHint('Click <strong>Deal Hearts</strong> to start.');
    }

    function botPlayTurn() {
      if (state.phase === 'idle' || state.phase === 'round-end') { deal(); return; }
      if (state.phase === 'pass') { state.passSelected = botChoosePass(state.hands[0]); executePass(); }
      else if (state.phase === 'play' && state.turnSeat === 0) { playCard(0, choosePIMCMove(0).idx); }
    }

    function render() {
      const legals = (state.phase === 'play' && state.turnSeat === 0) ? new Set(legalIndices(0)) : new Set();
      const trickBySeat = {};
      state.trick.forEach(t => { trickBySeat[t.seat] = t.card; });
      const scoreBar = NAMES.map((n, i) => `
        <div class="px-2.5 py-1 rounded-lg ${i === 0 ? 'bg-emerald-500/20 border border-emerald-400/40' : 'bg-slate-950/60 border border-slate-800'} text-center">
          <div class="text-[10px] text-slate-300 font-semibold">${n}</div>
          <div class="text-xs font-bold text-white">${state.scores[i]} <span class="text-rose-300 font-normal">(+${state.roundPts[i]})</span></div>
        </div>
      `).join('');

      const myHandHtml = state.hands[0].map((c, i) => {
        const isPass = state.phase === 'pass';
        const isPlay = state.phase === 'play' && state.turnSeat === 0 && legals.has(i);
        return renderCard(c, {
          playable: isPass || isPlay,
          dim: state.phase === 'play' && state.turnSeat === 0 && !legals.has(i),
          selected: isPass && state.passSelected.includes(i),
          hint: getHintCardIdx() === i,
          action: isPass ? 'ht-pass-sel' : isPlay ? 'ht-play' : '',
          idx: i
        });
      }).join('');

      return `
        <div class="grid grid-cols-4 gap-2 border-b border-emerald-500/20 pb-3">${scoreBar}</div>
        <div class="my-4 flex flex-col items-center justify-center gap-3">
          <div class="text-xs text-emerald-100 font-medium text-center">${state.message}</div>
          <div class="grid grid-cols-3 gap-2 items-center justify-items-center w-64 h-44 bg-emerald-950/40 rounded-2xl border border-emerald-500/20 p-2">
            <div></div><div>${trickBySeat[2] ? renderCard(trickBySeat[2], { small: true }) : '<span class="text-[10px] text-emerald-300/50">North</span>'}</div><div></div>
            <div>${trickBySeat[1] ? renderCard(trickBySeat[1], { small: true }) : '<span class="text-[10px] text-emerald-300/50">West</span>'}</div>
            <div class="text-amber-300/60 text-xs font-bold">T${Math.min(13, state.trickNum + 1)}</div>
            <div>${trickBySeat[3] ? renderCard(trickBySeat[3], { small: true }) : '<span class="text-[10px] text-emerald-300/50">East</span>'}</div>
            <div></div><div>${trickBySeat[0] ? renderCard(trickBySeat[0], { small: true }) : '<span class="text-[10px] text-emerald-300/50">You</span>'}</div><div></div>
          </div>
        </div>
        <div class="flex flex-col items-center gap-2 my-2">
          <div class="flex items-center card-overlap justify-center flex-wrap gap-y-2 pt-3">${myHandHtml || '<span class="text-xs text-emerald-200/40 italic">Click Deal Hearts below</span>'}</div>
        </div>
        <div class="pt-3 border-t border-emerald-500/20 flex justify-center gap-2">
          ${state.phase === 'idle' || state.phase === 'round-end'
            ? `<button data-action="ht-deal" class="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm shadow-lg transition">Deal Hearts Round</button>`
            : state.phase === 'pass'
              ? `<button data-action="ht-pass-go" ${state.passSelected.length === 3 ? '' : 'disabled'} class="px-5 py-2 rounded-xl font-bold text-sm transition ${state.passSelected.length === 3 ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 shadow' : 'bg-slate-800 text-slate-500 cursor-not-allowed'}">Pass 3 Cards (${state.passSelected.length}/3)</button>`
              : `<div class="text-xs text-emerald-200/80">${state.turnSeat === 0 ? 'Click a highlighted legal card to play.' : `${NAMES[state.turnSeat]} running PIMC...`}</div>`
          }
        </div>
      `;
    }

    function onAction(action, val, idx) {
      if (action === 'ht-deal') deal();
      else if (action === 'ht-pass-sel') {
        const i = Number(idx);
        const pos = state.passSelected.indexOf(i);
        if (pos >= 0) state.passSelected.splice(pos, 1);
        else if (state.passSelected.length < 3) state.passSelected.push(i);
        Sound.click(); renderActiveGame();
      } else if (action === 'ht-pass-go') executePass();
      else if (action === 'ht-play') {
        if (state.phase === 'play' && state.turnSeat === 0 && legalIndices(0).includes(Number(idx))) {
          clearHint(); playCard(0, Number(idx));
        }
      }
    }

    return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
