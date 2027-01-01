// Love Letter — 16-Card Deduction & Elimination (Guard, Priest, Baron, Handmaid, Prince, King, Countess, Princess)
import { Sound } from '../core/sound.js';
import { shuffle } from '../core/cards.js';
import {
  recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics,
  renderOvalTable, animateDeal, animateCardFlight
} from '../core/ui.js';

export const meta = {
  id: 'loveletter',
  name: 'Love Letter',
  icon: '💌',
  badge: 'Bayesian Deduction AI',
  sub: '2P–4P 16-card deduction • Guard, Priest, Baron, Handmaid, Prince, King, Countess, Princess',
  algo: 'Card-Counting Unseen-Pool Probability & Expected-Elimination Solver',
  rules: 'Each turn draw 1 card and play 1 of your 2 cards. Guard (1) guesses a rival\'s card (2–8); Priest (2) peeks; Baron (3) compares hands (lower is out); Handmaid (4) grants immunity; Prince (5) forces discard; King (6) trades hands; Countess (7) must be played with King/Prince; Princess (8) loses if discarded. Last survivor or highest card when deck empties wins!'
};

export const engine = (() => {
  const ROLES = {
    1: { name: 'Guard',    icon: '🛡️', cnt: 5, bg: 'from-slate-500 to-slate-800 border-slate-300', desc: 'Guess rival card (2–8)' },
    2: { name: 'Priest',   icon: '👁️', cnt: 2, bg: 'from-sky-500 to-blue-800 border-sky-300', desc: 'Peek at rival hand' },
    3: { name: 'Baron',    icon: '⚔️', cnt: 2, bg: 'from-amber-500 to-orange-800 border-amber-300', desc: 'Compare hands; low out' },
    4: { name: 'Handmaid', icon: '✨', cnt: 2, bg: 'from-emerald-500 to-teal-800 border-emerald-300', desc: 'Immune until next turn' },
    5: { name: 'Prince',   icon: '👑', cnt: 2, bg: 'from-indigo-500 to-purple-800 border-indigo-300', desc: 'Rival discards & draws' },
    6: { name: 'King',     icon: '🤴', cnt: 1, bg: 'from-yellow-500 to-amber-700 border-yellow-200', desc: 'Swap hands with rival' },
    7: { name: 'Countess', icon: '💎', cnt: 1, bg: 'from-fuchsia-500 to-pink-800 border-fuchsia-300', desc: 'Play if holding 5 or 6' },
    8: { name: 'Princess', icon: '👸', cnt: 1, bg: 'from-rose-500 to-red-800 border-rose-300', desc: 'Discard = instant out!' }
  };

  function renderLLCard(r, opts = {}) {
    const info = ROLES[r];
    return `<button ${opts.action ? `data-action="${opts.action}" data-idx="${opts.idx}"` : ''} class="w-24 h-34 sm:w-28 sm:h-36 rounded-xl bg-gradient-to-b ${info.bg} border-2 text-white p-2 flex flex-col items-center justify-between shadow-lg ${opts.playable ? 'hover:-translate-y-2 cursor-pointer transition' : 'opacity-80'}">
      <div class="flex justify-between w-full text-xs font-black"><span>${r}</span><span>${info.name}</span></div>
      <div class="text-3xl leading-none my-1">${info.icon}</div>
      <div class="text-[9px] text-center leading-tight opacity-90">${info.desc}</div>
    </button>`;
  }

  let state = {
    playerCount: 4, seats: [], deck: [], burn: null, discards: [], turn: 0,
    phase: 'idle', status: 'Click Deal Round to play Love Letter.', timer: null
  };

  function alive() { return state.seats.filter(s => !s.out); }
  function nextAlive(from) {
    const n = state.seats.length;
    for (let k = 1; k <= n; k++) { const i = (from + k) % n; if (!state.seats[i].out) return i; }
    return 0;
  }

  function newGame(n = state.playerCount) {
    clearTimeout(state.timer); clearHint();
    state.playerCount = Math.max(2, Math.min(4, Number(n) || 4));
    const cards = [];
    for (const [r, info] of Object.entries(ROLES)) for (let k = 0; k < info.cnt; k++) cards.push(Number(r));
    const deck = shuffle(cards);
    state.burn = deck.pop();
    state.seats = Array.from({ length: state.playerCount }, (_, i) => ({
      idx: i, name: i === 0 ? 'You' : `Bot ${i}`, hand: [deck.pop()], out: false, immune: false, known: null
    }));
    state.deck = deck; state.discards = []; state.turn = 0; state.phase = 'play';
    state.seats[0].hand.push(state.deck.pop());
    state.status = 'Your turn! Choose 1 of your 2 cards to play.';
    Sound.deal(); renderActiveGame(); animateDeal(state.playerCount, 1);
  }

  function mostLikelyUnseenRole(mySeat) {
    const counts = { 2: 2, 3: 2, 4: 2, 5: 2, 6: 1, 7: 1, 8: 1 };
    for (const r of state.discards) if (counts[r]) counts[r]--;
    for (const r of state.seats[mySeat].hand) if (counts[r]) counts[r]--;
    return Number(Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0]);
  }

  function checkEnd() {
    const surv = alive();
    if (surv.length <= 1 || state.deck.length === 0) {
      state.phase = 'done';
      surv.sort((a, b) => (b.hand[0] || 0) - (a.hand[0] || 0));
      const w = surv[0];
      state.status = `💌 ${w.name} wins the round with ${ROLES[w.hand[0]]?.name} (${w.hand[0]})!`;
      recordResult('loveletter', w.idx === 0 ? 'win' : 'loss');
      if (w.idx === 0) Sound.win(); else Sound.lose();
      pushLog(`Love Letter: ${state.status}`);
      renderActiveGame();
      return true;
    }
    return false;
  }

  function playRole(seatIdx, cardIdx) {
    if (state.phase !== 'play' || state.turn !== seatIdx) return;
    const s = state.seats[seatIdx];
    // Countess rule: must play Countess if holding King (6) or Prince (5)
    if (s.hand.includes(7) && (s.hand.includes(5) || s.hand.includes(6)) && s.hand[cardIdx] !== 7) {
      if (seatIdx === 0) { state.status = 'Countess rule: You must play Countess (7) when holding King or Prince!'; renderActiveGame(); }
      return;
    }
    const r = s.hand.splice(cardIdx, 1)[0];
    state.discards.push(r);
    s.immune = false;
    Sound.card(); animateCardFlight(seatIdx, `${r}${ROLES[r].icon}`, r === 8);

    const targets = alive().filter(o => o.idx !== seatIdx && !o.immune);
    const tgt = targets.length ? targets[0] : null;
    let msg = `${s.name} played ${ROLES[r].name} (${r})`;

    if (r === 8) {
      s.out = true; msg += ' and eliminated themselves!';
    } else if (r === 4) {
      s.immune = true; msg += ' — immune until next turn.';
    } else if (r === 1 && tgt) {
      const guess = tgt.known && tgt.known > 1 ? tgt.known : mostLikelyUnseenRole(seatIdx);
      if (tgt.hand[0] === guess) {
        tgt.out = true; state.discards.push(tgt.hand.pop());
        msg += ` guessing ${ROLES[guess].name} on ${tgt.name} — HIT! ${tgt.name} is OUT!`;
        Sound.win();
      } else {
        msg += ` guessing ${ROLES[guess].name} on ${tgt.name} (missed).`;
      }
    } else if (r === 2 && tgt) {
      if (seatIdx === 0) msg += ` and saw ${tgt.name} holds ${ROLES[tgt.hand[0]].name} (${tgt.hand[0]})!`;
      else { tgt.known = tgt.hand[0]; msg += ` and peeked at ${tgt.name}.`; }
    } else if (r === 3 && tgt) {
      const myV = s.hand[0], tV = tgt.hand[0];
      if (myV > tV) { tgt.out = true; state.discards.push(tgt.hand.pop()); msg += ` vs ${tgt.name} — ${tgt.name} (${tV}) is OUT!`; }
      else if (tV > myV) { s.out = true; state.discards.push(s.hand.pop()); msg += ` vs ${tgt.name} — ${s.name} (${myV}) is OUT!`; }
      else msg += ` vs ${tgt.name} — Tie!`;
    } else if (r === 5 && tgt) {
      const disc = tgt.hand.pop(); state.discards.push(disc);
      if (disc === 8) { tgt.out = true; msg += ` forcing ${tgt.name} to discard Princess — OUT!`; }
      else { tgt.hand.push(state.deck.length ? state.deck.pop() : state.burn); msg += ` forcing ${tgt.name} to discard ${ROLES[disc].name} & redraw.`; }
    } else if (r === 6 && tgt) {
      [s.hand[0], tgt.hand[0]] = [tgt.hand[0], s.hand[0]];
      msg += ` and swapped hands with ${tgt.name}!`;
    }

    pushLog(msg);
    if (checkEnd()) return;

    state.turn = nextAlive(seatIdx);
    const nxt = state.seats[state.turn];
    nxt.immune = false;
    nxt.hand.push(state.deck.pop());
    state.status = nxt.idx === 0 ? `${msg} • Your turn!` : `${msg} • ${nxt.name} thinking...`;
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBot, 720);
  }

  function bestIdx(seatIdx) {
    const h = state.seats[seatIdx].hand;
    if (h.includes(7) && (h.includes(5) || h.includes(6))) return h.indexOf(7);
    if (h[0] === 8) return 1;
    if (h[1] === 8) return 0;
    // Prefer Handmaid (4) or Guard (1), avoid playing high cards unless Baron with >= 5
    const score = (i) => {
      const r = h[i], other = h[1 - i];
      if (r === 4) return 90;
      if (r === 1) return 80;
      if (r === 2) return 70;
      if (r === 3) return other >= 5 ? 85 : 20;
      return 50 - r * 4;
    };
    return score(0) >= score(1) ? 0 : 1;
  }

  function runBot() { if (state.phase === 'play' && state.turn !== 0) playRole(state.turn, bestIdx(state.turn)); }

  function updateBrain() {
    setBrainMetrics(`
      <div class="grid grid-cols-2 gap-2">
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-emerald-300">${state.deck.length}</div><div class="text-[10px] text-slate-400">Deck Remaining</div></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-amber-300">${alive().length} / ${state.playerCount}</div><div class="text-[10px] text-slate-400">Survivors</div></div>
      </div>
    `);
  }

  function getHint() {
    if (state.phase !== 'play') return { html: 'Click <strong>Deal Round</strong>.' };
    if (state.turn !== 0) return { html: 'Wait for bots.' };
    const i = bestIdx(0);
    const r = state.seats[0].hand[i];
    return { html: `Optimal play: <strong>${ROLES[r].name} (${r})</strong>.`, cardIdx: i };
  }

  function botPlayTurn() {
    if (state.phase !== 'play') { newGame(); return; }
    if (state.turn === 0) playRole(0, bestIdx(0));
  }

  function onAction(act, idx) {
    if (act === 'll-new') newGame();
    else if (act === 'll-seats') newGame(idx);
    else if (act === 'll-play') playRole(0, idx);
  }

  function render() {
    const me = state.seats[0] || { hand: [], out: false };
    const bots = state.seats.slice(1);
    const pills = [2, 3, 4].map(n => `<button data-action="ll-seats" data-idx="${n}" class="px-2 py-1 rounded text-[11px] font-bold ${state.playerCount === n ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}">${n}P</button>`).join('');
    return `
      <div class="flex flex-col gap-3.5 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex items-center gap-1.5">${pills}<button data-action="ll-new" class="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold">New Round</button></div>
        </div>
        ${renderOvalTable({
          seats: bots.map(b => ({
            seatIdx: b.idx, name: b.name,
            badge: b.out ? '<span class="px-1 rounded bg-rose-600 text-white text-[9px] font-black">OUT</span>' : (b.immune ? '<span class="px-1 rounded bg-emerald-500 text-slate-950 text-[9px] font-black">✨</span>' : ''),
            sub: b.out ? 'Eliminated' : (state.phase === 'done' && b.hand[0] ? `${ROLES[b.hand[0]].icon} ${ROLES[b.hand[0]].name} (${b.hand[0]})` : '1 hidden card'),
            active: !b.out && state.phase === 'play' && state.turn === b.idx, dim: b.out
          })),
          centerHtml: `<div class="text-center"><div class="text-xs font-bold text-amber-300">DECK: ${state.deck.length} · DISCARDS (${state.discards.length})</div><div class="text-[11px] text-slate-200 mt-1">${state.discards.slice(-6).map(r => `${ROLES[r].icon}${r}`).join(' ') || 'None yet'}</div></div>`
        })}
        <div class="flex flex-col items-center gap-2.5">
          <div class="flex gap-3 min-h-[144px] items-center">
            ${me.out ? '<div class="px-4 py-2 rounded-xl bg-rose-950/70 border border-rose-500/40 text-rose-200 text-xs font-bold">Eliminated this round!</div>'
              : me.hand.map((r, i) => renderLLCard(r, { playable: state.phase === 'play' && state.turn === 0, action: state.phase === 'play' && state.turn === 0 ? 'll-play' : '', idx: i })).join('')}
          </div>
          ${state.phase !== 'play' ? `<button data-action="ll-new" class="px-6 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold">Deal New Round</button>` : ''}
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
