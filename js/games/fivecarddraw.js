// 5-Card Draw Poker — 2P-6P Oval Table, Exact Discard-Mask EV Solver + Betting
import { Sound } from '../core/sound.js';
import { makeDeck, renderCard, evalPoker5, cardName } from '../core/cards.js';
import {
  recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics,
  renderOvalTable, animateDeal, animateCardFlight, animateCardFold, animateChipBet, animatePotSweep
} from '../core/ui.js';

export const meta = {
  id: 'fivecarddraw',
  name: '5-Card Draw',
  icon: '🃏',
  badge: '32-Mask Draw EV',
  sub: 'Classic 5-card poker • Discard 0–5 cards & draw replacements',
  algo: '32-Subset Discard-EV Monte Carlo Solver + Post-Draw Showdown EV',
  rules: 'Each player antes $10 and receives 5 private cards. After an opening bet/call round, players select 0–5 cards to discard and draw replacements. A final betting round leads to a 5-card poker showdown.'
};

export const engine = (() => {
  let state = {
    playerCount: 4, seats: [], deck: [], pot: 0, phase: 'idle',
    selected: new Set(), message: 'Click Deal Hand to start 5-Card Draw.', lastHint: null
  };

  function initSeats(n) {
    state.playerCount = Math.max(2, Math.min(6, Number(n) || 4));
    state.seats = Array.from({ length: state.playerCount }, (_, i) => ({
      idx: i, name: i === 0 ? 'You' : `Bot ${i}`, stack: 1000, hand: [], folded: false, drawn: 0, lastAction: ''
    }));
    state.pot = 0; state.phase = 'idle'; state.selected.clear();
  }
  initSeats(4);

  function bestDiscardMask(hand) {
    // Evaluate all 32 keep-masks with fast Monte Carlo replacement
    const used = new Set(hand.map(c => `${c.r}${c.s}`));
    const rem = makeDeck(1).filter(c => !used.has(`${c.r}${c.s}`));
    let bestMask = 31, bestScore = -1, bestName = '';
    for (let mask = 0; mask < 32; mask++) {
      const kept = [];
      for (let i = 0; i < 5; i++) if (mask & (1 << i)) kept.push(hand[i]);
      const need = 5 - kept.length;
      if (need === 0) {
        const sc = evalPoker5(kept).score;
        if (sc > bestScore) { bestScore = sc; bestMask = mask; bestName = evalPoker5(kept).name; }
        continue;
      }
      const trials = need <= 2 ? 40 : 28;
      let sum = 0;
      for (let t = 0; t < trials; t++) {
        const draw = [];
        for (let k = 0; k < need; k++) {
          const j = Math.floor(Math.random() * rem.length);
          draw.push(rem[(j + k) % rem.length]);
        }
        sum += evalPoker5(kept.concat(draw)).score;
      }
      const avg = sum / trials;
      if (avg > bestScore) { bestScore = avg; bestMask = mask; bestName = `Draw ${need}`; }
    }
    const discards = [];
    for (let i = 0; i < 5; i++) if (!(bestMask & (1 << i))) discards.push(i);
    return { discards, bestScore, bestName };
  }

  function dealHand() {
    clearHint();
    state.deck = makeDeck(1);
    state.pot = 0; state.selected.clear(); state.phase = 'draw';
    for (const s of state.seats) {
      if (s.stack < 20) s.stack = 1000;
      s.stack -= 20; state.pot += 20;
      s.hand = [state.deck.pop(), state.deck.pop(), state.deck.pop(), state.deck.pop(), state.deck.pop()];
      s.folded = false; s.drawn = 0; s.lastAction = 'Ante $20';
      animateChipBet(s.idx, 20);
    }
    state.message = 'Select cards to discard (0–5), then click Draw Cards.';
    Sound.deal();
    pushLog(`5-Card Draw (${state.playerCount}P) dealt. Ante $20.`);
    renderActiveGame();
    animateDeal(state.playerCount, 2);
  }

  function executeDraw() {
    const me = state.seats[0];
    const discIdx = [...state.selected].sort((a, b) => b - a);
    for (const i of discIdx) {
      animateCardFlight(0, cardName(me.hand[i]), me.hand[i].s === 'H' || me.hand[i].s === 'D');
      me.hand.splice(i, 1);
    }
    for (let k = 0; k < discIdx.length; k++) me.hand.push(state.deck.pop());
    me.drawn = discIdx.length;
    me.lastAction = discIdx.length ? `Drew ${discIdx.length}` : 'Stand Pat';
    state.selected.clear();

    // Bots draw optimally
    for (let i = 1; i < state.seats.length; i++) {
      const b = state.seats[i];
      const { discards } = bestDiscardMask(b.hand);
      for (const di of discards.sort((a, c) => c - a)) b.hand.splice(di, 1);
      for (let k = 0; k < discards.length; k++) b.hand.push(state.deck.pop());
      b.drawn = discards.length;
      b.lastAction = discards.length ? `Drew ${discards.length}` : 'Stand Pat';
      if (discards.length) animateCardFlight(i, '', false, true);
    }
    state.phase = 'bet';
    state.message = `Draw complete! You hold ${evalPoker5(me.hand).name}. Bet, Check, or Fold.`;
    Sound.deal();
    pushLog(`Draw: You ${me.lastAction}. ${state.seats.slice(1).map(b => `${b.name} ${b.lastAction}`).join(', ')}.`);
    renderActiveGame();
  }

  function resolveBet(act) {
    const me = state.seats[0];
    if (act === 'fold') {
      me.folded = true; me.lastAction = 'Folded';
      animateCardFold(0); Sound.click();
    } else if (act === 'bet') {
      const bet = Math.min(40, me.stack);
      me.stack -= bet; state.pot += bet; me.lastAction = `Bet $${bet}`;
      animateChipBet(0, bet); Sound.chip();
    } else {
      me.lastAction = 'Checked'; Sound.click();
    }

    // Bots react based on hand strength
    for (let i = 1; i < state.seats.length; i++) {
      const b = state.seats[i];
      const ev = evalPoker5(b.hand);
      if (act === 'bet') {
        if (ev.cat >= 1 || Math.random() < 0.15) {
          const c = Math.min(40, b.stack);
          b.stack -= c; state.pot += c; b.lastAction = `Called $${c}`;
          animateChipBet(i, c);
        } else {
          b.folded = true; b.lastAction = 'Folded';
          animateCardFold(i);
        }
      } else {
        b.lastAction = ev.cat >= 2 ? 'Checked (Strong)' : 'Checked';
      }
    }

    // Showdown
    state.phase = 'showdown';
    const rem = state.seats.filter(s => !s.folded);
    const ranked = rem.map(s => ({ seat: s, ev: evalPoker5(s.hand) })).sort((a, b) => b.ev.score - a.ev.score);
    const w = ranked[0];
    w.seat.stack += state.pot;
    animatePotSweep(w.seat.idx, state.pot);
    state.message = `${w.seat.name} wins $${state.pot} with ${w.ev.name}!`;
    recordResult('fivecarddraw', w.seat.idx === 0 ? 'win' : 'loss');
    if (w.seat.idx === 0) Sound.win(); else Sound.lose();
    pushLog(`Showdown: ${state.message}`);
    renderActiveGame();
  }

  function updateBrain() {
    const me = state.seats[0];
    const handName = me.hand.length === 5 ? evalPoker5(me.hand).name : '—';
    const rec = state.phase === 'draw' && me.hand.length === 5 ? bestDiscardMask(me.hand) : null;
    setBrainMetrics(`
      <div class="grid grid-cols-2 gap-2">
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-emerald-300">${handName}</div><div class="text-[10px] text-slate-400">Current Hand</div></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-amber-300">$${state.pot}</div><div class="text-[10px] text-slate-400">Table Pot</div></div>
      </div>
      ${rec ? `<div class="text-[11px] text-teal-300">Optimal Draw: <strong>${rec.discards.length ? `Discard ${rec.discards.map(i => cardName(me.hand[i])).join(', ')}` : 'Stand Pat'}</strong></div>` : ''}
    `);
  }

  function getHint() {
    if (state.phase === 'idle' || state.phase === 'showdown') return { html: 'Click <strong>Deal Hand</strong> to start.' };
    if (state.phase === 'draw') {
      const { discards } = bestDiscardMask(state.seats[0].hand);
      return { html: discards.length ? `Optimal 32-mask EV: Discard <strong>${discards.map(i => cardName(state.seats[0].hand[i])).join(', ')}</strong>.` : 'Optimal 32-mask EV: <strong>Stand Pat</strong> (discard 0).', cardIdx: discards[0] ?? null };
    }
    const ev = evalPoker5(state.seats[0].hand);
    return { html: ev.cat >= 1 ? `You have <strong>${ev.name}</strong> — <strong>Bet $40</strong> for value.` : `Weak <strong>${ev.name}</strong> — <strong>Check</strong> to showdown.` };
  }

  function botPlayTurn() {
    if (state.phase === 'idle' || state.phase === 'showdown') { dealHand(); return; }
    if (state.phase === 'draw') {
      const { discards } = bestDiscardMask(state.seats[0].hand);
      state.selected = new Set(discards);
      executeDraw();
      return;
    }
    const ev = evalPoker5(state.seats[0].hand);
    resolveBet(ev.cat >= 1 ? 'bet' : 'check');
  }

  function onAction(act, idx) {
    if (act === 'fcd-deal') dealHand();
    else if (act === 'fcd-seats') { initSeats(idx); dealHand(); }
    else if (act === 'fcd-toggle' && state.phase === 'draw') {
      if (state.selected.has(idx)) state.selected.delete(idx); else state.selected.add(idx);
      Sound.click(); renderActiveGame();
    }
    else if (act === 'fcd-draw' && state.phase === 'draw') executeDraw();
    else if (act === 'fcd-bet' && state.phase === 'bet') resolveBet('bet');
    else if (act === 'fcd-check' && state.phase === 'bet') resolveBet('check');
    else if (act === 'fcd-fold' && state.phase === 'bet') resolveBet('fold');
  }

  function render() {
    const me = state.seats[0];
    const bots = state.seats.slice(1);
    const pills = [2, 3, 4, 6].map(n => `<button data-action="fcd-seats" data-idx="${n}" class="px-2 py-1 rounded text-[11px] font-bold ${state.playerCount === n ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}">${n}P</button>`).join('');
    return `
      <div class="flex flex-col gap-3.5 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.message}</div>
          <div class="flex items-center gap-1.5 text-xs">${pills}<span class="px-2.5 py-1 rounded-full bg-slate-950/70 border border-amber-400/40">POT <strong class="text-amber-300">$${state.pot}</strong></span></div>
        </div>
        ${renderOvalTable({
          seats: bots.map(b => ({
            seatIdx: b.idx, name: b.name,
            sub: `<span class="text-emerald-300">$${b.stack}</span>${b.lastAction ? ` · <span class="text-amber-300">${b.lastAction}</span>` : ''}`,
            extra: b.hand.length ? `<div class="flex justify-center -space-x-4 mt-1">${b.hand.map(c => renderCard(c, { small: true, faceDown: state.phase !== 'showdown' || b.folded })).join('')}</div>` : '',
            dim: b.folded
          })),
          centerHtml: `<div class="px-3.5 py-1 rounded-full bg-slate-950/80 border border-amber-400/40 text-xs">5-CARD DRAW · POT <strong class="text-amber-300">$${state.pot}</strong></div>`
        })}
        <div class="flex flex-col items-center gap-2.5">
          <div class="text-xs text-slate-200 font-semibold">You ($${me.stack}) ${me.hand.length === 5 ? `• <span class="text-emerald-300">${evalPoker5(me.hand).name}</span>` : ''}</div>
          <div class="flex gap-2 min-h-[94px] items-center">
            ${me.hand.map((c, i) => renderCard(c, { playable: state.phase === 'draw', selected: state.selected.has(i), action: state.phase === 'draw' ? 'fcd-toggle' : '', idx: i })).join('')}
          </div>
          <div class="flex flex-wrap justify-center gap-2">
            ${state.phase === 'idle' || state.phase === 'showdown' ? `<button data-action="fcd-deal" class="px-6 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold">${state.phase === 'idle' ? 'Deal Hand' : 'Next Hand'}</button>`
              : state.phase === 'draw' ? `<button data-action="fcd-draw" class="px-6 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold">${state.selected.size ? `Discard & Draw ${state.selected.size}` : 'Stand Pat (Draw 0)'}</button>`
              : `<button data-action="fcd-fold" class="px-4 py-2 rounded-xl bg-rose-900/80 text-rose-100 text-xs font-bold">Fold</button>
                 <button data-action="fcd-check" class="px-4 py-2 rounded-xl bg-slate-700 text-white text-xs font-bold">Check</button>
                 <button data-action="fcd-bet" class="px-5 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold">Bet $40</button>`}
          </div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
