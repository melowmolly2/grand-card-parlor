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
      id: 'tienlen',
      name: 'Tiến Lên',
      icon: '🐉',
      badge: 'Combo-Turns EV',
      sub: 'Tiến Lên Miền Nam (2–4 Players) • 3♠ / Lowest Leads • 2s & Bombs (Tứ Quý / 3 Đôi Thông)',
      algo: 'Min-Turn Combo Partition + Control-Card EV (2P–4P)',
      rules: `
        <p><strong>Rules:</strong> 2, 3, or 4 players, 13 cards each. Rank order 3 &lt; 4 &lt; ... &lt; A &lt; 2; Suit order ♠ &lt; ♣ &lt; ♦ &lt; ♥. Play Singles, Pairs, Triples, Straights (3+, no 2s), or Bombs (Four-of-a-Kind / 3 Consecutive Pairs) to beat the table combo. Tứ Quý (Quad) chops a single 2 or pair of 2s; 3 Đôi Thông chops a single 2.</p>
        <p><strong>EV-Maximizing Bot:</strong> Decomposes its hand into minimum-turn combo partitions, enumerates every legal response, and scores each move by remaining turn count + control-card retention (saving 2s and bombs until an opponent threatens to go out).</p>
      `
    };

export const engine = (() => {
    const NAMES = ['You', 'West Bot', 'North Bot', 'East Bot'];
    const TL_SUIT = { S: 0, C: 1, D: 2, H: 3 };
    function tlRank(r) { return r === 2 ? 12 : r - 3; } // 3->0 .. A(14)->11, 2->12
    function tlPower(c) { return tlRank(c.r) * 4 + TL_SUIT[c.s]; }
    function sortTL(hand) { return hand.slice().sort((a, b) => tlPower(a) - tlPower(b)); }

    function classifyCombo(cards) {
      const n = cards.length;
      if (n === 0) return null;
      const s = sortTL(cards);
      const ranks = s.map(c => tlRank(c.r));
      const high = tlPower(s[n - 1]);
      if (n === 1) return { type: 'single', len: 1, high, rank: ranks[0] };
      if (n === 2 && ranks[0] === ranks[1]) return { type: 'pair', len: 2, high, rank: ranks[0] };
      if (n === 3 && ranks[0] === ranks[2]) return { type: 'triple', len: 3, high, rank: ranks[0] };
      if (n === 4 && ranks[0] === ranks[3]) return { type: 'quad', len: 4, high, rank: ranks[0] };
      if (n >= 3 && ranks[n - 1] < 12) {
        let isStr = true;
        for (let i = 1; i < n; i++) if (ranks[i] !== ranks[i - 1] + 1) { isStr = false; break; }
        if (isStr) return { type: 'straight', len: n, high, rank: ranks[n - 1] };
      }
      if (n === 6 && ranks[5] < 12 && ranks[0] === ranks[1] && ranks[2] === ranks[3] && ranks[4] === ranks[5] &&
          ranks[2] === ranks[0] + 1 && ranks[4] === ranks[2] + 1) {
        return { type: 'pine3', len: 6, high, rank: ranks[5] };
      }
      return null;
    }

    function beatsTL(play, table) {
      if (!play) return false;
      if (!table) return true;
      // Bomb rules: Quad beats single 2 or pair of 2s; 3-pair pine beats single 2
      if (table.type === 'single' && table.rank === 12) {
        if (play.type === 'quad' || play.type === 'pine3') return true;
      }
      if (table.type === 'pair' && table.rank === 12) {
        if (play.type === 'quad') return true;
      }
      return play.type === table.type && play.len === table.len && play.high > table.high;
    }

    // Enumerate all valid combos in a hand
    function generateCombos(hand) {
      const s = sortTL(hand);
      const out = [];
      const byRank = {};
      s.forEach((c, i) => {
        const rk = tlRank(c.r);
        (byRank[rk] = byRank[rk] || []).push(i);
        out.push({ idxs: [i], combo: classifyCombo([c]) });
      });
      // Pairs, Triples, Quads
      for (const idxs of Object.values(byRank)) {
        if (idxs.length >= 2) {
          out.push({ idxs: [idxs[0], idxs[idxs.length - 1]], combo: classifyCombo([s[idxs[0]], s[idxs[idxs.length - 1]]]) });
          if (idxs.length >= 3) out.push({ idxs: idxs.slice(0, 3), combo: classifyCombo(idxs.slice(0, 3).map(i => s[i])) });
          if (idxs.length === 4) out.push({ idxs: idxs.slice(), combo: classifyCombo(idxs.map(i => s[i])) });
        }
      }
      // Straights (3..8 length)
      const uniqRanks = Object.keys(byRank).map(Number).filter(r => r < 12).sort((a, b) => a - b);
      for (let i = 0; i < uniqRanks.length; i++) {
        const run = [byRank[uniqRanks[i]][0]];
        for (let j = i + 1; j < uniqRanks.length; j++) {
          if (uniqRanks[j] === uniqRanks[j - 1] + 1) {
            const pick = byRank[uniqRanks[j]];
            run.push(pick[pick.length - 1]); // highest suit for top of straight
            if (run.length >= 3) out.push({ idxs: run.slice(), combo: classifyCombo(run.map(k => s[k])) });
          } else break;
        }
      }
      // 3-Pair Pine (3 Đôi Thông)
      const pairRanks = uniqRanks.filter(r => byRank[r].length >= 2);
      for (let i = 0; i + 2 < pairRanks.length; i++) {
        if (pairRanks[i + 1] === pairRanks[i] + 1 && pairRanks[i + 2] === pairRanks[i] + 2) {
          const pIdxs = [
            byRank[pairRanks[i]][0], byRank[pairRanks[i]][1],
            byRank[pairRanks[i+1]][0], byRank[pairRanks[i+1]][1],
            byRank[pairRanks[i+2]][0], byRank[pairRanks[i+2]][1]
          ];
          out.push({ idxs: pIdxs, combo: classifyCombo(pIdxs.map(k => s[k])) });
        }
      }
      return out;
    }

    // Fast greedy minimum-turn estimator for remaining hand
    function estimateTurns(hand) {
      if (!hand.length) return 0;
      const s = sortTL(hand);
      const used = new Uint8Array(s.length);
      let turns = 0;
      // Extract straights >= 3 first, then quads/triples/pairs, then singles
      const byRank = {};
      s.forEach((c, i) => { const rk = tlRank(c.r); (byRank[rk] = byRank[rk] || []).push(i); });
      const uniq = Object.keys(byRank).map(Number).filter(r => r < 12).sort((a, b) => a - b);
      let run = [];
      for (let i = 0; i <= uniq.length; i++) {
        if (i < uniq.length && (!run.length || uniq[i] === uniq[i - 1] + 1)) {
          run.push(byRank[uniq[i]][0]);
        } else {
          if (run.length >= 3) { run.forEach(k => used[k] = 1); turns++; }
          run = i < uniq.length ? [byRank[uniq[i]][0]] : [];
        }
      }
      const remByRank = {};
      s.forEach((c, i) => { if (!used[i]) { const rk = tlRank(c.r); (remByRank[rk] = remByRank[rk] || []).push(i); } });
      for (const idxs of Object.values(remByRank)) turns += 1;
      return turns;
    }

    const state = {
      playerCount: 4,
      hands: [[], [], [], []],
      selected: [],
      tableCards: [],
      tableCombo: null,
      tableOwner: -1,
      passed: [false, false, false, false],
      turnSeat: 0,
      firstTurnOfGame: true,
      lastEval: '',
      phase: 'idle', // idle | play | done
      message: 'Choose 2P / 3P / 4P and Deal Tiến Lên Miền Nam (13 cards each).',
      timer: null
    };

    function deal() {
      clearTimeout(state.timer);
      clearHint(); Sound.card();
      const n = state.playerCount;
      const d = makeDeck(1);
      state.hands = Array.from({ length: n }, (_, i) => sortTL(d.slice(i * 13, (i + 1) * 13)));
      state.selected = [];
      state.tableCards = [];
      state.tableCombo = null;
      state.tableOwner = -1;
      state.passed = Array(n).fill(false);
      state.firstTurnOfGame = true;
      state.lastEval = '';
      state.phase = 'play';
      // 3♠ leads first if dealt, otherwise holder of the lowest card leads
      let starter = 0, minPow = Infinity, has3S = false;
      for (let s = 0; s < n; s++) {
        if (state.hands[s].some(c => c.r === 3 && c.s === 'S')) { starter = s; has3S = true; break; }
        const p = tlPower(state.hands[s][0]);
        if (p < minPow) { minPow = p; starter = s; }
      }
      state.turnSeat = starter;
      state.message = has3S
        ? `${n}P Tiến Lên: ${NAMES[state.turnSeat]} holds 3♠ and leads!`
        : `${n}P Tiến Lên: ${NAMES[state.turnSeat]} holds lowest card (${cardName(state.hands[starter][0])}) and leads!`;
      updateBrain(); renderActiveGame();
      if (state.turnSeat !== 0) state.timer = setTimeout(botStep, 450);
    }

    function chooseOptimalTL(seat) {
      const hand = state.hands[seat];
      const all = generateCombos(hand);
      const must3S = state.firstTurnOfGame && hand.some(c => c.r === 3 && c.s === 'S');
      const legal = all.filter(m => {
        if (must3S && !m.idxs.some(i => hand[i].r === 3 && hand[i].s === 'S')) return false;
        return beatsTL(m.combo, state.tableCombo);
      });
      if (!legal.length) return null;

      const minOppCards = Math.min(...state.hands.filter((_, s) => s !== seat).map(h => h.length));
      const baseTurns = estimateTurns(hand);
      let best = null, bestScore = Infinity;

      for (const m of legal) {
        const idxSet = new Set(m.idxs);
        const rem = hand.filter((_, i) => !idxSet.has(i));
        if (rem.length === 0) return m; // Instant win!
        const remTurns = estimateTurns(rem);
        // Penalize wasting 2s or bombs early unless an opponent is low on cards or we have <= 2 turns left
        let controlCost = 0;
        if (m.combo.rank === 12 && minOppCards > 3 && remTurns > 2) controlCost += 1.6;
        if ((m.combo.type === 'quad' || m.combo.type === 'pine3') && (!state.tableCombo || state.tableCombo.rank < 12)) controlCost += 2.5;
        // Prefer shedding longer combos / lower power when leading
        const powerPenalty = (m.combo.high / 52) * (state.tableCombo ? 0.65 : 0.9) - (m.idxs.length * 0.18);
        const sc = remTurns + controlCost + powerPenalty;
        if (sc < bestScore) { bestScore = sc; best = m; }
      }

      // Pass if responding and playing breaks our hand into MORE turns without urgency
      if (state.tableCombo && best) {
        const idxSet = new Set(best.idxs);
        const remTurns = estimateTurns(hand.filter((_, i) => !idxSet.has(i)));
        if (remTurns > baseTurns && minOppCards > 4 && best.combo.rank >= 11) return null;
      }
      return best;
    }

    function advanceTurn() {
      const n = state.playerCount;
      let next = (state.turnSeat + 1) % n;
      let loops = 0;
      while (state.passed[next] && loops < n) { next = (next + 1) % n; loops++; }
      // If everyone else passed back to tableOwner, reset trick!
      if (next === state.tableOwner) {
        state.tableCards = [];
        state.tableCombo = null;
        state.passed = Array(n).fill(false);
        state.message = `${NAMES[next]} won the round and leads freely!`;
      }
      state.turnSeat = next;
      updateBrain(); renderActiveGame();
      if (state.phase === 'play' && state.turnSeat !== 0) state.timer = setTimeout(botStep, 420);
    }

    function applyPlay(seat, idxs) {
      const hand = state.hands[seat];
      const played = idxs.map(i => hand[i]);
      const combo = classifyCombo(played);
      state.hands[seat] = hand.filter((_, i) => !idxs.includes(i));
      state.tableCards = sortTL(played);
      state.tableCombo = combo;
      state.tableOwner = seat;
      state.firstTurnOfGame = false;
      Sound.card();
      pushLog(`Tiến Lên: ${NAMES[seat]} played ${played.map(cardName).join(' ')} (${combo.type})`);

      if (state.hands[seat].length === 0) {
        state.phase = 'done';
        state.message = `${NAMES[seat]} emptied their hand and WON!`;
        recordResult('tienlen', seat === 0 ? 'win' : 'loss');
        updateBrain(); renderActiveGame(); return;
      }
      state.message = `${NAMES[seat]} played ${played.map(cardName).join(' ')}.`;
      advanceTurn();
    }

    function applyPass(seat) {
      state.passed[seat] = true;
      Sound.click();
      pushLog(`Tiến Lên: ${NAMES[seat]} passed.`);
      state.message = `${NAMES[seat]} passed.`;
      advanceTurn();
    }

    function botStep() {
      if (state.phase !== 'play' || state.turnSeat === 0) return;
      const move = chooseOptimalTL(state.turnSeat);
      if (!move) applyPass(state.turnSeat);
      else {
        state.lastEval = `${NAMES[state.turnSeat]}: ${move.idxs.map(i => cardName(state.hands[state.turnSeat][i])).join(' ')} (rem turns: ${estimateTurns(state.hands[state.turnSeat].filter((_, i) => !move.idxs.includes(i)))})`;
        applyPlay(state.turnSeat, move.idxs);
      }
    }

    function updateBrain() {
      const myTurns = state.hands[0].length ? estimateTurns(state.hands[0]) : 0;
      setBrainMetrics(`
        <div class="grid grid-cols-2 gap-2 text-center">
          <div class="bg-slate-950/80 border border-slate-800 rounded-lg p-2">
            <div class="text-sm font-bold text-emerald-300">${myTurns}</div>
            <div class="text-[10px] text-slate-400">Your Min Turns</div>
          </div>
          <div class="bg-slate-950/80 border border-slate-800 rounded-lg p-2">
            <div class="text-sm font-bold text-amber-300">${state.tableCombo ? state.tableCombo.type.toUpperCase() : 'FREE LEAD'}</div>
            <div class="text-[10px] text-slate-400">Table Combo</div>
          </div>
        </div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5 text-[11px] text-slate-300">
          ${state.lastEval || 'Select cards and click Play Selected, or press Optimal Hint.'}
        </div>
      `);
    }

    function getHint() {
      if (state.phase !== 'play' || state.turnSeat !== 0) { showHint('Click <strong>Deal Tiến Lên</strong> to start.'); return; }
      const move = chooseOptimalTL(0);
      if (!move) showHint('<strong>EV-Optimal Move: PASS</strong> — no efficient beat without breaking your hand.');
      else showHint(`<strong>EV-Optimal Play: ${move.idxs.map(i => cardName(state.hands[0][i])).join(' ')}</strong> (${move.combo.type}, leaves ${estimateTurns(state.hands[0].filter((_, i) => !move.idxs.includes(i)))} min turns).`, move.idxs[0]);
    }

    function botPlayTurn() {
      if (state.phase !== 'play') { deal(); return; }
      if (state.turnSeat !== 0) return;
      const move = chooseOptimalTL(0);
      if (!move) applyPass(0);
      else { state.selected = []; applyPlay(0, move.idxs); }
    }

    function render() {
      const seatPills = [2, 3, 4].map(n => `<button data-action="tl-seats" data-val="${n}" data-idx="${n}" class="px-2 py-1 rounded text-[11px] font-bold ${state.playerCount === n ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}">${n}P</button>`).join('');
      const seatBar = Array.from({ length: state.playerCount }, (_, i) => `
        <div class="px-2 py-1 rounded-lg ${i === state.turnSeat && state.phase === 'play' ? 'bg-amber-500/20 border border-amber-400/60' : 'bg-slate-950/60 border border-slate-800'} text-center">
          <div class="text-[10px] text-slate-300 font-semibold">${NAMES[i]}</div>
          <div class="text-xs font-bold ${state.passed[i] ? 'text-slate-500 line-through' : 'text-white'}">${(state.hands[i] || []).length} cards</div>
        </div>
      `).join('');

      const selCards = state.selected.map(i => state.hands[0][i]).filter(Boolean);
      const selCombo = classifyCombo(selCards);
      const must3S = state.firstTurnOfGame && state.hands[0].some(c => c.r === 3 && c.s === 'S');
      const canPlaySel = state.phase === 'play' && state.turnSeat === 0 && selCombo && beatsTL(selCombo, state.tableCombo) && (!must3S || selCards.some(c => c.r === 3 && c.s === 'S'));

      const myHandHtml = state.hands[0].map((c, i) => renderCard(c, {
        playable: state.phase === 'play' && state.turnSeat === 0,
        selected: state.selected.includes(i),
        hint: getHintCardIdx() === i,
        action: state.phase === 'play' && state.turnSeat === 0 ? 'tl-sel' : '',
        idx: i
      })).join('');

      return `
        <div class="flex items-center justify-end gap-1.5 mb-2">${seatPills}</div>
        <div class="grid grid-cols-${state.playerCount} gap-2 border-b border-emerald-500/20 pb-3">${seatBar}</div>
        <div class="my-5 flex flex-col items-center justify-center gap-3 min-h-[150px]">
          <div class="text-xs text-emerald-100 font-medium text-center">${state.message}</div>
          <div class="flex items-center justify-center card-overlap">
            ${state.tableCards.length ? state.tableCards.map(c => renderCard(c)).join('') : '<div class="text-xs text-emerald-200/50 italic py-8">Table is clear — lead any valid combo</div>'}
          </div>
        </div>
        <div class="flex flex-col items-center gap-2 my-2">
          <div class="flex items-center card-overlap justify-center flex-wrap gap-y-2 pt-3">${myHandHtml || '<span class="text-xs text-emerald-200/40 italic">Click Deal Tiến Lên below</span>'}</div>
        </div>
        <div class="pt-3 border-t border-emerald-500/20 flex flex-wrap justify-center gap-2">
          ${state.phase !== 'play'
            ? `<button data-action="tl-deal" class="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm shadow-lg transition">Deal Tiến Lên</button>`
            : state.turnSeat === 0
              ? `
                <button data-action="tl-play" ${canPlaySel ? '' : 'disabled'} class="px-5 py-2 rounded-xl font-bold text-sm transition ${canPlaySel ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow' : 'bg-slate-800 text-slate-500 cursor-not-allowed'}">Play Selected ${selCombo ? '(' + selCombo.type + ')' : ''}</button>
                <button data-action="tl-pass" ${state.tableCombo ? '' : 'disabled'} class="px-4 py-2 rounded-xl font-bold text-sm transition ${state.tableCombo ? 'bg-rose-950/80 hover:bg-rose-900 text-rose-200 border border-rose-500/40' : 'bg-slate-900 text-slate-600 cursor-not-allowed'}">Pass</button>
                <button data-action="tl-clear" class="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold">Clear</button>
              `
              : `<div class="text-xs text-amber-300 font-semibold">${NAMES[state.turnSeat]} evaluating combo partitions...</div>`
          }
        </div>
      `;
    }

    function onAction(action, val, idx) {
      if (action === 'tl-deal') deal();
      else if (action === 'tl-seats') { state.playerCount = Number(idx !== undefined ? idx : val) || 4; deal(); }
      else if (action === 'tl-sel') {
        const i = Number(idx);
        const pos = state.selected.indexOf(i);
        if (pos >= 0) state.selected.splice(pos, 1); else state.selected.push(i);
        Sound.click(); renderActiveGame();
      } else if (action === 'tl-clear') { state.selected = []; renderActiveGame(); }
      else if (action === 'tl-pass') { state.selected = []; clearHint(); applyPass(0); }
      else if (action === 'tl-play') {
        const idxs = state.selected.slice().sort((a, b) => a - b);
        state.selected = []; clearHint(); applyPlay(0, idxs);
      }
    }

    return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
