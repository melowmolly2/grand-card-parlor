import { Sound } from '../core/sound.js';
import {
  makeDeck, cardName, renderCard, evalPoker5
} from '../core/cards.js';
import {
  recordResult, pushLog, showToast,
  clearHint, renderActiveGame, setBrainMetrics
} from '../core/ui.js';

export const meta = {
  id: 'bigtwo',
  name: 'Big Two (Đại Lão Nhị)',
  icon: '🀄',
  badge: '5-Card Combo EV',
  sub: '13-card Cantonese/Asian climbing · Poker 5-card combos & 2♠ highest',
  algo: 'Combo-Decomposition & Tempo EV Solver (5-Card Poker Hierarchy + 2♠ Control)',
  rules: '4 players get 13 cards. 3♦ leads first. Suit order: ♦ < ♣ < ♥ < ♠; Rank order: 3 → A → 2 (2♠ is highest). Play Singles, Pairs, Triples, or 5-Card Poker Combos (Straight < Flush < Full House < Four-of-a-Kind+1 < Straight Flush). First to 0 cards wins!'
};

export const engine = (() => {
  const SEATS = ['You', 'East Bot', 'North Bot', 'West Bot'];
  const B2_SUIT = { D: 0, C: 1, H: 2, S: 3 };
  const state = {
    hands: [[], [], [], []],
    selected: new Set(),
    turn: 0,
    lastPlay: null,
    passed: new Set(),
    firstTurn: true,
    phase: 'idle',
    status: 'Click New Deal to play Big Two (3♦ leads).',
    timer: null
  };

  function b2Rank(r) { return r === 2 ? 15 : r; } // 3..14(A), 2=15
  function cardScore(c) { return b2Rank(c.r) * 4 + B2_SUIT[c.s]; }
  function sortB2(h) { return h.slice().sort((a, b) => cardScore(a) - cardScore(b)); }

  function classifyB2(cards) {
    const n = cards.length;
    const s = sortB2(cards);
    if (n === 1) return { type: 'single', len: 1, power: cardScore(s[0]), label: 'Single' };
    if (n === 2 && s[0].r === s[1].r) return { type: 'pair', len: 2, power: cardScore(s[1]), label: 'Pair' };
    if (n === 3 && s[0].r === s[2].r) return { type: 'triple', len: 3, power: cardScore(s[2]), label: 'Triple' };
    if (n === 5) {
      const ev = evalPoker5(s);
      if (ev.cat >= 4) { // Straight(4), Flush(5), FullHouse(6), Quads(7), StraightFlush(8)
        return { type: 'five', len: 5, power: ev.score * 4 + B2_SUIT[s[4].s], label: ev.name };
      }
    }
    return null;
  }

  function beats(cand, prev) {
    if (!cand) return false;
    if (!prev) return true;
    return cand.type === prev.type && cand.len === prev.len && cand.power > prev.power;
  }

  function enumeratePlays(hand, prev, mustInclude3D) {
    const s = sortB2(hand);
    const byRank = {};
    s.forEach((c, i) => { (byRank[c.r] ||= []).push(i); });
    const cands = [];

    // 1, 2, 3 of a kind
    for (const idxs of Object.values(byRank)) {
      for (const i of idxs) cands.push([i]);
      if (idxs.length >= 2) cands.push(idxs.slice(0, 2));
      if (idxs.length >= 3) cands.push(idxs.slice(0, 3));
    }
    // Sample strong 5-card hands (Full Houses, Flushes, Straights)
    const trips = Object.values(byRank).filter(a => a.length >= 3);
    const pairs = Object.values(byRank).filter(a => a.length >= 2);
    for (const t of trips) {
      for (const p of pairs) {
        if (p[0] !== t[0]) cands.push([...t.slice(0, 3), ...p.slice(0, 2)]);
      }
    }
    // Flushes
    const bySuit = { D: [], C: [], H: [], S: [] };
    s.forEach((c, i) => bySuit[c.s].push(i));
    for (const arr of Object.values(bySuit)) {
      if (arr.length >= 5) cands.push(arr.slice(0, 5));
    }
    // Straights (3..A)
    const uniq = Object.keys(byRank).map(Number).filter(r => r !== 2).sort((a, b) => a - b);
    for (let i = 0; i + 4 < uniq.length; i++) {
      if (uniq[i + 4] - uniq[i] === 4) {
        cands.push([0, 1, 2, 3, 4].map(k => byRank[uniq[i + k]][0]));
      }
    }

    const out = [];
    for (const idxs of cands) {
      const cards = idxs.map(i => s[i]);
      if (mustInclude3D && !cards.some(c => c.r === 3 && c.s === 'D')) continue;
      const combo = classifyB2(cards);
      if (combo && beats(combo, prev)) out.push({ idxs, cards, combo });
    }
    return out;
  }

  function bestBotPlay(seat) {
    const prev = state.lastPlay && state.lastPlay.seat !== seat ? state.lastPlay.combo : null;
    const plays = enumeratePlays(state.hands[seat], prev, state.firstTurn);
    if (!plays.length) return { action: 'pass', reason: 'No legal beating combo.' };
    const win = plays.find(p => p.cards.length === state.hands[seat].length);
    if (win) return { action: 'play', play: win, reason: 'Immediate winning play!' };
    plays.sort((a, b) => (b.combo.len * 18 - b.combo.power * 0.00001 - b.cards.reduce((x, c) => x + cardScore(c), 0) / b.cards.length) -
                         (a.combo.len * 18 - a.combo.power * 0.00001 - a.cards.reduce((x, c) => x + cardScore(c), 0) / a.cards.length));
    return { action: 'play', play: plays[0], reason: `Best EV tempo (${plays[0].combo.label}).` };
  }

  function newDeal() {
    clearTimeout(state.timer);
    clearHint();
    const deck = makeDeck(1);
    state.hands = [[], [], [], []];
    for (let i = 0; i < 13; i++) for (let s = 0; s < 4; s++) state.hands[s].push(deck.pop());
    for (let s = 0; s < 4; s++) state.hands[s] = sortB2(state.hands[s]);
    state.selected = new Set();
    state.lastPlay = null;
    state.passed = new Set();
    state.firstTurn = true;
    state.turn = state.hands.findIndex(h => h.some(c => c.r === 3 && c.s === 'D'));
    state.phase = 'play';
    state.status = `${SEATS[state.turn]} holds 3♦ and leads first!`;
    Sound.card();
    pushLog(`Big Two dealt. ${SEATS[state.turn]} has 3♦.`);
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBotTurn, 500);
  }

  function executePlay(seat, cards, combo) {
    const ids = new Set(cards.map(c => c.id));
    state.hands[seat] = state.hands[seat].filter(c => !ids.has(c.id));
    state.lastPlay = { seat, cards, combo };
    state.firstTurn = false;
    state.selected.clear();
    clearHint();
    Sound.card();
    pushLog(`${SEATS[seat]} played ${cards.map(cardName).join(' ')} (${combo.label}).`);
    if (state.hands[seat].length === 0) {
      state.phase = 'done';
      recordResult('bigtwo', seat === 0 ? 'win' : 'loss');
      state.status = seat === 0 ? 'You won Big Two!' : `${SEATS[seat]} won Big Two!`;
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
    let next = (state.turn + 1) % 4;
    let guard = 0;
    while (state.passed.has(next) && guard < 4) { next = (next + 1) % 4; guard++; }
    if (state.lastPlay && next === state.lastPlay.seat) {
      state.passed.clear();
      state.lastPlay = null;
      state.turn = next;
      state.status = `${SEATS[next]} wins the trick and leads fresh!`;
    } else {
      state.turn = next;
      state.status = next === 0 ? 'Your turn — beat the combo or Pass.' : `${SEATS[next]} thinking...`;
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
      setBrainMetrics('<div class="text-slate-400">Deal Big Two to inspect 5-Card Combo EV & Tempo.</div>');
      return;
    }
    const prev = state.lastPlay && state.lastPlay.seat !== 0 ? state.lastPlay.combo : null;
    const plays = enumeratePlays(state.hands[0], prev, state.firstTurn && state.turn === 0);
    setBrainMetrics(`
      <div class="flex justify-between"><span class="text-slate-400">Legal Plays</span><span class="font-bold text-amber-300">${plays.length}</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Cards Left</span><span class="font-bold">${state.hands[0].length}</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Table Combo</span><span class="font-bold text-emerald-300">${state.lastPlay ? state.lastPlay.combo.label : 'Free Lead'}</span></div>
    `);
  }

  function getHint() {
    if (state.phase !== 'play') return { html: 'Click <strong>New Deal</strong> to start Big Two.' };
    if (state.turn !== 0) return { html: 'Waiting for bots...' };
    const dec = bestBotPlay(0);
    return dec.action === 'pass'
      ? { html: `Optimal Move: <strong>Pass</strong> — ${dec.reason}` }
      : { html: `Optimal Move: Play <strong>${dec.play.cards.map(cardName).join(' ')}</strong> (${dec.play.combo.label}).` };
  }

  function botPlayTurn() {
    if (state.phase !== 'play') { newDeal(); return; }
    if (state.turn !== 0) return;
    const dec = bestBotPlay(0);
    if (dec.action === 'play') executePlay(0, dec.play.cards, dec.play.combo);
    else executePass(0);
  }

  function onAction(act, idx) {
    if (act === 'b2-new') newDeal();
    else if (act === 'b2-toggle' && state.phase === 'play' && state.turn === 0) {
      if (state.selected.has(idx)) state.selected.delete(idx); else state.selected.add(idx);
      Sound.click(); renderActiveGame();
    } else if (act === 'b2-play' && state.phase === 'play' && state.turn === 0) {
      const cards = [...state.selected].map(i => state.hands[0][i]).filter(Boolean);
      if (state.firstTurn && !cards.some(c => c.r === 3 && c.s === 'D')) { showToast('First play must include 3♦!'); return; }
      const combo = classifyB2(cards);
      const prev = state.lastPlay && state.lastPlay.seat !== 0 ? state.lastPlay.combo : null;
      if (!combo || !beats(combo, prev)) { showToast('Invalid or weaker Big Two combination.'); return; }
      executePlay(0, cards, combo);
    } else if (act === 'b2-pass' && state.phase === 'play' && state.turn === 0 && state.lastPlay) {
      executePass(0);
    }
  }

  function render() {
    return `
      <div class="flex flex-col gap-4 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <button data-action="b2-new" class="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold">New Deal</button>
        </div>

        <div class="grid grid-cols-3 gap-2">
          ${[1, 2, 3].map(s => `<div class="bg-slate-950/55 border ${state.turn === s && state.phase === 'play' ? 'border-amber-400' : 'border-emerald-500/20'} rounded-xl py-2 px-2 text-center text-xs"><div class="font-bold text-slate-200">${SEATS[s]}</div><div class="text-slate-400">${state.hands[s].length} cards ${state.passed.has(s) ? '· Passed' : ''}</div></div>`).join('')}
        </div>

        <div class="flex flex-col items-center justify-center gap-3 py-4 bg-slate-950/35 rounded-2xl border border-emerald-500/20">
          ${state.lastPlay
            ? `<div class="text-[11px] text-amber-300 uppercase font-semibold">${SEATS[state.lastPlay.seat]} — ${state.lastPlay.combo.label}</div>
               <div class="flex flex-wrap justify-center gap-1.5">${state.lastPlay.cards.map(c => renderCard(c, { small: true })).join('')}</div>`
            : '<div class="text-xs text-slate-400 italic py-4">Table clear — play Single, Pair, Triple, or 5-Card Poker hand</div>'}
          ${state.phase === 'play' && state.turn === 0 ? `
            <div class="flex gap-2">
              <button data-action="b2-play" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold">Play Selected (${state.selected.size})</button>
              ${state.lastPlay ? `<button data-action="b2-pass" class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold">Pass</button>` : ''}
            </div>
          ` : ''}
        </div>

        <div>
          <div class="text-xs text-slate-300 mb-2 font-semibold">Your Hand (${state.hands[0].length})</div>
          <div class="flex flex-wrap justify-center gap-1.5">
            ${state.hands[0].map((c, i) => renderCard(c, {
              playable: state.phase === 'play' && state.turn === 0,
              selected: state.selected.has(i),
              action: state.phase === 'play' && state.turn === 0 ? 'b2-toggle' : '',
              idx: i
            })).join('')}
          </div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
