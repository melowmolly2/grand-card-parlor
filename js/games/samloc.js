import { Sound } from '../core/sound.js';
import {
  RANK_LABEL, makeDeck, cardName, renderCard
} from '../core/cards.js';
import {
  recordResult, pushLog, showToast,
  clearHint, renderActiveGame, setBrainMetrics
} from '../core/ui.js';

export const meta = {
  id: 'samloc',
  name: 'Sâm Lốc',
  icon: '🌪️',
  badge: 'Tempo & Báo Sâm EV',
  sub: '2–5 player 10-card Northern Vietnamese climbing game · No suit tie-breaks',
  algo: 'Tempo / Control EV Solver + Opening Báo Sâm Unstoppable-Line Probability (2P–5P)',
  rules: '2 to 5 players get 10 cards each. Rank order: 3 (low) → A → 2 (high), with NO suit hierarchy (you must strictly beat the rank). Valid combos: Single, Pair, Triple, Straight (3+ cards, A-2-3 valid, no 2-high wrap), and Quads (beats any single 2). You cannot finish on a 2 (Thối 2). Declare Báo Sâm on turn 1 if you think nobody can block your run!'
};

export const engine = (() => {
  const SEATS = ['You', 'East Bot', 'North Bot', 'West Bot', 'Bot 4'];
  const state = {
    playerCount: 4,
    hands: [[], [], [], []],
    selected: new Set(),
    turn: 0,
    lastPlay: null, // { seat, combo, cards }
    passed: new Set(),
    baoSamSeat: null,
    phase: 'idle', // idle | bao | play | done
    status: 'Choose 2P–5P and click New Deal to play Sâm Lốc.',
    timer: null
  };

  function samRank(r) { return r === 2 ? 15 : r; } // 3..14(A), 2=15

  function sortSam(hand) {
    return hand.slice().sort((a, b) => samRank(a.r) - samRank(b.r));
  }

  function classifyCombo(cards) {
    if (!cards.length) return null;
    const sorted = sortSam(cards);
    const n = sorted.length;
    const rs = sorted.map(c => samRank(c.r));
    if (n === 1) return { type: 'single', len: 1, high: rs[0] };
    if (n === 2 && rs[0] === rs[1]) return { type: 'pair', len: 2, high: rs[0] };
    if (n === 3 && rs[0] === rs[2]) return { type: 'triple', len: 3, high: rs[0] };
    if (n === 4 && rs[0] === rs[3]) return { type: 'quad', len: 4, high: rs[0] };
    if (n >= 3) {
      // Standard straight (no 2)
      if (!rs.includes(15)) {
        let ok = true;
        for (let i = 1; i < n; i++) if (rs[i] !== rs[i - 1] + 1) ok = false;
        if (ok) return { type: 'straight', len: n, high: rs[n - 1] };
      }
      // Special A-2-3 straight (A=1, 2=2, 3=3...)
      const lowVals = cards.map(c => c.r === 14 ? 1 : c.r).sort((a, b) => a - b);
      let okLow = true;
      for (let i = 1; i < n; i++) if (lowVals[i] !== lowVals[i - 1] + 1) okLow = false;
      if (okLow && lowVals[0] <= 2) return { type: 'straight', len: n, high: lowVals[n - 1] };
    }
    return null;
  }

  function beats(cand, prev) {
    if (!cand) return false;
    if (!prev) return true;
    // Quad chops single 2
    if (cand.type === 'quad' && prev.type === 'single' && prev.high === 15) return true;
    return cand.type === prev.type && cand.len === prev.len && cand.high > prev.high;
  }

  function enumeratePlays(hand, prevCombo) {
    const plays = [];
    const sorted = sortSam(hand);
    const byRank = {};
    sorted.forEach((c, i) => { (byRank[samRank(c.r)] ||= []).push(i); });

    // Singles, pairs, triples, quads
    for (const idxs of Object.values(byRank)) {
      plays.push([idxs[0]]);
      if (idxs.length >= 2) plays.push(idxs.slice(0, 2));
      if (idxs.length >= 3) plays.push(idxs.slice(0, 3));
      if (idxs.length === 4) plays.push(idxs.slice(0, 4));
    }
    // Straights (no 2)
    const uniqRanks = Object.keys(byRank).map(Number).filter(r => r < 15).sort((a, b) => a - b);
    for (let i = 0; i < uniqRanks.length; i++) {
      const seq = [byRank[uniqRanks[i]][0]];
      for (let j = i + 1; j < uniqRanks.length; j++) {
        if (uniqRanks[j] === uniqRanks[j - 1] + 1) {
          seq.push(byRank[uniqRanks[j]][0]);
          if (seq.length >= 3) plays.push(seq.slice());
        } else break;
      }
    }

    const valid = [];
    for (const idxs of plays) {
      const cards = idxs.map(i => sorted[i]);
      const combo = classifyCombo(cards);
      if (!combo) continue;
      // Rule: cannot leave 0 cards by playing a 2 last
      if (idxs.length === sorted.length && cards.every(c => c.r === 2)) continue;
      if (beats(combo, prevCombo)) valid.push({ idxs, cards, combo });
    }
    return { sorted, valid };
  }

  function estimateBaoSamEV(hand) {
    const highCards = hand.filter(c => samRank(c.r) >= 13).length;
    const twos = hand.filter(c => c.r === 2).length;
    return (twos * 2.5 + highCards * 1.1) - 6.5;
  }

  function bestBotPlay(seat) {
    const prev = state.lastPlay && state.lastPlay.seat !== seat ? state.lastPlay.combo : null;
    const { sorted, valid } = enumeratePlays(state.hands[seat], prev);
    if (!valid.length) return { action: 'pass', reason: 'No beating combo.' };

    // Immediate win check
    const winPlay = valid.find(v => v.idxs.length === sorted.length);
    if (winPlay) return { action: 'play', play: winPlay, reason: 'Immediate winning shed!' };

    // Score plays: prefer multi-card sheds & low rank when leading; cheapest beater when following
    const scored = valid.map(v => {
      let score = v.combo.len * 4.5 - v.combo.high * 0.85;
      if (v.combo.type === 'quad' && (!prev || prev.high < 15)) score -= 8; // conserve quad
      if (v.cards.some(c => c.r === 2) && sorted.length > 3) score -= 4.2; // conserve 2s early
      return { ...v, score };
    }).sort((a, b) => b.score - a.score);

    // If following and only expensive 2-play left while opponent still has many cards, sometimes pass
    if (prev && scored[0].cards.every(c => c.r === 2) && state.hands[state.lastPlay.seat].length >= 5 && sorted.length >= 6) {
      return { action: 'pass', reason: 'Conserving 2 while opponent still has 5+ cards.' };
    }
    return { action: 'play', play: scored[0], reason: `Best tempo play (${scored[0].combo.type}, len ${scored[0].combo.len}).` };
  }

  function newDeal() {
    clearTimeout(state.timer);
    clearHint();
    const n = state.playerCount;
    const deck = makeDeck(1);
    state.hands = Array.from({ length: n }, () => []);
    for (let i = 0; i < 10; i++) for (let s = 0; s < n; s++) state.hands[s].push(deck.pop());
    for (let s = 0; s < n; s++) state.hands[s] = sortSam(state.hands[s]);
    state.selected = new Set();
    state.lastPlay = null;
    state.passed = new Set();
    state.baoSamSeat = null;
    state.turn = 0;
    state.phase = 'bao';
    state.status = `${n}P Sâm Lốc: Declare Báo Sâm (go first, must sweep unblocked) or Normal Play.`;
    Sound.card();
    pushLog(`Sâm Lốc (${n}P) dealt (10 cards each).`);
    renderActiveGame();
  }

  function startPlay(baoSeat = null) {
    state.baoSamSeat = baoSeat;
    state.phase = 'play';
    state.turn = baoSeat !== null ? baoSeat : 0;
    state.status = baoSeat !== null
      ? `${SEATS[baoSeat]} declared BÁO SÂM! Must win unblocked.`
      : 'Your lead — select cards and click Play Selected.';
    if (baoSeat !== null) pushLog(`${SEATS[baoSeat]} declared BÁO SÂM!`);
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBotTurn, 480);
  }

  function executePlay(seat, cards, combo) {
    const ids = new Set(cards.map(c => c.id));
    state.hands[seat] = state.hands[seat].filter(c => !ids.has(c.id));
    state.selected.clear();
    clearHint();
    Sound.card();

    // If someone blocked a Báo Sâm declarer, declarer loses immediately!
    if (state.baoSamSeat !== null && seat !== state.baoSamSeat) {
      state.phase = 'done';
      const weWin = state.baoSamSeat !== 0;
      recordResult('samloc', weWin ? 'win' : 'loss');
      state.status = `${SEATS[seat]} blocked ${SEATS[state.baoSamSeat]}'s Báo Sâm! ${SEATS[state.baoSamSeat]} loses!`;
      pushLog(state.status);
      renderActiveGame();
      return;
    }

    state.lastPlay = { seat, cards, combo };
    pushLog(`${SEATS[seat]} played ${cards.map(cardName).join(' ')} (${combo.type}).`);

    if (state.hands[seat].length === 0) {
      state.phase = 'done';
      recordResult('samloc', seat === 0 ? 'win' : 'loss');
      state.status = seat === 0
        ? (state.baoSamSeat === 0 ? 'BÁO SÂM VICTORY! Unstoppable sweep!' : 'You emptied your hand and won Sâm Lốc!')
        : `${SEATS[seat]} won Sâm Lốc!`;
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
    const n = state.playerCount;
    let next = (state.turn + 1) % n;
    let guard = 0;
    while (state.passed.has(next) && guard < n) { next = (next + 1) % n; guard++; }
    if (state.lastPlay && next === state.lastPlay.seat) {
      state.passed.clear();
      state.lastPlay = null;
      state.turn = next;
      state.status = `${SEATS[next]} takes control with a fresh lead!`;
    } else {
      state.turn = next;
      state.status = next === 0 ? 'Your turn — beat the table combo or Pass.' : `${SEATS[next]} thinking...`;
    }
    renderActiveGame();
    if (state.turn !== 0 && state.phase === 'play') state.timer = setTimeout(runBotTurn, 460);
  }

  function runBotTurn() {
    if (state.phase !== 'play' || state.turn === 0) return;
    const dec = bestBotPlay(state.turn);
    if (dec.action === 'play') executePlay(state.turn, dec.play.cards, dec.play.combo);
    else executePass(state.turn);
  }

  function updateBrain() {
    if (state.phase === 'idle') {
      setBrainMetrics('<div class="text-slate-400">Deal Sâm Lốc to inspect Tempo EV & Báo Sâm analysis.</div>');
      return;
    }
    const baoEV = estimateBaoSamEV(state.hands[0]);
    const prev = state.lastPlay && state.lastPlay.seat !== 0 ? state.lastPlay.combo : null;
    const { valid } = enumeratePlays(state.hands[0], prev);
    setBrainMetrics(`
      <div class="flex justify-between"><span class="text-slate-400">Báo Sâm EV Score</span><span class="font-bold ${baoEV >= 0 ? 'text-emerald-400' : 'text-slate-300'}">${baoEV.toFixed(1)}</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Legal Combos</span><span class="font-bold text-amber-300">${valid.length}</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Your Cards Left</span><span class="font-bold">${state.hands[0].length}</span></div>
    `);
  }

  function getHint() {
    if (state.phase === 'idle' || state.phase === 'done') return { html: 'Click <strong>New Deal</strong> to start Sâm Lốc.' };
    if (state.phase === 'bao') {
      const ev = estimateBaoSamEV(state.hands[0]);
      return { html: ev >= 0.5 ? `Strong hand (EV +${ev.toFixed(1)}): Consider <strong>Báo Sâm</strong>!` : `Optimal Opening: <strong>Normal Play</strong> (Báo Sâm EV ${ev.toFixed(1)}).` };
    }
    if (state.turn !== 0) return { html: 'Waiting for bots...' };
    const dec = bestBotPlay(0);
    if (dec.action === 'pass') return { html: `Optimal Move: <strong>Pass</strong> — ${dec.reason}` };
    return { html: `Optimal Move: Play <strong>${dec.play.cards.map(cardName).join(' ')}</strong> (${dec.play.combo.type}) — ${dec.reason}` };
  }

  function botPlayTurn() {
    if (state.phase === 'idle' || state.phase === 'done') { newDeal(); return; }
    if (state.phase === 'bao') { startPlay(estimateBaoSamEV(state.hands[0]) >= 0.8 ? 0 : null); return; }
    if (state.turn !== 0) return;
    const dec = bestBotPlay(0);
    if (dec.action === 'play') executePlay(0, dec.play.cards, dec.play.combo);
    else executePass(0);
  }

  function onAction(act, idx) {
    if (act === 'sl-new') newDeal();
    else if (act === 'sl-seats') { state.playerCount = Number(idx); newDeal(); }
    else if (act === 'sl-bao') startPlay(0);
    else if (act === 'sl-normal') startPlay(null);
    else if (act === 'sl-toggle' && state.phase === 'play' && state.turn === 0) {
      if (state.selected.has(idx)) state.selected.delete(idx);
      else state.selected.add(idx);
      Sound.click();
      renderActiveGame();
    } else if (act === 'sl-play' && state.phase === 'play' && state.turn === 0) {
      const cards = [...state.selected].map(i => state.hands[0][i]).filter(Boolean);
      const combo = classifyCombo(cards);
      const prev = state.lastPlay && state.lastPlay.seat !== 0 ? state.lastPlay.combo : null;
      if (!combo) { showToast('Invalid Sâm Lốc combination.'); return; }
      if (cards.length === state.hands[0].length && cards.every(c => c.r === 2)) { showToast('Cannot finish on a 2 (Thối 2)!'); return; }
      if (!beats(combo, prev)) { showToast('Must strictly beat rank of current table combo.'); return; }
      executePlay(0, cards, combo);
    } else if (act === 'sl-pass' && state.phase === 'play' && state.turn === 0 && state.lastPlay) {
      executePass(0);
    }
  }

  function render() {
    const seatPills = [2, 3, 4, 5].map(n => `<button data-action="sl-seats" data-idx="${n}" class="px-2 py-1 rounded text-[11px] font-bold ${state.playerCount === n ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}">${n}P</button>`).join('');
    const botSeats = Array.from({ length: state.playerCount - 1 }, (_, k) => k + 1);
    const botGrid = botSeats.length <= 3 ? `grid-cols-${botSeats.length}` : 'grid-cols-2 sm:grid-cols-4';
    const seatsHtml = botSeats.map(s => `
      <div class="bg-slate-950/55 border ${state.turn === s && state.phase === 'play' ? 'border-amber-400' : 'border-emerald-500/20'} rounded-xl py-2 px-3 text-center text-xs">
        <div class="font-bold text-slate-200">${SEATS[s]}</div>
        <div class="text-slate-400">${(state.hands[s] || []).length} cards ${state.passed.has(s) ? '· Passed' : ''}</div>
      </div>
    `).join('');

    return `
      <div class="flex flex-col gap-4 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex items-center gap-1.5">
            ${seatPills}
            <button data-action="sl-new" class="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold">New Deal</button>
          </div>
        </div>

        <div class="grid ${botGrid} gap-2">${seatsHtml}</div>

        <div class="flex flex-col items-center justify-center gap-3 py-4 bg-slate-950/35 rounded-2xl border border-emerald-500/20">
          ${state.lastPlay
            ? `<div class="text-[11px] text-amber-300 uppercase font-semibold">${SEATS[state.lastPlay.seat]} played (${state.lastPlay.combo.type})</div>
               <div class="flex flex-wrap justify-center gap-1.5">${state.lastPlay.cards.map(c => renderCard(c, { small: true })).join('')}</div>`
            : '<div class="text-xs text-slate-400 italic py-4">Fresh Lead — Play any valid combo</div>'}
          <div class="flex flex-wrap justify-center gap-2 mt-1">
            ${state.phase === 'bao' ? `
              <button data-action="sl-bao" class="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold">⚡ Báo Sâm!</button>
              <button data-action="sl-normal" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold">Normal Play</button>
            ` : ''}
            ${state.phase === 'play' && state.turn === 0 ? `
              <button data-action="sl-play" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold">Play Selected (${state.selected.size})</button>
              ${state.lastPlay ? `<button data-action="sl-pass" class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold">Pass</button>` : ''}
            ` : ''}
          </div>
        </div>

        <div>
          <div class="text-xs text-slate-300 mb-2 font-semibold">Your Hand (${state.hands[0].length})</div>
          <div class="flex flex-wrap justify-center gap-1.5">
            ${state.hands[0].map((c, i) => renderCard(c, {
              playable: state.phase === 'play' && state.turn === 0,
              selected: state.selected.has(i),
              action: state.phase === 'play' && state.turn === 0 ? 'sl-toggle' : '',
              idx: i
            })).join('')}
          </div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
