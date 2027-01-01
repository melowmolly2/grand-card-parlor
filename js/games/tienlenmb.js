// Tiến Lên Miền Bắc — Strict Northern Vietnamese Rules (Same-Suit Singles/Straights, Same-Color Pairs, 2P-4P Oval Table)
import { Sound } from '../core/sound.js';
import { makeDeck, renderCard, cardName, isRed } from '../core/cards.js';
import {
  recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics,
  renderOvalTable, animateDeal, animateCardFlight
} from '../core/ui.js';

export const meta = {
  id: 'tienlenmb',
  name: 'Tiến Lên Miền Bắc',
  icon: '🐉',
  badge: 'Strict Suit/Color AI',
  sub: '2P–4P Northern Tiến Lên • Same-suit singles/straights & same-color pairs',
  algo: 'Strict Northern Combo Partitioner & Tempo Shedding Heuristic',
  rules: 'Northern Vietnamese Tiến Lên enforces strict matching: singles must beat with the SAME SUIT (except 2s), pairs must match COLOR (red-red or black-black), and straights (3+ cards, no 2s) must be the SAME SUIT! First to shed all cards wins.'
};

export const engine = (() => {
  const tlVal = r => (r === 2 ? 15 : r);
  const SUIT_P = { S: 0, C: 1, D: 2, H: 3 };
  const colorKey = c => (isRed(c) ? 'R' : 'B');

  function sortTL(hand) { return hand.slice().sort((a, b) => tlVal(a.r) - tlVal(b.r) || SUIT_P[a.s] - SUIT_P[b.s]); }

  function classify(cards) {
    if (!cards.length) return null;
    const s = sortTL(cards);
    const n = s.length;
    if (n === 1) return { type: 'single', len: 1, rank: tlVal(s[0].r), suit: s[0].s, color: colorKey(s[0]), cards: s };
    if (n === 2 && s[0].r === s[1].r && colorKey(s[0]) === colorKey(s[1])) {
      return { type: 'pair', len: 2, rank: tlVal(s[0].r), color: colorKey(s[0]), suit: s[1].s, cards: s };
    }
    if (n === 3 && s[0].r === s[1].r && s[1].r === s[2].r) {
      return { type: 'triple', len: 3, rank: tlVal(s[0].r), suit: s[2].s, cards: s };
    }
    if (n === 4 && s.every(c => c.r === s[0].r)) {
      return { type: 'quad', len: 4, rank: tlVal(s[0].r), suit: 'H', cards: s };
    }
    if (n >= 3 && s.every(c => c.s === s[0].s && c.r !== 2)) {
      let ok = true;
      for (let i = 1; i < n; i++) if (tlVal(s[i].r) !== tlVal(s[i - 1].r) + 1) ok = false;
      if (ok) return { type: 'straight', len: n, rank: tlVal(s[n - 1].r), suit: s[0].s, cards: s };
    }
    return null;
  }

  function canBeat(play, table) {
    if (!play) return false;
    if (!table) return true;
    if (play.type === 'quad' && table.type === 'single' && table.rank === 15) return true;
    if (play.type !== table.type || play.len !== table.len) return false;
    if (play.type === 'single') {
      if (play.rank === 15 && table.rank < 15) return true;
      if (play.rank === 15 && table.rank === 15) return SUIT_P[play.suit] > SUIT_P[table.suit];
      return play.suit === table.suit && play.rank > table.rank;
    }
    if (play.type === 'pair') return play.color === table.color && play.rank > table.rank;
    if (play.type === 'straight') return play.suit === table.suit && play.rank > table.rank;
    return play.rank > table.rank;
  }

  function findLegalMoves(hand, table) {
    const s = sortTL(hand);
    const out = [];
    // Singles
    for (const c of s) { const m = classify([c]); if (canBeat(m, table)) out.push(m); }
    // Same-color pairs
    for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length; j++) {
      if (s[i].r === s[j].r && colorKey(s[i]) === colorKey(s[j])) {
        const m = classify([s[i], s[j]]); if (canBeat(m, table)) out.push(m);
      }
    }
    // Triples & Quads
    const byR = {};
    for (const c of s) (byR[c.r] ||= []).push(c);
    for (const grp of Object.values(byR)) {
      if (grp.length >= 3) { const m = classify(grp.slice(0, 3)); if (canBeat(m, table)) out.push(m); }
      if (grp.length === 4) { const m = classify(grp); if (canBeat(m, table)) out.push(m); }
    }
    // Same-suit straights (3..6)
    const byS = { S: [], C: [], D: [], H: [] };
    for (const c of s) if (c.r !== 2) byS[c.s].push(c);
    for (const arr of Object.values(byS)) {
      for (let i = 0; i < arr.length; i++) {
        const run = [arr[i]];
        for (let j = i + 1; j < arr.length; j++) {
          if (tlVal(arr[j].r) === tlVal(run[run.length - 1].r) + 1) {
            run.push(arr[j]);
            if (run.length >= 3) { const m = classify(run); if (canBeat(m, table)) out.push(m); }
          } else break;
        }
      }
    }
    return out;
  }

  let state = {
    playerCount: 4, hands: [], passed: [], turn: 0, table: null, tableOwner: -1,
    selected: new Set(), phase: 'idle', status: 'Click New Game to play Tiến Lên Miền Bắc.', timer: null
  };

  function newGame(n = state.playerCount) {
    clearTimeout(state.timer); clearHint();
    state.playerCount = Math.max(2, Math.min(4, Number(n) || 4));
    const deck = makeDeck(1);
    state.hands = Array.from({ length: state.playerCount }, (_, i) => sortTL(deck.slice(i * 13, i * 13 + 13)));
    state.passed = Array(state.playerCount).fill(false);
    state.table = null; state.tableOwner = -1; state.selected.clear(); state.phase = 'play';
    state.turn = 0;
    for (let i = 0; i < state.playerCount; i++) if (state.hands[i].some(c => c.r === 3 && c.s === 'S')) state.turn = i;
    state.status = state.turn === 0 ? 'Your lead! Play any valid Northern combo.' : `Bot ${state.turn} leads...`;
    Sound.deal();
    renderActiveGame();
    animateDeal(state.playerCount, 2);
    if (state.turn !== 0) state.timer = setTimeout(runBot, 650);
  }

  function bestMove(seat) {
    const moves = findLegalMoves(state.hands[seat], state.table);
    if (!moves.length) return null;
    moves.sort((a, b) => (state.table ? (a.rank - b.rank) : (b.len - a.len || a.rank - b.rank)));
    return moves[0];
  }

  function advanceTurn(from) {
    const n = state.playerCount;
    for (let k = 1; k <= n; k++) {
      const nxt = (from + k) % n;
      if (nxt === state.tableOwner) {
        state.table = null; state.passed.fill(false);
        state.turn = nxt;
        state.status = nxt === 0 ? 'Everyone passed — your free lead!' : `Bot ${nxt} leads new trick...`;
        return;
      }
      if (!state.passed[nxt]) {
        state.turn = nxt;
        state.status = nxt === 0 ? 'Your turn — match suit/color or Pass.' : `Bot ${nxt} thinking...`;
        return;
      }
    }
  }

  function playCards(seat, cards) {
    const m = classify(cards);
    if (!canBeat(m, state.table)) return false;
    const ids = new Set(cards.map(c => c.id));
    state.hands[seat] = state.hands[seat].filter(c => !ids.has(c.id));
    state.table = m; state.tableOwner = seat; state.selected.clear();
    Sound.card();
    animateCardFlight(seat, cardName(cards[0]), isRed(cards[0]));
    pushLog(`${seat === 0 ? 'You' : `Bot ${seat}`} played ${cards.map(cardName).join(' ')}`);
    if (!state.hands[seat].length) {
      state.phase = 'done';
      state.status = seat === 0 ? '🎉 You won Tiến Lên Miền Bắc!' : `Bot ${seat} emptied their hand!`;
      recordResult('tienlenmb', seat === 0 ? 'win' : 'loss');
      if (seat === 0) Sound.win(); else Sound.lose();
      renderActiveGame(); return true;
    }
    advanceTurn(seat);
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBot, 620);
    return true;
  }

  function doPass(seat) {
    if (!state.table) return;
    state.passed[seat] = true; state.selected.clear(); Sound.click();
    pushLog(`${seat === 0 ? 'You' : `Bot ${seat}`} passed.`);
    advanceTurn(seat);
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBot, 620);
  }

  function runBot() {
    if (state.phase !== 'play' || state.turn === 0) return;
    const m = bestMove(state.turn);
    if (m) playCards(state.turn, m.cards); else doPass(state.turn);
  }

  function updateBrain() {
    const moves = state.phase === 'play' ? findLegalMoves(state.hands[0], state.table) : [];
    setBrainMetrics(`
      <div class="grid grid-cols-2 gap-2">
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-emerald-300">${moves.length}</div><div class="text-[10px] text-slate-400">Legal Strict Moves</div></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-amber-300">${state.table ? state.table.type : 'Free Lead'}</div><div class="text-[10px] text-slate-400">Table Pattern</div></div>
      </div>
    `);
  }

  function getHint() {
    if (state.phase !== 'play') return { html: 'Click <strong>New Game</strong> to start.' };
    if (state.turn !== 0) return { html: 'Wait for bots.' };
    const m = bestMove(0);
    return { html: m ? `Optimal play: <strong>${m.cards.map(cardName).join(' ')}</strong> (${m.type}).` : 'No legal Northern match — <strong>Pass</strong>.' };
  }

  function botPlayTurn() {
    if (state.phase !== 'play') { newGame(); return; }
    if (state.turn !== 0) return;
    const m = bestMove(0);
    if (m) playCards(0, m.cards); else doPass(0);
  }

  function onAction(act, idx) {
    if (act === 'tlmb-new') newGame();
    else if (act === 'tlmb-seats') newGame(idx);
    else if (act === 'tlmb-sel' && state.phase === 'play' && state.turn === 0) {
      if (state.selected.has(idx)) state.selected.delete(idx); else state.selected.add(idx);
      Sound.click(); renderActiveGame();
    } else if (act === 'tlmb-play' && state.phase === 'play' && state.turn === 0) {
      const chosen = [...state.selected].map(i => state.hands[0][i]).filter(Boolean);
      if (!playCards(0, chosen)) { state.status = 'Invalid Northern combo (must match suit/color)!'; renderActiveGame(); }
    } else if (act === 'tlmb-pass' && state.phase === 'play' && state.turn === 0) doPass(0);
  }

  function render() {
    const pills = [2, 3, 4].map(n => `<button data-action="tlmb-seats" data-idx="${n}" class="px-2 py-1 rounded text-[11px] font-bold ${state.playerCount === n ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}">${n}P</button>`).join('');
    const bots = Array.from({ length: state.playerCount - 1 }, (_, i) => i + 1);
    return `
      <div class="flex flex-col gap-3.5 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex items-center gap-1.5">${pills}<button data-action="tlmb-new" class="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold">New Game</button></div>
        </div>
        ${renderOvalTable({
          seats: bots.map(b => ({
            seatIdx: b, name: `Bot ${b}`,
            sub: `${state.hands[b]?.length || 0} cards${state.passed[b] ? ' · Passed' : ''}`,
            active: state.phase === 'play' && state.turn === b, dim: state.passed[b]
          })),
          centerHtml: state.table ? `<div class="flex gap-1">${state.table.cards.map(c => renderCard(c, { small: true })).join('')}</div>` : '<span class="text-xs text-emerald-200/70 italic">Free Lead — Same-suit singles/straights, same-color pairs</span>'
        })}
        <div class="flex flex-col items-center gap-2.5">
          <div class="flex flex-wrap justify-center card-overlap min-h-[96px] items-center">
            ${(state.hands[0] || []).map((c, i) => renderCard(c, { playable: state.phase === 'play' && state.turn === 0, selected: state.selected.has(i), action: 'tlmb-sel', idx: i })).join('')}
          </div>
          <div class="flex gap-2">
            ${state.phase !== 'play' ? `<button data-action="tlmb-new" class="px-6 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold">Deal New Game</button>`
              : state.turn === 0 ? `<button data-action="tlmb-play" class="px-5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">Play Selected (${state.selected.size})</button>
                 ${state.table ? `<button data-action="tlmb-pass" class="px-4 py-2 rounded-xl bg-slate-700 text-white text-xs font-bold">Pass</button>` : ''}`
              : '<span class="text-xs text-slate-400 italic">Bots playing...</span>'}
          </div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
