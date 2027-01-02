// Coup — 2P-5P Bluffing & Hidden-Influence Elimination (Duke, Assassin, Captain, Ambassador, Contessa + Challenge/Block)
import { Sound } from '../core/sound.js';
import { shuffle } from '../core/cards.js';
import {
  recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics,
  renderOvalTable, animateDeal, animateChipBet
} from '../core/ui.js';

export const meta = {
  id: 'coup',
  name: 'Coup',
  icon: '🗡️',
  badge: 'Bluff & Challenge EV',
  sub: '2P–5P hidden-role bluffing • Duke, Assassin, Captain, Contessa • Challenge lies!',
  algo: 'Role-Probability Bluff, Challenge & Influence-Preservation EV Solver',
  rules: 'Start with 2 hidden Influence cards and 2 Coins. Take Income (+1), Foreign Aid (+2, blockable by Duke), Tax (+3 as Duke), Steal (+2 as Captain), Assassinate (3 coins as Assassin, blockable by Contessa), or Coup (7 coins, unblockable). You can BLUFF any role — but if challenged and caught, you lose an Influence!'
};

export const engine = (() => {
  const ROLES = {
    duke:       { name: 'Duke',       icon: '👑', bg: 'from-fuchsia-600 to-purple-900 border-fuchsia-300', desc: 'Tax +3 / Block Aid' },
    assassin:   { name: 'Assassin',   icon: '🗡️', bg: 'from-slate-700 to-slate-950 border-rose-400', desc: 'Pay 3 → Assassinate' },
    captain:    { name: 'Captain',    icon: '⚓', bg: 'from-sky-600 to-blue-900 border-sky-300', desc: 'Steal 2 / Block Steal' },
    ambassador: { name: 'Ambassador', icon: '📜', bg: 'from-emerald-600 to-teal-900 border-emerald-300', desc: 'Swap deck / Block Steal' },
    contessa:   { name: 'Contessa',   icon: '🛡️', bg: 'from-rose-600 to-red-900 border-rose-300', desc: 'Block Assassination' }
  };

  let state = {
    playerCount: 4, seats: [], deck: [], turn: 0, phase: 'idle',
    pending: null, pickAction: null, status: 'Click New Game to play Coup.', timer: null
  };

  function alive() { return state.seats.filter(s => s.inf.length > 0); }
  function probActorHasRole(observerIdx, actorIdx, role) {
    const obs = state.seats[observerIdx];
    const actor = state.seats[actorIdx];
    if (!obs || !actor || !actor.inf.length) return 0;
    let knownRole = obs.inf.filter(r => r === role).length;
    let knownTotal = obs.inf.length;
    for (const s of state.seats) {
      knownRole += s.lost.filter(r => r === role).length;
      knownTotal += s.lost.length;
    }
    const k = Math.max(0, 3 - knownRole);
    const U = Math.max(1, 15 - knownTotal);
    const h = actor.inf.length;
    if (k === 0) return 0; // 100% caught bluff!
    if (U <= h) return 1;
    // Exact hypergeometric: 1 - C(U-k, h) / C(U, h)
    const pNone = h === 1
      ? Math.max(0, U - k) / U
      : (Math.max(0, U - k) * Math.max(0, U - k - 1)) / (U * Math.max(1, U - 1));
    return Math.max(0, Math.min(1, 1 - pNone));
  }

  function deadCopiesOf(role) {
    return state.seats.reduce((sum, s) => sum + s.lost.filter(r => r === role).length, 0);
  }

  function nextAlive(from) {
    const n = state.seats.length;
    for (let k = 1; k <= n; k++) { const i = (from + k) % n; if (state.seats[i].inf.length > 0) return i; }
    return 0;
  }

  function newGame(n = state.playerCount) {
    clearTimeout(state.timer); clearHint();
    state.playerCount = Math.max(2, Math.min(5, Number(n) || 4));
    const deck = shuffle([...Array(3).fill('duke'), ...Array(3).fill('assassin'), ...Array(3).fill('captain'), ...Array(3).fill('ambassador'), ...Array(3).fill('contessa')]);
    state.seats = Array.from({ length: state.playerCount }, (_, i) => ({
      idx: i, name: i === 0 ? 'You' : `Bot ${i}`, coins: 2,
      inf: [deck.pop(), deck.pop()], lost: []
    }));
    state.deck = deck; state.turn = 0; state.pending = null; state.pickAction = null; state.phase = 'play';
    state.status = 'Your turn! Choose an action (you can bluff any role).';
    Sound.deal(); renderActiveGame(); animateDeal(state.playerCount, 2);
  }

  function loseInfluence(seat) {
    if (!seat.inf.length) return;
    const lost = seat.inf.pop();
    seat.lost.push(lost);
    pushLog(`💀 ${seat.name} lost ${ROLES[lost].name}! (${seat.inf.length} influence left)`);
    Sound.lose();
  }

  function checkWinner() {
    const surv = alive();
    if (surv.length <= 1) {
      state.phase = 'done';
      const w = surv[0];
      state.status = w ? (w.idx === 0 ? '🏆 You seized power and won Coup!' : `🗡️ ${w.name} is the last survivor!`) : 'Game over.';
      recordResult('coup', w && w.idx === 0 ? 'win' : 'loss');
      if (w && w.idx === 0) Sound.win(); else Sound.lose();
      renderActiveGame(); return true;
    }
    return false;
  }

  function advanceTurn() {
    state.pending = null;
    if (checkWinner()) return;
    state.turn = nextAlive(state.turn);
    state.phase = 'play';
    state.status = state.turn === 0 ? 'Your turn! Choose an action.' : `${state.seats[state.turn].name} deciding...`;
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBot, 720);
  }

  function executeResolvedAction(actor, act, tgt) {
    if (act === 'income') { actor.coins += 1; pushLog(`${actor.name} took Income (+1).`); }
    else if (act === 'aid') { actor.coins += 2; pushLog(`${actor.name} took Foreign Aid (+2).`); }
    else if (act === 'tax') { actor.coins += 3; pushLog(`👑 ${actor.name} taxed +3 (Duke).`); }
    else if (act === 'steal' && tgt) {
      const amt = Math.min(2, tgt.coins); tgt.coins -= amt; actor.coins += amt;
      pushLog(`⚓ ${actor.name} stole ${amt} coins from ${tgt.name} (Captain).`);
    } else if (act === 'assassinate' && tgt) {
      pushLog(`🗡️ ${actor.name} assassinated ${tgt.name}!`);
      loseInfluence(tgt);
    } else if (act === 'coup' && tgt) {
      actor.coins -= 7; animateChipBet(actor.idx, 7);
      pushLog(`💥 ${actor.name} launched an unblockable COUP on ${tgt.name}!`);
      loseInfluence(tgt);
    }
    Sound.chip();
    advanceTurn();
  }

  function declareAction(seatIdx, act, explicitTgtIdx = null) {
    if (state.phase !== 'play' || state.turn !== seatIdx) return;
    const actor = state.seats[seatIdx];
    const rivals = alive().filter(s => s.idx !== seatIdx);
    const defaultTgt = [...rivals].sort((a, b) => b.inf.length - a.inf.length || b.coins - a.coins)[0];

    if (actor.coins >= 10 && act !== 'coup') {
      if (seatIdx === 0) { state.status = '10+ coins: You MUST launch a Coup!'; renderActiveGame(); }
      return;
    }
    if (act === 'coup' && actor.coins < 7) return;
    if (act === 'assassinate' && actor.coins < 3) return;

    // Interactive rival target picker for human when >1 rival is alive
    const needsTarget = act === 'steal' || act === 'assassinate' || act === 'coup';
    if (seatIdx === 0 && needsTarget && explicitTgtIdx === null && rivals.length > 1) {
      state.pickAction = act;
      state.phase = 'pick-target';
      state.status = `Choose which rival to target with ${act.toUpperCase()}:`;
      Sound.click();
      renderActiveGame();
      return;
    }
    const tgt = explicitTgtIdx !== null ? state.seats[explicitTgtIdx] : defaultTgt;

    if (act === 'coup') {
      executeResolvedAction(actor, 'coup', tgt); return;
    }
    if (act === 'income') { executeResolvedAction(actor, 'income', null); return; }
    if (act === 'assassinate') {
      actor.coins -= 3; animateChipBet(seatIdx, 3);
    }

    const claimRole = act === 'tax' ? 'duke' : act === 'steal' ? 'captain' : act === 'assassinate' ? 'assassin' : null;
    // If bot acts with a claimable/blockable action, give user a Challenge/Allow prompt!
    if (seatIdx !== 0 && state.seats[0].inf.length > 0 && claimRole) {
      state.pending = { actorIdx: seatIdx, act, claimRole, tgtIdx: tgt?.idx ?? 0 };
      state.phase = 'respond';
      state.status = `${actor.name} claims ${ROLES[claimRole].name} (${act.toUpperCase()})! Challenge or Allow?`;
      renderActiveGame(); return;
    }
    // User acted with a claim: bots challenge using exact hypergeometric card-counting!
    if (seatIdx === 0 && claimRole) {
      const challenger = rivals.find(b => {
        const pHas = probActorHasRole(b.idx, 0, claimRole);
        if (pHas === 0) return true; // 100% proven lie!
        const thresh = act === 'assassinate' && tgt?.idx === b.idx ? 0.36 : 0.22;
        return pHas < thresh && Math.random() < 0.65;
      });
      if (challenger) {
        if (actor.inf.includes(claimRole)) {
          pushLog(`✅ ${challenger.name} challenged your ${ROLES[claimRole].name} — you PROVED it!`);
          loseInfluence(challenger);
          executeResolvedAction(actor, act, tgt); return;
        } else {
          pushLog(`🚨 ${challenger.name} caught your ${ROLES[claimRole].name} BLUFF!`);
          loseInfluence(actor);
          advanceTurn(); return;
        }
      }
    }
    executeResolvedAction(actor, act, tgt);
  }

  function respondUser(choice) {
    if (state.phase !== 'respond' || !state.pending) return;
    const { actorIdx, act, claimRole, tgtIdx } = state.pending;
    const actor = state.seats[actorIdx];
    const tgt = state.seats[tgtIdx];
    if (choice === 'challenge') {
      if (actor.inf.includes(claimRole)) {
        pushLog(`❌ You challenged ${actor.name}'s ${ROLES[claimRole].name} — they HAD IT!`);
        loseInfluence(state.seats[0]);
        executeResolvedAction(actor, act, tgt);
      } else {
        pushLog(`🚨 You CAUGHT ${actor.name}'s ${ROLES[claimRole].name} bluff!`);
        loseInfluence(actor); Sound.win();
        advanceTurn();
      }
    } else if (choice === 'block' && act === 'assassinate') {
      pushLog(`🛡️ You blocked ${actor.name}'s Assassination with Contessa!`);
      Sound.click(); advanceTurn();
    } else {
      executeResolvedAction(actor, act, tgt);
    }
  }

  function bestAction(seatIdx) {
    const s = state.seats[seatIdx];
    if (s.coins >= 7) return 'coup';
    if (s.inf.includes('duke')) return 'tax';
    if (s.inf.includes('assassin') && s.coins >= 3) return 'assassinate';
    if (s.inf.includes('captain') && alive().some(o => o.idx !== seatIdx && o.coins >= 2)) return 'steal';
    // Only bluff Duke if fewer than 2 Dukes are already dead!
    if (deadCopiesOf('duke') < 2 && Math.random() < 0.38) return 'tax';
    return 'aid';
  }

  function runBot() { if (state.phase === 'play' && state.turn !== 0) declareAction(state.turn, bestAction(state.turn)); }

  function updateBrain() {
    const me = state.seats[0] || { coins: 0, inf: [] };
    const pHas = state.phase === 'respond' && state.pending?.claimRole
      ? (probActorHasRole(0, state.pending.actorIdx, state.pending.claimRole) * 100).toFixed(0) : null;
    setBrainMetrics(`
      <div class="grid grid-cols-2 gap-2">
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-amber-300">🪙 ${me.coins}</div><div class="text-[10px] text-slate-400">Your Coins (7 = Coup)</div></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold ${pHas !== null && Number(pHas) < 25 ? 'text-rose-400' : 'text-emerald-300'}">${pHas !== null ? `${pHas}%` : `${alive().length} / ${state.playerCount}`}</div><div class="text-[10px] text-slate-400">${pHas !== null ? 'P(Actor Has Role)' : 'Players Alive'}</div></div>
      </div>
    `);
  }

  function getHint() {
    if (state.phase === 'respond' && state.pending) {
      const p = probActorHasRole(0, state.pending.actorIdx, state.pending.claimRole);
      if (p === 0) return { html: `<strong>CHALLENGE!</strong> All 3 copies of ${ROLES[state.pending.claimRole].name} are accounted for — 100% bluff!` };
      if (state.pending.act === 'assassinate' && state.pending.tgtIdx === 0) {
        return { html: p < 0.30 ? `Only <strong>${(p * 100).toFixed(0)}%</strong> chance they hold Assassin — <strong>Challenge</strong> (or Block with Contessa)!` : `<strong>Block (Contessa)</strong> (${(p * 100).toFixed(0)}% chance they hold Assassin).` };
      }
      return { html: p < 0.24 ? `Only <strong>${(p * 100).toFixed(0)}%</strong> chance they hold ${ROLES[state.pending.claimRole].name} — <strong>Challenge</strong>!` : `<strong>Allow</strong> (${(p * 100).toFixed(0)}% chance they hold it).` };
    }
    if (state.phase !== 'play') return { html: 'Click <strong>New Game</strong>.' };
    if (state.turn !== 0) return { html: 'Wait for bots.' };
    return { html: `Optimal EV move: <strong>${bestAction(0).toUpperCase()}</strong>.` };
  }

  function botPlayTurn() {
    if (state.phase === 'idle' || state.phase === 'done') { newGame(); return; }
    if (state.phase === 'pick-target' && state.pickAction) {
      const act = state.pickAction;
      state.pickAction = null; state.phase = 'play';
      const bestRival = alive().filter(s => s.idx !== 0).sort((a, b) => b.inf.length - a.inf.length || b.coins - a.coins)[0];
      declareAction(0, act, bestRival ? bestRival.idx : null);
      return;
    }
    if (state.phase === 'respond') {
      respondUser(state.pending?.act === 'assassinate' && state.pending.tgtIdx === 0 ? 'block' : 'allow');
      return;
    }
    if (state.turn === 0) {
      const act = bestAction(0);
      const bestRival = alive().filter(s => s.idx !== 0).sort((a, b) => b.inf.length - a.inf.length || b.coins - a.coins)[0];
      declareAction(0, act, bestRival ? bestRival.idx : null);
    }
  }

  function onAction(act, idx) {
    if (act === 'cp-new') newGame();
    else if (act === 'cp-seats') newGame(idx);
    else if (act === 'cp-target' && state.phase === 'pick-target' && state.pickAction) {
      const chosen = state.pickAction;
      state.pickAction = null; state.phase = 'play';
      declareAction(0, chosen, idx);
    } else if (act === 'cp-cancel-target' && state.phase === 'pick-target') {
      state.pickAction = null; state.phase = 'play';
      state.status = 'Your turn! Choose an action.';
      Sound.click(); renderActiveGame();
    } else if (act.startsWith('cp-act-')) declareAction(0, act.replace('cp-act-', ''));
    else if (act === 'cp-challenge') respondUser('challenge');
    else if (act === 'cp-block') respondUser('block');
    else if (act === 'cp-allow') respondUser('allow');
  }

  function render() {
    const me = state.seats[0] || { coins: 0, inf: [], lost: [] };
    const bots = state.seats.slice(1);
    const pills = [2, 3, 4, 5].map(n => `<button data-action="cp-seats" data-idx="${n}" class="px-2 py-1 rounded text-[11px] font-bold ${state.playerCount === n ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}">${n}P</button>`).join('');
    return `
      <div class="flex flex-col gap-3.5 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex items-center gap-1.5">${pills}<button data-action="cp-new" class="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold">New Game</button></div>
        </div>
        ${renderOvalTable({
          seats: bots.map(b => ({
            seatIdx: b.idx, name: b.name,
            badge: !b.inf.length ? '<span class="px-1 rounded bg-rose-600 text-white text-[9px] font-black">OUT</span>' : '',
            sub: `🪙 ${b.coins} · ❤️ ${b.inf.length} ${b.lost.length ? `· 💀 ${b.lost.map(r => ROLES[r].icon).join('')}` : ''}`,
            active: b.inf.length > 0 && state.phase === 'play' && state.turn === b.idx, dim: !b.inf.length
          })),
          centerHtml: `<div class="text-xs font-bold text-amber-300">COURT TREASURY · 7 🪙 = UNBLOCKABLE COUP</div>`
        })}
        <div class="flex flex-col items-center gap-2.5">
          <div class="flex gap-3 items-center min-h-[96px]">
            ${me.inf.map(r => `<div class="w-24 h-28 rounded-xl bg-gradient-to-b ${ROLES[r].bg} border-2 text-white p-2 flex flex-col items-center justify-between shadow-lg"><span class="text-[11px] font-black">${ROLES[r].name}</span><span class="text-2xl">${ROLES[r].icon}</span><span class="text-[8px] text-center opacity-90">${ROLES[r].desc}</span></div>`).join('')}
            ${me.lost.map(r => `<div class="w-20 h-24 rounded-xl bg-slate-900/70 border border-rose-500/40 text-slate-500 p-2 flex flex-col items-center justify-center opacity-60"><span class="text-xl">${ROLES[r].icon}</span><span class="text-[9px] line-through">${ROLES[r].name}</span></div>`).join('')}
          </div>
          <div class="flex flex-wrap justify-center gap-1.5">
            ${state.phase === 'idle' || state.phase === 'done' ? `<button data-action="cp-new" class="px-6 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold">Start New Coup</button>`
              : state.phase === 'pick-target' ? `
                ${alive().filter(s => s.idx !== 0).map(r => `<button data-action="cp-target" data-idx="${r.idx}" class="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black">🎯 ${r.name} (🪙${r.coins} · ❤️${r.inf.length})</button>`).join('')}
                <button data-action="cp-cancel-target" class="px-3 py-2 rounded-xl bg-slate-700 text-white text-xs font-bold">Cancel</button>`
              : state.phase === 'respond' ? `
                <button data-action="cp-challenge" class="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold">🚨 Challenge Bluff</button>
                ${state.pending?.act === 'assassinate' && state.pending.tgtIdx === 0 ? `<button data-action="cp-block" class="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold">🛡️ Block (Contessa)</button>` : ''}
                <button data-action="cp-allow" class="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">Allow</button>`
              : state.turn === 0 && me.inf.length ? `
                <button data-action="cp-act-income" class="px-3 py-1.5 rounded-lg bg-slate-700 text-white text-xs font-bold">Income (+1)</button>
                <button data-action="cp-act-aid" class="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-bold">Foreign Aid (+2)</button>
                <button data-action="cp-act-tax" class="px-3 py-1.5 rounded-lg bg-fuchsia-700 text-white text-xs font-bold">👑 Tax +3</button>
                <button data-action="cp-act-steal" class="px-3 py-1.5 rounded-lg bg-sky-700 text-white text-xs font-bold">⚓ Steal 2</button>
                ${me.coins >= 3 ? `<button data-action="cp-act-assassinate" class="px-3 py-1.5 rounded-lg bg-rose-800 text-white text-xs font-bold">🗡️ Assassinate (3)</button>` : ''}
                ${me.coins >= 7 ? `<button data-action="cp-act-coup" class="px-3.5 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-black">💥 COUP (7)</button>` : ''}`
              : '<span class="text-xs text-slate-400 italic">Bots acting...</span>'}
          </div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
