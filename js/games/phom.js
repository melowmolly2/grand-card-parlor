import { Sound } from '../core/sound.js';
import {
  SUITS, SUIT_SYM, SUIT_ORDER, RANK_LABEL,
  makeDeck, shuffle, cardKey, cardName, isRed,
  sortHandBySuit, sortHandByRank, renderCard
} from '../core/cards.js';
import {
  getHintCardIdx, recordResult, pushLog, showToast,
  showHint, clearHint, renderActiveGame, setBrainMetrics
} from '../core/ui.js';

export const meta = {
  id: 'phom',
  name: 'Phỏm (Tá Lả)',
  icon: '🎴',
  badge: 'Deadwood DFS + EV',
  sub: '2–4 player Vietnamese rummy · Eat (Ăn), Hạ phỏm, Gửi bài & Ù',
  algo: 'Exact Bitmask Min-Deadwood DFS + Unseen-Deck Eat/Discard EV + Feed Avoidance (2P–4P)',
  rules: '2 to 4 players get 9 cards (first player gets 10 and discards first). Over 4 rounds, draw from stock or Eat (Ăn) the previous player\'s discard if it completes a Phỏm (3+ set or 3+ suited run), then discard 1 card. Zero deadwood = instant Ù win! After 4 rounds, players lay down melds (Hạ phỏm), lay off deadwood onto existing melds (Gửi bài), and lowest deadwood wins (0 melds = Móm, last place).'
};

