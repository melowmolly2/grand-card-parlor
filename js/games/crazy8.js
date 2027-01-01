import { Sound } from '../core/sound.js';
import {
  SUITS, SUIT_SYM, makeDeck, shuffle, cardName,
  sortHandBySuit, renderCard
} from '../core/cards.js';
import {
  getHintCardIdx, recordResult, pushLog, showToast,
  clearHint, renderActiveGame, setBrainMetrics, renderOvalTable, animateDeal, animateCardFlight
} from '../core/ui.js';

export const meta = {
  id: 'crazy8',
  name: 'Crazy Eights',
  icon: '8️⃣',
  badge: 'Multi-Seat Deck EV',
  sub: '2P–6P shedding game · Wild 8s & dominant-suit EV control',
  algo: 'Remaining-Deck EV & Dominant-Suit Control Solver (2P / 3P / 4P / 6P)',
  rules: '2, 3, 4, or 6 players match the top discard by Suit or Rank, or play any 8 (Wild) to declare the next active suit. If unable to play, draw from the stock. First player to empty their hand wins!'
};

export const engine = (() => {
  const NAMES = ['You', 'Bot 1', 'Bot 2', 'Bot 3', 'Bot 4', 'Bot 5'];
  const state = {
    playerCount: 4,
    stock: [],
    discard: [],
    hands: [],
    activeSuit: 'S',
    turn: 0,
    pending8: null,
    phase: 'idle', // idle | play | pickSuit | done
    status: 'Choose 2P / 3P / 4P / 6P and click New Deal.',
    timer: null
  };

  function canPlay(c) {
    const top = state.discard[state.discard.length - 1];
    if (!top) return true;
    return c.r === 8 || c.s === state.activeSuit || c.r === top.r;
  }

  function drawOne() {
    if (!state.stock.length && state.discard.length > 1) {
      const top = state.discard.pop();
      state.stock = shuffle(state.discard);
      state.discard = [top];
    }
    return state.stock.pop();
  }

  function bestSuitFor(seat) {
    const cnt = { S: 0, H: 0, D: 0, C: 0 };
    for (const c of state.hands[seat]) if (c.r !== 8) cnt[c.s]++;
    return SUITS.slice().sort((a, b) => cnt[b] - cnt[a])[0];
  }

  function bestBotMove(seat) {
    const hand = state.hands[seat];
    const legal = [];
    hand.forEach((c, i) => { if (canPlay(c)) legal.push({ i, c }); });
    if (!legal.length) return { action: 'draw' };
    const dom = bestSuitFor(seat);
    const scored = legal.map(({ i, c }) => {
      let sc = c.r === 8 ? 5 : 20 + c.r * 0.5;
      if (c.s === dom) sc += 8;
      return { i, c, sc };
    }).sort((a, b) => b.sc - a.sc);
    return { action: 'play', idx: scored[0].i, card: scored[0].c, suit: dom };
  }

  function newDeal() {
    clearTimeout(state.timer);
    clearHint();
    state.stock = makeDeck(1);
    const per = state.playerCount <= 2 ? 7 : 5;
    state.hands = Array.from({ length: state.playerCount }, () => sortHandBySuit(state.stock.splice(0, per)));
    let first = state.stock.pop();
    while (first.r === 8) { state.stock.unshift(first); first = state.stock.pop(); }
    state.discard = [first];
    state.activeSuit = first.s;
    state.turn = 0;
    state.pending8 = null;
    state.phase = 'play';
    state.status = `${state.playerCount}P Crazy Eights! Top: ${cardName(first)}. Your turn.`;
    Sound.card();
    pushLog(`Crazy Eights (${state.playerCount}P) dealt.`);
    renderActiveGame();
    animateDeal(state.playerCount, 2);
  }

  function finishPlay(seat, card, suit) {
    state.discard.push(card);
    state.activeSuit = card.r === 8 ? suit : card.s;
    clearHint();
    Sound.card();
    animateCardFlight(seat, cardName(card), card.s === 'H' || card.s === 'D');
    pushLog(`${NAMES[seat]} played ${cardName(card)}${card.r === 8 ? ` → ${SUIT_SYM[state.activeSuit]}` : ''}.`);
    if (state.hands[seat].length === 0) {
      state.phase = 'done';
      recordResult('crazy8', seat === 0 ? 'win' : 'loss');
      state.status = seat === 0 ? 'You emptied your hand and won Crazy Eights!' : `${NAMES[seat]} won Crazy Eights!`;
      renderActiveGame();
      return;
    }
    state.turn = (seat + 1) % state.playerCount;
    state.phase = 'play';
    state.status = state.turn === 0 ? `Your turn! Active suit: ${SUIT_SYM[state.activeSuit]}.` : `${NAMES[state.turn]} thinking...`;
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBotTurn, 400);
  }

  function playIdx(seat, idx) {
    const c = state.hands[seat][idx];
    if (!canPlay(c)) { if (seat === 0) showToast('Must match active suit, top rank, or play an 8.'); return; }
    state.hands[seat].splice(idx, 1);
    if (c.r === 8 && seat === 0) {
      state.pending8 = c;
      state.phase = 'pickSuit';
      state.status = 'Wild 8! Pick the next active suit.';
      renderActiveGame();
      return;
    }
    finishPlay(seat, c, bestSuitFor(seat));
  }

  function doDraw(seat) {
    const c = drawOne();
    if (c) { state.hands[seat].push(c); state.hands[seat] = sortHandBySuit(state.hands[seat]); }
    clearHint();
    Sound.card();
    animateCardFlight(seat, '', false, true);
    pushLog(`${NAMES[seat]} drew a card.`);
    state.turn = (seat + 1) % state.playerCount;
    state.status = state.turn === 0 ? `Your turn! Active suit: ${SUIT_SYM[state.activeSuit]}.` : `${NAMES[state.turn]} thinking...`;
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBotTurn, 380);
  }

  function runBotTurn() {
    if (state.phase !== 'play' || state.turn === 0) return;
    const dec = bestBotMove(state.turn);
    if (dec.action === 'play') playIdx(state.turn, dec.idx);
    else doDraw(state.turn);
  }

  function updateBrain() {
    if (state.phase === 'idle') {
      setBrainMetrics(`<div class="text-slate-400">Table Size: <strong class="text-amber-300">${state.playerCount} Players</strong>. Deal to inspect Suit-Control EV.</div>`);
      return;
    }
    setBrainMetrics(`
      <div class="flex justify-between"><span class="text-slate-400">Active Suit</span><span class="font-bold text-amber-300">${SUIT_SYM[state.activeSuit]}</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Your Dominant Suit</span><span class="font-bold text-emerald-300">${SUIT_SYM[bestSuitFor(0)]}</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Stock Left</span><span class="font-bold">${state.stock.length}</span></div>
    `);
  }

  function getHint() {
    if (state.phase === 'idle' || state.phase === 'done') return { html: 'Click <strong>New Deal</strong> to start.' };
    if (state.phase === 'pickSuit') return { html: `Optimal Suit: <strong>${SUIT_SYM[bestSuitFor(0)]}</strong>.` };
    if (state.turn !== 0) return { html: 'Waiting for bots...' };
    const dec = bestBotMove(0);
    return dec.action === 'draw' ? { html: 'No legal play — click <strong>Draw</strong>.' } : { html: `Optimal Play: <strong>${cardName(dec.card)}</strong>.`, cardIdx: dec.idx };
  }

  function botPlayTurn() {
    if (state.phase === 'idle' || state.phase === 'done') { newDeal(); return; }
    if (state.phase === 'pickSuit') { const c = state.pending8; state.pending8 = null; finishPlay(0, c, bestSuitFor(0)); return; }
    if (state.turn !== 0) return;
    const dec = bestBotMove(0);
    if (dec.action === 'play') { const c = state.hands[0].splice(dec.idx, 1)[0]; finishPlay(0, c, bestSuitFor(0)); }
    else doDraw(0);
  }

  function onAction(act, idx) {
    if (act === 'c8-new') newDeal();
    else if (act === 'c8-seats') { state.playerCount = idx; newDeal(); }
    else if (act === 'c8-play' && state.phase === 'play' && state.turn === 0) playIdx(0, idx);
    else if (act === 'c8-draw' && state.phase === 'play' && state.turn === 0) doDraw(0);
    else if (act.startsWith('c8-suit-') && state.phase === 'pickSuit') {
      const c = state.pending8; state.pending8 = null; finishPlay(0, c, act.slice(-1));
    }
  }

  function render() {
    const top = state.discard[state.discard.length - 1];
    const seatPills = [2, 3, 4, 6].map(n => `<button data-action="c8-seats" data-idx="${n}" class="px-2 py-1 rounded text-[11px] font-bold ${state.playerCount === n ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}">${n}P</button>`).join('');
    const botSeats = Array.from({ length: state.playerCount - 1 }, (_, k) => k + 1);

    return `
      <div class="flex flex-col gap-4 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex items-center gap-1.5">
            ${seatPills}
            <button data-action="c8-new" class="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold">New Deal</button>
          </div>
        </div>

        ${renderOvalTable({
          seats: botSeats.map(s => ({
            name: NAMES[s],
            sub: `${(state.hands[s] || []).length} cards`,
            active: state.turn === s && state.phase === 'play'
          })),
          centerHtml: `
            <div class="flex flex-wrap items-center justify-center gap-6">
              <div class="flex flex-col items-center gap-1">
                <span class="text-[10px] text-slate-300 uppercase font-semibold">Stock (${state.stock.length})</span>
                <div data-action="${state.phase === 'play' && state.turn === 0 ? 'c8-draw' : ''}" class="playing-card card-sm card-back ${state.phase === 'play' && state.turn === 0 ? 'card-playable' : ''}"></div>
              </div>
              <div class="flex flex-col items-center gap-1">
                <span class="text-[10px] text-amber-300 uppercase font-semibold">Suit: ${SUIT_SYM[state.activeSuit]}</span>
                ${top ? renderCard(top, { small: true }) : '<div class="text-xs text-slate-400">—</div>'}
              </div>
              ${state.phase === 'pickSuit' ? `
                <div class="flex gap-1.5">
                  ${SUITS.map(su => `<button data-action="c8-suit-${su}" class="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 border border-amber-400/40 text-lg ${su === 'H' || su === 'D' ? 'text-rose-400' : 'text-white'}">${SUIT_SYM[su]}</button>`).join('')}
                </div>
              ` : ''}
            </div>
          `
        })}

        <div>
          <div class="text-xs text-slate-300 mb-2 font-semibold">Your Hand (${(state.hands[0] || []).length})</div>
          <div class="flex flex-wrap justify-center gap-1.5">
            ${(state.hands[0] || []).map((c, i) => {
              const ok = state.phase === 'play' && state.turn === 0 && canPlay(c);
              return renderCard(c, { playable: ok, dim: state.phase === 'play' && state.turn === 0 && !ok, hint: getHintCardIdx() === i, action: ok ? 'c8-play' : '', idx: i });
            }).join('')}
          </div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
