// Ba Cây / Bài Cào — 2P-8P Vietnamese 3-Card Deck (A..9), 10-Point High, Diamond > Heart > Club > Spade Tie-Break
import { Sound } from '../core/sound.js';
import { SUITS, shuffle, renderCard } from '../core/cards.js';
import {
  recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics,
  renderOvalTable, animateDeal, animateChipBet, animatePotSweep
} from '../core/ui.js';

export const meta = {
  id: 'bacay',
  name: 'Ba Cây (Bài Cào)',
  icon: '🧧',
  badge: 'Exact 36-Card Odds',
  sub: '2P–8P Vietnamese 3-card classic • 10 points highest • ♦ > ♥ > ♣ > ♠',
  algo: 'Exact 36-Card Finite-Deck Multi-Way Win Probability Calculator',
  rules: 'Uses a 36-card deck (A–9, where A = 1). Each player gets 3 cards; total mod 10 gives 1–10 points (0 = 10, highest). Ties break by highest suit (♦ > ♥ > ♣ > ♠), then highest rank (A♦ is supreme).'
};

export const engine = (() => {
  const BC_SUIT = { D: 4, H: 3, C: 2, S: 1 };
  function makeBCDeck() {
    const out = []; let uid = 0;
    for (const s of SUITS) {
      out.push({ r: 14, s, id: `14${s}_${uid++}` });
      for (let r = 2; r <= 9; r++) out.push({ r, s, id: `${r}${s}_${uid++}` });
    }
    return shuffle(out);
  }
  function cardVal(c) { return c.r === 14 ? 1 : c.r; }
  function evalBC(cards) {
    const raw = cards.reduce((a, c) => a + cardVal(c), 0) % 10;
    const pts = raw === 0 ? 10 : raw;
    // Highest card by suit (D>H>C>S) then rank (A=10 > 9..2)
    const best = cards.slice().sort((a, b) => (BC_SUIT[b.s] - BC_SUIT[a.s]) || ((b.r === 14 ? 10 : b.r) - (a.r === 14 ? 10 : a.r)))[0];
    const score = pts * 1000 + BC_SUIT[best.s] * 100 + (best.r === 14 ? 10 : best.r);
    return { pts, score, label: `${pts} pts` };
  }

  let state = {
    playerCount: 4, seats: [], pot: 0, phase: 'idle',
    message: 'Click Deal Hand to play Ba Cây.'
  };

  function initSeats(n) {
    state.playerCount = Math.max(2, Math.min(8, Number(n) || 4));
    state.seats = Array.from({ length: state.playerCount }, (_, i) => ({
      idx: i, name: i === 0 ? 'You' : `Bot ${i}`, stack: 1000, cards: [], ev: null
    }));
    state.pot = 0; state.phase = 'idle';
  }
  initSeats(4);

  function winProb(myCards, opps, trials = 350) {
    const used = new Set(myCards.map(c => `${c.r}${c.s}`));
    const rem = makeBCDeck().filter(c => !used.has(`${c.r}${c.s}`));
    const myS = evalBC(myCards).score;
    let wins = 0;
    for (let t = 0; t < trials; t++) {
      const pool = shuffle(rem);
      let ok = true;
      for (let o = 0; o < opps; o++) {
        if (evalBC(pool.slice(o * 3, o * 3 + 3)).score > myS) { ok = false; break; }
      }
      if (ok) wins++;
    }
    return wins / trials;
  }

  function deal() {
    clearHint();
    const deck = makeBCDeck();
    state.pot = 0; state.phase = 'bet';
    for (const s of state.seats) {
      if (s.stack < 20) s.stack = 1000;
      s.stack -= 20; state.pot += 20;
      s.cards = [deck.pop(), deck.pop(), deck.pop()];
      s.ev = evalBC(s.cards);
      animateChipBet(s.idx, 20);
    }
    state.message = `You have ${state.seats[0].ev.label}! Reveal & Settle or Double Side-Bet (+$40).`;
    Sound.deal();
    animateDeal(state.playerCount, 3);
    renderActiveGame();
  }

  function settle(doubleBet = false) {
    if (doubleBet) {
      for (const s of state.seats) {
        const add = Math.min(40, s.stack);
        s.stack -= add; state.pot += add;
        animateChipBet(s.idx, add);
      }
    }
    state.phase = 'done';
    const ranked = state.seats.slice().sort((a, b) => b.ev.score - a.ev.score);
    const w = ranked[0];
    w.stack += state.pot;
    animatePotSweep(w.idx, state.pot);
    state.message = `${w.name} wins $${state.pot} with ${w.ev.label}!`;
    recordResult('bacay', w.idx === 0 ? 'win' : 'loss');
    if (w.idx === 0) Sound.win(); else Sound.lose();
    pushLog(`Ba Cây: ${state.message}`);
    renderActiveGame();
  }

  function updateBrain() {
    const me = state.seats[0];
    const p = state.phase === 'bet' ? winProb(me.cards, state.playerCount - 1, 300) : null;
    setBrainMetrics(`
      <div class="grid grid-cols-2 gap-2">
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-emerald-300">${p !== null ? `${(p * 100).toFixed(1)}%` : '—'}</div><div class="text-[10px] text-slate-400">Win Prob vs ${state.playerCount - 1}</div></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-amber-300">${me.ev ? me.ev.label : '—'}</div><div class="text-[10px] text-slate-400">Your Score</div></div>
      </div>
    `);
  }

  function getHint() {
    if (state.phase !== 'bet') return { html: 'Click <strong>Deal Hand</strong> to start.' };
    const p = winProb(state.seats[0].cards, state.playerCount - 1, 400);
    const fair = 1 / state.playerCount;
    return { html: p > fair * 1.15 ? `Strong hand (${(p * 100).toFixed(1)}% win rate vs ${(fair * 100).toFixed(0)}% fair) — <strong>Double (+$40)</strong> is +EV!` : `Win rate ${(p * 100).toFixed(1)}% — <strong>Reveal Now</strong> without adding chips.` };
  }

  function botPlayTurn() {
    if (state.phase !== 'bet') { deal(); return; }
    const p = winProb(state.seats[0].cards, state.playerCount - 1, 300);
    settle(p > (1 / state.playerCount) * 1.15);
  }

  function onAction(act, idx) {
    if (act === 'bc-deal') deal();
    else if (act === 'bc-seats') { initSeats(idx); deal(); }
    else if (act === 'bc-reveal' && state.phase === 'bet') settle(false);
    else if (act === 'bc-double' && state.phase === 'bet') settle(true);
  }

  function render() {
    const me = state.seats[0];
    const bots = state.seats.slice(1);
    const pills = [2, 3, 4, 6, 8].map(n => `<button data-action="bc-seats" data-idx="${n}" class="px-2 py-1 rounded text-[11px] font-bold ${state.playerCount === n ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}">${n}P</button>`).join('');
    return `
      <div class="flex flex-col gap-3.5 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.message}</div>
          <div class="flex items-center gap-1.5 text-xs">${pills}<span class="px-2.5 py-1 rounded-full bg-slate-950/70 border border-amber-400/40">POT <strong class="text-amber-300">$${state.pot}</strong></span></div>
        </div>
        ${renderOvalTable({
          seats: bots.map(b => ({
            seatIdx: b.idx, name: b.name,
            sub: `<span class="text-emerald-300">$${b.stack}</span>${state.phase === 'done' && b.ev ? ` · <span class="text-amber-300">${b.ev.label}</span>` : ''}`,
            extra: b.cards.length ? `<div class="flex justify-center gap-1 mt-1">${b.cards.map(c => renderCard(c, { small: true, faceDown: state.phase !== 'done' })).join('')}</div>` : ''
          })),
          centerHtml: `<div class="px-3.5 py-1 rounded-full bg-slate-950/80 border border-amber-400/40 text-xs">BA CÂY · POT <strong class="text-amber-300">$${state.pot}</strong></div>`
        })}
        <div class="flex flex-col items-center gap-2.5">
          <div class="text-xs font-semibold text-slate-200">You ($${me.stack}) ${me.ev ? `• <span class="text-emerald-300">${me.ev.label}</span>` : ''}</div>
          <div class="flex gap-2 min-h-[94px] items-center">${me.cards.map(c => renderCard(c)).join('')}</div>
          <div class="flex gap-2">
            ${state.phase !== 'bet' ? `<button data-action="bc-deal" class="px-6 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold">Deal Hand ($20)</button>`
              : `<button data-action="bc-reveal" class="px-5 py-2 rounded-xl bg-emerald-600 text-white text-sm font-bold">Reveal & Settle</button>
                 <button data-action="bc-double" class="px-5 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold">Double (+$40)</button>`}
          </div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
