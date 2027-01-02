import { Sound } from '../core/sound.js';
import { shuffle } from '../core/cards.js';
import {
  getHintCardIdx, recordResult, pushLog, showToast,
  clearHint, renderActiveGame, setBrainMetrics, renderOvalTable, animateDeal, animateCardFlight
} from '../core/ui.js';

export const meta = {
  id: 'uno',
  name: 'UNO',
  icon: '🌈',
  badge: 'Deck-EV & Color Control',
  sub: '2–8 player action shedding · Skip, Reverse, +2, Wild & +4',
  algo: 'Remaining-Deck EV + Color-Control & Attack-Timing Solver (2P–8P)',
  rules: '2 to 8 players match the top discard by Color or Symbol/Number, or play a Wild / Wild +4. Action cards: Skip (next loses turn), Reverse (flips direction), +2 (next draws 2 & skipped), Wild +4 (choose color, next draws 4). First player to 0 cards wins — or enable the "Play for 2nd/3rd" house-rule toggle to keep playing until only 1 player remains!'
};

export const engine = (() => {
  const SEATS = ['You', 'East Bot', 'North Bot', 'West Bot', 'Bot 4', 'Bot 5', 'Bot 6', 'Bot 7'];
  const COLORS = ['R', 'Y', 'G', 'B'];
  const COLOR_NAMES = { R: 'Red', Y: 'Yellow', G: 'Green', B: 'Blue' };

  const state = {
    playerCount: 4,
    playOn: false, // House rule: continue playing for 2nd/3rd/last after 1st finishes
    finishOrder: [],
    deck: [],
    discard: [],
    hands: [[], [], [], []],
    activeColor: 'R',
    turn: 0,
    dir: 1,
    pendingWild: null,
    phase: 'idle', // idle | play | pickColor | done
    status: 'Choose 2P–8P and click New Game to deal UNO!',
    timer: null
  };

  function activeSeats() {
    const out = [];
    for (let i = 0; i < state.playerCount; i++) {
      if (!state.finishOrder.includes(i)) out.push(i);
    }
    return out;
  }

  function stepActive(from, steps = 1) {
    let cur = from;
    let moved = 0;
    let guard = 0;
    while (moved < steps && guard < state.playerCount * 4) {
      cur = (cur + state.dir + state.playerCount) % state.playerCount;
      if (!state.finishOrder.includes(cur)) moved++;
      guard++;
    }
    return cur;
  }

  function makeUnoDeck() {
    const d = [];
    let uid = 0;
    for (const col of COLORS) {
      d.push({ col, val: '0', id: uid++ });
      for (const v of ['1','2','3','4','5','6','7','8','9','Skip','Rev','+2']) {
        d.push({ col, val: v, id: uid++ });
        d.push({ col, val: v, id: uid++ });
      }
    }
    for (let i = 0; i < 4; i++) {
      d.push({ col: 'W', val: 'Wild', id: uid++ });
      d.push({ col: 'W', val: '+4', id: uid++ });
    }
    return shuffle(d);
  }

  function renderUnoCard(c, opts = {}) {
    const { playable = false, dim = false, hint = false, small = false, action = '', idx = '' } = opts;
    const cls = ['playing-card', 'uno-card', `uno-${c.col}`];
    if (small) cls.push('card-sm');
    if (playable) cls.push('card-playable');
    if (dim) cls.push('card-dim');
    if (hint) cls.push('card-hint');
    const sym = c.val === 'Skip' ? '⊘' : c.val === 'Rev' ? '⇄' : c.val === 'Wild' ? '★' : c.val;
    return `
      <div class="${cls.join(' ')}" ${action ? `data-action="${action}" data-idx="${idx}"` : ''}>
        <div class="text-[11px] leading-none font-extrabold">${c.val}</div>
        <div class="absolute inset-0 flex items-center justify-center pointer-events-none ${small ? 'text-lg' : 'text-2xl'} font-black">${sym}</div>
        <div class="text-[11px] leading-none font-extrabold self-end rotate-180">${c.val}</div>
      </div>
    `;
  }

  function canPlay(c) {
    const top = state.discard[state.discard.length - 1];
    if (!top) return true;
    return c.col === 'W' || c.col === state.activeColor || c.val === top.val;
  }

  function drawOne() {
    if (!state.deck.length && state.discard.length > 1) {
      const top = state.discard.pop();
      state.deck = shuffle(state.discard);
      state.discard = [top];
    }
    return state.deck.pop();
  }

  function bestColorFor(seat) {
    const cnt = { R: 0, Y: 0, G: 0, B: 0 };
    for (const c of state.hands[seat]) if (c.col !== 'W') cnt[c.col]++;
    return COLORS.slice().sort((a, b) => cnt[b] - cnt[a])[0];
  }

  function bestBotChoice(seat) {
    const hand = state.hands[seat];
    const legal = [];
    hand.forEach((c, i) => { if (canPlay(c)) legal.push({ i, c }); });
    if (!legal.length) return { action: 'draw' };
    const nextSeat = stepActive(seat, 1);
    const nextLow = (state.hands[nextSeat] || []).length <= 2;

    const scored = legal.map(({ i, c }) => {
      let sc = 0;
      if (c.col === 'W') sc = c.val === '+4' ? (nextLow ? 45 : 8) : 12; // save wilds unless attacking low next player
      else if (c.val === '+2' || c.val === 'Skip' || c.val === 'Rev') sc = nextLow ? 50 : 28;
      else sc = 22 + Number(c.val) * 0.5;
      // Bonus for switching to our dominant color
      if (c.col === bestColorFor(seat)) sc += 6;
      return { i, c, sc };
    }).sort((a, b) => b.sc - a.sc);
    return { action: 'play', idx: scored[0].i, card: scored[0].c, color: bestColorFor(seat) };
  }

  function newGame() {
    clearTimeout(state.timer);
    clearHint();
    state.deck = makeUnoDeck();
    state.hands = Array.from({ length: state.playerCount }, () => []);
    for (let i = 0; i < 7; i++) for (let s = 0; s < state.playerCount; s++) state.hands[s].push(state.deck.pop());
    let first = state.deck.pop();
    while (first.col === 'W') { state.deck.unshift(first); first = state.deck.pop(); }
    state.discard = [first];
    state.activeColor = first.col;
    state.turn = 0;
    state.dir = 1;
    state.finishOrder = [];
    state.pendingWild = null;
    state.phase = 'play';
    state.status = `UNO started! Top card: ${COLOR_NAMES[first.col]} ${first.val}. Your turn.`;
    Sound.card();
    pushLog(`UNO dealt. Starting card: ${COLOR_NAMES[first.col]} ${first.val}.`);
    renderActiveGame();
    animateDeal(state.playerCount, 2);
  }

  function finishPlay(seat, card, chosenColor) {
    state.discard.push(card);
    state.activeColor = card.col === 'W' ? chosenColor : card.col;
    clearHint();
    Sound.card();
    animateCardFlight(seat, card.val, card.col === 'R');
    pushLog(`${SEATS[seat]} played ${card.col === 'W' ? `${card.val} → ${COLOR_NAMES[state.activeColor]}` : `${COLOR_NAMES[card.col]} ${card.val}`}.`);

    if (state.hands[seat].length === 0) {
      if (!state.finishOrder.includes(seat)) state.finishOrder.push(seat);
      const rem = activeSeats();
      if (!state.playOn || rem.length <= 1) {
        if (state.playOn && rem.length === 1) state.finishOrder.push(rem[0]);
        state.phase = 'done';
        const first = state.finishOrder[0];
        recordResult('uno', first === 0 ? 'win' : 'loss');
        if (state.playOn && state.finishOrder.length > 1) {
          const podium = state.finishOrder.map((s, i) => `#${i + 1} ${SEATS[s]}`).join(' · ');
          state.status = `UNO Final Standings: ${podium}`;
        } else {
          state.status = first === 0 ? 'UNO VICTORY! You emptied your hand!' : `${SEATS[first]} won UNO!`;
        }
        renderActiveGame();
        return;
      }
      const place = state.finishOrder.length;
      pushLog(`🏅 ${SEATS[seat]} finished #${place}! ${rem.length} players keep playing!`);
      if (seat === 0) showToast(`You finished #${place}! Remaining bots playing on…`);
    }

    const activeCount = activeSeats().length;
    let step = 1;
    if (card.val === 'Rev') {
      if (activeCount <= 2) step = 2;
      else state.dir *= -1;
    } else if (card.val === 'Skip') { step = 2; }
    else if (card.val === '+2' || card.val === '+4') {
      const victim = stepActive(seat, 1);
      const n = card.val === '+4' ? 4 : 2;
      for (let k = 0; k < n; k++) { const d = drawOne(); if (d) state.hands[victim].push(d); }
      pushLog(`${SEATS[victim]} drew ${n} cards and was skipped!`);
      step = 2;
    }

    state.turn = stepActive(seat, step);
    state.phase = 'play';
    state.status = state.turn === 0
      ? `Your turn! Active color: ${COLOR_NAMES[state.activeColor]}.`
      : `${SEATS[state.turn]} thinking...${state.finishOrder.includes(0) ? ` (You finished #${state.finishOrder.indexOf(0) + 1})` : ''}`;
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBotTurn, 480);
  }

  function playIdx(seat, idx) {
    const card = state.hands[seat][idx];
    if (!canPlay(card)) { if (seat === 0) showToast('Card must match active color or symbol.'); return; }
    state.hands[seat].splice(idx, 1);
    if (card.col === 'W' && seat === 0) {
      state.pendingWild = card;
      state.phase = 'pickColor';
      state.status = 'Choose the next active color!';
      renderActiveGame();
      return;
    }
    finishPlay(seat, card, bestColorFor(seat));
  }

  function doDraw(seat) {
    const c = drawOne();
    if (c) state.hands[seat].push(c);
    clearHint();
    Sound.card();
    animateCardFlight(seat, '', false, true);
    pushLog(`${SEATS[seat]} drew 1 card.`);
    state.turn = stepActive(seat, 1);
    state.status = state.turn === 0
      ? `Your turn! Active color: ${COLOR_NAMES[state.activeColor]}.`
      : `${SEATS[state.turn]} thinking...${state.finishOrder.includes(0) ? ` (You finished #${state.finishOrder.indexOf(0) + 1})` : ''}`;
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBotTurn, 460);
  }

  function runBotTurn() {
    if (state.phase !== 'play' || state.turn === 0) return;
    const dec = bestBotChoice(state.turn);
    if (dec.action === 'play') playIdx(state.turn, dec.idx);
    else doDraw(state.turn);
  }

  function updateBrain() {
    if (state.phase === 'idle') {
      setBrainMetrics('<div class="text-slate-400">Deal UNO to inspect Color-Control & Attack-Timing EV.</div>');
      return;
    }
    const dom = bestColorFor(0);
    setBrainMetrics(`
      <div class="flex justify-between"><span class="text-slate-400">Active Color</span><span class="font-bold text-amber-300">${COLOR_NAMES[state.activeColor]}</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Your Dominant Color</span><span class="font-bold text-emerald-300">${COLOR_NAMES[dom]}</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Direction</span><span class="font-bold">${state.dir === 1 ? 'Clockwise ↻' : 'Counter ↺'}</span></div>
    `);
  }

  function getHint() {
    if (state.phase === 'idle' || state.phase === 'done') return { html: 'Click <strong>New Game</strong> to play UNO.' };
    if (state.phase === 'pickColor') return { html: `Optimal Color: <strong>${COLOR_NAMES[bestColorFor(0)]}</strong> (most cards in your hand).` };
    if (state.turn !== 0) return { html: 'Waiting for bots...' };
    const dec = bestBotChoice(0);
    if (dec.action === 'draw') return { html: 'No legal play — click <strong>Draw Card</strong>.' };
    return { html: `Optimal Play: <strong>${dec.card.col === 'W' ? dec.card.val : `${COLOR_NAMES[dec.card.col]} ${dec.card.val}`}</strong>.`, cardIdx: dec.idx };
  }

  function botPlayTurn() {
    if (state.phase === 'idle' || state.phase === 'done') { newGame(); return; }
    if (state.phase === 'pickColor') { finishPlay(0, state.pendingWild, bestColorFor(0)); state.pendingWild = null; return; }
    if (state.turn !== 0) return;
    const dec = bestBotChoice(0);
    if (dec.action === 'play') {
      const card = state.hands[0].splice(dec.idx, 1)[0];
      finishPlay(0, card, bestColorFor(0));
    } else doDraw(0);
  }

  function onAction(act, idx) {
    if (act === 'uno-new') newGame();
    else if (act === 'uno-seats') { state.playerCount = idx; newGame(); }
    else if (act === 'uno-playon') {
      state.playOn = !state.playOn;
      Sound.click();
      showToast(state.playOn ? 'House Rule ON: Remaining players play for 2nd/3rd!' : 'Official Rule: Game ends on 1st winner.');
      renderActiveGame();
    }
    else if (act === 'uno-play' && state.phase === 'play' && state.turn === 0) playIdx(0, idx);
    else if (act === 'uno-draw' && state.phase === 'play' && state.turn === 0) doDraw(0);
    else if (act.startsWith('uno-col-') && state.phase === 'pickColor') {
      const c = state.pendingWild;
      state.pendingWild = null;
      finishPlay(0, c, act.slice(-1));
    }
  }

  function render() {
    const top = state.discard[state.discard.length - 1];
    const seatPills = [2, 3, 4, 6, 8].map(n => `<button data-action="uno-seats" data-idx="${n}" class="px-2 py-1 rounded text-[11px] font-bold ${state.playerCount === n ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}">${n}P</button>`).join('');
    const botSeats = Array.from({ length: state.playerCount - 1 }, (_, k) => k + 1);
    return `
      <div class="flex flex-col gap-4 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex flex-wrap items-center gap-1.5">
            ${seatPills}
            <button data-action="uno-playon" class="px-2.5 py-1 rounded text-[11px] font-bold border transition ${state.playOn ? 'bg-indigo-600 text-white border-indigo-400' : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'}" title="House rule: keep playing after 1st winner to rank 2nd, 3rd, and last">${state.playOn ? '✓ Play for 2nd/3rd' : 'Play for 2nd/3rd'}</button>
            <button data-action="uno-new" class="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold">New Game</button>
          </div>
        </div>

        ${renderOvalTable({
          seats: botSeats.map(s => {
            const place = state.finishOrder.indexOf(s);
            return {
              seatIdx: s,
              name: SEATS[s],
              badge: place >= 0 ? `<span class="px-1 rounded bg-amber-500 text-slate-950 text-[9px] font-black">#${place + 1}</span>` : '',
              sub: place >= 0
                ? '<span class="text-emerald-300 font-semibold">Finished</span>'
                : `<span class="${(state.hands[s] || []).length === 1 ? 'text-rose-400 font-bold' : 'text-slate-300'}">${(state.hands[s] || []).length} cards${(state.hands[s] || []).length === 1 ? ' · UNO!' : ''}</span>`,
              active: state.turn === s && state.phase === 'play',
              dim: place >= 0
            };
          }),
          centerHtml: `
            <div class="flex flex-wrap items-center justify-center gap-6">
              <div class="flex flex-col items-center gap-1">
                <span class="text-[10px] text-slate-300 uppercase font-semibold">Deck (${state.deck.length})</span>
                <div data-action="${state.phase === 'play' && state.turn === 0 ? 'uno-draw' : ''}" class="playing-card card-sm card-back ${state.phase === 'play' && state.turn === 0 ? 'card-playable' : ''}"></div>
              </div>
              <div class="flex flex-col items-center gap-1">
                <span class="text-[10px] text-amber-300 uppercase font-semibold">Active: ${COLOR_NAMES[state.activeColor]} ${state.dir === 1 ? '↻' : '↺'}</span>
                ${top ? renderUnoCard(top, { small: true }) : '<div class="text-xs text-slate-400">—</div>'}
              </div>
              ${state.phase === 'pickColor' ? `
                <div class="flex flex-col gap-1.5 items-center">
                  <span class="text-xs font-bold text-amber-300">Pick Color</span>
                  <div class="flex gap-1.5">
                    <button data-action="uno-col-R" class="w-8 h-8 rounded-lg bg-red-600 hover:bg-red-500 font-bold text-xs">R</button>
                    <button data-action="uno-col-Y" class="w-8 h-8 rounded-lg bg-yellow-400 hover:bg-yellow-300 text-slate-950 font-bold text-xs">Y</button>
                    <button data-action="uno-col-G" class="w-8 h-8 rounded-lg bg-green-600 hover:bg-green-500 font-bold text-xs">G</button>
                    <button data-action="uno-col-B" class="w-8 h-8 rounded-lg bg-blue-600 hover:bg-blue-500 font-bold text-xs">B</button>
                  </div>
                </div>
              ` : ''}
            </div>
          `
        })}

        <div>
          <div class="text-xs text-slate-300 mb-2 font-semibold">Your Hand (${state.hands[0].length})</div>
          <div class="flex flex-wrap justify-center gap-1.5">
            ${state.hands[0].map((c, i) => {
              const ok = state.phase === 'play' && state.turn === 0 && canPlay(c);
              return renderUnoCard(c, { playable: ok, dim: state.phase === 'play' && state.turn === 0 && !ok, hint: getHintCardIdx() === i, action: ok ? 'uno-play' : '', idx: i });
            }).join('')}
          </div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