export const engine = (() => {
  const SEATS = ['You', 'East Bot', 'North Bot', 'West Bot'];
  const state = {
    playerCount: 4,
    hands: [[], [], [], []],
    eaten: [[], [], [], []], // cards eaten by each seat (must stay in melds)
    discards: [[], [], [], []],
    stock: [],
    turn: 0,
    phase: 'idle', // idle | draw | discard | done
    round: 1,
    lastDiscard: null, // { seat, card }
    status: 'Choose 2P / 3P / 4P and click New Round to deal Phỏm (Tá Lả).',
    results: null,
    timer: null
  };

  function phomVal(r) { return r === 14 ? 1 : r; } // A=1, 2..10, J=11, Q=12, K=13
  function phomRankNum(r) { return r === 14 ? 1 : r; } // For runs: A-2-3 valid

  function findAllMelds(cards) {
    const n = cards.length;
    const melds = [];
    // Sets of 3 or 4 same rank
    const byRank = {};
    cards.forEach((c, i) => { (byRank[c.r] ||= []).push(i); });
    for (const idxs of Object.values(byRank)) {
      if (idxs.length >= 3) {
        for (let a = 0; a < idxs.length; a++)
          for (let b = a + 1; b < idxs.length; b++)
            for (let c = b + 1; c < idxs.length; c++)
              melds.push((1 << idxs[a]) | (1 << idxs[b]) | (1 << idxs[c]));
        if (idxs.length === 4) {
          melds.push((1 << idxs[0]) | (1 << idxs[1]) | (1 << idxs[2]) | (1 << idxs[3]));
        }
      }
    }
    // Suited runs of length 3..n (A=1..K=13)
    const bySuit = {};
    cards.forEach((c, i) => { (bySuit[c.s] ||= []).push({ i, v: phomRankNum(c.r) }); });
    for (const arr of Object.values(bySuit)) {
      arr.sort((a, b) => a.v - b.v);
      for (let i = 0; i < arr.length; i++) {
        let mask = 1 << arr[i].i;
        let len = 1;
        for (let j = i + 1; j < arr.length; j++) {
          if (arr[j].v === arr[j - 1].v + 1) {
            mask |= (1 << arr[j].i);
            len++;
            if (len >= 3) melds.push(mask);
          } else break;
        }
      }
    }
    return melds;
  }

  function bestPhomMelds(cards, requiredIds = new Set()) {
    const n = cards.length;
    const melds = findAllMelds(cards);
    let reqMask = 0;
    cards.forEach((c, i) => { if (requiredIds.has(c.id)) reqMask |= (1 << i); });

    const totalPts = cards.reduce((s, c) => s + phomVal(c.r), 0);
    let bestDw = totalPts;
    let bestMask = 0;
    let bestChosen = [];

    function dfs(idx, usedMask, savedPts, chosen) {
      if ((usedMask & reqMask) === reqMask) {
        const dw = totalPts - savedPts;
        if (dw < bestDw || (dw === bestDw && chosen.length > bestChosen.length)) {
          bestDw = dw;
          bestMask = usedMask;
          bestChosen = chosen.slice();
        }
      }
      for (let k = idx; k < melds.length; k++) {
        const m = melds[k];
        if ((usedMask & m) === 0) {
          let pts = 0;
          for (let i = 0; i < n; i++) if (m & (1 << i)) pts += phomVal(cards[i].r);
          chosen.push(m);
          dfs(k + 1, usedMask | m, savedPts + pts, chosen);
          chosen.pop();
        }
      }
    }
    dfs(0, 0, 0, []);

    const meldArrays = bestChosen.map(m => {
      const arr = [];
      for (let i = 0; i < n; i++) if (m & (1 << i)) arr.push(cards[i]);
      return arr;
    });
    const deadwood = [];
    for (let i = 0; i < n; i++) if (!(bestMask & (1 << i))) deadwood.push(cards[i]);
    return { deadwoodPts: bestDw, melds: meldArrays, deadwood, valid: (bestMask & reqMask) === reqMask };
  }

  function canEatCard(seat, card) {
    if (!card) return false;
    const req = new Set(state.eaten[seat].map(c => c.id));
    req.add(card.id);
    const res = bestPhomMelds([...state.hands[seat], card], req);
    return res.valid && res.melds.length > 0;
  }

  function canLayOffOnMeld(card, meld) {
    const test = [...meld, card];
    // Same rank set (3 -> 4)
    if (test.every(c => c.r === test[0].r) && test.length <= 4) return true;
    // Same suit consecutive run
    if (test.every(c => c.s === test[0].s)) {
      const vs = test.map(c => phomRankNum(c.r)).sort((a, b) => a - b);
      for (let i = 1; i < vs.length; i++) if (vs[i] !== vs[i - 1] + 1) return false;
      return true;
    }
    return false;
  }

  function evaluateDiscardEV(seat, hand) {
    const req = new Set(state.eaten[seat].map(c => c.id));
    const nextSeat = (seat + 1) % state.playerCount;
    const nextEaten = state.eaten[nextSeat];
    const evals = [];

    for (let i = 0; i < hand.length; i++) {
      const c = hand[i];
      if (req.has(c.id)) continue; // Cannot discard eaten card
      const rem = hand.filter((_, j) => j !== i);
      const sol = bestPhomMelds(rem, req);
      // Synergy bonus for pairs/near-runs in deadwood
      let synergy = 0;
      for (let a = 0; a < sol.deadwood.length; a++) {
        for (let b = a + 1; b < sol.deadwood.length; b++) {
          const x = sol.deadwood[a], y = sol.deadwood[b];
          if (x.r === y.r) synergy += 2.6;
          if (x.s === y.s && Math.abs(phomRankNum(x.r) - phomRankNum(y.r)) === 1) synergy += 2.4;
          if (x.s === y.s && Math.abs(phomRankNum(x.r) - phomRankNum(y.r)) === 2) synergy += 1.0;
        }
      }
      // Feed avoidance: penalize feeding next player cards close to their eaten cards
      let feedPenalty = 0;
      for (const ec of nextEaten) {
        if (ec.r === c.r) feedPenalty += 4.0;
        if (ec.s === c.s && Math.abs(phomRankNum(ec.r) - phomRankNum(c.r)) <= 2) feedPenalty += 3.0;
      }
      // Slight safety bonus if rank already discarded
      const allDisc = state.discards.flat();
      if (allDisc.some(d => d.r === c.r)) feedPenalty -= 0.8;

      const evScore = -sol.deadwoodPts + sol.melds.length * 4.5 + synergy - feedPenalty;
      evals.push({ idx: i, card: c, dw: sol.deadwoodPts, melds: sol.melds.length, evScore });
    }
    evals.sort((a, b) => b.evScore - a.evScore);
    return evals;
  }

  function decideDrawOrEat(seat) {
    const hand = state.hands[seat];
    const req = new Set(state.eaten[seat].map(c => c.id));
    const curSol = bestPhomMelds(hand, req);
    const eatCard = state.lastDiscard ? state.lastDiscard.card : null;
    const eatAllowed = canEatCard(seat, eatCard);

    let eatEV = -999;
    if (eatAllowed) {
      const afterEat = evaluateDiscardEV(seat, [...hand, eatCard]);
      if (afterEat.length) {
        // Eating locks a Phỏm (worth extra in Phỏm scoring + avoids Móm)
        eatEV = afterEat[0].evScore + 5.0;
      }
    }
    // Expected stock draw improvement (approximate over unseen cards)
    const drawEV = -curSol.deadwoodPts + curSol.melds.length * 4.5 + 3.2;
    const action = (eatAllowed && eatEV >= drawEV) ? 'eat' : 'draw';
    return { action, eatAllowed, eatEV, drawEV };
  }

  function startRound() {
    clearTimeout(state.timer);
    clearHint();
    const n = state.playerCount;
    const deck = makeDeck(1);
    state.hands = Array.from({ length: n }, () => []);
    state.eaten = Array.from({ length: n }, () => []);
    state.discards = Array.from({ length: n }, () => []);
    for (let i = 0; i < 9; i++) for (let s = 0; s < n; s++) state.hands[s].push(deck.pop());
    state.hands[0].push(deck.pop()); // You go first with 10 cards
    for (let s = 0; s < n; s++) state.hands[s] = sortHandByRank(state.hands[s]);
    state.stock = deck;
    state.turn = 0;
    state.round = 1;
    state.lastDiscard = null;
    state.results = null;
    state.phase = 'discard';
    state.status = `${n}P Phỏm: You have 10 cards. Click a card to discard and start Round 1.`;
    Sound.card();
    pushLog(`Phỏm (${n}P) dealt: 10 cards to You, 9 each to bots (4 rounds).`);
    renderActiveGame();
  }

  function checkInstantU(seat) {
    const req = new Set(state.eaten[seat].map(c => c.id));
    const sol = bestPhomMelds(state.hands[seat], req);
    if (sol.deadwoodPts === 0 && sol.melds.length >= 3) {
      finishRound(seat);
      return true;
    }
    return false;
  }

  function finishRound(uWinner = null) {
    clearTimeout(state.timer);
    state.phase = 'done';
    const n = state.playerCount;
    const seatIdxs = Array.from({ length: n }, (_, s) => s);
    const solutions = seatIdxs.map(s => bestPhomMelds(state.hands[s], new Set(state.eaten[s].map(c => c.id))));

    // Gửi bài (lay off deadwood onto any player who has melds)
    const allMelds = [];
    solutions.forEach((sol, s) => sol.melds.forEach(m => allMelds.push({ owner: s, cards: m })));
    const laidOff = Array.from({ length: n }, () => []);
    if (uWinner === null) {
      for (let s = 0; s < n; s++) {
        if (solutions[s].melds.length === 0) continue; // Móm players cannot gửi bài
        const kept = [];
        for (const c of solutions[s].deadwood) {
          let placed = false;
          for (const target of allMelds) {
            if (target.owner !== s && canLayOffOnMeld(c, target.cards)) {
              target.cards.push(c);
              laidOff[s].push(c);
              placed = true;
              break;
            }
          }
          if (!placed) kept.push(c);
        }
        solutions[s].deadwood = kept;
        solutions[s].deadwoodPts = kept.reduce((acc, c) => acc + phomVal(c.r), 0);
      }
    }

    const ranking = seatIdxs.map(s => ({
      seat: s,
      name: SEATS[s],
      melds: solutions[s].melds,
      deadwood: solutions[s].deadwood,
      pts: solutions[s].deadwoodPts,
      mom: solutions[s].melds.length === 0 && uWinner !== s,
      isU: uWinner === s,
      laidOff: laidOff[s]
    })).sort((a, b) => {
      if (a.isU !== b.isU) return a.isU ? -1 : 1;
      if (a.mom !== b.mom) return a.mom ? 1 : -1;
      return a.pts - b.pts;
    });

    state.results = ranking;
    const winner = ranking[0];
    if (winner.seat === 0) {
      recordResult('phom', 'win');
      state.status = winner.isU ? 'Ù! You won with 0 deadwood!' : `You won Hạ Phỏm with ${winner.pts} deadwood!`;
    } else {
      recordResult('phom', 'loss');
      state.status = winner.isU ? `${winner.name} declared Ù!` : `${winner.name} won with ${winner.pts} deadwood.`;
    }
    pushLog(`Phỏm finished: ${ranking.map((r, i) => `#${i + 1} ${r.name} (${r.isU ? 'Ù' : r.mom ? 'Móm' : r.pts + 'pts'})`).join(', ')}`);
    renderActiveGame();
  }

  function advanceAfterDiscard(seat) {
    if (checkInstantU(seat)) return;
    if (state.discards.every(d => d.length >= 4) || state.stock.length === 0) {
      finishRound(null);
      return;
    }
    state.turn = (seat + 1) % state.playerCount;
    state.round = Math.min(4, state.discards[state.turn].length + 1);
    state.phase = 'draw';
    if (state.turn === 0) {
      const canEat = state.lastDiscard && canEatCard(0, state.lastDiscard.card);
      state.status = canEat
        ? `Round ${state.round}/4: Draw from Stock or Eat (Ăn) ${cardName(state.lastDiscard.card)}.`
        : `Round ${state.round}/4: Draw from Stock.`;
      renderActiveGame();
    } else {
      state.status = `${SEATS[state.turn]} is thinking...`;
      renderActiveGame();
      state.timer = setTimeout(() => runBotTurn(state.turn), 500);
    }
  }

  function doDraw(seat) {
    const c = state.stock.pop();
    state.hands[seat].push(c);
    state.hands[seat] = sortHandByRank(state.hands[seat]);
    state.phase = 'discard';
    Sound.card();
    if (seat === 0) {
      state.status = `Drew ${cardName(c)}. Select 1 card to discard.`;
      pushLog(`You drew from stock (stock left: ${state.stock.length}).`);
      renderActiveGame();
    }
  }

  function doEat(seat) {
    const c = state.lastDiscard.card;
    state.discards[state.lastDiscard.seat].pop();
    state.hands[seat].push(c);
    state.eaten[seat].push(c);
    state.hands[seat] = sortHandByRank(state.hands[seat]);
    state.lastDiscard = null;
    state.phase = 'discard';
    Sound.chip();
    pushLog(`${SEATS[seat]} ATE (Ăn) ${cardName(c)}!`);
    if (seat === 0) {
      state.status = `Ate ${cardName(c)}! Select 1 non-eaten card to discard.`;
      renderActiveGame();
    }
  }

  function doDiscard(seat, idx) {
    const c = state.hands[seat][idx];
    if (state.eaten[seat].some(e => e.id === c.id)) {
      if (seat === 0) showToast('Cannot discard an eaten card!');
      return;
    }
    state.hands[seat].splice(idx, 1);
    state.discards[seat].push(c);
    state.lastDiscard = { seat, card: c };
    clearHint();
    Sound.card();
    pushLog(`${SEATS[seat]} discarded ${cardName(c)}.`);
    advanceAfterDiscard(seat);
  }

  function runBotTurn(seat) {
    if (state.phase !== 'draw' || state.turn !== seat) return;
    const dec = decideDrawOrEat(seat);
    if (dec.action === 'eat') doEat(seat);
    else doDraw(seat);
    if (checkInstantU(seat)) return;
    const evals = evaluateDiscardEV(seat, state.hands[seat]);
    const pickIdx = evals.length ? evals[0].idx : 0;
    doDiscard(seat, pickIdx);
  }

  function updateBrain() {
    if (state.phase === 'idle') {
      setBrainMetrics('<div class="text-slate-400">Deal Phỏm to inspect Bitmask Min-Deadwood DFS & Eat/Discard EV.</div>');
      return;
    }
    const mySol = bestPhomMelds(state.hands[0], new Set(state.eaten[0].map(c => c.id)));
    let rows = `
      <div class="flex justify-between"><span class="text-slate-400">Round</span><span class="font-bold text-amber-300">${state.round} / 4</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Your Melds / Deadwood</span><span class="font-bold text-emerald-300">${mySol.melds.length} Phỏm · ${mySol.deadwoodPts} pts</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Stock Remaining</span><span class="font-bold">${state.stock.length} cards</span></div>
    `;
    if (state.turn === 0 && state.phase === 'draw') {
      const dec = decideDrawOrEat(0);
      rows += `<div class="mt-2 pt-2 border-t border-slate-800 flex justify-between">
        <span class="text-slate-400">Optimal Draw Action</span>
        <span class="font-bold text-amber-300">${dec.action === 'eat' ? 'Ăn (Eat)' : 'Draw Stock'}</span>
      </div>`;
    } else if (state.turn === 0 && state.phase === 'discard') {
      const evals = evaluateDiscardEV(0, state.hands[0]).slice(0, 3);
      rows += '<div class="mt-2 pt-2 border-t border-slate-800 space-y-1"><div class="text-[11px] text-slate-400 font-semibold">Top Discard EV Candidates</div>' +
        evals.map((e, i) => `<div class="flex justify-between ${i === 0 ? 'text-amber-300 font-bold' : 'text-slate-300'}"><span>${cardName(e.card)}</span><span>DW ${e.dw} · EV ${e.evScore.toFixed(1)}</span></div>`).join('') + '</div>';
    }
    setBrainMetrics(rows);
  }

  function getHint() {
    if (state.phase === 'idle' || state.phase === 'done') return { html: 'Click <strong>New Round</strong> to deal Phỏm.' };
    if (state.turn !== 0) return { html: 'Wait for the bots to finish their turn.' };
    if (state.phase === 'draw') {
      const dec = decideDrawOrEat(0);
      return {
        html: dec.action === 'eat'
          ? `Optimal EV: <strong>Ăn (Eat) ${cardName(state.lastDiscard.card)}</strong> to lock a Phỏm (EV ${dec.eatEV.toFixed(1)} vs Draw ${dec.drawEV.toFixed(1)}).`
          : `Optimal EV: <strong>Draw from Stock</strong> (EV ${dec.drawEV.toFixed(1)}).`
      };
    }
    const evals = evaluateDiscardEV(0, state.hands[0]);
    const best = evals[0];
    return {
      html: `Optimal Discard: <strong>${cardName(best.card)}</strong> (leaves ${best.dw} deadwood pts, EV ${best.evScore.toFixed(1)}).`,
      cardIdx: best.idx
    };
  }

  function botPlayTurn() {
    if (state.phase === 'idle' || state.phase === 'done') { startRound(); return; }
    if (state.turn !== 0) return;
    if (state.phase === 'draw') {
      const dec = decideDrawOrEat(0);
      if (dec.action === 'eat') doEat(0);
      else doDraw(0);
      if (checkInstantU(0)) return;
    }
    if (state.phase === 'discard' && state.turn === 0) {
      const evals = evaluateDiscardEV(0, state.hands[0]);
      if (evals.length) doDiscard(0, evals[0].idx);
    }
  }

  function onAction(act, idx) {
    if (act === 'phom-new') startRound();
    else if (act === 'phom-seats') { state.playerCount = Number(idx); startRound(); }
    else if (act === 'phom-draw' && state.turn === 0 && state.phase === 'draw') doDraw(0);
    else if (act === 'phom-eat' && state.turn === 0 && state.phase === 'draw' && canEatCard(0, state.lastDiscard?.card)) doEat(0);
    else if (act === 'phom-discard' && state.turn === 0 && state.phase === 'discard') doDiscard(0, idx);
  }

  function render() {
    const mySol = bestPhomMelds(state.hands[0], new Set(state.eaten[0].map(c => c.id)));
    const meldCardIds = new Set(mySol.melds.flat().map(c => c.id));
    const eatenIds = new Set(state.eaten[0].map(c => c.id));
    const canEat = state.turn === 0 && state.phase === 'draw' && state.lastDiscard && canEatCard(0, state.lastDiscard.card);

    const seatPills = [2, 3, 4].map(n => `<button data-action="phom-seats" data-idx="${n}" class="px-2 py-1 rounded text-[11px] font-bold ${state.playerCount === n ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}">${n}P</button>`).join('');
    const botSeats = Array.from({ length: state.playerCount - 1 }, (_, k) => k + 1);
    const seatsHtml = botSeats.map(s => `
      <div class="bg-slate-950/60 border ${state.turn === s && state.phase !== 'done' ? 'border-amber-400' : 'border-emerald-500/20'} rounded-xl p-2.5">
        <div class="flex justify-between items-center text-xs mb-1">
          <span class="font-bold text-slate-200">${SEATS[s]}</span>
          <span class="text-slate-400">${(state.hands[s] || []).length} cards · Eaten: ${(state.eaten[s] || []).length}</span>
        </div>
        <div class="flex flex-wrap gap-1 min-h-[30px]">
          ${(state.discards[s] || []).length
            ? state.discards[s].map(c => `<span class="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-xs font-bold ${isRed(c) ? 'text-rose-400' : 'text-slate-200'}">${cardName(c)}</span>`).join('')
            : '<span class="text-[11px] text-slate-500 italic">No discards</span>'}
        </div>
      </div>
    `).join('');

    const myHandHtml = state.hands[0].map((c, i) => {
      const inMeld = meldCardIds.has(c.id);
      const isEaten = eatenIds.has(c.id);
      const playable = state.turn === 0 && state.phase === 'discard' && !isEaten;
      return `<div class="flex flex-col items-center gap-1">
        ${renderCard(c, {
          playable,
          selected: inMeld,
          hint: getHintCardIdx() === i,
          action: playable ? 'phom-discard' : '',
          idx: i
        })}
        ${isEaten ? '<span class="text-[9px] px-1 rounded bg-amber-500/20 text-amber-300 font-bold">ĂN</span>' : inMeld ? '<span class="text-[9px] px-1 rounded bg-emerald-500/20 text-emerald-300 font-bold">PHỎM</span>' : ''}
      </div>`;
    }).join('');

    const resultsHtml = state.results ? `
      <div class="bg-slate-950/80 border border-amber-400/30 rounded-xl p-3 space-y-2">
        <div class="text-xs font-bold uppercase tracking-wider text-amber-300">Hạ Phỏm & Gửi Bài Results</div>
        ${state.results.map((r, idx) => `
          <div class="flex flex-wrap items-center justify-between gap-2 text-xs bg-slate-900/70 rounded-lg px-2.5 py-1.5">
            <span class="font-bold ${idx === 0 ? 'text-amber-300' : 'text-slate-200'}">#${idx + 1} ${r.name}</span>
            <span class="text-slate-300">Melds: ${r.melds.length} ${r.laidOff.length ? `(Gửi ${r.laidOff.length})` : ''}</span>
            <span class="font-bold ${r.isU ? 'text-emerald-400' : r.mom ? 'text-rose-400' : 'text-slate-200'}">${r.isU ? 'Ù!' : r.mom ? 'MÓM' : `${r.pts} pts`}</span>
          </div>
        `).join('')}
      </div>
    ` : '';

    return `
      <div class="flex flex-col gap-4 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex flex-wrap items-center gap-1.5 text-xs">
            ${seatPills}
            <span class="px-2.5 py-1 rounded-full bg-slate-950/70 border border-emerald-500/30">Round <strong class="text-amber-300">${state.round}/4</strong></span>
            <span class="px-2.5 py-1 rounded-full bg-slate-950/70 border border-emerald-500/30">Stock <strong>${state.stock.length}</strong></span>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-${botSeats.length} gap-2.5">${seatsHtml}</div>

        <div class="flex flex-wrap items-center justify-center gap-4 py-2 bg-slate-950/35 rounded-2xl border border-emerald-500/20">
          <div class="flex flex-col items-center gap-1">
            <span class="text-[11px] text-slate-300 uppercase font-semibold">Stock (${state.stock.length})</span>
            ${state.stock.length ? renderCard(state.stock[0], { faceDown: true, small: true, playable: state.turn === 0 && state.phase === 'draw', action: state.turn === 0 && state.phase === 'draw' ? 'phom-draw' : '' }) : '<div class="text-xs text-slate-500">Empty</div>'}
          </div>
          <div class="flex flex-col items-center gap-1">
            <span class="text-[11px] text-slate-300 uppercase font-semibold">Last Discard</span>
            ${state.lastDiscard ? renderCard(state.lastDiscard.card, { small: true, playable: canEat, action: canEat ? 'phom-eat' : '' }) : '<div class="text-xs text-slate-500 px-3 py-5 border border-dashed border-slate-700 rounded-lg">None</div>'}
          </div>
          <div class="flex flex-col gap-2">
            ${state.turn === 0 && state.phase === 'draw' ? `<button data-action="phom-draw" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold">Draw Stock</button>` : ''}
            ${canEat ? `<button data-action="phom-eat" class="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold">Ăn (Eat) ${cardName(state.lastDiscard.card)}</button>` : ''}
            ${state.phase === 'idle' || state.phase === 'done' ? `<button data-action="phom-new" class="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold">New Round</button>` : ''}
          </div>
        </div>

        ${resultsHtml}

        <div>
          <div class="flex justify-between items-center text-xs mb-2">
            <span class="font-bold text-slate-200">Your Hand (${state.hands[0].length}) · ${mySol.melds.length} Phỏm · ${mySol.deadwoodPts} Deadwood pts</span>
            <span class="text-slate-400">Your discards: ${state.discards[0].map(cardName).join(' ') || '—'}</span>
          </div>
          <div class="flex flex-wrap justify-center gap-2">${myHandHtml}</div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
