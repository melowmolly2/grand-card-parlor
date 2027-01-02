// Cockroach Poker — 3P-5P Bluff-Passing Game (Collect 4 of any critter and you lose!)
import { Sound } from '../core/sound.js';
import { shuffle } from '../core/cards.js';
import {
  recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics,
  renderOvalTable, animateCardFlight
} from '../core/ui.js';

export const meta = {
  id: 'cockroach',
  name: 'Cockroach Poker',
  icon: '🪳',
  badge: 'Bluff-Call EV AI',
  sub: '3P–5P • Pass face-down critters with a claim • Collect 4 of a kind and you lose!',
  algo: 'Bayesian Claim-Credibility & Penalty-Count EV Solver',
  rules: 'Pass a critter card face-down to a rival and claim what it is (truth or bluff). The receiver calls True or False — guess RIGHT and the sender keeps the card face-up; guess WRONG and the receiver keeps it! First player to collect 4 of the same critter (or run out of cards) loses.'
};

export const engine = (() => {
  const CRITTERS = [
    { id: 'roach', name: 'Cockroach', icon: '🪳' },
    { id: 'rat',   name: 'Rat',       icon: '🐀' },
    { id: 'bat',   name: 'Bat',       icon: '🦇' },
    { id: 'fly',   name: 'Fly',       icon: '🪰' },
    { id: 'frog',  name: 'Toad',      icon: '🐸' },
    { id: 'spider',name: 'Spider',    icon: '🕷️' }
  ];
  const CMAP = Object.fromEntries(CRITTERS.map(c => [c.id, c]));

  let state = {
    playerCount: 4, seats: [], turn: 0, phase: 'idle', // idle | send | claim | guess | done
    offer: null, selectedCardIdx: -1, selectedTarget: 1,
    status: 'Click New Game to play Cockroach Poker!', timer: null
  };

  function countOf(seat, critter) {
    return seat.penalties.filter(c => c === critter).length;
  }
  function maxPenalty(seat) {
    let m = 0;
    for (const c of CRITTERS) m = Math.max(m, countOf(seat, c.id));
    return m;
  }

  function newGame(n = state.playerCount) {
    clearTimeout(state.timer); clearHint();
    state.playerCount = Math.max(3, Math.min(5, Number(n) || 4));
    const deck = shuffle(CRITTERS.flatMap(c => Array(8).fill(c.id)));
    const each = Math.floor(deck.length / state.playerCount);
    state.seats = Array.from({ length: state.playerCount }, (_, i) => ({
      idx: i, name: i === 0 ? 'You' : `Bot ${i}`,
      hand: deck.splice(0, each), penalties: []
    }));
    state.offer = null; state.selectedCardIdx = -1;
    state.turn = 0; state.phase = 'send';
    state.status = 'Pick a critter card from your hand to pass face-down!';
    Sound.deal();
    pushLog(`Cockroach Poker (${state.playerCount}P) dealt — don't collect 4 of the same critter!`);
    renderActiveGame();
  }

  function checkLoss() {
    const loser = state.seats.find(s => maxPenalty(s) >= 4 || s.hand.length === 0);
    if (loser) {
      state.phase = 'done';
      state.status = loser.idx === 0 ? `💀 You lost Cockroach Poker! (4 of a kind or out of cards)` : `🏆 ${loser.name} lost — You survived and won!`;
      recordResult('cockroach', loser.idx === 0 ? 'loss' : 'win');
      if (loser.idx === 0) Sound.lose(); else Sound.win();
      renderActiveGame();
      return true;
    }
    return false;
  }

  function resolveGuess(callTrue) {
    const o = state.offer;
    state.offer = null;
    const isTruth = o.real === o.claim;
    const guessedRight = (callTrue && isTruth) || (!callTrue && !isTruth);
    const victimIdx = guessedRight ? o.from : o.to;
    const victim = state.seats[victimIdx];
    victim.penalties.push(o.real);
    Sound.card();
    pushLog(`${state.seats[o.to].name} called ${callTrue ? 'TRUE' : 'FALSE'} on ${state.seats[o.from].name}'s "${CMAP[o.claim].name}" — it was ${CMAP[o.real].icon} ${CMAP[o.real].name}! ${victim.name} takes it.`);
    state.turn = victimIdx;
    if (checkLoss()) return;
    state.phase = 'send';
    state.status = state.turn === 0 ? `Your turn to pass a critter card!` : `${state.seats[state.turn].name} choosing a card to pass...`;
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBotSend, 640);
  }

  function probClaimTrue(observerIdx, claimId) {
    const obs = state.seats[observerIdx];
    let seenClaim = obs.hand.filter(c => c === claimId).length;
    let seenTotal = obs.hand.length;
    for (const s of state.seats) {
      seenClaim += s.penalties.filter(c => c === claimId).length;
      seenTotal += s.penalties.length;
    }
    const unseenClaim = Math.max(0, 8 - seenClaim);
    const unseenTotal = Math.max(1, 48 - seenTotal);
    if (unseenClaim === 0) return 0; // 100% guaranteed bluff!
    const baseAvailability = unseenClaim / unseenTotal; // ~0.167 normally
    // Bayesian update assuming ~55% truth prior scaled by card availability
    const priorTruth = 0.55;
    const availRatio = Math.min(1.6, baseAvailability / (1 / 6));
    return Math.max(0.05, Math.min(0.95, priorTruth * availRatio));
  }

  function runBotSend() {
    if (state.phase !== 'send' || state.turn === 0) return;
    const s = state.seats[state.turn];
    const targets = state.seats.filter(x => x.idx !== s.idx);
    // Target rival closest to 4 of a kind
    const tgt = targets.sort((a, b) => maxPenalty(b) - maxPenalty(a))[0];
    // Pick a card that hurts target most if possible
    let cardIdx = s.hand.findIndex(c => countOf(tgt, c) >= 2);
    if (cardIdx < 0) cardIdx = Math.floor(Math.random() * s.hand.length);
    const card = s.hand.splice(cardIdx, 1)[0];
    // Mix truth (55%) vs strategic bluff (45%) on a critter not exhausted
    const bluff = Math.random() < 0.45;
    const claim = bluff ? CRITTERS.filter(c => c.id !== card)[Math.floor(Math.random() * (CRITTERS.length - 1))].id : card;
    state.offer = { from: s.idx, to: tgt.idx, real: card, claim };
    animateCardFlight(s.idx, '🃏', false);
    if (tgt.idx === 0) {
      state.phase = 'guess';
      state.status = `${s.name} passes you a card claiming it's a ${CMAP[claim].icon} ${CMAP[claim].name}! True or False?`;
      renderActiveGame();
    } else {
      const pTrue = probClaimTrue(tgt.idx, claim);
      state.timer = setTimeout(() => resolveGuess(pTrue >= 0.50), 600);
    }
  }

  function humanSend(cardIdx, targetIdx, claimId) {
    if (state.phase !== 'claim') return;
    const me = state.seats[0];
    const card = me.hand.splice(cardIdx, 1)[0];
    state.offer = { from: 0, to: targetIdx, real: card, claim: claimId };
    animateCardFlight(0, '🃏', false);
    state.phase = 'guess';
    state.status = `Waiting for ${state.seats[targetIdx].name} to call True or False...`;
    renderActiveGame();
    const pTrue = probClaimTrue(targetIdx, claimId);
    state.timer = setTimeout(() => resolveGuess(pTrue >= 0.50), 620);
  }

  function updateBrain() {
    const me = state.seats[0];
    const pTrue = state.phase === 'guess' && state.offer ? (probClaimTrue(0, state.offer.claim) * 100).toFixed(0) : null;
    setBrainMetrics(`
      <div class="grid grid-cols-2 gap-2">
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-rose-300">${me ? maxPenalty(me) : 0} / 4</div><div class="text-[10px] text-slate-400">Your Max Same Critter</div></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-amber-300">${pTrue !== null ? `${pTrue}%` : (me ? me.hand.length : 0)}</div><div class="text-[10px] text-slate-400">${pTrue !== null ? 'Bayesian P(Claim True)' : 'Cards Left'}</div></div>
      </div>
    `);
  }

  function getHint() {
    if (state.phase === 'guess' && state.offer) {
      const p = probClaimTrue(0, state.offer.claim);
      return { html: `Bayesian truth odds from unseen copies: <strong>${(p * 100).toFixed(0)}%</strong> — call <strong>${p >= 0.5 ? 'TRUE' : 'FALSE'}</strong>!` };
    }
    if (state.phase === 'send') return { html: 'Pass a critter that a rival already has 2–3 of!' };
    return { html: 'Click a critter to make your claim (truth or bluff).' };
  }

  function botPlayTurn() {
    if (state.phase === 'idle' || state.phase === 'done') { newGame(); return; }
    if (state.phase === 'guess' && state.offer && state.offer.to === 0) { resolveGuess(Math.random() < 0.5); return; }
    if (state.phase === 'send' && state.turn === 0 && state.seats[0].hand.length) {
      state.selectedCardIdx = 0; state.selectedTarget = 1; state.phase = 'claim';
      humanSend(0, 1, state.seats[0].hand[0]);
    }
  }

  function onAction(a, idx) {
    if (a === 'cp-new') newGame();
    else if (a === 'cp-seats') newGame(idx);
    else if (a === 'cp-card') {
      state.selectedCardIdx = Number(idx);
      state.phase = 'claim';
      state.status = 'Choose a target rival and what critter to claim!';
      renderActiveGame();
    } else if (a === 'cp-tgt') {
      state.selectedTarget = Number(idx);
      renderActiveGame();
    } else if (a === 'cp-claim') {
      humanSend(state.selectedCardIdx, state.selectedTarget, idx);
    } else if (a === 'cp-true') resolveGuess(true);
    else if (a === 'cp-false') resolveGuess(false);
  }

  function render() {
    const me = state.seats[0] || { hand: [], penalties: [] };
    const bots = state.seats.slice(1);
    const pills = [3, 4, 5].map(n => `<button data-action="cp-seats" data-idx="${n}" class="px-2 py-1 rounded text-[11px] font-bold ${state.playerCount === n ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}">${n}P</button>`).join('');
    return `
      <div class="flex flex-col gap-3 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex items-center gap-1.5">${pills}<button data-action="cp-new" class="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold">New Game</button></div>
        </div>
        ${renderOvalTable({
          seats: bots.map(b => ({
            seatIdx: b.idx, name: b.name,
            sub: `${b.hand.length}c · ${b.penalties.map(p => CMAP[p].icon).join('') || 'Clean'}`,
            active: state.turn === b.idx
          })),
          centerHtml: state.phase === 'guess' && state.offer && state.offer.to === 0 ? `
            <div class="flex flex-col items-center gap-2">
              <div class="px-3 py-1 rounded-xl bg-slate-950/90 border border-amber-400 text-sm font-bold">${state.seats[state.offer.from].name} claims: ${CMAP[state.offer.claim].icon} ${CMAP[state.offer.claim].name}</div>
              <div class="flex gap-2">
                <button data-action="cp-true" class="px-5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">✅ TRUE</button>
                <button data-action="cp-false" class="px-5 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold">❌ FALSE (Bluff!)</button>
              </div>
            </div>
          ` : `<div class="text-xs text-slate-300">Your Penalties: ${me.penalties.map(p => CMAP[p].icon).join(' ') || 'None'} (${maxPenalty(me)}/4 max)</div>`
        })}
        <div class="flex flex-col items-center gap-2">
          ${state.phase === 'claim' ? `
            <div class="flex flex-wrap justify-center gap-1.5">
              ${bots.map(b => `<button data-action="cp-tgt" data-idx="${b.idx}" class="px-2.5 py-1 rounded-lg text-xs font-bold ${state.selectedTarget === b.idx ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'}">To ${b.name}</button>`).join('')}
            </div>
            <div class="flex flex-wrap justify-center gap-1.5">
              ${CRITTERS.map(c => `<button data-action="cp-claim" data-idx="${c.id}" class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-emerald-700 border border-slate-600 text-xs font-bold">${c.icon} Claim ${c.name}</button>`).join('')}
            </div>
          ` : `
            <div class="flex flex-wrap justify-center gap-1.5 min-h-[72px] items-center">
              ${me.hand.map((cid, i) => `<button data-action="${state.phase === 'send' && state.turn === 0 ? 'cp-card' : ''}" data-idx="${i}" class="w-14 h-20 rounded-xl bg-slate-800 border-2 border-amber-400/60 flex flex-col items-center justify-center ${state.phase === 'send' && state.turn === 0 ? 'hover:-translate-y-1 cursor-pointer transition' : 'opacity-80'}"><span class="text-2xl">${CMAP[cid].icon}</span><span class="text-[9px] font-bold">${CMAP[cid].name}</span></button>`).join('')}
            </div>
          `}
          ${state.phase === 'idle' || state.phase === 'done' ? `<button data-action="cp-new" class="px-6 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold">Deal New Game</button>` : ''}
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
