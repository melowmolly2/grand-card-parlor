import { Sound } from '../core/sound.js';
import {
  RANK_LABEL, makeDeck, cardName, renderCard
} from '../core/cards.js';
import {
  recordResult, pushLog, showToast,
  clearHint, renderActiveGame, setBrainMetrics
} from '../core/ui.js';

export const meta = {
  id: 'president',
  name: 'President (Daifugō)',
  icon: '👑',
  badge: 'Revolution & Tempo EV',
  sub: '2–6 player climbing game · 4-of-a-kind triggers Revolution (flips ranks!)',
  algo: 'Tempo & Pair-Preservation EV Solver (Revolution-Aware Rank Inversion, 2P–6P)',
  rules: '2 to 6 players split the 52-card deck evenly. Normal rank order: 3 (low) → A → 2 (high). Play a Single, Pair, Triple, or Quad of the same rank beating the previous play (same count). Playing a 4-of-a-kind triggers a REVOLUTION, flipping rank order so 3 is highest and 2 is lowest! First to empty their hand becomes President!'
};

export const engine = (() => {
  const SEATS = ['You', 'East Bot', 'North Bot', 'West Bot', 'Bot 4', 'Bot 5'];
  const state = {
    playerCount: 4,
    hands: [[], [], [], []],
    selected: new Set(),
    turn: 0,
    lastPlay: null, // { seat, count, rank, cards }
    passed: new Set(),
    revolution: false,
    phase: 'idle',
    status: 'Choose 2P–6P and click New Deal to play President.',
    timer: null
  };

  function presRank(r) {
    const base = r === 2 ? 15 : r; // 3..15
    return state.revolution ? (18 - base) : base; // flips 3 <-> 2
  }

  function sortPres(h) {
    return h.slice().sort((a, b) => presRank(a.r) - presRank(b.r));
  }

  function enumeratePlays(hand, prev) {
    const byRank = {};
    hand.forEach((c, i) => { (byRank[c.r] ||= []).push(i); });
    const plays = [];
    for (const [rStr, idxs] of Object.entries(byRank)) {
      const r = Number(rStr);
      const pr = presRank(r);
      for (let cnt = 1; cnt <= idxs.length; cnt++) {
        if (!prev || (cnt === prev.count && pr > presRank(prev.rank))) {
          plays.push({ count: cnt, rank: r, pr, idxs: idxs.slice(0, cnt), cards: idxs.slice(0, cnt).map(i => hand[i]) });
        }
      }
    }
    return plays;
  }

  function bestBotPlay(seat) {
    const prev = state.lastPlay && state.lastPlay.seat !== seat ? state.lastPlay : null;
    const plays = enumeratePlays(state.hands[seat], prev);
    if (!plays.length) return { action: 'pass', reason: 'No higher matching-count set.' };
    const win = plays.find(p => p.count === state.hands[seat].length);
    if (win) return { action: 'play', play: win, reason: 'Immediate President victory!' };

    // Prefer shedding full rank groups (don't break pairs unnecessarily) and lowest rank
    const byRankCount = {};
    state.hands[seat].forEach(c => { byRankCount[c.r] = (byRankCount[c.r] || 0) + 1; });
    plays.sort((a, b) => {
      const fullA = a.count === byRankCount[a.rank] ? 6 : -3;
      const fullB = b.count === byRankCount[b.rank] ? 6 : -3;
      const scA = a.count * 5 + fullA - a.pr * 1.1;
      const scB = b.count * 5 + fullB - b.pr * 1.1;
      return scB - scA;
    });
    return { action: 'play', play: plays[0], reason: `Lowest tempo ${plays[0].count}× ${RANK_LABEL[plays[0].rank]}.` };
  }

  function newDeal() {
    clearTimeout(state.timer);
    clearHint();
    const deck = makeDeck(1);
    state.hands = Array.from({ length: state.playerCount }, () => []);
    const perPlayer = Math.floor(52 / state.playerCount);
    for (let i = 0; i < perPlayer; i++) for (let s = 0; s < state.playerCount; s++) state.hands[s].push(deck.pop());
    state.revolution = false;
    for (let s = 0; s < state.playerCount; s++) state.hands[s] = sortPres(state.hands[s]);
    state.selected = new Set();
    state.lastPlay = null;
    state.passed = new Set();
    state.turn = 0;
    state.phase = 'play';
    state.status = 'Your lead! Select 1–4 cards of the same rank and Play.';
    Sound.card();
    pushLog(`President (${state.playerCount}P) dealt (${perPlayer} cards each).`);
    renderActiveGame();
  }

  function executePlay(seat, cards) {
    const ids = new Set(cards.map(c => c.id));
    state.hands[seat] = state.hands[seat].filter(c => !ids.has(c.id));
    state.lastPlay = { seat, count: cards.length, rank: cards[0].r, cards };
    state.selected.clear();
    clearHint();
    Sound.card();

    if (cards.length === 4) {
      state.revolution = !state.revolution;
      for (let s = 0; s < state.playerCount; s++) state.hands[s] = sortPres(state.hands[s]);
      showToast(state.revolution ? '⚡ REVOLUTION! 3 is now HIGHEST, 2 is LOWEST!' : '⚡ COUNTER-REVOLUTION! Normal ranks restored!');
      pushLog(`${SEATS[seat]} played 4× ${RANK_LABEL[cards[0].r]} — REVOLUTION!`);
    } else {
      pushLog(`${SEATS[seat]} played ${cards.map(cardName).join(' ')}.`);
    }

    if (state.hands[seat].length === 0) {
      state.phase = 'done';
      recordResult('president', seat === 0 ? 'win' : 'loss');
      state.status = seat === 0 ? '👑 You are the President!' : `${SEATS[seat]} became President!`;
      renderActiveGame();
      return;
    }
    advanceTurn();
  }

  function executePass(seat) {
    state.passed.add(seat);
    state.selected.clear();
    clearHint();
    pushLog(`${SEATS[seat]} passed.`);
    advanceTurn();
  }

  function advanceTurn() {
    let next = (state.turn + 1) % state.playerCount;
    let guard = 0;
    while (state.passed.has(next) && guard < state.playerCount) { next = (next + 1) % state.playerCount; guard++; }
    if (state.lastPlay && next === state.lastPlay.seat) {
      state.passed.clear();
      state.lastPlay = null;
      state.turn = next;
      state.status = `${SEATS[next]} cleared the table and leads fresh!`;
    } else {
      state.turn = next;
      state.status = next === 0 ? 'Your turn — beat the rank (same count) or Pass.' : `${SEATS[next]} thinking...`;
    }
    renderActiveGame();
    if (state.turn !== 0 && state.phase === 'play') state.timer = setTimeout(runBotTurn, 440);
  }

  function runBotTurn() {
    if (state.phase !== 'play' || state.turn === 0) return;
    const dec = bestBotPlay(state.turn);
    if (dec.action === 'play') executePlay(state.turn, dec.play.cards);
    else executePass(state.turn);
  }

  function updateBrain() {
    if (state.phase === 'idle') {
      setBrainMetrics('<div class="text-slate-400">Deal President to inspect Revolution-aware Tempo EV.</div>');
      return;
    }
    setBrainMetrics(`
      <div class="flex justify-between"><span class="text-slate-400">Rank Order</span><span class="font-bold ${state.revolution ? 'text-rose-400' : 'text-emerald-300'}">${state.revolution ? 'REVOLUTION (2→3)' : 'Normal (3→2)'}</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Your Cards Left</span><span class="font-bold text-amber-300">${state.hands[0].length}</span></div>
    `);
  }

  function getHint() {
    if (state.phase !== 'play') return { html: 'Click <strong>New Deal</strong> to start President.' };
    if (state.turn !== 0) return { html: 'Waiting for bots...' };
    const dec = bestBotPlay(0);
    return dec.action === 'pass'
      ? { html: `Optimal Move: <strong>Pass</strong> — ${dec.reason}` }
      : { html: `Optimal Move: Play <strong>${dec.play.cards.map(cardName).join(' ')}</strong> — ${dec.reason}` };
  }

  function botPlayTurn() {
    if (state.phase !== 'play') { newDeal(); return; }
    if (state.turn !== 0) return;
    const dec = bestBotPlay(0);
    if (dec.action === 'play') executePlay(0, dec.play.cards);
    else executePass(0);
  }

  function onAction(act, idx) {
    if (act === 'pr-new') newDeal();
    else if (act === 'pr-seats') { state.playerCount = idx; newDeal(); }
    else if (act === 'pr-toggle' && state.phase === 'play' && state.turn === 0) {
      if (state.selected.has(idx)) state.selected.delete(idx); else state.selected.add(idx);
      Sound.click(); renderActiveGame();
    } else if (act === 'pr-play' && state.phase === 'play' && state.turn === 0) {
      const cards = [...state.selected].map(i => state.hands[0][i]).filter(Boolean);
      if (!cards.length || !cards.every(c => c.r === cards[0].r)) { showToast('All selected cards must have the same rank.'); return; }
      const prev = state.lastPlay && state.lastPlay.seat !== 0 ? state.lastPlay : null;
      if (prev && (cards.length !== prev.count || presRank(cards[0].r) <= presRank(prev.rank))) {
        showToast(`Must play ${prev.count} cards strictly higher than ${RANK_LABEL[prev.rank]}.`);
        return;
      }
      executePlay(0, cards);
    } else if (act === 'pr-pass' && state.phase === 'play' && state.turn === 0 && state.lastPlay) {
      executePass(0);
    }
  }

  function render() {
    const seatPills = [2, 3, 4, 6].map(n => `<button data-action="pr-seats" data-idx="${n}" class="px-2 py-1 rounded text-[11px] font-bold ${state.playerCount === n ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}">${n}P</button>`).join('');
    const botSeats = Array.from({ length: state.playerCount - 1 }, (_, k) => k + 1);
    const botGrid = botSeats.length <= 3 ? `grid-cols-${botSeats.length}` : 'grid-cols-2 sm:grid-cols-3';
    return `
      <div class="flex flex-col gap-4 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex gap-1.5 items-center">
            ${seatPills}
            ${state.revolution ? '<span class="px-2.5 py-1 rounded-full bg-rose-500/20 border border-rose-400/50 text-rose-300 text-xs font-bold">⚡ REVOLUTION</span>' : ''}
            <button data-action="pr-new" class="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold">New Deal</button>
          </div>
        </div>

        <div class="grid ${botGrid} gap-2 text-center text-xs">
          ${botSeats.map(s => `<div class="bg-slate-950/55 border ${state.turn === s && state.phase === 'play' ? 'border-amber-400' : 'border-emerald-500/20'} rounded-xl py-2 px-2"><div class="font-bold text-slate-200">${SEATS[s]}</div><div class="text-slate-400">${(state.hands[s] || []).length} cards ${state.passed.has(s) ? '· Passed' : ''}</div></div>`).join('')}
        </div>

        <div class="flex flex-col items-center justify-center gap-3 py-4 bg-slate-950/35 rounded-2xl border border-emerald-500/20">
          ${state.lastPlay
            ? `<div class="text-[11px] text-amber-300 font-semibold">${SEATS[state.lastPlay.seat]} played ${state.lastPlay.count}× ${RANK_LABEL[state.lastPlay.rank]}</div>
               <div class="flex gap-1.5">${state.lastPlay.cards.map(c => renderCard(c, { small: true })).join('')}</div>`
            : '<div class="text-xs text-slate-400 italic py-4">Fresh Lead — Play 1 to 4 of any rank</div>'}
          ${state.phase === 'play' && state.turn === 0 ? `
            <div class="flex gap-2">
              <button data-action="pr-play" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold">Play Selected (${state.selected.size})</button>
              ${state.lastPlay ? `<button data-action="pr-pass" class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold">Pass</button>` : ''}
            </div>
          ` : ''}
        </div>

        <div>
          <div class="text-xs text-slate-300 mb-2 font-semibold">Your Hand (${state.hands[0].length})</div>
          <div class="flex flex-wrap justify-center gap-1.5">
            ${state.hands[0].map((c, i) => renderCard(c, {
              playable: state.phase === 'play' && state.turn === 0,
              selected: state.selected.has(i),
              action: state.phase === 'play' && state.turn === 0 ? 'pr-toggle' : '',
              idx: i
            })).join('')}
          </div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
