// Cheat / BS (Nói Dối) — 3P-6P Oval Table, Sequential Rank Claims + Bayesian Bluff-Detection EV
import { Sound } from '../core/sound.js';
import { makeDeck, renderCard, RANK_LABEL, sortHandByRank } from '../core/cards.js';
import {
  recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics,
  renderOvalTable, animateDeal, animateCardFlight
} from '../core/ui.js';

export const meta = {
  id: 'cheat',
  name: 'Cheat / BS (Nói Dối)',
  icon: '🤥',
  badge: 'Bayesian Bluff AI',
  sub: '3P–6P bluffing game • Play 1–4 face-down cards claiming rank • Call BS!',
  algo: 'Card-Counting Bayesian Bluff-Probability & Penalty-Pile EV Solver',
  rules: 'Players take turns placing 1–4 cards face-down into the pile while claiming they match the current target rank (2→A cycling). Anyone can Call BS! If the claim was a lie, the player takes the whole pile; if truthful, the caller takes the pile. First to 0 cards wins!'
};

export const engine = (() => {
  let state = {
    playerCount: 4, hands: [], pile: [], targetRank: 14, turn: 0,
    lastPlay: null, selected: new Set(), phase: 'idle',
    status: 'Click New Game to play Cheat / BS.', timer: null
  };

  function nextRank(r) { return r === 14 ? 2 : r + 1; }

  function newGame(n = state.playerCount) {
    clearTimeout(state.timer); clearHint();
    state.playerCount = Math.max(3, Math.min(6, Number(n) || 4));
    const deck = makeDeck(1);
    state.hands = Array.from({ length: state.playerCount }, () => []);
    deck.forEach((c, i) => state.hands[i % state.playerCount].push(c));
    state.hands = state.hands.map(sortHandByRank);
    state.pile = []; state.targetRank = 14; state.turn = 0; state.lastPlay = null;
    state.selected.clear(); state.phase = 'play';
    state.status = `Your turn! Select 1–4 cards to claim as ${RANK_LABEL[state.targetRank]}s (truth or bluff).`;
    Sound.deal(); renderActiveGame(); animateDeal(state.playerCount, 2);
  }

  function bluffProbForSeat(observerSeat) {
    if (!state.lastPlay) return 0;
    const { rank, count } = state.lastPlay;
    const iHold = state.hands[observerSeat].filter(c => c.r === rank).length;
    if (iHold + count > 4) return 1.0; // Mathematically 100% bluff!
    const possible = Math.max(0, 4 - iHold);
    return count > possible ? 1.0 : Math.min(0.85, 0.12 + count * 0.18 + (iHold * 0.15));
  }

  function resolveCallBS(caller) {
    if (!state.lastPlay) return;
    const { seat, cards, rank } = state.lastPlay;
    const wasLie = cards.some(c => c.r !== rank);
    const loser = wasLie ? seat : caller;
    state.hands[loser] = sortHandByRank(state.hands[loser].concat(state.pile));
    const pileSz = state.pile.length;
    state.pile = []; state.lastPlay = null;
    const cName = caller === 0 ? 'You' : `Bot ${caller}`;
    const sName = seat === 0 ? 'You' : `Bot ${seat}`;
    if (wasLie) {
      state.status = `🚨 ${cName} caught ${sName} BLUFFING! ${sName} takes ${pileSz} cards!`;
      Sound.win();
    } else {
      state.status = `❌ ${sName} told the TRUTH! ${cName} takes ${pileSz} cards!`;
      Sound.lose();
    }
    pushLog(`Cheat: ${state.status}`);
    if (state.hands[seat].length === 0) { finishWin(seat); return; }
    state.phase = 'play';
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBot, 700);
  }

  function finishWin(seat) {
    state.phase = 'done';
    state.status = seat === 0 ? '🏆 You emptied your hand and won Cheat / BS!' : `Bot ${seat} emptied their hand!`;
    recordResult('cheat', seat === 0 ? 'win' : 'loss');
    if (seat === 0) Sound.win(); else Sound.lose();
    renderActiveGame();
  }

  function submitPlay(seat, cards) {
    if (!cards.length || cards.length > 4) return;
    const ids = new Set(cards.map(c => c.id));
    state.hands[seat] = state.hands[seat].filter(c => !ids.has(c.id));
    state.pile.push(...cards);
    const claimed = state.targetRank;
    state.lastPlay = { seat, cards, rank: claimed, count: cards.length };
    state.targetRank = nextRank(claimed);
    state.selected.clear();
    Sound.card(); animateCardFlight(seat, '', false);
    const name = seat === 0 ? 'You' : `Bot ${seat}`;
    pushLog(`${name} claimed ${cards.length}× ${RANK_LABEL[claimed]} (pile: ${state.pile.length}).`);

    state.turn = (seat + 1) % state.playerCount;
    // If a bot played, give user a chance to Call BS or Trust
    if (seat !== 0) {
      state.phase = 'challenge';
      state.status = `${name} played ${cards.length}× ${RANK_LABEL[claimed]}! Call BS or Trust?`;
      renderActiveGame(); return;
    }
    // User played: bots decide whether to call BS
    for (let b = 1; b < state.playerCount; b++) {
      const p = bluffProbForSeat(b);
      if (p >= 0.99 || (Math.random() < p * 0.45 && state.pile.length <= 12)) {
        resolveCallBS(b); return;
      }
    }
    if (state.hands[0].length === 0) { finishWin(0); return; }
    state.status = `Nobody called BS! Bot ${state.turn} to play ${RANK_LABEL[state.targetRank]}s...`;
    renderActiveGame();
    state.timer = setTimeout(runBot, 650);
  }

  function runBot() {
    if (state.phase !== 'play' || state.turn === 0) return;
    const h = state.hands[state.turn];
    const matches = h.filter(c => c.r === state.targetRank);
    if (matches.length) submitPlay(state.turn, matches.slice(0, 4));
    else submitPlay(state.turn, [h[Math.floor(Math.random() * h.length)]]);
  }

  function updateBrain() {
    const pBluff = state.phase === 'challenge' ? bluffProbForSeat(0) : null;
    setBrainMetrics(`
      <div class="grid grid-cols-2 gap-2">
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-amber-300">${RANK_LABEL[state.targetRank]}</div><div class="text-[10px] text-slate-400">Next Target Rank</div></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-rose-300">${pBluff !== null ? `${(pBluff * 100).toFixed(0)}%` : `${state.pile.length} cards`}</div><div class="text-[10px] text-slate-400">${pBluff !== null ? 'Est. Bluff Prob' : 'Pile Size'}</div></div>
      </div>
    `);
  }

  function getHint() {
    if (state.phase === 'challenge') {
      const p = bluffProbForSeat(0);
      return { html: p >= 0.55 ? `High bluff probability (${(p * 100).toFixed(0)}%) — <strong>Call BS!</strong>` : `Bluff probability ${(p * 100).toFixed(0)}% — <strong>Trust</strong> and save yourself from the pile.` };
    }
    if (state.phase !== 'play') return { html: 'Click <strong>New Game</strong>.' };
    if (state.turn !== 0) return { html: 'Wait for bots.' };
    const m = state.hands[0].filter(c => c.r === state.targetRank);
    return { html: m.length ? `Play truthfully: select your <strong>${m.length}× ${RANK_LABEL[state.targetRank]}</strong>.` : `No ${RANK_LABEL[state.targetRank]}s in hand — <strong>Bluff 1 card</strong>!` };
  }

  function botPlayTurn() {
    if (state.phase === 'idle' || state.phase === 'done') { newGame(); return; }
    if (state.phase === 'challenge') {
      if (bluffProbForSeat(0) >= 0.65) resolveCallBS(0);
      else onAction('ch-trust');
      return;
    }
    if (state.turn === 0) {
      const m = state.hands[0].filter(c => c.r === state.targetRank);
      submitPlay(0, m.length ? m.slice(0, 4) : [state.hands[0][0]]);
    }
  }

  function onAction(act, idx) {
    if (act === 'ch-new') newGame();
    else if (act === 'ch-seats') newGame(idx);
    else if (act === 'ch-sel' && state.phase === 'play' && state.turn === 0) {
      if (state.selected.has(idx)) state.selected.delete(idx);
      else if (state.selected.size < 4) state.selected.add(idx);
      Sound.click(); renderActiveGame();
    } else if (act === 'ch-play' && state.phase === 'play' && state.turn === 0) {
      const ch = [...state.selected].map(i => state.hands[0][i]).filter(Boolean);
      if (ch.length) submitPlay(0, ch);
    } else if (act === 'ch-bs' && state.phase === 'challenge') resolveCallBS(0);
    else if (act === 'ch-trust' && state.phase === 'challenge') {
      const prev = state.lastPlay?.seat;
      if (prev !== undefined && state.hands[prev].length === 0) { finishWin(prev); return; }
      state.phase = 'play';
      state.status = state.turn === 0 ? `Your turn! Claim ${RANK_LABEL[state.targetRank]}s.` : `Bot ${state.turn} playing ${RANK_LABEL[state.targetRank]}s...`;
      renderActiveGame();
      if (state.turn !== 0) state.timer = setTimeout(runBot, 560);
    }
  }

  function render() {
    const pills = [3, 4, 5, 6].map(n => `<button data-action="ch-seats" data-idx="${n}" class="px-2 py-1 rounded text-[11px] font-bold ${state.playerCount === n ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}">${n}P</button>`).join('');
    const bots = Array.from({ length: state.playerCount - 1 }, (_, i) => i + 1);
    return `
      <div class="flex flex-col gap-3.5 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex items-center gap-1.5">${pills}<button data-action="ch-new" class="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold">New Game</button></div>
        </div>
        ${renderOvalTable({
          seats: bots.map(b => ({ seatIdx: b, name: `Bot ${b}`, sub: `${state.hands[b]?.length || 0} cards`, active: state.phase === 'play' && state.turn === b })),
          centerHtml: `<div class="flex flex-col items-center gap-1"><div class="text-xs font-bold text-amber-300">PILE: ${state.pile.length} FACE-DOWN</div>${state.pile.length ? renderCard(state.pile[0], { small: true, faceDown: true }) : '<span class="text-xs text-slate-400 italic">Empty pile</span>'}</div>`
        })}
        <div class="flex flex-col items-center gap-2.5">
          <div class="flex flex-wrap justify-center card-overlap min-h-[94px] items-center">
            ${(state.hands[0] || []).map((c, i) => renderCard(c, { playable: state.phase === 'play' && state.turn === 0, selected: state.selected.has(i), action: 'ch-sel', idx: i })).join('')}
          </div>
          <div class="flex gap-2">
            ${state.phase === 'idle' || state.phase === 'done' ? `<button data-action="ch-new" class="px-6 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold">Deal New Game</button>`
              : state.phase === 'challenge' ? `<button data-action="ch-bs" class="px-5 py-2 rounded-xl bg-rose-600 text-white text-sm font-bold">🚨 CALL BS!</button><button data-action="ch-trust" class="px-5 py-2 rounded-xl bg-emerald-600 text-white text-sm font-bold">Trust & Continue</button>`
              : state.turn === 0 ? `<button data-action="ch-play" ${!state.selected.size ? 'disabled' : ''} class="px-5 py-2 rounded-xl ${state.selected.size ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-500'} text-sm font-bold">Claim ${state.selected.size || 0}× ${RANK_LABEL[state.targetRank]}</button>`
              : '<span class="text-xs text-slate-400 italic">Bots playing...</span>'}
          </div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
