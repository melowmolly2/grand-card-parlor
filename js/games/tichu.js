// Tichu — 4P Partnership Climbing Game (Mah Jong, Dog, Phoenix, Dragon, Small/Grand Tichu & Point Scoring)
import { Sound } from '../core/sound.js';
import { shuffle, SUITS, SUIT_SYM, isRed } from '../core/cards.js';
import {
  recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics,
  renderOvalTable, animateDeal, animateCardFlight
} from '../core/ui.js';

export const meta = {
  id: 'tichu',
  name: 'Tichu',
  icon: '🐉',
  badge: 'Partnership Climbing EV',
  sub: '4P partnership climbing (You & Bot 2 vs Bot 1 & Bot 3) • Mah Jong, Dog, Phoenix, Dragon',
  algo: 'Partnership Combo-Climbing, Trick-Control & Tichu EV Solver',
  rules: 'Team up with Bot 2 against Bot 1 & Bot 3. Beat the previous combo (Single, Pair, Triple, Straight 5+, Full House, Consecutive Pairs, or 4-of-a-Kind Bomb) or Pass. Special cards: Mah Jong (1, leads first), Dog (passes lead to partner), Phoenix (wild / +0.5 single, −25 pts), Dragon (beats any single, +25 pts, gives trick to rivals). Point cards: 5 (+5), 10 (+10), K (+10). Call Small Tichu (+100) or Grand Tichu (+200) before playing your first card to bet you finish 1st!'
};

