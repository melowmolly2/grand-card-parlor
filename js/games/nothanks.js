// No Thanks! — 3P-5P Push-Your-Luck Card Auction (Cards 3-35, Pay 1 Chip to Pass, Runs Score Lowest)
import { Sound } from '../core/sound.js';
import { shuffle } from '../core/cards.js';
import {
  recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics,
  renderOvalTable, animateCardFlight
} from '../core/ui.js';

export const meta = {
  id: 'nothanks',
  name: 'No Thanks!',
  icon: '🙅',
  badge: 'Run-EV Auction AI',
  sub: '3P–5P • Cards 3–35 • Pay 1 chip to pass or take card + pot • Runs only score lowest!',
  algo: 'Marginal Run-Gap & Chip-Value EV Solver',
  rules: '24 cards from 3–35 are played in sequence (9 removed randomly). On your turn, either Take the face-up card (plus all chips on it) or pay 1 chip to say "No Thanks!" and pass. Consecutive runs of cards in your tableau only score the LOWEST card in each run! Each chip subtracts 1 from your score. Lowest score wins!'
};

export const engine = (() => {
  function calcScore(seat) {
    const sorted = [...seat.cards].sort((a, b) => a - b);
    let total = 0;
    for (let i = 0; i < sorted.length; i++) {
      if (i === 0 || sorted[i] !== sorted[i - 1] + 1) total += sorted[i];
    }
    return total - seat.chips;
  }

  function marginalCost(seat, card, pot) {
    const before = calcScore(seat);
    const after = calcScore({ cards: [...seat.cards, card], chips: seat.chips + pot });
    return after - before; // negative is GREAT!
  }

  let state = {
    playerCount: 4, seats: [], deck: [], current: null, pot: 0, turn: 0, phase: 'idle',
    status: 'Click New Game to play No Thanks!', timer: null
  };

  function newGame(n = state.playerCount) {
    clearTimeout(state.timer); clearHint();
    state.playerCount = Math.max(3, Math.min(5, Number(n) || 4));
    const full = shuffle(Array.from({ length: 33 }, (_, i) => i + 3));
    state.deck = full.slice(9); // 24 cards
    state.seats = Array.from({ length: state.playerCount }, (_, i) => ({
      idx: i, name: i === 0 ? 'You' : `Bot ${i}`, chips: 11, cards: []
    }));
    state.current = state.deck.pop();
    state.pot = 0;
    state.turn = 0;
    state.phase = 'play';
    state.status = `Card ${state.current} is up — Take it (+${state.pot} chips) or pay 1 chip to say No Thanks!`;
    Sound.card();
    pushLog(`No Thanks! (${state.playerCount}P) started — 24 cards in deck.`);
    renderActiveGame();
  }

  function botDecision(seatIdx) {
    const s = state.seats[seatIdx];
    if (s.chips <= 0) return 'take';
    const mc = marginalCost(s, state.current, state.pot);
    if (mc <= 0) return 'take';
    if (s.chips <= 2 && mc <= 6) return 'take';
    // Hold out longer if we have lots of chips and card is big
    if (mc <= 3 && s.cards.some(c => Math.abs(c - state.current) === 1)) return 'take';
    return 'pass';
  }

  function act(seatIdx, choice) {
    if (state.phase !== 'play' || state.turn !== seatIdx) return;
    const s = state.seats[seatIdx];
    if (choice === 'pass' && s.chips > 0) {
      s.chips--;
      state.pot++;
      animateCardFlight(seatIdx, '🪙', false);
      Sound.chip();
      pushLog(`🙅 ${s.name} said "No Thanks!" (Pot: ${state.pot} chips).`);
      state.turn = (state.turn + 1) % state.playerCount;
    } else {
      s.cards.push(state.current);
      s.cards.sort((a, b) => a - b);
      s.chips += state.pot;
      pushLog(`📥 ${s.name} took ${state.current} (+${state.pot} chips).`);
      state.pot = 0;
      Sound.card();
      if (!state.deck.length) {
        state.phase = 'done';
        state.current = null;
        const ranked = [...state.seats].sort((a, b) => calcScore(a) - calcScore(b));
        const w = ranked[0];
        state.status = w.idx === 0 ? `🏆 You won No Thanks! with score ${calcScore(w)}!` : `${w.name} won with ${calcScore(w)} (You: ${calcScore(state.seats[0])}).`;
        recordResult('nothanks', w.idx === 0 ? 'win' : 'loss');
        if (w.idx === 0) Sound.win(); else Sound.lose();
        renderActiveGame();
        return;
      }
      state.current = state.deck.pop();
    }
    state.status = state.turn === 0
      ? `Your turn! Card ${state.current} (${state.pot} chips on it).`
      : `${state.seats[state.turn].name} thinking...`;
    renderActiveGame();
    if (state.turn !== 0 && state.phase === 'play') state.timer = setTimeout(runBot, 560);
  }

  function runBot() {
    if (state.phase !== 'play' || state.turn === 0) return;
    act(state.turn, botDecision(state.turn));
  }

  function updateBrain() {
    const me = state.seats[0];
    if (!me || state.current === null) { setBrainMetrics(''); return; }
    const mc = marginalCost(me, state.current, state.pot);
    setBrainMetrics(`
      <div class="grid grid-cols-2 gap-2">
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold ${mc <= 0 ? 'text-emerald-300' : 'text-amber-300'}">${mc > 0 ? `+${mc}` : mc}</div><div class="text-[10px] text-slate-400">Net Score If Taken</div></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-sky-300">${state.deck.length}</div><div class="text-[10px] text-slate-400">Cards Left</div></div>
      </div>
    `);
  }

  function getHint() {
    if (state.phase !== 'play') return { html: 'Click <strong>New Game</strong>.' };
    if (state.turn !== 0) return { html: 'Wait for bots.' };
    const mc = marginalCost(state.seats[0], state.current, state.pot);
    const dec = botDecision(0);
    return { html: dec === 'take' ? `<strong>Take Card</strong> (net impact: ${mc > 0 ? `+${mc}` : mc}).` : `Say <strong>No Thanks!</strong> (taking now adds +${mc} to your score).` };
  }

  function botPlayTurn() {
    if (state.phase === 'idle' || state.phase === 'done') { newGame(); return; }
    if (state.turn !== 0) return;
    act(0, botDecision(0));
  }

  function onAction(a, idx) {
    if (a === 'nt-new') newGame();
    else if (a === 'nt-seats') newGame(idx);
    else if (a === 'nt-take') act(0, 'take');
    else if (a === 'nt-pass') act(0, 'pass');
  }

  function render() {
    const me = state.seats[0] || { chips: 0, cards: [] };
    const bots = state.seats.slice(1);
    const pills = [3, 4, 5].map(n => `<button data-action="nt-seats" data-idx="${n}" class="px-2 py-1 rounded text-[11px] font-bold ${state.playerCount === n ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}">${n}P</button>`).join('');
    return `
      <div class="flex flex-col gap-3 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex items-center gap-1.5">${pills}<button data-action="nt-new" class="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold">New Game</button></div>
        </div>
        ${renderOvalTable({
          seats: bots.map(b => ({
            seatIdx: b.idx, name: b.name,
            sub: `🪙${b.chips} · Score ${calcScore(b)} · [${b.cards.join(',') || '—'}]`,
            active: state.phase === 'play' && state.turn === b.idx
          })),
          centerHtml: `
            <div class="flex flex-col items-center gap-2">
              <div class="px-3 py-0.5 rounded-full bg-slate-950/80 border border-amber-500/40 text-xs">Deck: <strong>${state.deck.length}</strong> · Pot: <strong class="text-amber-300">🪙 ${state.pot}</strong></div>
              ${state.current !== null ? `<div class="w-24 h-32 rounded-2xl bg-gradient-to-b from-amber-300 to-orange-600 border-4 border-white text-slate-950 flex flex-col items-center justify-center shadow-2xl"><div class="text-[10px] font-black uppercase">Card</div><div class="text-4xl font-black">${state.current}</div><div class="text-xs font-bold">🪙 +${state.pot}</div></div>` : '<div class="text-amber-300 font-bold">Round Complete!</div>'}
            </div>
          `
        })}
        <div class="flex flex-col items-center gap-2.5">
          <div class="text-xs text-slate-200">You: <strong class="text-amber-300">🪙 ${me.chips}</strong> · Score: <strong class="text-emerald-300">${calcScore(me)}</strong> · Cards: <span class="font-mono text-sky-300">${me.cards.join(', ') || 'None'}</span></div>
          <div class="flex gap-3">
            ${state.phase === 'idle' || state.phase === 'done'
              ? `<button data-action="nt-new" class="px-6 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold">Deal New Game</button>`
              : state.turn === 0
                ? `<button data-action="nt-take" class="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold">📥 Take ${state.current} (+${state.pot}🪙)</button>
                   <button data-action="nt-pass" ${me.chips <= 0 ? 'disabled' : ''} class="px-5 py-2.5 rounded-xl ${me.chips > 0 ? 'bg-rose-600 hover:bg-rose-500' : 'bg-slate-700 opacity-50'} text-white text-sm font-bold">🙅 No Thanks! (−1🪙)</button>`
                : '<span class="text-xs text-slate-400 italic">Bots deciding...</span>'}
          </div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
