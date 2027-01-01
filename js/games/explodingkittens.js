// Exploding Kittens — 2P-5P Oval Table, N-1 Bombs, Defuse Re-Insert, Attack, Skip, See the Future, Shuffle, Favor, Nope & Cat Pairs
import { Sound } from '../core/sound.js';
import { shuffle } from '../core/cards.js';
import {
  recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics,
  renderOvalTable, animateDeal, animateCardFlight, triggerTableShake
} from '../core/ui.js';

export const meta = {
  id: 'explodingkittens',
  name: 'Exploding Kittens',
  icon: '💣',
  badge: 'Bomb-Risk EV AI',
  sub: '2P–5P Russian-roulette party card game • Defuse, Attack, Skip, See the Future & Nope',
  algo: 'Exact Bomb-Draw Risk & Peek-Memory Survival EV Solver',
  rules: 'Play as many action cards as you want, then Draw 1 card to end your turn. If you draw an Exploding Kitten without a Defuse, you explode and are locked out! Defuse lets you secretly re-insert the bomb anywhere in the deck. Play Attack (pass 2 turns), Skip, See the Future (peek top 3), Shuffle, Favor (steal a card), Nope (cancel an action), or 2 matching Cats to steal a random card. Last survivor wins!'
};

export const engine = (() => {
  const CARDS = {
    bomb:   { name: 'Exploding Kitten', icon: '💣', bg: 'from-rose-600 to-red-900 border-rose-400 text-white', desc: 'Explode unless Defused!' },
    defuse: { name: 'Defuse',           icon: '🔧', bg: 'from-emerald-500 to-teal-800 border-emerald-300 text-white', desc: 'Save & re-insert Bomb' },
    attack: { name: 'Attack (2×)',      icon: '⚡', bg: 'from-amber-500 to-orange-700 border-amber-300 text-slate-950', desc: 'End turn, next takes 2' },
    skip:   { name: 'Skip',             icon: '⏭️', bg: 'from-sky-500 to-blue-700 border-sky-300 text-white', desc: 'End turn without draw' },
    future: { name: 'See Future',       icon: '🔮', bg: 'from-fuchsia-500 to-purple-800 border-fuchsia-300 text-white', desc: 'Peek top 3 deck cards' },
    shuffle:{ name: 'Shuffle',          icon: '🔀', bg: 'from-indigo-500 to-slate-800 border-indigo-300 text-white', desc: 'Shuffle the draw pile' },
    favor:  { name: 'Favor',            icon: '🎁', bg: 'from-pink-500 to-rose-700 border-pink-300 text-white', desc: 'Steal a card from rival' },
    nope:   { name: 'Nope',             icon: '🚫', bg: 'from-red-700 to-slate-900 border-red-400 text-white', desc: 'Cancel Attack/Favor' },
    taco:   { name: 'Taco Cat',         icon: '🌮', bg: 'from-yellow-300 to-amber-500 border-yellow-200 text-slate-950', desc: 'Pair = Steal random' },
    melon:  { name: 'Cattermelon',      icon: '🍉', bg: 'from-lime-400 to-emerald-600 border-lime-200 text-slate-950', desc: 'Pair = Steal random' },
    beard:  { name: 'Beard Cat',        icon: '🧔', bg: 'from-orange-300 to-amber-600 border-orange-200 text-slate-950', desc: 'Pair = Steal random' }
  };
  const CAT_TYPES = new Set(['taco', 'melon', 'beard']);

  function renderEKCard(type, opts = {}) {
    const info = CARDS[type];
    const sz = opts.small ? 'w-14 h-20 text-[9px]' : 'w-20 h-28 sm:w-24 sm:h-32 text-[10px]';
    return `<button ${opts.action ? `data-action="${opts.action}" data-idx="${opts.idx}"` : ''} class="${sz} rounded-xl bg-gradient-to-b ${info.bg} border-2 p-1.5 flex flex-col items-center justify-between shadow-lg ${opts.playable ? 'hover:-translate-y-2 cursor-pointer transition' : 'opacity-90'}">
      <div class="font-black leading-tight text-center truncate w-full">${info.name}</div>
      <div class="${opts.small ? 'text-xl' : 'text-3xl'} leading-none">${info.icon}</div>
      <div class="text-[8px] leading-tight text-center opacity-90">${opts.small ? '' : info.desc}</div>
    </button>`;
  }

  let state = {
    playerCount: 4, seats: [], deck: [], discard: [], turn: 0, turnsLeft: 1,
    phase: 'idle', peek: null, status: 'Click Deal Game to play Exploding Kittens!', timer: null
  };

  function alive() { return state.seats.filter(s => !s.dead); }
  function nextAlive(from) {
    const n = state.seats.length;
    for (let k = 1; k <= n; k++) { const i = (from + k) % n; if (!state.seats[i].dead) return i; }
    return 0;
  }
  function bombProb() {
    if (!state.deck.length) return 0;
    return state.deck.filter(c => c === 'bomb').length / state.deck.length;
  }

  function newGame(n = state.playerCount) {
    clearTimeout(state.timer); clearHint();
    state.playerCount = Math.max(2, Math.min(5, Number(n) || 4));
    const base = [
      ...Array(4).fill('attack'), ...Array(4).fill('skip'), ...Array(5).fill('future'),
      ...Array(4).fill('shuffle'), ...Array(4).fill('favor'), ...Array(4).fill('nope'),
      ...Array(4).fill('taco'), ...Array(4).fill('melon'), ...Array(4).fill('beard')
    ];
    let pool = shuffle(base);
    state.seats = Array.from({ length: state.playerCount }, (_, i) => ({
      idx: i, name: i === 0 ? 'You' : `Bot ${i}`,
      hand: ['defuse', ...pool.splice(0, 5)],
      dead: false, knownTopBomb: false
    }));
    // Insert N-1 Exploding Kittens + 1 extra Defuse into remaining deck
    state.deck = shuffle([...pool, ...Array(state.playerCount - 1).fill('bomb'), 'defuse']);
    state.discard = []; state.turn = 0; state.turnsLeft = 1; state.peek = null; state.phase = 'play';
    state.status = 'Your turn! Play action cards or click Draw Card to end your turn.';
    Sound.deal();
    pushLog(`Exploding Kittens (${state.playerCount}P) dealt — ${state.playerCount - 1} bombs in deck!`);
    renderActiveGame();
    animateDeal(state.playerCount, 2);
  }

  function checkWinner() {
    const surv = alive();
    if (surv.length <= 1) {
      state.phase = 'done';
      const w = surv[0];
      state.status = w ? (w.idx === 0 ? '🏆 You survived and won Exploding Kittens!' : `💥 ${w.name} is the last survivor!`) : 'Everyone exploded!';
      recordResult('explodingkittens', w && w.idx === 0 ? 'win' : 'loss');
      if (w && w.idx === 0) Sound.win(); else Sound.lose();
      renderActiveGame();
      return true;
    }
    return false;
  }

  function endSubTurn(seatIdx, passedAttack = false) {
    state.peek = null;
    if (passedAttack) {
      const nxt = nextAlive(seatIdx);
      state.turn = nxt;
      state.turnsLeft = state.turnsLeft > 1 ? state.turnsLeft + 1 : 2;
    } else if (state.turnsLeft > 1 && !state.seats[seatIdx].dead) {
      state.turnsLeft--;
      state.turn = seatIdx;
    } else {
      state.turn = nextAlive(seatIdx);
      state.turnsLeft = 1;
    }
    if (checkWinner()) return;
    const cur = state.seats[state.turn];
    state.status = cur.idx === 0
      ? `Your turn${state.turnsLeft > 1 ? ` (${state.turnsLeft} draws owed!)` : ''} — play actions or Draw.`
      : `${cur.name} thinking${state.turnsLeft > 1 ? ` (${state.turnsLeft} turns)` : ''}...`;
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBot, 720);
  }

  function tryBotNope(actorIdx, actionName) {
    for (const s of alive()) {
      if (s.idx === actorIdx) continue;
      const ni = s.hand.indexOf('nope');
      if (ni >= 0 && (actionName === 'attack' || actionName === 'favor') && Math.random() < 0.55) {
        s.hand.splice(ni, 1); state.discard.push('nope');
        animateCardFlight(s.idx, '🚫', true);
        pushLog(`🚫 ${s.name} played NOPE on ${state.seats[actorIdx].name}'s ${CARDS[actionName].name}!`);
        Sound.click();
        return true;
      }
    }
    return false;
  }

  function playCard(seatIdx, handIdx) {
    if (state.phase !== 'play' || state.turn !== seatIdx) return;
    const s = state.seats[seatIdx];
    const type = s.hand[handIdx];
    if (!type || type === 'defuse' || type === 'nope') return;

    // Cat pair check
    if (CAT_TYPES.has(type)) {
      const otherIdx = s.hand.findIndex((c, i) => c === type && i !== handIdx);
      if (otherIdx < 0) {
        if (seatIdx === 0) { state.status = `Need 2× ${CARDS[type].name} to steal a random card!`; renderActiveGame(); }
        return;
      }
      // Remove both cat cards
      const hi = Math.max(handIdx, otherIdx), lo = Math.min(handIdx, otherIdx);
      s.hand.splice(hi, 1); s.hand.splice(lo, 1);
      state.discard.push(type, type);
      const targets = alive().filter(o => o.idx !== seatIdx && o.hand.length > 0);
      if (targets.length) {
        const tgt = targets.sort((a, b) => b.hand.length - a.hand.length)[0];
        const stolen = tgt.hand.splice(Math.floor(Math.random() * tgt.hand.length), 1)[0];
        s.hand.push(stolen);
        pushLog(`${s.name} played 2× ${CARDS[type].name} and stole a card from ${tgt.name}!`);
      }
      Sound.card(); animateCardFlight(seatIdx, CARDS[type].icon, false);
      renderActiveGame(); return;
    }

    s.hand.splice(handIdx, 1);
    state.discard.push(type);
    Sound.card(); animateCardFlight(seatIdx, CARDS[type].icon, type === 'attack');

    if ((type === 'attack' || type === 'favor') && tryBotNope(seatIdx, type)) {
      state.status = `🚫 ${CARDS[type].name} was NOPED!`;
      renderActiveGame(); return;
    }

    if (type === 'skip') {
      pushLog(`${s.name} played Skip!`);
      endSubTurn(seatIdx, false);
    } else if (type === 'attack') {
      pushLog(`⚡ ${s.name} played Attack! Next player takes 2 turns.`);
      endSubTurn(seatIdx, true);
    } else if (type === 'shuffle') {
      state.deck = shuffle(state.deck);
      state.seats.forEach(x => { x.knownTopBomb = false; });
      state.peek = null;
      pushLog(`🔀 ${s.name} shuffled the deck.`);
      state.status = `${s.name} shuffled the draw pile.`;
      renderActiveGame();
    } else if (type === 'future') {
      const top3 = state.deck.slice(-3).reverse();
      pushLog(`🔮 ${s.name} peeked at the top 3 cards.`);
      if (seatIdx === 0) {
        state.peek = top3;
        state.status = `🔮 Top 3 cards (1st → 3rd): ${top3.map(c => `${CARDS[c].icon} ${CARDS[c].name}`).join(' · ')}`;
      } else {
        s.knownTopBomb = top3[0] === 'bomb';
      }
      renderActiveGame();
    } else if (type === 'favor') {
      const targets = alive().filter(o => o.idx !== seatIdx && o.hand.length > 0);
      if (targets.length) {
        const tgt = targets.sort((a, b) => b.hand.length - a.hand.length)[0];
        const giveIdx = tgt.hand.findIndex(c => c !== 'defuse');
        const stolen = tgt.hand.splice(giveIdx >= 0 ? giveIdx : 0, 1)[0];
        s.hand.push(stolen);
        pushLog(`🎁 ${s.name} took a Favor card from ${tgt.name}!`);
      }
      renderActiveGame();
    }
  }

  function drawCard(seatIdx) {
    if (state.phase !== 'play' || state.turn !== seatIdx) return;
    const s = state.seats[seatIdx];
    const card = state.deck.pop();
    state.peek = null;
    s.knownTopBomb = false;
    animateCardFlight(seatIdx, '', false, true);

    if (card === 'bomb') {
      const di = s.hand.indexOf('defuse');
      if (di >= 0) {
        s.hand.splice(di, 1); state.discard.push('defuse');
        Sound.win();
        if (seatIdx === 0) {
          state.phase = 'reinsert';
          state.status = '💣 You drew an Exploding Kitten and DEFUSED it! Choose where to re-insert the bomb:';
          pushLog('🔧 You defused an Exploding Kitten!');
          renderActiveGame(); return;
        }
        // Bot strategically re-inserts bomb near top (1st or 2nd) to trap next player!
        const pos = Math.max(0, state.deck.length - (Math.random() < 0.65 ? 0 : 1));
        state.deck.splice(pos, 0, 'bomb');
        pushLog(`🔧 ${s.name} DEFUSED an Exploding Kitten and secretly hid it back in the deck!`);
        endSubTurn(seatIdx, false);
        return;
      }
      // BOOM! Eliminated!
      s.dead = true; s.hand = [];
      triggerTableShake(); Sound.lose();
      pushLog(`💥 ${s.name} drew an Exploding Kitten with no Defuse and EXPLODED!`);
      state.status = `💥 ${s.name} EXPLODED and is locked out!`;
      endSubTurn(seatIdx, false);
      return;
    }

    if (card) s.hand.push(card);
    Sound.card();
    pushLog(`${s.name} drew safely (${state.deck.length} cards left).`);
    endSubTurn(seatIdx, false);
  }

  function reinsertBomb(posKey) {
    if (state.phase !== 'reinsert') return;
    const len = state.deck.length;
    let idx = len; // top = end of array (popped first)
    if (posKey === 'top') idx = len;
    else if (posKey === 'second') idx = Math.max(0, len - 1);
    else if (posKey === 'third') idx = Math.max(0, len - 2);
    else if (posKey === 'mid') idx = Math.floor(len / 2);
    else if (posKey === 'bottom') idx = 0;
    state.deck.splice(idx, 0, 'bomb');
    state.phase = 'play';
    pushLog(`💣 You secretly re-inserted the Exploding Kitten (${posKey}).`);
    endSubTurn(0, false);
  }

  function botChooseAction(seatIdx) {
    const s = state.seats[seatIdx];
    const pBomb = bombProb();
    const danger = s.knownTopBomb || pBomb >= 0.25 || (state.peek && state.peek[0] === 'bomb');
    // If danger, use Attack > Skip > Shuffle
    if (danger) {
      for (const act of ['attack', 'skip', 'shuffle']) {
        const i = s.hand.indexOf(act);
        if (i >= 0) return { type: 'play', idx: i };
      }
    }
    // Use See the Future when bomb odds >= 14%
    if (pBomb >= 0.14 && !s.knownTopBomb && !state.peek) {
      const fi = s.hand.indexOf('future');
      if (fi >= 0) return { type: 'play', idx: fi };
    }
    // Play Cat pairs or Favor opportunistically
    const fav = s.hand.indexOf('favor');
    if (fav >= 0) return { type: 'play', idx: fav };
    for (const ct of CAT_TYPES) {
      const first = s.hand.indexOf(ct);
      if (first >= 0 && s.hand.indexOf(ct, first + 1) >= 0) return { type: 'play', idx: first };
    }
    return { type: 'draw' };
  }

  function runBot() {
    if (state.phase !== 'play' || state.turn === 0) return;
    const dec = botChooseAction(state.turn);
    if (dec.type === 'play') {
      playCard(state.turn, dec.idx);
      if (state.phase === 'play' && state.turn !== 0) state.timer = setTimeout(runBot, 650);
    } else {
      drawCard(state.turn);
    }
  }

  function updateBrain() {
    const p = (bombProb() * 100).toFixed(1);
    const bombs = state.deck.filter(c => c === 'bomb').length;
    setBrainMetrics(`
      <div class="grid grid-cols-2 gap-2">
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold ${Number(p) >= 25 ? 'text-rose-400' : 'text-emerald-300'}">${p}%</div><div class="text-[10px] text-slate-400">Next-Draw Bomb Risk</div></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-amber-300">${bombs} / ${state.deck.length}</div><div class="text-[10px] text-slate-400">Bombs / Deck Left</div></div>
      </div>
    `);
  }

  function getHint() {
    if (state.phase === 'reinsert') return { html: 'Put the bomb on <strong>Top (1st)</strong> to immediately trap the next player!' };
    if (state.phase !== 'play') return { html: 'Click <strong>New Game</strong>.' };
    if (state.turn !== 0) return { html: 'Wait for bots.' };
    const dec = botChooseAction(0);
    if (dec.type === 'play') return { html: `Play <strong>${CARDS[state.seats[0].hand[dec.idx]].name}</strong> (bomb risk ${(bombProb() * 100).toFixed(1)}%).`, cardIdx: dec.idx };
    return { html: `Bomb risk is ${(bombProb() * 100).toFixed(1)}% — <strong>Draw Card</strong> and save your action cards.` };
  }

  function botPlayTurn() {
    if (state.phase === 'idle' || state.phase === 'done') { newGame(); return; }
    if (state.phase === 'reinsert') { reinsertBomb('top'); return; }
    if (state.turn !== 0) return;
    const dec = botChooseAction(0);
    if (dec.type === 'play') playCard(0, dec.idx);
    else drawCard(0);
  }

  function onAction(act, idx) {
    if (act === 'ek-new') newGame();
    else if (act === 'ek-seats') newGame(idx);
    else if (act === 'ek-play') playCard(0, idx);
    else if (act === 'ek-draw') drawCard(0);
    else if (act.startsWith('ek-ins-')) reinsertBomb(act.replace('ek-ins-', ''));
  }

  function render() {
    const me = state.seats[0] || { hand: [], dead: false };
    const bots = state.seats.slice(1);
    const pills = [2, 3, 4, 5].map(n => `<button data-action="ek-seats" data-idx="${n}" class="px-2 py-1 rounded text-[11px] font-bold ${state.playerCount === n ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}">${n}P</button>`).join('');
    const bombs = state.deck.filter(c => c === 'bomb').length;
    return `
      <div class="flex flex-col gap-3.5 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex items-center gap-1.5">${pills}<button data-action="ek-new" class="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold">New Game</button></div>
        </div>
        ${renderOvalTable({
          seats: bots.map(b => ({
            seatIdx: b.idx, name: b.name,
            badge: b.dead ? '<span class="px-1 rounded bg-rose-600 text-white text-[9px] font-black">💥 OUT</span>' : '',
            sub: b.dead ? '<span class="text-rose-400">Exploded</span>' : `${b.hand.length} cards`,
            active: !b.dead && state.phase === 'play' && state.turn === b.idx, dim: b.dead
          })),
          centerHtml: `
            <div class="flex flex-col items-center gap-2">
              <div class="px-3 py-0.5 rounded-full bg-slate-950/80 border border-rose-500/40 text-xs">💣 <strong>${bombs}</strong> Bombs · Deck <strong>${state.deck.length}</strong> (${(bombProb() * 100).toFixed(0)}%)</div>
              <div class="flex items-center gap-3">
                <button data-action="${state.phase === 'play' && state.turn === 0 ? 'ek-draw' : ''}" class="w-16 h-24 rounded-xl bg-gradient-to-br from-rose-700 to-slate-950 border-2 border-amber-400 flex flex-col items-center justify-center shadow-xl ${state.phase === 'play' && state.turn === 0 ? 'hover:scale-105 cursor-pointer transition' : ''}">
                  <span class="text-2xl">🐱</span><span class="text-[9px] font-black text-amber-300 mt-1">DRAW</span>
                </button>
                ${state.discard.length ? renderEKCard(state.discard[state.discard.length - 1], { small: true }) : ''}
              </div>
            </div>
          `
        })}
        <div class="flex flex-col items-center gap-2.5">
          ${state.peek ? `<div class="px-3 py-1.5 rounded-xl bg-fuchsia-950/80 border border-fuchsia-400/50 text-xs text-fuchsia-200 font-semibold">🔮 Peek (Top → 3rd): ${state.peek.map(c => `${CARDS[c].icon} ${CARDS[c].name}`).join(' → ')}</div>` : ''}
          ${state.phase === 'reinsert' ? `
            <div class="flex flex-wrap justify-center gap-2">
              <button data-action="ek-ins-top" class="px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold">💣 Top (1st)</button>
              <button data-action="ek-ins-second" class="px-3.5 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold">2nd from Top</button>
              <button data-action="ek-ins-third" class="px-3.5 py-2 rounded-xl bg-amber-700 text-white text-xs font-bold">3rd from Top</button>
              <button data-action="ek-ins-mid" class="px-3.5 py-2 rounded-xl bg-slate-700 text-white text-xs font-bold">Middle</button>
              <button data-action="ek-ins-bottom" class="px-3.5 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold">Bottom</button>
            </div>
          ` : `
            <div class="flex flex-wrap justify-center gap-1.5 min-h-[118px] items-center">
              ${me.dead ? '<div class="px-4 py-2 rounded-xl bg-rose-950/70 border border-rose-500/50 text-rose-200 text-xs font-bold">💥 You exploded! Remaining bots battle on...</div>'
                : me.hand.map((t, i) => renderEKCard(t, { playable: state.phase === 'play' && state.turn === 0 && t !== 'defuse' && t !== 'nope', action: state.phase === 'play' && state.turn === 0 ? 'ek-play' : '', idx: i })).join('')}
            </div>
            <div class="flex gap-2">
              ${state.phase === 'idle' || state.phase === 'done' ? `<button data-action="ek-new" class="px-6 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold">Deal New Game</button>`
                : state.turn === 0 && !me.dead ? `<button data-action="ek-draw" class="px-6 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-bold">Draw Card & End Turn (${(bombProb() * 100).toFixed(0)}% 💣)</button>`
                : '<span class="text-xs text-slate-400 italic">Bots playing...</span>'}
            </div>
          `}
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