export const engine = (() => {
  const RANK_LABEL = { 1: '1', 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10', 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };

  let state = {
    hands: [[], [], [], []],
    selected: new Set(),
    turn: 0,
    lead: null, // { type, rank, len, cards, by, hasDragon }
    trickPts: 0,
    passes: 0,
    finishOrder: [],
    tichuCall: [0, 0, 0, 0], // 0=none, 100=small, 200=grand
    playedFirst: [false, false, false, false],
    teamScore: [0, 0], // [Team A (0&2), Team B (1&3)]
    roundPts: [0, 0],
    phase: 'idle', // idle | play | done
    status: 'Click New Hand to play Tichu (You & Bot 2 vs Bot 1 & Bot 3).',
    timer: null
  };

  function makeDeck() {
    const d = [];
    for (const s of SUITS) {
      for (let r = 2; r <= 14; r++) {
        const pts = r === 5 ? 5 : (r === 10 || r === 13) ? 10 : 0;
        d.push({ id: `${r}${s}`, rank: r, suit: s, special: null, pts });
      }
    }
    d.push({ id: 'mahjong', rank: 1, suit: '★', special: 'mahjong', pts: 0 });
    d.push({ id: 'dog', rank: 0, suit: '🐕', special: 'dog', pts: 0 });
    d.push({ id: 'phoenix', rank: 14.5, suit: '🔥', special: 'phoenix', pts: -25 });
    d.push({ id: 'dragon', rank: 15, suit: '🐉', special: 'dragon', pts: 25 });
    return shuffle(d);
  }

  function sortHand(h) {
    h.sort((a, b) => a.rank - b.rank || String(a.suit).localeCompare(String(b.suit)));
  }

  function cardLabel(c) {
    if (c.special === 'mahjong') return '🀄 1';
    if (c.special === 'dog') return '🐕 Dog';
    if (c.special === 'phoenix') return '🔥 Phx';
    if (c.special === 'dragon') return '🐉 Drg';
    return `${RANK_LABEL[c.rank]}${SUIT_SYM[c.suit]}`;
  }

  function classifyCombo(cards, lead) {
    if (!cards || !cards.length) return null;
    const n = cards.length;
    const hasDog = cards.some(c => c.special === 'dog');
    const hasDragon = cards.some(c => c.special === 'dragon');
    const hasPhx = cards.some(c => c.special === 'phoenix');
    if (hasDog) return n === 1 && !lead ? { type: 'dog', rank: 0, len: 1 } : null;
    if (hasDragon) return n === 1 ? { type: 'single', rank: 15, len: 1, hasDragon: true } : null;

    if (n === 1) {
      const c = cards[0];
      if (c.special === 'phoenix') {
        if (lead && lead.hasDragon) return null;
        const r = lead ? lead.rank + 0.5 : 1.5;
        return { type: 'single', rank: r, len: 1 };
      }
      return { type: 'single', rank: c.rank, len: 1 };
    }

    const normals = cards.filter(c => !c.special || c.special === 'mahjong');
    const ranks = normals.map(c => c.rank).sort((a, b) => a - b);

    if (n === 2) {
      if (hasPhx && normals.length === 1 && normals[0].rank >= 2) return { type: 'pair', rank: normals[0].rank, len: 2 };
      if (!hasPhx && ranks[0] === ranks[1]) return { type: 'pair', rank: ranks[0], len: 2 };
      return null;
    }

    if (n === 3) {
      if (hasPhx && normals.length === 2 && ranks[0] === ranks[1]) return { type: 'triple', rank: ranks[0], len: 3 };
      if (!hasPhx && ranks[0] === ranks[2]) return { type: 'triple', rank: ranks[0], len: 3 };
      return null;
    }

    if (n === 4) {
      // 4-of-a-kind Bomb (no phoenix allowed in bomb)
      if (!hasPhx && ranks[0] === ranks[3]) return { type: 'bomb', rank: ranks[0], len: 4 };
      // 2 consecutive pairs
      if (!hasPhx && ranks[0] === ranks[1] && ranks[2] === ranks[3] && ranks[2] === ranks[0] + 1) {
        return { type: 'stairs', rank: ranks[2], len: 4 };
      }
      if (hasPhx && normals.length === 3) {
        const cnt = {};
        ranks.forEach(r => cnt[r] = (cnt[r] || 0) + 1);
        const ks = Object.keys(cnt).map(Number).sort((a, b) => a - b);
        if (ks.length === 2 && ks[1] === ks[0] + 1 && ks[0] >= 2) return { type: 'stairs', rank: ks[1], len: 4 };
      }
      return null;
    }

    if (n === 5) {
      const cnt = {};
      ranks.forEach(r => cnt[r] = (cnt[r] || 0) + 1);
      const ks = Object.keys(cnt).map(Number).sort((a, b) => a - b);
      // Full House
      if (!hasPhx && ks.length === 2 && (cnt[ks[0]] === 3 || cnt[ks[1]] === 3)) {
        const trip = cnt[ks[0]] === 3 ? ks[0] : ks[1];
        return { type: 'fullhouse', rank: trip, len: 5 };
      }
      if (hasPhx && ks.length === 2 && ks[0] >= 2) {
        if (cnt[ks[0]] === 2 && cnt[ks[1]] === 2) return { type: 'fullhouse', rank: ks[1], len: 5 };
        if (cnt[ks[0]] === 3 || cnt[ks[1]] === 3) return { type: 'fullhouse', rank: cnt[ks[0]] === 3 ? ks[0] : ks[1], len: 5 };
      }
    }

    // Straight (5+)
    if (n >= 5) {
      const uniq = [...new Set(ranks)];
      if (uniq.length === normals.length) {
        const span = uniq[uniq.length - 1] - uniq[0];
        if (!hasPhx && span === n - 1) return { type: 'straight', rank: uniq[uniq.length - 1], len: n };
        if (hasPhx && (span === n - 1 || span === n - 2)) {
          const top = span === n - 2 ? Math.min(14, uniq[uniq.length - 1] + 1) : uniq[uniq.length - 1];
          return { type: 'straight', rank: top, len: n };
        }
      }
    }
    return null;
  }

  function beats(combo, lead) {
    if (!combo) return false;
    if (!lead) return true;
    if (combo.type === 'dog') return false;
    if (combo.type === 'bomb') return lead.type !== 'bomb' || combo.rank > lead.rank;
    return combo.type === lead.type && combo.len === lead.len && combo.rank > lead.rank;
  }

  function activeSeats() { return [0, 1, 2, 3].filter(i => state.hands[i].length > 0); }

  function nextActive(from) {
    for (let k = 1; k <= 4; k++) {
      const i = (from + k) % 4;
      if (state.hands[i].length > 0) return i;
    }
    return 0;
  }

  function newHand() {
    clearTimeout(state.timer); clearHint();
    const deck = makeDeck();
    state.hands = [[], [], [], []];
    for (let i = 0; i < 4; i++) {
      state.hands[i] = deck.splice(0, 14);
      sortHand(state.hands[i]);
    }
    state.selected = new Set();
    state.lead = null; state.trickPts = 0; state.passes = 0;
    state.finishOrder = []; state.tichuCall = [0, 0, 0, 0];
    state.playedFirst = [false, false, false, false];
    state.roundPts = [0, 0];
    state.phase = 'play';

    // Bot Tichu calls if very strong hand (Dragon + Phoenix + 2 Aces)
    for (let i = 1; i < 4; i++) {
      const h = state.hands[i];
      const str = (h.some(c => c.special === 'dragon') ? 2 : 0) + (h.some(c => c.special === 'phoenix') ? 2 : 0) + h.filter(c => c.rank === 14).length;
      if (str >= 5) {
        state.tichuCall[i] = 100;
        pushLog(`🐉 Bot ${i} called SMALL TICHU (+100)!`);
      }
    }

    const starter = state.hands.findIndex(h => h.some(c => c.special === 'mahjong'));
    state.turn = starter >= 0 ? starter : 0;
    state.status = state.turn === 0
      ? 'You hold Mah Jong (1)! Select cards to lead (or call Tichu first).'
      : `Bot ${state.turn} holds Mah Jong and leads...`;
    Sound.deal();
    pushLog(`Tichu dealt — You & Bot 2 vs Bot 1 & Bot 3. ${state.turn === 0 ? 'You' : `Bot ${state.turn}`} leads!`);
    renderActiveGame();
    animateDeal(4, 3);
    if (state.turn !== 0) state.timer = setTimeout(runBot, 700);
  }

  function scoreHand() {
    state.phase = 'done';
    const order = [...state.finishOrder];
    for (let i = 0; i < 4; i++) if (!order.includes(i)) order.push(i);
    const first = order[0], last = order[3];
    const teamOf = p => (p % 2 === 0 ? 0 : 1);

    // Double Victory (1-2 finish by same team = +200 flat!)
    if (teamOf(order[0]) === teamOf(order[1])) {
      const wTeam = teamOf(order[0]);
      state.roundPts = wTeam === 0 ? [200, 0] : [0, 200];
      pushLog(`🔥 DOUBLE VICTORY! ${wTeam === 0 ? 'Your Team (You & Bot 2)' : 'Rivals (Bot 1 & Bot 3)'} finished 1–2 for +200!`);
    } else {
      // Last place gives remaining hand points to opponent team, and won trick pts to 1st place's team
      const remPts = state.hands[last].reduce((s, c) => s + c.pts, 0);
      const oppOfLast = 1 - teamOf(last);
      state.roundPts[oppOfLast] += remPts;
    }

    // Apply Tichu calls
    for (let i = 0; i < 4; i++) {
      if (state.tichuCall[i]) {
        const bonus = first === i ? state.tichuCall[i] : -state.tichuCall[i];
        state.roundPts[teamOf(i)] += bonus;
        pushLog(`${bonus > 0 ? '✅' : '❌'} ${i === 0 ? 'You' : `Bot ${i}`} Tichu call: ${bonus > 0 ? '+' : ''}${bonus} pts!`);
      }
    }

    state.teamScore[0] += state.roundPts[0];
    state.teamScore[1] += state.roundPts[1];
    const win = state.roundPts[0] >= state.roundPts[1];
    state.status = `Hand over! Your Team ${state.roundPts[0] >= 0 ? '+' : ''}${state.roundPts[0]} vs Rivals ${state.roundPts[1] >= 0 ? '+' : ''}${state.roundPts[1]} (Total: ${state.teamScore[0]}–${state.teamScore[1]}).`;
    recordResult('tichu', win ? 'win' : 'loss');
    if (win) Sound.win(); else Sound.lose();
    renderActiveGame();
  }

  function checkRoundEnd() {
    const rem = activeSeats();
    if (rem.length <= 1) {
      if (state.lead && state.trickPts !== 0) {
        const wTeam = state.lead.hasDragon ? (1 - (state.lead.by % 2)) : (state.lead.by % 2);
        state.roundPts[wTeam] += state.trickPts;
        state.trickPts = 0;
      }
      scoreHand();
      return true;
    }
    // Check instant Double Victory (team finished 1st & 2nd)
    if (state.finishOrder.length === 2 && (state.finishOrder[0] % 2) === (state.finishOrder[1] % 2)) {
      scoreHand();
      return true;
    }
    return false;
  }

  function playCards(seatIdx, cardIndices) {
    if (state.phase !== 'play' || state.turn !== seatIdx) return false;
    const h = state.hands[seatIdx];
    const cards = cardIndices.map(i => h[i]).filter(Boolean);
    const combo = classifyCombo(cards, state.lead);
    if (!beats(combo, state.lead)) return false;

    // Remove played cards
    const sortedIdx = [...cardIndices].sort((a, b) => b - a);
    sortedIdx.forEach(i => h.splice(i, 1));
    state.playedFirst[seatIdx] = true;
    state.selected.clear();

    const who = seatIdx === 0 ? 'You' : `Bot ${seatIdx}`;
    animateCardFlight(seatIdx, cardLabel(cards[0]), cards[0].special === 'dragon' || cards[0].special === 'phoenix');
    Sound.card();

    if (combo.type === 'dog') {
      const partner = (seatIdx + 2) % 4;
      pushLog(`🐕 ${who} played the Dog — passing the lead to ${partner === 0 ? 'You' : `Bot ${partner}`}!`);
      if (h.length === 0 && !state.finishOrder.includes(seatIdx)) state.finishOrder.push(seatIdx);
      if (checkRoundEnd()) return true;
      state.turn = state.hands[partner].length > 0 ? partner : nextActive(partner);
      state.lead = null; state.passes = 0;
      state.status = state.turn === 0 ? 'Partner passed you the lead! Play any combo.' : `Bot ${state.turn} leads...`;
      renderActiveGame();
      if (state.turn !== 0) state.timer = setTimeout(runBot, 650);
      return true;
    }

    const pts = cards.reduce((s, c) => s + c.pts, 0);
    state.trickPts += pts;
    state.lead = { ...combo, cards, by: seatIdx };
    state.passes = 0;
    pushLog(`${who} played ${combo.type.toUpperCase()} (${cards.map(cardLabel).join(' ')})`);

    if (h.length === 0 && !state.finishOrder.includes(seatIdx)) {
      state.finishOrder.push(seatIdx);
      pushLog(`🏁 ${who} finished #${state.finishOrder.length}!`);
      if (checkRoundEnd()) return true;
    }

    state.turn = nextActive(seatIdx);
    state.status = state.turn === 0 ? `Your turn — beat ${combo.type} (${cards.map(cardLabel).join(' ')}) or Pass.` : `Bot ${state.turn} thinking...`;
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBot, 620);
    return true;
  }

  function passTurn(seatIdx) {
    if (state.phase !== 'play' || state.turn !== seatIdx || !state.lead) return;
    state.selected.clear();
    state.passes++;
    const who = seatIdx === 0 ? 'You' : `Bot ${seatIdx}`;
    pushLog(`${who} passed.`);
    Sound.click();

    const actCount = activeSeats().length;
    const leaderStillIn = state.hands[state.lead.by].length > 0;
    const neededPasses = leaderStillIn ? actCount - 1 : actCount;

    if (state.passes >= neededPasses) {
      const winner = state.lead.by;
      const ptsTeam = state.lead.hasDragon ? (1 - (winner % 2)) : (winner % 2);
      state.roundPts[ptsTeam] += state.trickPts;
      if (state.trickPts !== 0) {
        pushLog(`💰 Trick (${state.trickPts > 0 ? '+' : ''}${state.trickPts} pts) won by ${state.lead.hasDragon ? 'Rivals (Dragon gift)' : (ptsTeam === 0 ? 'Your Team' : 'Rivals')}!`);
      }
      state.trickPts = 0; state.lead = null; state.passes = 0;
      state.turn = state.hands[winner].length > 0 ? winner : nextActive(winner);
      state.status = state.turn === 0 ? 'You won the trick! Lead any combo.' : `Bot ${state.turn} won the trick and leads...`;
    } else {
      state.turn = nextActive(seatIdx);
      state.status = state.turn === 0 ? `Your turn — beat ${state.lead.type} or Pass.` : `Bot ${state.turn} thinking...`;
    }
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBot, 600);
  }

  function enumerateMoves(seatIdx) {
    const h = state.hands[seatIdx];
    const lead = state.lead;
    const moves = [];
    // Group by rank
    const byRank = {};
    h.forEach((c, i) => {
      if (!c.special || c.special === 'mahjong') {
        if (!byRank[c.rank]) byRank[c.rank] = [];
        byRank[c.rank].push(i);
      }
    });
    const dogIdx = h.findIndex(c => c.special === 'dog');
    const phxIdx = h.findIndex(c => c.special === 'phoenix');
    const drgIdx = h.findIndex(c => c.special === 'dragon');

    if (!lead) {
      if (dogIdx >= 0) moves.push({ idxs: [dogIdx], combo: { type: 'dog', rank: 0, len: 1 } });
      // Straights (5+)
      const uRanks = Object.keys(byRank).map(Number).sort((a, b) => a - b);
      for (let i = 0; i < uRanks.length; i++) {
        const seq = [byRank[uRanks[i]][0]];
        for (let j = i + 1; j < uRanks.length && uRanks[j] === uRanks[j - 1] + 1; j++) {
          seq.push(byRank[uRanks[j]][0]);
          if (seq.length >= 5) moves.push({ idxs: [...seq], combo: { type: 'straight', rank: uRanks[j], len: seq.length } });
        }
      }
      // Full Houses
      const trips = uRanks.filter(r => byRank[r].length >= 3);
      const pairs = uRanks.filter(r => byRank[r].length >= 2);
      for (const t of trips) {
        for (const p of pairs) {
          if (p !== t) moves.push({ idxs: [...byRank[t].slice(0, 3), ...byRank[p].slice(0, 2)], combo: { type: 'fullhouse', rank: t, len: 5 } });
        }
      }
      // Triples, Pairs, Singles
      for (const r of uRanks) {
        if (byRank[r].length >= 3) moves.push({ idxs: byRank[r].slice(0, 3), combo: { type: 'triple', rank: r, len: 3 } });
        if (byRank[r].length >= 2) moves.push({ idxs: byRank[r].slice(0, 2), combo: { type: 'pair', rank: r, len: 2 } });
        moves.push({ idxs: [byRank[r][0]], combo: { type: 'single', rank: r, len: 1 } });
      }
      if (phxIdx >= 0) moves.push({ idxs: [phxIdx], combo: { type: 'single', rank: 1.5, len: 1 } });
      if (drgIdx >= 0) moves.push({ idxs: [drgIdx], combo: { type: 'single', rank: 15, len: 1, hasDragon: true } });
    } else {
      const uRanks = Object.keys(byRank).map(Number).sort((a, b) => a - b);
      if (lead.type === 'single') {
        for (const r of uRanks) if (r > lead.rank) moves.push({ idxs: [byRank[r][0]], combo: { type: 'single', rank: r, len: 1 } });
        if (phxIdx >= 0 && !lead.hasDragon) moves.push({ idxs: [phxIdx], combo: { type: 'single', rank: lead.rank + 0.5, len: 1 } });
        if (drgIdx >= 0 && lead.rank < 15) moves.push({ idxs: [drgIdx], combo: { type: 'single', rank: 15, len: 1, hasDragon: true } });
      } else if (lead.type === 'pair') {
        for (const r of uRanks) {
          if (r > lead.rank && byRank[r].length >= 2) moves.push({ idxs: byRank[r].slice(0, 2), combo: { type: 'pair', rank: r, len: 2 } });
          else if (r > lead.rank && phxIdx >= 0 && r >= 2) moves.push({ idxs: [byRank[r][0], phxIdx], combo: { type: 'pair', rank: r, len: 2 } });
        }
      } else if (lead.type === 'triple') {
        for (const r of uRanks) {
          if (r > lead.rank && byRank[r].length >= 3) moves.push({ idxs: byRank[r].slice(0, 3), combo: { type: 'triple', rank: r, len: 3 } });
          else if (r > lead.rank && byRank[r].length >= 2 && phxIdx >= 0) moves.push({ idxs: [...byRank[r].slice(0, 2), phxIdx], combo: { type: 'triple', rank: r, len: 3 } });
        }
      } else if (lead.type === 'fullhouse') {
        const trips = uRanks.filter(r => r > lead.rank && byRank[r].length >= 3);
        const pairs = uRanks.filter(r => byRank[r].length >= 2);
        for (const t of trips) for (const p of pairs) if (p !== t) moves.push({ idxs: [...byRank[t].slice(0, 3), ...byRank[p].slice(0, 2)], combo: { type: 'fullhouse', rank: t, len: 5 } });
      } else if (lead.type === 'straight') {
        for (let i = 0; i <= uRanks.length - lead.len; i++) {
          if (uRanks[i + lead.len - 1] - uRanks[i] === lead.len - 1 && uRanks[i + lead.len - 1] > lead.rank) {
            moves.push({ idxs: uRanks.slice(i, i + lead.len).map(r => byRank[r][0]), combo: { type: 'straight', rank: uRanks[i + lead.len - 1], len: lead.len } });
          }
        }
      }
      // Bombs always legal
      for (const r of uRanks) {
        if (byRank[r].length === 4 && (lead.type !== 'bomb' || r > lead.rank)) {
          moves.push({ idxs: byRank[r].slice(0, 4), combo: { type: 'bomb', rank: r, len: 4 } });
        }
      }
    }
    return moves;
  }

  function bestTichuMove(seatIdx) {
    const moves = enumerateMoves(seatIdx);
    if (!moves.length) return null;
    const partner = (seatIdx + 2) % 4;
    const h = state.hands[seatIdx];
    // Respect partner's lead unless we can empty our hand right now!
    if (state.lead && state.lead.by === partner) {
      const winNow = moves.find(m => m.idxs.length === h.length);
      return winNow || null;
    }
    // Score each move: prefer shedding multi-card combos low, save Dragon/Phoenix/Bombs unless high-point trick or finishing
    let best = null, bestScore = -1e9;
    for (const m of moves) {
      if (m.idxs.length === h.length) return m;
      let sc = m.idxs.length * 14 - m.combo.rank * 1.6;
      if (m.combo.type === 'dog') sc = state.hands[partner].length <= 4 ? 30 : 12;
      if (m.combo.hasDragon) sc += (state.trickPts >= 20 ? 15 : -22);
      if (m.idxs.some(i => h[i].special === 'phoenix')) sc -= 12;
      if (m.combo.type === 'bomb') sc += (state.trickPts >= 25 ? 18 : -28);
      if (sc > bestScore) { bestScore = sc; best = m; }
    }
    // If following and only expensive high play available on 0-pt trick, sometimes pass
    if (state.lead && bestScore < -15 && state.trickPts < 15 && h.length > 4) return null;
    return best;
  }

  function runBot() {
    if (state.phase !== 'play' || state.turn === 0) return;
    const m = bestTichuMove(state.turn);
    if (m) playCards(state.turn, m.idxs);
    else passTurn(state.turn);
  }

  function declareTichu(pts) {
    if (state.phase !== 'play' || state.playedFirst[0] || state.tichuCall[0]) return;
    state.tichuCall[0] = pts;
    Sound.chip();
    pushLog(`🐉 You declared ${pts === 200 ? 'GRAND' : 'SMALL'} TICHU (+${pts})!`);
    renderActiveGame();
  }

  function updateBrain() {
    setBrainMetrics(`
      <div class="grid grid-cols-2 gap-2">
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-emerald-300">${state.teamScore[0]} (${state.roundPts[0] >= 0 ? '+' : ''}${state.roundPts[0]})</div><div class="text-[10px] text-slate-400">Your Team (You & Bot 2)</div></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-rose-300">${state.teamScore[1]} (${state.roundPts[1] >= 0 ? '+' : ''}${state.roundPts[1]})</div><div class="text-[10px] text-slate-400">Rivals (Bot 1 & Bot 3)</div></div>
      </div>
    `);
  }

  function getHint() {
    if (state.phase !== 'play') return { html: 'Click <strong>New Hand</strong>.' };
    if (state.turn !== 0) return { html: 'Wait for bots.' };
    const m = bestTichuMove(0);
    if (!m) return { html: 'Optimal EV: <strong>Pass</strong> (protect partner or save high cards).' };
    const names = m.idxs.map(i => cardLabel(state.hands[0][i])).join(' ');
    return { html: `Optimal EV play: <strong>${m.combo.type.toUpperCase()} (${names})</strong>!`, cardIdx: m.idxs[0] };
  }

  function botPlayTurn() {
    if (state.phase === 'idle' || state.phase === 'done') { newHand(); return; }
    if (state.turn !== 0) return;
    const m = bestTichuMove(0);
    if (m) playCards(0, m.idxs);
    else passTurn(0);
  }

  function onAction(a, idx) {
    if (a === 'tc-new') newHand();
    else if (a === 'tc-toggle') {
      if (state.phase !== 'play' || state.turn !== 0) return;
      if (state.selected.has(idx)) state.selected.delete(idx);
      else state.selected.add(idx);
      Sound.click(); renderActiveGame();
    } else if (a === 'tc-play') {
      if (!playCards(0, [...state.selected])) {
        state.status = 'Invalid combo or does not beat current lead!';
        renderActiveGame();
      }
    } else if (a === 'tc-pass') passTurn(0);
    else if (a === 'tc-small') declareTichu(100);
    else if (a === 'tc-grand') declareTichu(200);
  }

  function render() {
    const myHand = state.hands[0] || [];
    const selCards = [...state.selected].map(i => myHand[i]).filter(Boolean);
    const selCombo = classifyCombo(selCards, state.lead);
    const canPlay = state.phase === 'play' && state.turn === 0 && beats(selCombo, state.lead);

    return `
      <div class="flex flex-col gap-3 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex items-center gap-1.5">
            <span class="text-[11px] font-bold text-amber-300">Trick: ${state.trickPts} pts</span>
            <button data-action="tc-new" class="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold">New Hand</button>
          </div>
        </div>
        ${renderOvalTable({
          seats: [1, 2, 3].map(i => ({
            seatIdx: i,
            name: i === 2 ? 'Bot 2 (Partner)' : `Bot ${i}`,
            badge: state.tichuCall[i] ? `<span class="px-1 rounded bg-amber-500 text-slate-950 text-[9px] font-black">TICHU</span>` : (state.hands[i].length === 0 ? '<span class="px-1 rounded bg-emerald-500 text-slate-950 text-[9px] font-black">OUT</span>' : ''),
            sub: `${state.hands[i].length} cards`,
            active: state.phase === 'play' && state.turn === i,
            dim: state.hands[i].length === 0
          })),
          centerHtml: state.lead ? `
            <div class="flex flex-col items-center gap-1.5">
              <div class="text-[10px] font-bold uppercase text-amber-300">${state.lead.type} by ${state.lead.by === 0 ? 'You' : `Bot ${state.lead.by}`} · ${state.trickPts} pts</div>
              <div class="flex gap-1">${state.lead.cards.map(c => `<div class="px-2 py-1.5 rounded-lg bg-white text-slate-950 font-black text-xs shadow border border-slate-300 ${!c.special && isRed(c.suit) ? 'text-rose-600' : ''}">${cardLabel(c)}</div>`).join('')}</div>
            </div>
          ` : `<div class="text-xs font-bold text-emerald-200/80">Open Lead — Play any valid Tichu combo</div>`
        })}
        <div class="flex flex-col items-center gap-2">
          <div class="flex flex-wrap justify-center gap-1 min-h-[72px] items-center">
            ${myHand.map((c, i) => {
              const sel = state.selected.has(i);
              const spec = c.special ? 'bg-gradient-to-b from-amber-200 to-amber-400 text-slate-950 border-amber-600' : `bg-white ${isRed(c.suit) ? 'text-rose-600' : 'text-slate-900'} border-slate-300`;
              return `<button data-action="tc-toggle" data-idx="${i}" class="px-2 py-2.5 rounded-lg border-2 font-black text-xs shadow transition ${spec} ${sel ? '-translate-y-2.5 ring-2 ring-amber-400' : 'hover:-translate-y-1'}">${cardLabel(c)}</button>`;
            }).join('')}
          </div>
          <div class="flex flex-wrap justify-center gap-2">
            ${state.phase === 'idle' || state.phase === 'done'
              ? `<button data-action="tc-new" class="px-6 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold">Deal Tichu Hand</button>`
              : state.turn === 0 ? `
                <button data-action="tc-play" class="px-4 py-1.5 rounded-xl text-xs font-black ${canPlay ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-500'}">Play${selCombo ? ` (${selCombo.type})` : ''}</button>
                ${state.lead ? `<button data-action="tc-pass" class="px-4 py-1.5 rounded-xl bg-slate-700 text-white text-xs font-bold">Pass</button>` : ''}
                ${!state.playedFirst[0] && !state.tichuCall[0] ? `
                  <button data-action="tc-small" class="px-3 py-1.5 rounded-xl bg-amber-600 text-white text-xs font-bold">Small Tichu (+100)</button>
                  <button data-action="tc-grand" class="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold">Grand Tichu (+200)</button>
                ` : ''}
              ` : '<span class="text-xs text-slate-400 italic">Bots climbing...</span>'}
          </div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
