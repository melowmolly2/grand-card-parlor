// 6 Nimmt! (Take 6!) — 2P-5P Simultaneous Card Placement into 4 Ascending Rows
import { Sound } from '../core/sound.js';
import { shuffle } from '../core/cards.js';
import {
  recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics,
  renderOvalTable, animateDeal, animateCardFlight
} from '../core/ui.js';

export const meta = {
  id: 'take6',
  name: '6 Nimmt! (Take 6!)',
  icon: '🐂',
  badge: 'Minimax-EV Row AI',
  sub: '2P–5P • Simultaneous play into 4 rows • Avoid taking the 6th card & bullheads!',
  algo: '64-Rollout Monte Carlo Simultaneous-Reveal Bullhead EV Solver',
  rules: 'Every player holds 10 numbered cards (1–104). Each turn, everyone simultaneously reveals 1 card. Cards are placed in ascending order onto the row whose last card is closest below it. If your card is the 6th card in a row, you take the other 5 cards as penalty bullheads (🐂)! If your card is lower than all 4 rows, you must pick a row to take and replace it with your card. Lowest bullhead total after 10 cards wins!'
};

export const engine = (() => {
  function bulls(n) {
    if (n === 55) return 7;
    if (n % 11 === 0) return 5;
    if (n % 10 === 0) return 3;
    if (n % 5 === 0) return 2;
    return 1;
  }

  function rowBulls(row) {
    return row.reduce((sum, c) => sum + bulls(c), 0);
  }

  function bestRowFor(card, rows) {
    let best = -1, bestVal = -1;
    for (let r = 0; r < rows.length; r++) {
      const top = rows[r][rows[r].length - 1];
      if (top < card && top > bestVal) { bestVal = top; best = r; }
    }
    return best;
  }

  function renderNumCard(n, opts = {}) {
    const b = bulls(n);
    const col = b >= 7 ? 'from-rose-600 to-red-900 border-rose-300 text-white'
      : b >= 5 ? 'from-orange-500 to-red-800 border-orange-300 text-white'
      : b >= 3 ? 'from-amber-400 to-orange-700 border-amber-200 text-slate-950'
      : b >= 2 ? 'from-sky-400 to-blue-700 border-sky-200 text-white'
      : 'from-slate-100 to-slate-300 border-slate-400 text-slate-900';
    const sz = opts.small ? 'w-11 h-16 text-xs' : 'w-14 h-20 sm:w-16 sm:h-24 text-sm';
    return `<button ${opts.action ? `data-action="${opts.action}" data-idx="${opts.idx}"` : ''} class="${sz} rounded-xl bg-gradient-to-b ${col} border-2 flex flex-col items-center justify-between py-1 shadow ${opts.playable ? 'hover:-translate-y-2 cursor-pointer transition' : ''}">
      <span class="text-[8px] font-black opacity-80">${'🐂'.repeat(Math.min(b, 3))}${b > 3 ? b : ''}</span>
      <span class="font-black leading-none">${n}</span>
      <span class="text-[8px] font-bold opacity-80">${b} pt</span>
    </button>`;
  }

  let state = {
    playerCount: 4, seats: [], rows: [], seen: [], phase: 'idle', pendingCard: null, lastReveal: [],
    status: 'Click New Game to play 6 Nimmt!', timer: null
  };

  function newGame(n = state.playerCount) {
    clearTimeout(state.timer); clearHint();
    state.playerCount = Math.max(2, Math.min(5, Number(n) || 4));
    const deck = shuffle(Array.from({ length: 104 }, (_, i) => i + 1));
    state.seats = Array.from({ length: state.playerCount }, (_, i) => ({
      idx: i, name: i === 0 ? 'You' : `Bot ${i}`,
      hand: deck.splice(0, 10).sort((a, b) => a - b),
      score: 0
    }));
    state.rows = Array.from({ length: 4 }, () => [deck.pop()]);
    state.seen = state.rows.map(r => r[0]);
    state.pendingCard = null;
    state.lastReveal = [];
    state.phase = 'play';
    state.status = 'Pick a card from your hand to play simultaneously against the bots!';
    Sound.deal();
    pushLog(`6 Nimmt! (${state.playerCount}P) dealt — lowest bullhead total wins!`);
    renderActiveGame();
    animateDeal(state.playerCount, 2);
  }

  function evalCardsMC(seatIdx, trials = 64) {
    const s = state.seats[seatIdx];
    const known = new Set([...state.seen, ...s.hand]);
    const unseen = [];
    for (let c = 1; c <= 104; c++) if (!known.has(c)) unseen.push(c);
    const opps = state.playerCount - 1;
    const evs = s.hand.map(() => 0);

    for (let t = 0; t < trials; t++) {
      // Sample `opps` distinct opponent plays from unseen pool
      const oppCards = [];
      for (let k = 0; k < opps && unseen.length > k; k++) {
        const idx = Math.floor(Math.random() * unseen.length);
        oppCards.push(unseen[idx]);
      }
      for (let hi = 0; hi < s.hand.length; hi++) {
        const myCard = s.hand[hi];
        const simRows = state.rows.map(r => r.slice());
        const plays = [{ me: true, card: myCard }, ...oppCards.map(c => ({ me: false, card: c }))];
        plays.sort((a, b) => a.card - b.card);
        let myPen = 0;
        for (const p of plays) {
          const r = bestRowFor(p.card, simRows);
          if (r < 0) {
            let lowR = 0;
            for (let k = 1; k < 4; k++) if (rowBulls(simRows[k]) < rowBulls(simRows[lowR])) lowR = k;
            if (p.me) myPen += rowBulls(simRows[lowR]);
            simRows[lowR] = [p.card];
          } else if (simRows[r].length >= 5) {
            if (p.me) myPen += rowBulls(simRows[r]);
            simRows[r] = [p.card];
          } else {
            simRows[r].push(p.card);
          }
        }
        evs[hi] += myPen;
      }
    }
    let bestIdx = 0;
    for (let i = 0; i < evs.length; i++) {
      evs[i] /= trials;
      if (evs[i] < evs[bestIdx]) bestIdx = i;
    }
    return { bestIdx, bestEv: evs[bestIdx], evs };
  }

  function botPickCard(seatIdx) {
    return evalCardsMC(seatIdx, 64).bestIdx;
  }

  function finishRoundCheck() {
    if (state.seats[0].hand.length === 0) {
      state.phase = 'done';
      const sorted = [...state.seats].sort((a, b) => a.score - b.score);
      const w = sorted[0];
      state.status = w.idx === 0 ? `🏆 You won 6 Nimmt! with ${w.score} 🐂!` : `${w.name} won with ${w.score} 🐂 (You: ${state.seats[0].score} 🐂).`;
      recordResult('take6', w.idx === 0 ? 'win' : 'loss');
      if (w.idx === 0) Sound.win(); else Sound.lose();
    } else {
      state.phase = 'play';
      state.status = `${state.seats[0].hand.length} cards left — pick your next card!`;
    }
    renderActiveGame();
  }

  function resolvePlays(plays) {
    plays.sort((a, b) => a.card - b.card);
    plays.forEach(p => { if (!state.seen.includes(p.card)) state.seen.push(p.card); });
    state.lastReveal = plays.map(p => ({ name: state.seats[p.seatIdx].name, card: p.card }));
    while (plays.length > 0) {
      const p = plays.shift();
      const s = state.seats[p.seatIdx];
      const r = bestRowFor(p.card, state.rows);
      animateCardFlight(p.seatIdx, String(p.card), false);
      if (r < 0) {
        if (p.seatIdx === 0) {
          state.pendingCard = p.card;
          state.pendingRest = plays;
          state.phase = 'pick_row';
          state.status = `Your card ${p.card} is lower than all 4 rows! Pick a row to take as penalty:`;
          renderActiveGame();
          return;
        }
        // Bot takes lowest-bullhead row
        let lowR = 0;
        for (let k = 1; k < 4; k++) if (rowBulls(state.rows[k]) < rowBulls(state.rows[lowR])) lowR = k;
        const pen = rowBulls(state.rows[lowR]);
        s.score += pen;
        state.rows[lowR] = [p.card];
        pushLog(`${s.name} played ${p.card} (too low) and took Row ${lowR + 1} (+${pen} 🐂).`);
      } else if (state.rows[r].length >= 5) {
        const pen = rowBulls(state.rows[r]);
        s.score += pen;
        state.rows[r] = [p.card];
        pushLog(`💥 ${s.name} placed the 6th card (${p.card}) on Row ${r + 1} and took +${pen} 🐂!`);
      } else {
        state.rows[r].push(p.card);
      }
    }
    Sound.card();
    finishRoundCheck();
  }

  function playCard(handIdx) {
    if (state.phase !== 'play') return;
    const me = state.seats[0];
    if (handIdx < 0 || handIdx >= me.hand.length) return;
    const myCard = me.hand.splice(handIdx, 1)[0];
    const plays = [{ seatIdx: 0, card: myCard }];
    for (let i = 1; i < state.seats.length; i++) {
      const bi = botPickCard(i);
      plays.push({ seatIdx: i, card: state.seats[i].hand.splice(bi, 1)[0] });
    }
    resolvePlays(plays);
  }

  function pickRow(rIdx) {
    if (state.phase !== 'pick_row' || rIdx < 0 || rIdx > 3) return;
    const pen = rowBulls(state.rows[rIdx]);
    state.seats[0].score += pen;
    state.rows[rIdx] = [state.pendingCard];
    pushLog(`You played ${state.pendingCard} (too low) and took Row ${rIdx + 1} (+${pen} 🐂).`);
    state.pendingCard = null;
    const rest = state.pendingRest || [];
    state.pendingRest = [];
    Sound.lose();
    resolvePlays(rest);
  }

  function updateBrain() {
    const myScore = state.seats[0] ? state.seats[0].score : 0;
    const mc = state.phase === 'play' && state.seats[0]?.hand.length ? evalCardsMC(0, 48) : null;
    setBrainMetrics(`
      <div class="grid grid-cols-2 gap-2">
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-rose-300">${myScore} 🐂</div><div class="text-[10px] text-slate-400">Your Penalty</div></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-emerald-300">${mc ? `${mc.bestEv.toFixed(2)} 🐂` : '—'}</div><div class="text-[10px] text-slate-400">Best MC Expected Pen.</div></div>
      </div>
    `);
  }

  function getHint() {
    if (state.phase === 'pick_row') {
      let lowR = 0;
      for (let k = 1; k < 4; k++) if (rowBulls(state.rows[k]) < rowBulls(state.rows[lowR])) lowR = k;
      return { html: `Take <strong>Row ${lowR + 1}</strong> (only ${rowBulls(state.rows[lowR])} 🐂 penalty).` };
    }
    if (state.phase !== 'play') return { html: 'Click <strong>New Game</strong>.' };
    const { bestIdx, bestEv } = evalCardsMC(0, 64);
    return { html: `Play <strong>${state.seats[0].hand[bestIdx]}</strong> — lowest 64-rollout MC risk (<strong>${bestEv.toFixed(2)} 🐂</strong> expected).`, cardIdx: bestIdx };
  }

  function botPlayTurn() {
    if (state.phase === 'idle' || state.phase === 'done') { newGame(); return; }
    if (state.phase === 'pick_row') {
      let lowR = 0;
      for (let k = 1; k < 4; k++) if (rowBulls(state.rows[k]) < rowBulls(state.rows[lowR])) lowR = k;
      pickRow(lowR);
      return;
    }
    playCard(botPickCard(0));
  }

  function onAction(act, idx) {
    if (act === 't6-new') newGame();
    else if (act === 't6-seats') newGame(idx);
    else if (act === 't6-play') playCard(Number(idx));
    else if (act === 't6-row') pickRow(Number(idx));
  }

  function render() {
    const me = state.seats[0] || { hand: [], score: 0 };
    const bots = state.seats.slice(1);
    const pills = [2, 3, 4, 5].map(n => `<button data-action="t6-seats" data-idx="${n}" class="px-2 py-1 rounded text-[11px] font-bold ${state.playerCount === n ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}">${n}P</button>`).join('');
    return `
      <div class="flex flex-col gap-3 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex items-center gap-1.5">${pills}<button data-action="t6-new" class="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold">New Game</button></div>
        </div>
        ${renderOvalTable({
          seats: bots.map(b => ({ seatIdx: b.idx, name: b.name, sub: `${b.score} 🐂 · ${b.hand.length}c`, active: state.phase === 'play' })),
          centerHtml: `
            <div class="flex flex-col gap-1.5 w-full max-w-lg px-2">
              ${state.rows.map((row, ri) => `
                <div class="flex items-center gap-1.5 bg-slate-950/60 border ${state.phase === 'pick_row' ? 'border-amber-400 cursor-pointer hover:bg-amber-950/40' : 'border-emerald-800/60'} rounded-xl px-2 py-1" ${state.phase === 'pick_row' ? `data-action="t6-row" data-idx="${ri}"` : ''}>
                  <span class="text-[10px] font-black text-amber-300 w-10">R${ri + 1} (${rowBulls(row)}🐂)</span>
                  <div class="flex gap-1">${row.map(c => renderNumCard(c, { small: true })).join('')}${Array(Math.max(0, 5 - row.length)).fill('<div class="w-11 h-16 rounded-xl border border-dashed border-slate-700/70"></div>').join('')}</div>
                </div>
              `).join('')}
            </div>
          `
        })}
        <div class="flex flex-col items-center gap-2">
          ${state.lastReveal.length ? `<div class="text-[11px] text-slate-300">Last Reveal: ${state.lastReveal.map(x => `<strong>${x.name}</strong>: ${x.card}`).join(' · ')}</div>` : ''}
          <div class="text-xs font-bold text-amber-300">Your Penalty: ${me.score} 🐂</div>
          <div class="flex flex-wrap justify-center gap-1.5 min-h-[88px] items-center">
            ${me.hand.map((c, i) => renderNumCard(c, { playable: state.phase === 'play', action: state.phase === 'play' ? 't6-play' : '', idx: i })).join('')}
          </div>
          ${state.phase === 'idle' || state.phase === 'done' ? `<button data-action="t6-new" class="px-6 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold">Deal New Game</button>` : ''}
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
