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
      id: 'spades',
      name: 'Spades',
      icon: '♠️',
      badge: 'PIMC Contract EV',
      sub: '2v2 Partnership Trick-Taking • Void-Consistent Determinization + Contract-EV Search',
      algo: 'PIMC (24 Void-Consistent Worlds × Contract EV)',
      rules: `
        <p><strong>Rules:</strong> You &amp; North Bot vs. West &amp; East Bots. Bid tricks (0 = Nil for ±100 pts). Spades are trump (cannot lead until broken). Make team bid for 10×bid + 1 per bag. 10 bags = -100 penalty.</p>
        <p><strong>EV-Maximizing Bot:</strong> Uses probabilistic bidding and samples 24 void-consistent determinizations on every decision, running multi-trick rollouts to maximize expected partnership contract score (covering partner's Nil, avoiding bags once bid is met, and securing needed tricks).</p>
      `
    };

export const engine = (() => {
    const NAMES = ['You', 'West Bot', 'North (Partner)', 'East Bot'];
    const state = {
      hands: [[], [], [], []],
      bids: [null, null, null, null],
      tricksWon: [0, 0, 0, 0],
      teamScore: [0, 0],
      teamBags: [0, 0],
      trick: [],
      turnSeat: 0,
      spadesBroken: false,
      trickNum: 0,
      voids: [new Set(), new Set(), new Set(), new Set()],
      playedSet: new Set(),
      lastPIMC: [],
      phase: 'idle',
      message: 'Deal a 2v2 Partnership Spades hand.'
    };

    function estimateBid(hand) {
      const spades = hand.filter(c => c.s === 'S');
      const highSpades = spades.filter(c => c.r >= 11).length;
      const sideHigh = hand.filter(c => c.s !== 'S' && c.r >= 12).length;
      if (spades.length <= 2 && highSpades === 0 && sideHigh === 0) return 0;

      let exp = 0;
      const bySuit = { C:[], D:[], H:[], S:[] };
      hand.forEach(c => bySuit[c.s].push(c.r));
      for (const s of ['C','D','H']) {
        const arr = bySuit[s];
        if (arr.includes(14)) exp += 0.92;
        if (arr.includes(13) && arr.length >= 2) exp += 0.65;
        if (arr.includes(12) && arr.length >= 3) exp += 0.3;
        if (arr.length === 0 && spades.length >= 3) exp += 0.7;
        else if (arr.length === 1 && spades.length >= 3) exp += 0.35;
      }
      if (bySuit.S.includes(14)) exp += 1.0;
      if (bySuit.S.includes(13) && spades.length >= 2) exp += 0.9;
      if (bySuit.S.includes(12) && spades.length >= 3) exp += 0.7;
      if (spades.length >= 4) exp += (spades.length - 3) * 0.75;
      return Math.max(1, Math.min(8, Math.round(exp)));
    }

    function deal() {
      clearHint(); Sound.card();
      const d = makeDeck(1);
      state.hands = [0,1,2,3].map(i => sortHandBySuit(d.slice(i*13, (i+1)*13)));
      state.bids = [null, estimateBid(state.hands[1]), estimateBid(state.hands[2]), estimateBid(state.hands[3])];
      state.tricksWon = [0, 0, 0, 0];
      state.trick = [];
      state.spadesBroken = false;
      state.trickNum = 0;
      state.voids = [new Set(), new Set(), new Set(), new Set()];
      state.playedSet = new Set();
      state.lastPIMC = [];
      state.phase = 'bid';
      state.message = `Bots bid: West ${state.bids[1]}, Partner ${state.bids[2] === 0 ? 'NIL' : state.bids[2]}, East ${state.bids[3]}. Choose your bid!`;
      updateBrain(); renderActiveGame();
    }

    function submitBid(b) {
      state.bids[0] = b; state.phase = 'play'; state.turnSeat = 0;
      Sound.chip();
      pushLog(`Spades Bids: You ${b}, Partner ${state.bids[2]} vs West ${state.bids[1]}, East ${state.bids[3]}`);
      state.message = 'Your lead! (Spades cannot be led until broken.)';
      updateBrain(); renderActiveGame();
    }

    function legalFor(hand, trick, spadesBroken) {
      if (trick.length > 0) {
        const ledSuit = trick[0].card.s;
        const follow = [];
        for (let i = 0; i < hand.length; i++) if (hand[i].s === ledSuit) follow.push(i);
        if (follow.length) return follow;
        return hand.map((_, i) => i);
      }
      if (!spadesBroken) {
        const nonS = [];
        for (let i = 0; i < hand.length; i++) if (hand[i].s !== 'S') nonS.push(i);
        if (nonS.length) return nonS;
      }
      return hand.map((_, i) => i);
    }

    function legalIndices(seat) { return legalFor(state.hands[seat], state.trick, state.spadesBroken); }

    function trickWinner(trick) {
      const ledSuit = trick[0].card.s;
      let win = trick[0];
      for (const t of trick) {
        const wTrump = win.card.s === 'S', tTrump = t.card.s === 'S';
        if (tTrump && !wTrump) win = t;
        else if (tTrump && wTrump && t.card.r > win.card.r) win = t;
        else if (!tTrump && !wTrump && t.card.s === ledSuit && t.card.r > win.card.r) win = t;
      }
      return win;
    }

    function fastSpadesPolicy(seat, hand, trick, spadesBroken, bids, tricksWon) {
      const legals = legalFor(hand, trick, spadesBroken);
      if (legals.length === 1) return legals[0];
      const partner = (seat + 2) % 4;
      const needTricks = (tricksWon[seat] + tricksWon[partner]) < ((bids[seat] || 0) + (bids[partner] || 0));
      const iNil = bids[seat] === 0;
      const pNil = bids[partner] === 0;

      if (trick.length === 0) {
        if (iNil) return legals[0];
        if (needTricks) {
          const hi = legals.find(i => hand[i].s !== 'S' && hand[i].r >= 13);
          if (hi !== undefined) return hi;
        }
        return legals[0];
      }
      const curWin = trickWinner(trick);
      const beats = (i) => {
        const c = hand[i], w = curWin.card;
        return (c.s === 'S' && w.s !== 'S') || (c.s === w.s && c.r > w.r);
      };
      const winners = legals.filter(beats).sort((a, b) => hand[a].r - hand[b].r);
      const losers = legals.filter(i => !beats(i)).sort((a, b) => hand[a].r - hand[b].r);
      if (iNil) return losers.length ? losers[losers.length - 1] : winners[0];
      if (pNil && curWin.seat === partner && winners.length) return winners[winners.length - 1];
      if (curWin.seat === partner && !pNil) return losers.length ? losers[0] : winners[0];
      if (needTricks && winners.length) return winners[0];
      return losers.length ? losers[losers.length - 1] : winners[0];
    }

    // Contract utility function for PIMC evaluation
    function contractUtility(seat, tricksWon, bids) {
      const partner = (seat + 2) % 4;
      let u = 0;
      for (const s of [seat, partner]) {
        if (bids[s] === 0) u += tricksWon[s] === 0 ? 100 : -100;
      }
      const nonNilBid = (bids[seat] > 0 ? bids[seat] : 0) + (bids[partner] > 0 ? bids[partner] : 0);
      const nonNilWon = (bids[seat] > 0 ? tricksWon[seat] : 0) + (bids[partner] > 0 ? tricksWon[partner] : 0);
      if (nonNilBid > 0) {
        if (nonNilWon >= nonNilBid) u += nonNilBid * 10 - (nonNilWon - nonNilBid) * 3; // slight bag penalty
        else u += nonNilWon * 11 - (nonNilBid - nonNilWon) * 12;
      }
      return u;
    }

    function choosePIMCMove(seat) {
      const hand = state.hands[seat];
      const legals = legalIndices(seat);
      if (legals.length === 1) return { idx: legals[0], evals: [{ card: hand[legals[0]], evUtil: 0 }] };

      const WORLDS = 24;
      const LOOKAHEAD = Math.min(4, 13 - state.trickNum);
      const handSizes = state.hands.map(h => h.length);
      const totals = new Float64Array(legals.length);

      for (let w = 0; w < WORLDS; w++) {
        const detHands = sampleVoidConsistentHands(seat, hand, handSizes, state.playedSet, state.voids);
        for (let m = 0; m < legals.length; m++) {
          const simH = detHands.map(h => h.slice());
          const simTrick = state.trick.map(t => ({ seat: t.seat, card: t.card }));
          const simWon = state.tricksWon.slice();
          let broken = state.spadesBroken;
          let tNum = state.trickNum;

          const [chosen] = simH[seat].splice(legals[m], 1);
          if (chosen.s === 'S') broken = true;
          simTrick.push({ seat, card: chosen });
          let curSeat = (seat + 1) % 4;

          for (let tr = 0; tr < LOOKAHEAD && tNum < 13; tr++) {
            while (simTrick.length < 4) {
              const pi = fastSpadesPolicy(curSeat, simH[curSeat], simTrick, broken, state.bids, simWon);
              const [pc] = simH[curSeat].splice(pi, 1);
              if (pc.s === 'S') broken = true;
              simTrick.push({ seat: curSeat, card: pc });
              curSeat = (curSeat + 1) % 4;
            }
            const win = trickWinner(simTrick);
            simWon[win.seat]++;
            simTrick.length = 0;
            tNum++;
            curSeat = win.seat;
          }
          totals[m] += contractUtility(seat, simWon, state.bids) - contractUtility((seat + 1) % 4, simWon, state.bids) * 0.35;
        }
      }

      const evals = legals.map((idx, m) => ({ idx, card: hand[idx], evUtil: totals[m] / WORLDS }))
                          .sort((a, b) => b.evUtil - a.evUtil);
      state.lastPIMC = evals.slice(0, 4);
      return { idx: evals[0].idx, evals };
    }

    function playCard(seat, idx) {
      const [card] = state.hands[seat].splice(idx, 1);
      state.playedSet.add(cardKey(card));
      if (state.trick.length > 0 && card.s !== state.trick[0].card.s) state.voids[seat].add(state.trick[0].card.s);
      if (card.s === 'S') state.spadesBroken = true;
      state.trick.push({ seat, card });
      Sound.card();

      if (state.trick.length < 4) {
        state.turnSeat = (seat + 1) % 4;
        updateBrain(); renderActiveGame();
        if (state.turnSeat !== 0) setTimeout(botStep, 330);
      } else {
        renderActiveGame();
        setTimeout(resolveTrick, 700);
      }
    }

    function resolveTrick() {
      const win = trickWinner(state.trick);
      state.tricksWon[win.seat]++;
      state.trickNum++;
      pushLog(`Spades T${state.trickNum}: ${NAMES[win.seat]} won with ${cardName(win.card)}`);
      state.trick = [];
      state.turnSeat = win.seat;
      if (state.trickNum >= 13) { scoreRound(); return; }
      state.message = `${NAMES[win.seat]} won the trick and leads next.`;
      updateBrain(); renderActiveGame();
      if (state.turnSeat !== 0) setTimeout(botStep, 360);
    }

    function scoreRound() {
      const delta = [0, 0];
      for (let team = 0; team < 2; team++) {
        const s1 = team, s2 = team + 2;
        let teamBid = 0, teamTricks = 0;
        for (const s of [s1, s2]) {
          if (state.bids[s] === 0) delta[team] += state.tricksWon[s] === 0 ? 100 : -100;
          else { teamBid += state.bids[s]; teamTricks += state.tricksWon[s]; }
        }
        if (teamBid > 0) {
          if (teamTricks >= teamBid) {
            const bags = teamTricks - teamBid;
            delta[team] += teamBid * 10 + bags;
            state.teamBags[team] += bags;
            if (state.teamBags[team] >= 10) { state.teamBags[team] -= 10; delta[team] -= 100; }
          } else delta[team] -= teamBid * 10;
        }
        state.teamScore[team] += delta[team];
      }
      state.phase = 'round-end';
      state.message = `Round scored! Us: ${delta[0] >= 0 ? '+' : ''}${delta[0]} pts | Them: ${delta[1] >= 0 ? '+' : ''}${delta[1]} pts.`;
      recordResult('spades', delta[0] >= delta[1] ? 'win' : 'loss');
      updateBrain(); renderActiveGame();
    }

    function botStep() {
      if (state.phase !== 'play' || state.turnSeat === 0) return;
      playCard(state.turnSeat, choosePIMCMove(state.turnSeat).idx);
    }

    function updateBrain() {
      const recBid = state.hands[0].length ? estimateBid(state.hands[0]) : '—';
      const pimcRows = state.lastPIMC.length ? state.lastPIMC.map((e, i) => `
        <div class="flex justify-between px-2 py-1 rounded ${i === 0 ? 'bg-emerald-500/20 text-emerald-200 font-semibold' : 'bg-slate-950/60 text-slate-300'}">
          <span>${i === 0 ? '★ ' : ''}${cardName(e.card)}</span>
          <span class="font-mono-code">EV ${e.evUtil >= 0 ? '+' : ''}${e.evUtil.toFixed(1)}</span>
        </div>
      `).join('') : '<div class="text-slate-400">Play a card to inspect 24-world PIMC contract EVs.</div>';

      setBrainMetrics(`
        <div class="grid grid-cols-2 gap-2 text-center">
          <div class="bg-slate-950/80 border border-slate-800 rounded-lg p-2">
            <div class="text-sm font-bold text-emerald-300">${state.teamScore[0]}</div>
            <div class="text-[10px] text-slate-400">Us (${state.teamBags[0]} bags)</div>
          </div>
          <div class="bg-slate-950/80 border border-slate-800 rounded-lg p-2">
            <div class="text-sm font-bold text-rose-300">${state.teamScore[1]}</div>
            <div class="text-[10px] text-slate-400">Them (${state.teamBags[1]} bags)</div>
          </div>
        </div>
        <div class="text-[11px] bg-slate-950/70 border border-slate-800 rounded-lg px-2.5 py-1.5 flex justify-between">
          <span class="text-slate-400">Optimal Bid Estimate:</span>
          <span class="font-mono-code text-amber-300 font-bold">${recBid === 0 ? 'NIL (0)' : recBid}</span>
        </div>
        <div class="space-y-1">
          <div class="text-[11px] font-semibold text-slate-400 uppercase">Last PIMC Search (24 Worlds)</div>
          ${pimcRows}
        </div>
      `);
    }

    function getHint() {
      if (state.phase === 'bid') {
        const b = estimateBid(state.hands[0]);
        showHint(`<strong>Optimal Bid: ${b === 0 ? 'NIL (0)' : b}</strong>.`);
      } else if (state.phase === 'play' && state.turnSeat === 0) {
        const { idx, evals } = choosePIMCMove(0);
        showHint(`<strong>PIMC Max-EV Move: ${cardName(state.hands[0][idx])}</strong> (Contract EV: <strong>${evals[0].evUtil >= 0 ? '+' : ''}${evals[0].evUtil.toFixed(1)}</strong> across 24 void-consistent worlds).`, idx);
      } else showHint('Click <strong>Deal Spades</strong> to start.');
    }

    function botPlayTurn() {
      if (state.phase === 'idle' || state.phase === 'round-end') { deal(); return; }
      if (state.phase === 'bid') submitBid(estimateBid(state.hands[0]));
      else if (state.phase === 'play' && state.turnSeat === 0) playCard(0, choosePIMCMove(0).idx);
    }

    function render() {
      const legals = (state.phase === 'play' && state.turnSeat === 0) ? new Set(legalIndices(0)) : new Set();
      const trickBySeat = {};
      state.trick.forEach(t => { trickBySeat[t.seat] = t.card; });
      const seatBadges = NAMES.map((n, i) => `
        <div class="px-2 py-1 rounded-lg ${i % 2 === 0 ? 'bg-emerald-500/20 border border-emerald-400/40' : 'bg-slate-950/60 border border-slate-800'} text-center">
          <div class="text-[10px] text-slate-300 font-semibold truncate">${n}</div>
          <div class="text-xs font-bold text-white">${state.tricksWon[i]} / ${state.bids[i] === null ? '?' : state.bids[i] === 0 ? 'NIL' : state.bids[i]}</div>
        </div>
      `).join('');

      const myHandHtml = state.hands[0].map((c, i) => {
        const isPlay = state.phase === 'play' && state.turnSeat === 0 && legals.has(i);
        return renderCard(c, {
          playable: isPlay,
          dim: state.phase === 'play' && state.turnSeat === 0 && !legals.has(i),
          hint: getHintCardIdx() === i,
          action: isPlay ? 'sp-play' : '',
          idx: i
        });
      }).join('');

      return `
        <div class="grid grid-cols-4 gap-2 border-b border-emerald-500/20 pb-3">${seatBadges}</div>
        <div class="my-4 flex flex-col items-center justify-center gap-3">
          <div class="text-xs text-emerald-100 font-medium text-center">${state.message}</div>
          <div class="grid grid-cols-3 gap-2 items-center justify-items-center w-64 h-44 bg-emerald-950/40 rounded-2xl border border-emerald-500/20 p-2">
            <div></div><div>${trickBySeat[2] ? renderCard(trickBySeat[2], { small: true }) : '<span class="text-[10px] text-emerald-300/60">Partner</span>'}</div><div></div>
            <div>${trickBySeat[1] ? renderCard(trickBySeat[1], { small: true }) : '<span class="text-[10px] text-emerald-300/50">West</span>'}</div>
            <div class="text-amber-300/70 text-xs font-bold">♠ T${Math.min(13, state.trickNum + 1)}</div>
            <div>${trickBySeat[3] ? renderCard(trickBySeat[3], { small: true }) : '<span class="text-[10px] text-emerald-300/50">East</span>'}</div>
            <div></div><div>${trickBySeat[0] ? renderCard(trickBySeat[0], { small: true }) : '<span class="text-[10px] text-emerald-300/60">You</span>'}</div><div></div>
          </div>
        </div>
        <div class="flex flex-col items-center gap-2 my-2">
          <div class="flex items-center card-overlap justify-center flex-wrap gap-y-2 pt-3">${myHandHtml || '<span class="text-xs text-emerald-200/40 italic">Click Deal Spades below</span>'}</div>
        </div>
        <div class="pt-3 border-t border-emerald-500/20 flex flex-wrap justify-center gap-1.5">
          ${state.phase === 'idle' || state.phase === 'round-end'
            ? `<button data-action="sp-deal" class="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm shadow-lg transition">Deal Spades Round</button>`
            : state.phase === 'bid'
              ? [0,1,2,3,4,5,6,7,8].map(b => `<button data-action="sp-bid" data-val="${b}" class="px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-400 hover:bg-amber-300 text-slate-950 shadow transition">${b === 0 ? 'NIL' : b}</button>`).join('')
              : `<div class="text-xs text-emerald-200/80">${state.turnSeat === 0 ? 'Click a legal card to play.' : `${NAMES[state.turnSeat]} running PIMC...`}</div>`
          }
        </div>
      `;
    }

    function onAction(action, val, idx) {
      if (action === 'sp-deal') deal();
      else if (action === 'sp-bid') submitBid(Number(val));
      else if (action === 'sp-play') {
        if (state.phase === 'play' && state.turnSeat === 0 && legalIndices(0).includes(Number(idx))) {
          clearHint(); playCard(0, Number(idx));
        }
      }
    }

    return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
