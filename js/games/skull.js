// Skull — 3P-5P Pure Bluffing Coaster Game (3 Roses + 1 Skull per player, Win 2 Challenges)
import { Sound } from '../core/sound.js';
import {
  recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics,
  renderOvalTable, triggerTableShake
} from '../core/ui.js';

export const meta = {
  id: 'skull',
  name: 'Skull',
  icon: '💀',
  badge: 'Bluff-Bayes AI',
  sub: '3P–5P • Stack hidden Rose/Skull coasters • Bid & flip without hitting a Skull!',
  algo: 'Hypergeometric Skull-Trap & Bluff-Frequency Solver',
  rules: 'Each player has 3 🌸 Roses and 1 💀 Skull. First, place 1 hidden coaster face-down. Then take turns either adding another coaster OR starting a Challenge by bidding how many Roses you can flip (must flip your own stack first!). Rivals can raise the bid or Pass. The highest bidder flips coasters one by one: flip all promised Roses to win 1 point (2 points wins the game!), or hit a Skull and permanently lose 1 coaster!'
};

export const engine = (() => {
  let state = {
    playerCount: 4, seats: [], turn: 0, phase: 'idle', // idle | place | bid | flip | done
    bid: 0, bidder: -1, flipsLeft: 0, status: 'Click New Game to play Skull!', timer: null
  };

  function alive() { return state.seats.filter(s => !s.dead); }
  function totalStack() { return alive().reduce((sum, s) => sum + s.stack.length, 0); }
  function nextAlive(from) {
    for (let k = 1; k <= state.seats.length; k++) {
      const i = (from + k) % state.seats.length;
      if (!state.seats[i].dead && !state.seats[i].passed) return i;
    }
    return from;
  }

  function newRound(starter = 0) {
    state.seats.forEach(s => {
      s.stack = [];
      s.passed = false;
      s.revealed = [];
      if (s.roses + s.skulls === 0) s.dead = true;
    });
    if (alive().length <= 1) {
      state.phase = 'done';
      const w = alive()[0];
      state.status = w && w.idx === 0 ? '🏆 You are the last survivor and won Skull!' : `💀 ${w ? w.name : 'Bot'} won Skull!`;
      recordResult('skull', w && w.idx === 0 ? 'win' : 'loss');
      if (w && w.idx === 0) Sound.win(); else Sound.lose();
      renderActiveGame();
      return;
    }
    state.turn = state.seats[starter]?.dead ? nextAlive(starter) : starter;
    state.bid = 0; state.bidder = -1; state.flipsLeft = 0;
    state.phase = 'place';
    state.status = 'Place your first hidden coaster (🌸 Rose or 💀 Skull).';
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBot, 560);
  }

  function newGame(n = state.playerCount) {
    clearTimeout(state.timer); clearHint();
    state.playerCount = Math.max(3, Math.min(5, Number(n) || 4));
    state.seats = Array.from({ length: state.playerCount }, (_, i) => ({
      idx: i, name: i === 0 ? 'You' : `Bot ${i}`,
      roses: 3, skulls: 1, stack: [], revealed: [], pts: 0, passed: false, dead: false
    }));
    pushLog(`Skull (${state.playerCount}P) started — win 2 successful bids or be last survivor!`);
    newRound(0);
  }

  function placeCoaster(seatIdx, type) {
    const s = state.seats[seatIdx];
    const usedR = s.stack.filter(c => c === 'rose').length;
    const usedS = s.stack.filter(c => c === 'skull').length;
    if (type === 'rose' && usedR >= s.roses) return;
    if (type === 'skull' && usedS >= s.skulls) return;
    s.stack.push(type);
    Sound.card();
    pushLog(`${s.name} placed a hidden coaster (${s.stack.length} on stack).`);
    // Advance turn
    const allHaveOne = alive().every(p => p.stack.length >= 1);
    state.turn = nextAlive(seatIdx);
    state.status = allHaveOne
      ? (state.turn === 0 ? 'Your turn: place another coaster or start a Bid!' : `${state.seats[state.turn].name} thinking...`)
      : (state.turn === 0 ? 'Place your opening coaster!' : `${state.seats[state.turn].name} placing...`);
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBot, 560);
  }

  function startOrRaiseBid(seatIdx, amount) {
    if (amount <= state.bid || amount > totalStack()) return;
    state.phase = 'bid';
    state.bid = amount;
    state.bidder = seatIdx;
    pushLog(`📢 ${state.seats[seatIdx].name} bid ${amount} Rose(s)!`);
    Sound.chip();
    if (amount >= totalStack() || alive().filter(p => !p.passed).length <= 1) {
      beginFlip();
      return;
    }
    state.turn = nextAlive(seatIdx);
    state.status = `${state.seats[seatIdx].name} bid ${amount}! Raise or Pass?`;
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBot, 560);
  }

  function passBid(seatIdx) {
    state.seats[seatIdx].passed = true;
    pushLog(`${state.seats[seatIdx].name} passed.`);
    const active = alive().filter(p => !p.passed);
    if (active.length <= 1) {
      beginFlip();
      return;
    }
    state.turn = nextAlive(seatIdx);
    state.status = state.turn === 0 ? `Bid is ${state.bid}. Raise or Pass?` : `${state.seats[state.turn].name} thinking...`;
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBot, 560);
  }

  function beginFlip() {
    state.phase = 'flip';
    state.turn = state.bidder;
    state.flipsLeft = state.bid;
    const b = state.seats[state.bidder];
    // Mandatory: flip own stack first automatically if we have cards
    if (b.idx !== 0) {
      state.timer = setTimeout(botFlipStep, 600);
    } else {
      state.status = `You won the bid (${state.bid})! Flip ${state.flipsLeft} coaster(s) — your own stack first!`;
    }
    renderActiveGame();
  }

  function flipFrom(targetIdx) {
    if (state.phase !== 'flip') return;
    const bidder = state.seats[state.bidder];
    const tgt = state.seats[targetIdx];
    if (!tgt || !tgt.stack.length) return;
    if (bidder.stack.length > 0 && targetIdx !== bidder.idx) return; // Must flip own stack first!

    const card = tgt.stack.pop();
    tgt.revealed.push(card);
    if (card === 'skull') {
      triggerTableShake(); Sound.lose();
      // Lose 1 coaster (random weighted)
      if (bidder.roses > 0 && (bidder.skulls === 0 || Math.random() < 0.75)) bidder.roses--;
      else if (bidder.skulls > 0) bidder.skulls--;
      pushLog(`💀 BOOM! ${bidder.name} flipped ${tgt.name}'s SKULL and lost 1 coaster!`);
      state.status = `💀 ${bidder.name} hit ${tgt.name}'s Skull!`;
      state.timer = setTimeout(() => newRound(bidder.idx), 900);
      renderActiveGame();
      return;
    }

    Sound.card();
    state.flipsLeft--;
    pushLog(`🌸 ${bidder.name} flipped a Rose from ${tgt.name}! (${state.flipsLeft} left)`);
    if (state.flipsLeft <= 0) {
      bidder.pts++;
      Sound.win();
      pushLog(`🏆 ${bidder.name} flipped ${state.bid} Roses and scored a point (${bidder.pts}/2)!`);
      if (bidder.pts >= 2) {
        state.phase = 'done';
        state.status = bidder.idx === 0 ? '🏆 You scored 2 points and WON Skull!' : `${bidder.name} won Skull (2 points)!`;
        recordResult('skull', bidder.idx === 0 ? 'win' : 'loss');
        renderActiveGame();
        return;
      }
      state.timer = setTimeout(() => newRound(bidder.idx), 900);
      renderActiveGame();
      return;
    }
    if (bidder.idx !== 0) state.timer = setTimeout(botFlipStep, 550);
    renderActiveGame();
  }

  function rivalSkullProb(rival) {
    if (!rival || rival.dead || rival.skulls <= 0 || rival.stack.length <= 0) return 0;
    const totalOwned = rival.roses + rival.skulls;
    const revRoses = rival.revealed.filter(c => c === 'rose').length;
    const remTotal = Math.max(1, totalOwned - revRoses);
    // Probability the top hidden coaster on rival's stack is their Skull
    return Math.min(1, rival.skulls / remTotal);
  }

  function bidSurvivalProb(observerIdx, targetBid) {
    const me = state.seats[observerIdx];
    if (!me) return 0;
    // Must flip own stack first — if we placed a Skull on our own stack, survival is 0!
    if (me.stack.includes('skull')) return 0;
    const needRivals = Math.max(0, targetBid - me.stack.length);
    if (needRivals === 0) return 1;
    // Sort rival coasters by safest first (lowest skull probability)
    const rivalProbs = [];
    for (const r of alive()) {
      if (r.idx === observerIdx) continue;
      const pSkull = rivalSkullProb(r);
      for (let k = 0; k < r.stack.length; k++) {
        // Each additional flip from same rival has slightly higher conditional skull risk
        rivalProbs.push(Math.min(0.95, pSkull * (1 + k * 0.25)));
      }
    }
    rivalProbs.sort((a, b) => a - b);
    if (needRivals > rivalProbs.length) return 0;
    let surv = 1;
    for (let i = 0; i < needRivals; i++) surv *= (1 - rivalProbs[i]);
    return surv;
  }

  function botFlipStep() {
    if (state.phase !== 'flip') return;
    const b = state.seats[state.bidder];
    if (b.stack.length > 0) { flipFrom(b.idx); return; }
    const cands = alive().filter(p => p.idx !== b.idx && p.stack.length > 0);
    if (cands.length) {
      // Pick rival with lowest posterior skull probability!
      cands.sort((a, c) => rivalSkullProb(a) - rivalSkullProb(c));
      flipFrom(cands[0].idx);
    }
  }

  function runBot() {
    if (state.turn === 0 || (state.phase !== 'place' && state.phase !== 'bid')) return;
    const s = state.seats[state.turn];
    const allHaveOne = alive().every(p => p.stack.length >= 1);
    if (state.phase === 'place') {
      const remR = s.roses - s.stack.filter(c => c === 'rose').length;
      const remS = s.skulls - s.stack.filter(c => c === 'skull').length;
      const nextBid = Math.min(totalStack(), Math.max(1, s.stack.length + 1));
      const pSurv = bidSurvivalProb(s.idx, nextBid);
      const thresh = s.pts === 1 ? 0.44 : 0.56;
      if (allHaveOne && !s.stack.includes('skull') && pSurv >= thresh && totalStack() >= 2) {
        startOrRaiseBid(s.idx, nextBid);
      } else if (remS > 0 && s.stack.length === 0 && Math.random() < 0.30) {
        placeCoaster(s.idx, 'skull');
      } else if (remR > 0) {
        placeCoaster(s.idx, 'rose');
      } else if (remS > 0) {
        placeCoaster(s.idx, 'skull');
      } else {
        startOrRaiseBid(s.idx, Math.min(totalStack(), state.bid + 1));
      }
    } else {
      const nextBid = state.bid + 1;
      const pSurv = bidSurvivalProb(s.idx, nextBid);
      const thresh = s.pts === 1 ? 0.42 : 0.52;
      if (nextBid <= totalStack() && pSurv >= thresh) startOrRaiseBid(s.idx, nextBid);
      else passBid(s.idx);
    }
  }

  function updateBrain() {
    const tot = totalStack();
    const nextB = Math.min(tot, Math.max(1, state.bid + 1));
    const pSurv = tot > 0 ? (bidSurvivalProb(0, state.phase === 'flip' ? state.bid : nextB) * 100).toFixed(0) : '0';
    setBrainMetrics(`
      <div class="grid grid-cols-2 gap-2">
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold ${Number(pSurv) >= 50 ? 'text-emerald-300' : 'text-rose-400'}">${pSurv}%</div><div class="text-[10px] text-slate-400">Bid ${state.phase === 'flip' ? state.bid : nextB} Survival Prob</div></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-amber-300">${state.bid} / ${tot}</div><div class="text-[10px] text-slate-400">Current Bid / Stacks</div></div>
      </div>
    `);
  }

  function getHint() {
    const pNext = (bidSurvivalProb(0, state.bid + 1) * 100).toFixed(0);
    if (state.phase === 'place') return { html: state.seats[0].stack.includes('skull') ? 'You planted a 💀 Skull — keep stacking or bait rivals into bidding!' : `Next bid survival odds: <strong>${pNext}%</strong>. Bid when ≥55%, else add a 🌸 Rose.` };
    if (state.phase === 'bid') return { html: Number(pNext) >= 52 ? `Raising to ${state.bid + 1} has <strong>${pNext}%</strong> survival odds — <strong>Raise</strong>!` : `Survival odds drop to <strong>${pNext}%</strong> — <strong>Pass</strong> and let them risk the Skull.` };
    if (state.phase === 'flip') {
      if (state.seats[0].stack.length) return { html: 'Flip <strong>your own stack</strong> first.' };
      const safest = alive().filter(p => p.idx !== 0 && p.stack.length > 0).sort((a, b) => rivalSkullProb(a) - rivalSkullProb(b))[0];
      return { html: safest ? `Safest rival to flip: <strong>${safest.name}</strong> (${((1 - rivalSkullProb(safest)) * 100).toFixed(0)}% Rose odds).` : 'Pick a rival stack!' };
    }
    return { html: 'Click <strong>New Game</strong>.' };
  }

  function botPlayTurn() {
    if (state.phase === 'idle' || state.phase === 'done') { newGame(); return; }
    if (state.turn !== 0) return;
    if (state.phase === 'place') {
      const me = state.seats[0];
      const remR = me.roses - me.stack.filter(c => c === 'rose').length;
      if (remR > 0) placeCoaster(0, 'rose');
      else if (me.skulls - me.stack.filter(c => c === 'skull').length > 0) placeCoaster(0, 'skull');
      else startOrRaiseBid(0, Math.min(totalStack(), state.bid + 1));
    } else if (state.phase === 'bid') {
      passBid(0);
    } else if (state.phase === 'flip') {
      botFlipStep();
    }
  }

  function onAction(a, idx) {
    if (a === 'sk-new') newGame();
    else if (a === 'sk-seats') newGame(idx);
    else if (a === 'sk-rose') placeCoaster(0, 'rose');
    else if (a === 'sk-skull') placeCoaster(0, 'skull');
    else if (a === 'sk-bid') startOrRaiseBid(0, state.bid + 1);
    else if (a === 'sk-pass') passBid(0);
    else if (a === 'sk-flip') flipFrom(Number(idx));
  }

  function render() {
    const me = state.seats[0] || { roses: 3, skulls: 1, stack: [], pts: 0, dead: false };
    const bots = state.seats.slice(1);
    const pills = [3, 4, 5].map(n => `<button data-action="sk-seats" data-idx="${n}" class="px-2 py-1 rounded text-[11px] font-bold ${state.playerCount === n ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}">${n}P</button>`).join('');
    const remR = me.roses - me.stack.filter(c => c === 'rose').length;
    const remS = me.skulls - me.stack.filter(c => c === 'skull').length;
    const allHaveOne = state.seats.length && alive().every(p => p.stack.length >= 1);
    const mustFlipSelf = state.phase === 'flip' && state.bidder === 0 && me.stack.length > 0;

    return `
      <div class="flex flex-col gap-3 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex items-center gap-1.5">${pills}<button data-action="sk-new" class="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold">New Game</button></div>
        </div>
        ${renderOvalTable({
          seats: bots.map(b => ({
            seatIdx: b.idx, name: b.name,
            badge: b.dead ? '<span class="px-1 rounded bg-rose-600 text-white text-[9px] font-black">OUT</span>' : (b.pts ? `<span class="px-1 rounded bg-amber-400 text-slate-950 text-[9px] font-black">⭐${b.pts}</span>` : ''),
            sub: `Stack: ${b.stack.length} · ${b.roses + b.skulls} left`,
            active: !b.dead && state.turn === b.idx, dim: b.dead
          })),
          centerHtml: `
            <div class="flex flex-col items-center gap-2">
              <div class="px-3 py-1 rounded-full bg-slate-950/80 border border-amber-400/40 text-xs">Total Coasters: <strong>${totalStack()}</strong> · Current Bid: <strong class="text-amber-300">${state.bid || '—'}</strong></div>
              ${state.phase === 'flip' && state.bidder === 0 ? `
                <div class="flex flex-wrap justify-center gap-2">
                  ${state.seats.filter(s => !s.dead && s.stack.length > 0).map(s => `<button data-action="sk-flip" data-idx="${s.idx}" ${mustFlipSelf && s.idx !== 0 ? 'disabled' : ''} class="px-3 py-2 rounded-xl ${s.idx === 0 ? 'bg-emerald-600' : 'bg-amber-600'} ${mustFlipSelf && s.idx !== 0 ? 'opacity-40' : 'hover:scale-105'} text-white text-xs font-bold">Flip ${s.name} (${s.stack.length})</button>`).join('')}
                </div>
              ` : ''}
            </div>
          `
        })}
        <div class="flex flex-col items-center gap-2">
          <div class="text-xs text-slate-200">You: ⭐<strong>${me.pts}/2</strong> · Stack: <strong>${me.stack.length}</strong> (${me.stack.map(c => c === 'rose' ? '🌸' : '💀').join(' ') || 'empty'}) · Hand: 🌸×${remR} 💀×${remS}</div>
          <div class="flex flex-wrap justify-center gap-2">
            ${state.phase === 'idle' || state.phase === 'done'
              ? `<button data-action="sk-new" class="px-6 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold">New Game</button>`
              : state.phase === 'place' && state.turn === 0
                ? `<button data-action="sk-rose" ${remR <= 0 ? 'disabled' : ''} class="px-4 py-2 rounded-xl bg-pink-600 text-white text-xs font-bold ${remR <= 0 ? 'opacity-40' : ''}">🌸 Place Rose</button>
                   <button data-action="sk-skull" ${remS <= 0 ? 'disabled' : ''} class="px-4 py-2 rounded-xl bg-slate-800 border border-rose-500 text-rose-200 text-xs font-bold ${remS <= 0 ? 'opacity-40' : ''}">💀 Place Skull</button>
                   ${allHaveOne ? `<button data-action="sk-bid" class="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold">📢 Bid ${state.bid + 1}</button>` : ''}`
                : state.phase === 'bid' && state.turn === 0
                  ? `<button data-action="sk-bid" ${state.bid >= totalStack() ? 'disabled' : ''} class="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold">Raise to ${state.bid + 1}</button>
                     <button data-action="sk-pass" class="px-4 py-2 rounded-xl bg-slate-700 text-white text-xs font-bold">Pass</button>`
                  : `<span class="text-xs text-slate-400 italic">${state.phase === 'flip' && state.bidder === 0 ? 'Pick a stack above to flip!' : 'Bots playing...'}</span>`}
          </div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
