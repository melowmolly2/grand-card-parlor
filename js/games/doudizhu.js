// Đấu Địa Chủ (Dou Dizhu / Fight the Landlord) — 3P 54-Card Deck w/ Jokers, 3 Kitty Cards, Bombs & Rocket
import { Sound } from '../core/sound.js';
import { makeDeck, shuffle, renderCard, cardName, isRed } from '../core/cards.js';
import {
  recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics,
  renderOvalTable, animateDeal, animateCardFlight
} from '../core/ui.js';

export const meta = {
  id: 'doudizhu',
  name: 'Đấu Địa Chủ',
  icon: '👑',
  badge: 'Landlord 1v2 AI',
  sub: 'Dou Dizhu • 54-card deck with Jokers, 3-card kitty, Bombs & Rocket',
  algo: '1v2 Cooperative Peasant vs Landlord Combo-Shedding & Bomb-Preservation Solver',
  rules: '54 cards (with Black & Red Jokers). One player becomes Landlord (20 cards including the 3 kitty cards) vs 2 Peasants (17 cards each). Play Singles, Pairs, Triples, 3+1, 5+ Straights, 4-of-a-Kind Bombs, or Dual-Joker Rocket!'
};

export const engine = (() => {
  const ddzVal = r => (r === 2 ? 15 : r === 16 ? 16 : r === 17 ? 17 : r);
  function cardLabel(c) { return c.r === 16 ? '🃏B' : c.r === 17 ? '🃏R' : cardName(c); }
  function renderDDZCard(c, opts = {}) {
    if (c.r >= 16) {
      const cls = ['playing-card', opts.small ? 'card-sm' : '', c.r === 17 ? 'card-red' : 'card-black', opts.playable ? 'card-playable' : '', opts.selected ? 'card-selected' : ''].join(' ');
      return `<div class="${cls}" ${opts.action ? `data-action="${opts.action}" data-idx="${opts.idx}"` : ''}><div class="text-[10px] font-black">${c.r === 17 ? 'RED' : 'BLK'}</div><div class="absolute inset-0 flex items-center justify-center text-2xl">🃏</div><div class="text-[10px] font-black self-end">JKR</div></div>`;
    }
    return renderCard(c, opts);
  }
  function sortDDZ(h) { return h.slice().sort((a, b) => ddzVal(a.r) - ddzVal(b.r)); }

  function classify(cards) {
    if (!cards.length) return null;
    const s = sortDDZ(cards); const n = s.length;
    if (n === 2 && s[0].r === 16 && s[1].r === 17) return { type: 'rocket', len: 2, rank: 99, cards: s };
    if (n === 1) return { type: 'single', len: 1, rank: ddzVal(s[0].r), cards: s };
    if (n === 2 && s[0].r === s[1].r) return { type: 'pair', len: 2, rank: ddzVal(s[0].r), cards: s };
    if (n === 3 && s[0].r === s[2].r) return { type: 'triple', len: 3, rank: ddzVal(s[0].r), cards: s };
    if (n === 4 && s[0].r === s[3].r) return { type: 'bomb', len: 4, rank: ddzVal(s[0].r), cards: s };
    if (n === 4) {
      const freq = {}; for (const c of s) freq[c.r] = (freq[c.r] || 0) + 1;
      const tri = Object.entries(freq).find(([, cnt]) => cnt === 3);
      if (tri) return { type: '3+1', len: 4, rank: ddzVal(Number(tri[0])), cards: s };
    }
    if (n >= 5 && s.every(c => c.r !== 2 && c.r < 16)) {
      let ok = true;
      for (let i = 1; i < n; i++) if (ddzVal(s[i].r) !== ddzVal(s[i - 1].r) + 1) ok = false;
      if (ok) return { type: 'straight', len: n, rank: ddzVal(s[n - 1].r), cards: s };
    }
    return null;
  }

  function canBeat(p, t) {
    if (!p) return false;
    if (!t) return true;
    if (p.type === 'rocket') return true;
    if (t.type === 'rocket') return false;
    if (p.type === 'bomb' && t.type !== 'bomb') return true;
    return p.type === t.type && p.len === t.len && p.rank > t.rank;
  }

  function legalMoves(hand, table) {
    const s = sortDDZ(hand); const out = [];
    const byV = {};
    for (const c of s) (byV[ddzVal(c.r)] ||= []).push(c);
    for (const [v, grp] of Object.entries(byV)) {
      const m1 = classify([grp[0]]); if (canBeat(m1, table)) out.push(m1);
      if (grp.length >= 2) { const m2 = classify(grp.slice(0, 2)); if (canBeat(m2, table)) out.push(m2); }
      if (grp.length >= 3) {
        const m3 = classify(grp.slice(0, 3)); if (canBeat(m3, table)) out.push(m3);
        const kicker = s.find(c => ddzVal(c.r) !== Number(v));
        if (kicker) { const m31 = classify([...grp.slice(0, 3), kicker]); if (canBeat(m31, table)) out.push(m31); }
      }
      if (grp.length === 4) { const mb = classify(grp); if (canBeat(mb, table)) out.push(mb); }
    }
    if (byV[16] && byV[17]) { const mr = classify([byV[16][0], byV[17][0]]); if (canBeat(mr, table)) out.push(mr); }
    // 5-card straights
    const uniq = Object.keys(byV).map(Number).filter(v => v <= 14).sort((a, b) => a - b);
    for (let i = 0; i <= uniq.length - 5; i++) {
      let ok = true;
      for (let k = 1; k < 5; k++) if (uniq[i + k] !== uniq[i + k - 1] + 1) ok = false;
      if (ok) {
        const m = classify(uniq.slice(i, i + 5).map(v => byV[v][0]));
        if (canBeat(m, table)) out.push(m);
      }
    }
    return out;
  }

  let state = {
    hands: [[], [], []], kitty: [], landlord: 0, turn: 0, table: null, tableOwner: -1,
    passes: 0, selected: new Set(), phase: 'idle', status: 'Click New Game to play Đấu Địa Chủ.', timer: null
  };

  function newGame() {
    clearTimeout(state.timer); clearHint();
    const deck = shuffle([...makeDeck(1), { r: 16, s: 'S', id: 'jkr_b' }, { r: 17, s: 'H', id: 'jkr_r' }]);
    state.hands = [sortDDZ(deck.slice(0, 17)), sortDDZ(deck.slice(17, 34)), sortDDZ(deck.slice(34, 51))];
    state.kitty = deck.slice(51, 54);
    state.table = null; state.tableOwner = -1; state.passes = 0; state.selected.clear();
    state.phase = 'bid';
    state.status = 'Bid to become Landlord (get 3 kitty cards) or Pass to play as Peasant.';
    Sound.deal();
    renderActiveGame();
    animateDeal(3, 2);
  }

  function assignLandlord(seat) {
    state.landlord = seat;
    state.hands[seat] = sortDDZ(state.hands[seat].concat(state.kitty));
    state.turn = seat; state.phase = 'play';
    state.status = seat === 0 ? '👑 You are the Landlord! Lead any combo.' : `👑 Bot ${seat} is the Landlord and leads...`;
    pushLog(`Landlord: ${seat === 0 ? 'You' : `Bot ${seat}`} (Kitty: ${state.kitty.map(cardLabel).join(' ')})`);
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBot, 650);
  }

  function bestMove(seat) {
    const moves = legalMoves(state.hands[seat], state.table);
    if (!moves.length) return null;
    // Peasant avoids wasting bombs on teammate
    const teammateLeading = seat !== state.landlord && state.tableOwner !== state.landlord && state.tableOwner !== -1;
    if (teammateLeading && state.table && state.table.rank >= 12) return null;
    moves.sort((a, b) => {
      const aBomb = a.type === 'bomb' || a.type === 'rocket' ? 1 : 0;
      const bBomb = b.type === 'bomb' || b.type === 'rocket' ? 1 : 0;
      if (aBomb !== bBomb) return aBomb - bBomb;
      return state.table ? (a.rank - b.rank) : (b.len - a.len || a.rank - b.rank);
    });
    return moves[0];
  }

  function playCards(seat, cards) {
    const m = classify(cards);
    if (!canBeat(m, state.table)) return false;
    const ids = new Set(cards.map(c => c.id));
    state.hands[seat] = state.hands[seat].filter(c => !ids.has(c.id));
    state.table = m; state.tableOwner = seat; state.passes = 0; state.selected.clear();
    Sound.card();
    animateCardFlight(seat, cardLabel(cards[0]), cards[0].r === 17 || isRed(cards[0]));
    pushLog(`${seat === 0 ? 'You' : `Bot ${seat}`} played ${cards.map(cardLabel).join(' ')} (${m.type})`);
    if (!state.hands[seat].length) {
      state.phase = 'done';
      const llWon = seat === state.landlord;
      const meWon = (state.landlord === 0 && llWon) || (state.landlord !== 0 && !llWon);
      state.status = llWon ? `👑 Landlord (${seat === 0 ? 'You' : `Bot ${seat}`}) wins!` : `🌾 Peasants win!`;
      recordResult('doudizhu', meWon ? 'win' : 'loss');
      if (meWon) Sound.win(); else Sound.lose();
      renderActiveGame(); return true;
    }
    state.turn = (seat + 1) % 3;
    state.status = state.turn === 0 ? 'Your turn!' : `Bot ${state.turn} thinking...`;
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBot, 620);
    return true;
  }

  function doPass(seat) {
    if (!state.table) return;
    state.passes++; state.selected.clear(); Sound.click();
    if (state.passes >= 2) { state.table = null; state.passes = 0; }
    state.turn = (seat + 1) % 3;
    state.status = state.turn === 0 ? (state.table ? 'Your turn!' : 'Free lead — your turn!') : `Bot ${state.turn} thinking...`;
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBot, 620);
  }

  function runBot() {
    if (state.phase !== 'play' || state.turn === 0) return;
    const m = bestMove(state.turn);
    if (m) playCards(state.turn, m.cards); else doPass(state.turn);
  }

  function updateBrain() {
    const moves = state.phase === 'play' ? legalMoves(state.hands[0], state.table) : [];
    setBrainMetrics(`
      <div class="grid grid-cols-2 gap-2">
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-amber-300">${state.phase === 'play' ? (state.landlord === 0 ? '👑 Landlord' : '🌾 Peasant') : 'Bidding'}</div><div class="text-[10px] text-slate-400">Your Role</div></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-emerald-300">${moves.length}</div><div class="text-[10px] text-slate-400">Legal Combos</div></div>
      </div>
    `);
  }

  function getHint() {
    if (state.phase === 'idle' || state.phase === 'done') return { html: 'Click <strong>New Game</strong>.' };
    if (state.phase === 'bid') {
      const high = state.hands[0].filter(c => ddzVal(c.r) >= 15).length;
      return { html: high >= 2 ? `You hold ${high} high controls (2s/Jokers) — <strong>Call Landlord</strong>!` : 'Light high-card control — <strong>Pass</strong> and team up as Peasant.' };
    }
    if (state.turn !== 0) return { html: 'Wait for bots.' };
    const m = bestMove(0);
    return { html: m ? `Play <strong>${m.cards.map(cardLabel).join(' ')}</strong> (${m.type}).` : 'Pass to save bombs/controls.' };
  }

  function botPlayTurn() {
    if (state.phase === 'idle' || state.phase === 'done') { newGame(); return; }
    if (state.phase === 'bid') {
      const high = state.hands[0].filter(c => ddzVal(c.r) >= 15).length;
      assignLandlord(high >= 2 ? 0 : (Math.random() < 0.5 ? 1 : 2));
      return;
    }
    if (state.turn !== 0) return;
    const m = bestMove(0);
    if (m) playCards(0, m.cards); else doPass(0);
  }

  function onAction(act, idx) {
    if (act === 'ddz-new') newGame();
    else if (act === 'ddz-bid' && state.phase === 'bid') assignLandlord(0);
    else if (act === 'ddz-nobid' && state.phase === 'bid') assignLandlord(Math.random() < 0.5 ? 1 : 2);
    else if (act === 'ddz-sel' && state.phase === 'play' && state.turn === 0) {
      if (state.selected.has(idx)) state.selected.delete(idx); else state.selected.add(idx);
      Sound.click(); renderActiveGame();
    } else if (act === 'ddz-play' && state.phase === 'play' && state.turn === 0) {
      const ch = [...state.selected].map(i => state.hands[0][i]).filter(Boolean);
      if (!playCards(0, ch)) { state.status = 'Invalid combo for Dou Dizhu!'; renderActiveGame(); }
    } else if (act === 'ddz-pass' && state.phase === 'play' && state.turn === 0) doPass(0);
  }

  function render() {
    return `
      <div class="flex flex-col gap-3.5 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <button data-action="ddz-new" class="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold">New Game</button>
        </div>
        ${renderOvalTable({
          seats: [1, 2].map(b => ({
            seatIdx: b, name: `Bot ${b}`,
            badge: state.phase === 'play' && state.landlord === b ? '<span class="px-1 rounded bg-amber-400 text-slate-950 text-[9px] font-black">👑 LL</span>' : '',
            sub: `${state.hands[b]?.length || 0} cards`,
            active: state.phase === 'play' && state.turn === b
          })),
          centerHtml: `
            ${state.phase === 'play' ? `<div class="text-[10px] text-amber-300/80 mb-1">Kitty: ${state.kitty.map(cardLabel).join(' ')}</div>` : ''}
            ${state.table ? `<div class="flex gap-1">${state.table.cards.map(c => renderDDZCard(c, { small: true })).join('')}</div>` : '<span class="text-xs text-emerald-200/70 italic">Waiting for lead...</span>'}
          `
        })}
        <div class="flex flex-col items-center gap-2.5">
          <div class="flex flex-wrap justify-center card-overlap min-h-[96px] items-center">
            ${(state.hands[0] || []).map((c, i) => renderDDZCard(c, { playable: state.phase === 'play' && state.turn === 0, selected: state.selected.has(i), action: 'ddz-sel', idx: i })).join('')}
          </div>
          <div class="flex gap-2">
            ${state.phase === 'idle' || state.phase === 'done' ? `<button data-action="ddz-new" class="px-6 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold">Deal New Game</button>`
              : state.phase === 'bid' ? `<button data-action="ddz-bid" class="px-5 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold">👑 Call Landlord (+3 Kitty)</button><button data-action="ddz-nobid" class="px-4 py-2 rounded-xl bg-slate-700 text-white text-xs font-bold">Pass (Play Peasant)</button>`
              : state.turn === 0 ? `<button data-action="ddz-play" class="px-5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">Play (${state.selected.size})</button>${state.table ? `<button data-action="ddz-pass" class="px-4 py-2 rounded-xl bg-slate-700 text-white text-xs font-bold">Pass</button>` : ''}`
              : '<span class="text-xs text-slate-400 italic">Bots playing...</span>'}
          </div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
