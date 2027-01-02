// Unstable Unicorns — 2P-5P Build a 7-Unicorn Stable (Sabotage, Steal & Neigh Reaction Window)
import { Sound } from '../core/sound.js';
import { shuffle } from '../core/cards.js';
import {
  recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics,
  renderOvalTable, animateDeal, animateCardFlight
} from '../core/ui.js';

export const meta = {
  id: 'unstableunicorns',
  name: 'Unstable Unicorns',
  icon: '🦄',
  badge: 'Stable-EV + Neigh AI',
  sub: '2P–5P • First to 7 Unicorns wins • Play Magic, Steal & interactive Neigh reactions!',
  algo: 'Stable-Progress Tempo & Neigh-Threat EV Solver',
  rules: 'Start with 1 Baby Unicorn in your stable. On your turn, Draw 1 card and play 1 card (or Draw a 2nd card). Play Unicorns to reach 7 in your stable, or play Magic cards (Unicorn Poison, Change of Luck, Glitter Bomb, Targeted Destruction) to sabotage rivals. Any rival action can be canceled with Neigh!'
};

export const engine = (() => {
  const CARDS = {
    baby:    { name: 'Baby Unicorn',  icon: '🐣', type: 'unicorn', bg: 'from-pink-300 to-fuchsia-500 border-white text-slate-950', desc: '+1 Stable' },
    basic:   { name: 'Basic Unicorn', icon: '🦄', type: 'unicorn', bg: 'from-violet-400 to-indigo-700 border-violet-200 text-white', desc: '+1 Stable' },
    narwhal: { name: 'Narwhal',       icon: '🐬', type: 'unicorn', bg: 'from-cyan-400 to-blue-700 border-cyan-200 text-white', desc: '+1 Stable' },
    llama:   { name: 'Llamacorn',     icon: '🦙', type: 'unicorn', bg: 'from-amber-300 to-orange-600 border-amber-100 text-slate-950', desc: '+1 Stable' },
    poison:  { name: 'Unicorn Poison',icon: '☠️', type: 'magic',   bg: 'from-emerald-600 to-slate-900 border-emerald-300 text-white', desc: 'Destroy 1 rival' },
    steal:   { name: 'Unicorn Lasso', icon: '🤠', type: 'magic',   bg: 'from-amber-500 to-red-800 border-amber-200 text-white', desc: 'Steal 1 Unicorn' },
    luck:    { name: 'Change of Luck',icon: '🍀', type: 'magic',   bg: 'from-lime-400 to-green-700 border-lime-200 text-slate-950', desc: 'Draw 2 cards' },
    swap:    { name: 'Unfair Bargain',icon: '🔁', type: 'magic',   bg: 'from-sky-500 to-indigo-800 border-sky-200 text-white', desc: 'Swap hands w/ leader' },
    neigh:   { name: 'Neigh!',        icon: '🐴', type: 'instant', bg: 'from-rose-600 to-red-950 border-rose-300 text-white', desc: 'Cancel any play!' }
  };

  let state = {
    playerCount: 4, seats: [], deck: [], turn: 0, phase: 'idle', // idle | play | pick-target | neigh | done
    pending: null, pickCard: null, status: 'Click New Game to play Unstable Unicorns!', timer: null
  };

  function newGame(n = state.playerCount) {
    clearTimeout(state.timer); clearHint();
    state.playerCount = Math.max(2, Math.min(5, Number(n) || 4));
    const deck = shuffle([
      ...Array(14).fill('basic'), ...Array(6).fill('narwhal'), ...Array(6).fill('llama'),
      ...Array(5).fill('poison'), ...Array(4).fill('steal'), ...Array(5).fill('luck'),
      ...Array(3).fill('swap'), ...Array(8).fill('neigh')
    ]);
    state.seats = Array.from({ length: state.playerCount }, (_, i) => ({
      idx: i, name: i === 0 ? 'You' : `Bot ${i}`,
      stable: ['baby'], hand: deck.splice(0, 5)
    }));
    state.deck = deck;
    state.turn = 0; state.pending = null; state.pickCard = null; state.phase = 'play';
    state.status = 'Your turn! Play a Unicorn to grow your stable (goal: 7) or play Magic!';
    Sound.deal();
    pushLog(`Unstable Unicorns (${state.playerCount}P) dealt — first to 7 Unicorns wins!`);
    renderActiveGame();
    animateDeal(state.playerCount, 2);
  }

  function checkWin() {
    const w = state.seats.find(s => s.stable.length >= 7);
    if (w) {
      state.phase = 'done';
      state.status = w.idx === 0 ? '🏆 You built a 7-Unicorn stable and WON!' : `🦄 ${w.name} reached 7 Unicorns and won!`;
      recordResult('unstableunicorns', w.idx === 0 ? 'win' : 'loss');
      if (w.idx === 0) Sound.win(); else Sound.lose();
      renderActiveGame();
      return true;
    }
    return false;
  }

  function resolveCard(seatIdx, type, targetIdx = null) {
    const s = state.seats[seatIdx];
    const info = CARDS[type];
    const rivals = state.seats.filter(x => x.idx !== seatIdx && (type === 'swap' || x.stable.length > 0)).sort((a, b) => b.stable.length - a.stable.length);
    const chosen = targetIdx !== null ? state.seats[targetIdx] : rivals[0];
    if (info.type === 'unicorn') {
      s.stable.push(type);
      pushLog(`${info.icon} ${s.name} added ${info.name} to their stable (${s.stable.length}/7)!`);
    } else if (type === 'poison' && chosen && chosen.stable.length) {
      chosen.stable.pop();
      pushLog(`☠️ ${s.name} destroyed 1 Unicorn in ${chosen.name}'s stable!`);
    } else if (type === 'steal' && chosen && chosen.stable.length) {
      const got = chosen.stable.pop();
      s.stable.push(got);
      pushLog(`🤠 ${s.name} stole a Unicorn from ${chosen.name} (${s.stable.length}/7)!`);
    } else if (type === 'luck') {
      if (state.deck.length) s.hand.push(state.deck.pop());
      if (state.deck.length) s.hand.push(state.deck.pop());
      pushLog(`🍀 ${s.name} played Change of Luck and drew 2 cards!`);
    } else if (type === 'swap' && chosen) {
      const tmp = s.hand; s.hand = chosen.hand; chosen.hand = tmp;
      pushLog(`🔁 ${s.name} swapped hands with ${chosen.name}!`);
    }
    Sound.card();
    if (checkWin()) return;
    state.turn = (seatIdx + 1) % state.playerCount;
    if (state.deck.length) state.seats[state.turn].hand.push(state.deck.pop());
    state.status = state.turn === 0 ? 'Your turn! Play 1 card or Draw.' : `${state.seats[state.turn].name} thinking...`;
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBot, 640);
  }

  function playCard(seatIdx, handIdx, targetIdx = null) {
    if (state.phase !== 'play' || state.turn !== seatIdx) return;
    const s = state.seats[seatIdx];
    const type = s.hand[handIdx];
    if (!type || type === 'neigh') return;

    // Interactive rival target picker for human on targeted Magic cards
    const isTargeted = type === 'poison' || type === 'steal' || type === 'swap';
    if (seatIdx === 0 && isTargeted && targetIdx === null) {
      const eligible = state.seats.filter(x => x.idx !== 0 && (type === 'swap' || x.stable.length > 0));
      if (eligible.length > 1) {
        state.pickCard = { handIdx, type };
        state.phase = 'pick-target';
        state.status = `Choose which rival to target with ${CARDS[type].icon} ${CARDS[type].name}:`;
        Sound.click();
        renderActiveGame();
        return;
      }
      if (eligible.length === 1) targetIdx = eligible[0].idx;
    }

    s.hand.splice(handIdx, 1);
    animateCardFlight(seatIdx, CARDS[type].icon, CARDS[type].type === 'magic');

    // Interactive Neigh window for human when a bot plays!
    if (seatIdx !== 0 && state.seats[0].hand.includes('neigh')) {
      state.pending = { seatIdx, type, targetIdx };
      state.phase = 'neigh';
      state.status = `🐴 ${s.name} played ${CARDS[type].icon} ${CARDS[type].name}! Play Neigh! or Allow?`;
      renderActiveGame();
      return;
    }

    // Threat-weighted Bot Neigh: only Neigh lethal plays (winning Unicorn, Steal/Poison against leader/self)
    if (seatIdx === 0) {
      const mySt = s.stable.length;
      const highThreat = (CARDS[type].type === 'unicorn' && mySt >= 5) || type === 'steal' || type === 'poison' || (type === 'swap' && mySt >= 4);
      const nBot = state.seats.find(b => b.idx !== 0 && b.hand.includes('neigh') && (highThreat ? Math.random() < 0.72 : Math.random() < 0.12));
      if (nBot) {
        nBot.hand.splice(nBot.hand.indexOf('neigh'), 1);
        Sound.click();
        pushLog(`🐴 ${nBot.name} NEIGHED your ${CARDS[type].name}!`);
        state.turn = (seatIdx + 1) % state.playerCount;
        state.status = `🐴 ${nBot.name} Neighed your play!`;
        renderActiveGame();
        state.timer = setTimeout(runBot, 640);
        return;
      }
    }
    resolveCard(seatIdx, type, targetIdx);
  }

  function resolveNeigh(doNeigh) {
    if (state.phase !== 'neigh' || !state.pending) return;
    const { seatIdx, type, targetIdx } = state.pending;
    state.pending = null;
    state.phase = 'play';
    if (doNeigh) {
      const ni = state.seats[0].hand.indexOf('neigh');
      if (ni >= 0) state.seats[0].hand.splice(ni, 1);
      Sound.click();
      pushLog(`🐴 You NEIGHED ${state.seats[seatIdx].name}'s ${CARDS[type].name}!`);
      state.turn = (seatIdx + 1) % state.playerCount;
      state.status = state.turn === 0 ? 'Your turn!' : `${state.seats[state.turn].name} thinking...`;
      renderActiveGame();
      if (state.turn !== 0) state.timer = setTimeout(runBot, 640);
      return;
    }
    resolveCard(seatIdx, type, targetIdx);
  }

  function drawTurn(seatIdx) {
    if (state.phase !== 'play' || state.turn !== seatIdx) return;
    if (state.deck.length) state.seats[seatIdx].hand.push(state.deck.pop());
    Sound.card();
    state.turn = (seatIdx + 1) % state.playerCount;
    if (state.deck.length) state.seats[state.turn].hand.push(state.deck.pop());
    state.status = state.turn === 0 ? 'Your turn!' : `${state.seats[state.turn].name} thinking...`;
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBot, 600);
  }

  function bestUnicornPlay(seatIdx) {
    const s = state.seats[seatIdx];
    const rivals = state.seats.filter(x => x.idx !== seatIdx);
    const leader = [...rivals].sort((a, b) => b.stable.length - a.stable.length)[0];
    let bestIdx = -1, bestVal = -1e9;
    for (let i = 0; i < s.hand.length; i++) {
      const t = s.hand[i];
      if (t === 'neigh') continue;
      let val = 0;
      if (CARDS[t].type === 'unicorn') val = s.stable.length >= 6 ? 100 : 12;
      else if (t === 'steal' && leader && leader.stable.length > 0) val = s.stable.length >= 6 ? 100 : (16 + leader.stable.length * 2.5);
      else if (t === 'poison' && leader && leader.stable.length > 0) val = leader.stable.length >= 5 ? 24 : 9 + leader.stable.length;
      else if (t === 'luck') val = s.hand.length <= 2 ? 11 : 6;
      else if (t === 'swap' && leader) val = (leader.hand.length - s.hand.length) * 3.5;
      if (val > bestVal) { bestVal = val; bestIdx = i; }
    }
    return bestVal > 0 ? bestIdx : -1;
  }

  function runBot() {
    if (state.phase !== 'play' || state.turn === 0) return;
    const i = bestUnicornPlay(state.turn);
    if (i >= 0) playCard(state.turn, i);
    else drawTurn(state.turn);
  }

  function updateBrain() {
    const me = state.seats[0];
    const maxRival = Math.max(0, ...state.seats.slice(1).map(b => b.stable.length));
    setBrainMetrics(`
      <div class="grid grid-cols-2 gap-2">
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-fuchsia-300">${me ? me.stable.length : 0} / 7</div><div class="text-[10px] text-slate-400">Your Stable</div></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold ${maxRival >= 5 ? 'text-rose-400' : 'text-amber-300'}">${maxRival} / 7</div><div class="text-[10px] text-slate-400">Top Rival Threat</div></div>
      </div>
    `);
  }

  function getHint() {
    if (state.phase === 'neigh' && state.pending) {
      const actor = state.seats[state.pending.seatIdx];
      const urgent = actor.stable.length >= 5 || state.pending.type === 'steal' || state.pending.type === 'poison';
      return { html: urgent ? `High-impact play by ${actor.name} — hit <strong>Neigh!</strong>` : `Low threat — save your Neigh and click <strong>Allow</strong>.` };
    }
    if (state.phase !== 'play') return { html: 'Click <strong>New Game</strong>.' };
    const i = bestUnicornPlay(0);
    return i >= 0 ? { html: `Optimal tempo play: <strong>${CARDS[state.seats[0].hand[i]].name}</strong>!`, cardIdx: i } : { html: 'Click <strong>Draw Card</strong>.' };
  }

  function botPlayTurn() {
    if (state.phase === 'idle' || state.phase === 'done') { newGame(); return; }
    if (state.phase === 'pick-target' && state.pickCard) {
      const { handIdx, type } = state.pickCard;
      state.pickCard = null; state.phase = 'play';
      const top = state.seats.filter(x => x.idx !== 0 && (type === 'swap' || x.stable.length > 0)).sort((a, b) => b.stable.length - a.stable.length)[0];
      playCard(0, handIdx, top ? top.idx : null);
      return;
    }
    if (state.phase === 'neigh') {
      const actor = state.seats[state.pending.seatIdx];
      resolveNeigh(actor.stable.length >= 5 || state.pending.type === 'steal' || state.pending.type === 'poison');
      return;
    }
    if (state.turn !== 0) return;
    const i = bestUnicornPlay(0);
    if (i >= 0) {
      const t = state.seats[0].hand[i];
      const top = state.seats.filter(x => x.idx !== 0 && (t === 'swap' || x.stable.length > 0)).sort((a, b) => b.stable.length - a.stable.length)[0];
      playCard(0, i, top ? top.idx : null);
    } else drawTurn(0);
  }

  function onAction(a, idx) {
    if (a === 'uu-new') newGame();
    else if (a === 'uu-seats') newGame(idx);
    else if (a === 'uu-target' && state.phase === 'pick-target' && state.pickCard) {
      const { handIdx } = state.pickCard;
      state.pickCard = null; state.phase = 'play';
      playCard(0, handIdx, Number(idx));
    } else if (a === 'uu-cancel-target' && state.phase === 'pick-target') {
      state.pickCard = null; state.phase = 'play';
      state.status = 'Your turn! Play 1 card or Draw.';
      Sound.click(); renderActiveGame();
    } else if (a === 'uu-play') playCard(0, Number(idx));
    else if (a === 'uu-draw') drawTurn(0);
    else if (a === 'uu-neigh') resolveNeigh(true);
    else if (a === 'uu-allow') resolveNeigh(false);
  }

  function render() {
    const me = state.seats[0] || { hand: [], stable: [] };
    const bots = state.seats.slice(1);
    const pills = [2, 3, 4, 5].map(n => `<button data-action="uu-seats" data-idx="${n}" class="px-2 py-1 rounded text-[11px] font-bold ${state.playerCount === n ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}">${n}P</button>`).join('');
    return `
      <div class="flex flex-col gap-3 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex items-center gap-1.5">${pills}<button data-action="uu-new" class="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold">New Game</button></div>
        </div>
        ${renderOvalTable({
          seats: bots.map(b => ({ seatIdx: b.idx, name: b.name, sub: `🦄 ${b.stable.length}/7 · ${b.hand.length}c`, active: state.phase === 'play' && state.turn === b.idx })),
          centerHtml: state.phase === 'pick-target' && state.pickCard ? `
            <div class="flex flex-col items-center gap-2">
              <div class="text-xs font-bold text-amber-200">Target for ${CARDS[state.pickCard.type].icon} ${CARDS[state.pickCard.type].name}:</div>
              <div class="flex flex-wrap justify-center gap-1.5">
                ${state.seats.filter(x => x.idx !== 0 && (state.pickCard.type === 'swap' || x.stable.length > 0)).map(r => `<button data-action="uu-target" data-idx="${r.idx}" class="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black">🎯 ${r.name} (🦄${r.stable.length} · ${r.hand.length}c)</button>`).join('')}
                <button data-action="uu-cancel-target" class="px-2.5 py-1.5 rounded-xl bg-slate-700 text-white text-xs font-bold">Cancel</button>
              </div>
            </div>
          ` : state.phase === 'neigh' && state.pending ? `
            <div class="flex flex-col items-center gap-2">
              <div class="text-xs font-bold text-amber-200">${state.seats[state.pending.seatIdx].name} plays ${CARDS[state.pending.type].icon} ${CARDS[state.pending.type].name}!</div>
              <div class="flex gap-2">
                <button data-action="uu-neigh" class="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-black">🐴 NEIGH!</button>
                <button data-action="uu-allow" class="px-4 py-2 rounded-xl bg-slate-700 text-white text-xs font-bold">Allow</button>
              </div>
            </div>
          ` : `<div class="text-xs font-bold text-fuchsia-200">Your Stable: ${me.stable.map(u => CARDS[u].icon).join(' ')} (${me.stable.length}/7)</div>`
        })}
        <div class="flex flex-col items-center gap-2">
          <div class="flex flex-wrap justify-center gap-1.5 min-h-[104px] items-center">
            ${me.hand.map((t, i) => {
              const info = CARDS[t];
              const ok = state.phase === 'play' && state.turn === 0 && t !== 'neigh';
              return `<button data-action="${ok ? 'uu-play' : ''}" data-idx="${i}" class="w-20 h-26 py-1.5 px-1 rounded-xl bg-gradient-to-b ${info.bg} border-2 flex flex-col items-center justify-between shadow ${ok ? 'hover:-translate-y-1 cursor-pointer transition' : 'opacity-80'}"><span class="text-[9px] font-black text-center leading-tight">${info.name}</span><span class="text-2xl">${info.icon}</span><span class="text-[8px] text-center opacity-90">${info.desc}</span></button>`;
            }).join('')}
          </div>
          <div class="flex gap-2">
            ${state.phase === 'idle' || state.phase === 'done'
              ? `<button data-action="uu-new" class="px-6 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold">Deal New Game</button>`
              : state.turn === 0 && state.phase === 'play'
                ? `<button data-action="uu-draw" class="px-5 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold">Draw Extra Card & End Turn</button>`
                : '<span class="text-xs text-slate-400 italic">Bots playing...</span>'}
          </div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
