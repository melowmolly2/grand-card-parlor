// 7-Card Stud — 2P-5P Oval Table, Visible Upcards + Street-by-Street MC Equity Solver
import { Sound } from '../core/sound.js';
import { makeDeck, renderCard, evalPoker5 } from '../core/cards.js';
import {
  recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics,
  renderOvalTable, animateDeal, animateCardFlight, animateCardFold, animateChipBet, animatePotSweep
} from '../core/ui.js';

export const meta = {
  id: 'sevenstud',
  name: '7-Card Stud',
  icon: '🎩',
  badge: 'Upcard-Aware MC',
  sub: '2 down, 4 up, 1 down • Classic fixed-limit stud with visible dead cards',
  algo: 'Dead-Upcard-Aware Monte Carlo 7-Card Equity (320 trials) + $EV Solver',
  rules: 'No community board! Every player gets 2 hole cards + 1 face-up door card (3rd St), then face-up 4th, 5th, and 6th streets, and a face-down 7th river card. Best 5-of-7 poker hand wins the pot.'
};

export const engine = (() => {
  function evalBest7(cards) {
    if (cards.length < 5) return { score: 0, cat: 0, name: `${cards.length} Cards` };
    if (cards.length === 5) return evalPoker5(cards);
    let best = { score: -1, cat: 0, name: '' };
    const n = cards.length;
    for (let a = 0; a < n - 4; a++)
      for (let b = a + 1; b < n - 3; b++)
        for (let c = b + 1; c < n - 2; c++)
          for (let d = c + 1; d < n - 1; d++)
            for (let e = d + 1; e < n; e++) {
              const r = evalPoker5([cards[a], cards[b], cards[c], cards[d], cards[e]]);
              if (r.score > best.score) best = r;
            }
    return best;
  }

  let state = {
    playerCount: 4, seats: [], deck: [], pot: 0, street: 0, // 0=idle, 3,4,5,6,7, 8=showdown
    message: 'Click Deal Hand to start 7-Card Stud.'
  };

  function initSeats(n) {
    state.playerCount = Math.max(2, Math.min(5, Number(n) || 4));
    state.seats = Array.from({ length: state.playerCount }, (_, i) => ({
      idx: i, name: i === 0 ? 'You' : `Bot ${i}`, stack: 1000, cards: [], folded: false, lastAction: ''
    }));
    state.pot = 0; state.street = 0;
  }
  initSeats(4);

  function studEquity(seatIdx, trials = 260) {
    const me = state.seats[seatIdx];
    const opps = state.seats.filter(s => s.idx !== seatIdx && !s.folded);
    if (!opps.length) return 1;
    // Exclude my cards + all visible upcards of every seat
    const seen = new Set(me.cards.map(c => `${c.r}${c.s}`));
    for (const o of state.seats) {
      o.cards.forEach((c, idx) => { if (idx >= 2 && idx <= 5) seen.add(`${c.r}${c.s}`); });
    }
    const rem = makeDeck(1).filter(c => !seen.has(`${c.r}${c.s}`));
    const myNeed = 7 - me.cards.length;
    let wins = 0, ties = 0;
    for (let t = 0; t < trials; t++) {
      const pool = rem.slice();
      let ptr = 0;
      const take = () => {
        const j = ptr + Math.floor(Math.random() * (pool.length - ptr));
        [pool[ptr], pool[j]] = [pool[j], pool[ptr]];
        return pool[ptr++];
      };
      const my7 = me.cards.slice();
      for (let k = 0; k < myNeed; k++) my7.push(take());
      const myS = evalBest7(my7).score;
      let bestOpp = -1;
      for (const o of opps) {
        const knownUp = o.cards.filter((_, idx) => idx >= 2 && idx <= 5);
        const o7 = knownUp.slice();
        while (o7.length < 7) o7.push(take());
        const sc = evalBest7(o7).score;
        if (sc > bestOpp) bestOpp = sc;
      }
      if (myS > bestOpp) wins++;
      else if (myS === bestOpp) ties++;
    }
    return (wins + 0.5 * ties) / trials;
  }

  function dealHand() {
    clearHint();
    state.deck = makeDeck(1);
    state.pot = 0; state.street = 3;
    for (const s of state.seats) {
      if (s.stack < 20) s.stack = 1000;
      s.stack -= 10; state.pot += 10;
      s.cards = [state.deck.pop(), state.deck.pop(), state.deck.pop()];
      s.folded = false; s.lastAction = 'Ante $10';
      animateChipBet(s.idx, 10);
    }
    state.message = '3rd Street dealt (2 down, 1 up). Bet, Check, or Fold.';
    Sound.deal();
    pushLog(`7-Card Stud (${state.playerCount}P) dealt. Ante $10.`);
    renderActiveGame();
    animateDeal(state.playerCount, 3);
  }

  function advanceStreet(userAct) {
    const me = state.seats[0];
    const betSz = state.street >= 5 ? 40 : 20;
    if (userAct === 'fold') {
      me.folded = true; me.lastAction = 'Folded'; animateCardFold(0); Sound.click();
    } else if (userAct === 'bet') {
      const p = Math.min(betSz, me.stack); me.stack -= p; state.pot += p; me.lastAction = `Bet $${p}`;
      animateChipBet(0, p); Sound.chip();
    } else {
      me.lastAction = 'Checked'; Sound.click();
    }

    for (let i = 1; i < state.seats.length; i++) {
      const b = state.seats[i];
      if (b.folded) continue;
      const eq = studEquity(i, 120);
      const odds = betSz / (state.pot + betSz);
      if (userAct === 'bet') {
        if (eq >= odds * 0.85) {
          const p = Math.min(betSz, b.stack); b.stack -= p; state.pot += p; b.lastAction = `Called $${p}`;
          animateChipBet(i, p);
        } else {
          b.folded = true; b.lastAction = 'Folded'; animateCardFold(i);
        }
      } else {
        b.lastAction = 'Checked';
      }
    }

    const alive = state.seats.filter(s => !s.folded);
    if (alive.length <= 1 || state.street >= 7) {
      state.street = 8;
      const ranked = alive.map(s => ({ seat: s, ev: evalBest7(s.cards) })).sort((a, b) => b.ev.score - a.ev.score);
      const w = ranked[0];
      w.seat.stack += state.pot;
      animatePotSweep(w.seat.idx, state.pot);
      state.message = `${w.seat.name} wins $${state.pot} with ${w.ev.name}!`;
      recordResult('sevenstud', w.seat.idx === 0 ? 'win' : 'loss');
      if (w.seat.idx === 0) Sound.win(); else Sound.lose();
      pushLog(`Stud Showdown: ${state.message}`);
      renderActiveGame();
      return;
    }

    state.street++;
    for (const s of alive) {
      s.cards.push(state.deck.pop());
      animateCardFlight(s.idx, '', false, true);
    }
    Sound.deal();
    state.message = `${state.street}th Street dealt${state.street === 7 ? ' (face down river)' : ' (face up)'}. Bet $${state.street >= 5 ? 40 : 20}, Check, or Fold.`;
    renderActiveGame();
  }

  function updateBrain() {
    const me = state.seats[0];
    const eq = (state.street >= 3 && state.street <= 7 && !me.folded) ? `${(studEquity(0, 220) * 100).toFixed(1)}%` : '—';
    setBrainMetrics(`
      <div class="grid grid-cols-2 gap-2">
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-emerald-300">${eq}</div><div class="text-[10px] text-slate-400">Upcard-Aware Equity</div></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-amber-300">${state.street >= 3 && state.street <= 7 ? `${state.street}th St` : 'Idle'}</div><div class="text-[10px] text-slate-400">Current Street</div></div>
      </div>
    `);
  }

  function getHint() {
    if (state.street === 0 || state.street === 8) return { html: 'Click <strong>Deal Hand</strong> to start.' };
    const eq = studEquity(0, 260);
    const fair = 1 / Math.max(2, state.seats.filter(s => !s.folded).length);
    return { html: eq >= fair * 1.15 ? `Strong Stud equity (${(eq * 100).toFixed(1)}%) — <strong>Bet</strong> for value.` : `Marginal equity (${(eq * 100).toFixed(1)}%) — <strong>Check</strong> to see next card.` };
  }

  function botPlayTurn() {
    if (state.street === 0 || state.street === 8) { dealHand(); return; }
    const eq = studEquity(0, 220);
    const fair = 1 / Math.max(2, state.seats.filter(s => !s.folded).length);
    advanceStreet(eq >= fair * 1.15 ? 'bet' : 'check');
  }

  function onAction(act, idx) {
    if (act === 'st-deal') dealHand();
    else if (act === 'st-seats') { initSeats(idx); dealHand(); }
    else if (state.street >= 3 && state.street <= 7) {
      if (act === 'st-bet') advanceStreet('bet');
      else if (act === 'st-check') advanceStreet('check');
      else if (act === 'st-fold') advanceStreet('fold');
    }
  }

  function render() {
    const me = state.seats[0];
    const bots = state.seats.slice(1);
    const betSz = state.street >= 5 ? 40 : 20;
    const pills = [2, 3, 4, 5].map(n => `<button data-action="st-seats" data-idx="${n}" class="px-2 py-1 rounded text-[11px] font-bold ${state.playerCount === n ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}">${n}P</button>`).join('');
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
            extra: b.cards.length ? `<div class="flex justify-center -space-x-5 mt-1">${b.cards.map((c, ci) => renderCard(c, { small: true, faceDown: state.street !== 8 && (ci < 2 || ci === 6) })).join('')}</div>` : '',
            dim: b.folded
          })),
          centerHtml: `<div class="px-3.5 py-1 rounded-full bg-slate-950/80 border border-amber-400/40 text-xs">7-CARD STUD · POT <strong class="text-amber-300">$${state.pot}</strong></div>`
        })}
        <div class="flex flex-col items-center gap-2.5">
          <div class="text-xs text-slate-200 font-semibold">You ($${me.stack}) ${me.cards.length >= 5 ? `• <span class="text-emerald-300">${evalBest7(me.cards).name}</span>` : ''}</div>
          <div class="flex flex-wrap justify-center gap-1.5 min-h-[94px] items-center">${me.cards.map(c => renderCard(c, { dim: me.folded })).join('')}</div>
          <div class="flex flex-wrap justify-center gap-2">
            ${state.street === 0 || state.street === 8 ? `<button data-action="st-deal" class="px-6 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold">${state.street === 0 ? 'Deal Hand' : 'Next Hand'}</button>`
              : `<button data-action="st-fold" class="px-4 py-2 rounded-xl bg-rose-900/80 text-rose-100 text-xs font-bold">Fold</button>
                 <button data-action="st-check" class="px-4 py-2 rounded-xl bg-slate-700 text-white text-xs font-bold">Check</button>
                 <button data-action="st-bet" class="px-5 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold">Bet $${betSz}</button>`}
          </div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
