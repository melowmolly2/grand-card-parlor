// Sushi Go! — 2P-4P Simultaneous Card-Drafting Set Collection (Tempura, Sashimi, Dumpling, Maki, Nigiri, Wasabi, Pudding)
import { Sound } from '../core/sound.js';
import { shuffle } from '../core/cards.js';
import {
  recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics,
  renderOvalTable, animateDeal
} from '../core/ui.js';

export const meta = {
  id: 'sushigo',
  name: 'Sushi Go!',
  icon: '🍣',
  badge: 'Marginal-EV Draft AI',
  sub: '2P–4P pick-and-pass sushi drafting • 3 rounds • Tempura, Sashimi, Wasabi & Pudding',
  algo: 'Marginal Set-Completion & Wasabi Multiplier Drafting EV Solver',
  rules: 'Pick 1 sushi card from your hand and simultaneously pass the remaining hand left! Tempura (2 = 5 pts), Sashimi (3 = 10 pts), Dumplings (1/3/6/10/15), Nigiri (1/2/3 pts, 3× if played after Wasabi), Maki (most icons = +6 pts), and Pudding (+6 most / -6 fewest after Round 3).'
};

export const engine = (() => {
  const TYPES = {
    tempura:  { name: 'Tempura',  icon: '🍤', cnt: 14, bg: 'from-violet-500 to-purple-800 border-violet-300', desc: '2× = 5 pts' },
    sashimi:  { name: 'Sashimi',  icon: '🐟', cnt: 14, bg: 'from-lime-500 to-emerald-800 border-lime-300', desc: '3× = 10 pts' },
    dumpling: { name: 'Dumpling', icon: '🥟', cnt: 14, bg: 'from-sky-500 to-blue-800 border-sky-300', desc: '1/3/6/10/15' },
    maki2:    { name: 'Maki ×2',  icon: '🍙', cnt: 12, bg: 'from-rose-500 to-red-800 border-rose-300', desc: '2 Maki icons' },
    maki3:    { name: 'Maki ×3',  icon: '🍱', cnt: 8,  bg: 'from-red-600 to-rose-900 border-amber-300', desc: '3 Maki icons' },
    salmon:   { name: 'Salmon',   icon: '🍣', cnt: 10, bg: 'from-amber-400 to-orange-600 border-yellow-200', desc: '2 pts (×3 Wasabi)' },
    squid:    { name: 'Squid',    icon: '🦑', cnt: 6,  bg: 'from-yellow-400 to-amber-600 border-yellow-200', desc: '3 pts (×3 Wasabi)' },
    egg:      { name: 'Egg',      icon: '🥚', cnt: 6,  bg: 'from-amber-200 to-yellow-500 border-amber-100 text-slate-950', desc: '1 pt (×3 Wasabi)' },
    wasabi:   { name: 'Wasabi',   icon: '🟢', cnt: 6,  bg: 'from-emerald-400 to-green-700 border-emerald-200', desc: 'Next Nigiri ×3!' },
    pudding:  { name: 'Pudding',  icon: '🍮', cnt: 10, bg: 'from-pink-400 to-rose-600 border-pink-200', desc: 'Endgame +6/-6' }
  };

  function renderSushi(t, opts = {}) {
    const info = TYPES[t];
    const txt = info.bg.includes('text-slate-950') ? 'text-slate-950' : 'text-white';
    return `<button ${opts.action ? `data-action="${opts.action}" data-idx="${opts.idx}"` : ''} class="w-20 h-28 sm:w-22 sm:h-30 rounded-xl bg-gradient-to-b ${info.bg} border-2 ${txt} p-1.5 flex flex-col items-center justify-between shadow ${opts.playable ? 'hover:-translate-y-2 cursor-pointer transition' : ''}">
      <div class="text-[10px] font-black leading-tight text-center">${info.name}</div>
      <div class="text-2xl leading-none">${info.icon}</div>
      <div class="text-[8px] text-center leading-tight opacity-90">${info.desc}</div>
    </button>`;
  }

  function scoreTableau(tab) {
    let pts = 0, wasabiOpen = 0, dump = 0, temp = 0, sash = 0, maki = 0;
    for (const c of tab) {
      if (c === 'wasabi') wasabiOpen++;
      else if (c === 'egg' || c === 'salmon' || c === 'squid') {
        const base = c === 'squid' ? 3 : c === 'salmon' ? 2 : 1;
        if (wasabiOpen > 0) { pts += base * 3; wasabiOpen--; } else pts += base;
      } else if (c === 'tempura') temp++;
      else if (c === 'sashimi') sash++;
      else if (c === 'dumpling') dump++;
      else if (c === 'maki2') maki += 2;
      else if (c === 'maki3') maki += 3;
    }
    pts += Math.floor(temp / 2) * 5 + Math.floor(sash / 3) * 10;
    const dTable = [0, 1, 3, 6, 10, 15];
    pts += dTable[Math.min(5, dump)];
    return { pts, maki };
  }

  function marginalEV(tab, card, turnsLeft) {
    const before = scoreTableau(tab).pts;
    const after = scoreTableau([...tab, card]).pts;
    let ev = after - before;
    if (card === 'tempura' && tab.filter(c => c === 'tempura').length % 2 === 0 && turnsLeft >= 2) ev += 2.3;
    if (card === 'sashimi' && turnsLeft >= 3) ev += 3.0;
    if (card === 'wasabi' && turnsLeft >= 3) ev += 3.6;
    if (card === 'maki3') ev += 2.4;
    if (card === 'maki2') ev += 1.6;
    if (card === 'pudding') ev += 2.2;
    return ev;
  }

  let state = {
    playerCount: 4, seats: [], deck: [], round: 1, phase: 'idle',
    status: 'Click New Game to start Sushi Go! (3 Rounds).'
  };

  function makeDeckSG() {
    const d = [];
    for (const [k, info] of Object.entries(TYPES)) for (let i = 0; i < info.cnt; i++) d.push(k);
    return shuffle(d);
  }

  function dealRound() {
    const handSize = state.playerCount === 2 ? 10 : state.playerCount === 3 ? 9 : 8;
    for (const s of state.seats) {
      s.hand = state.deck.splice(0, handSize);
      s.tab = [];
    }
    state.phase = 'play';
    state.status = `Round ${state.round}/3 — Pick 1 sushi card to keep, then pass the rest!`;
    Sound.deal(); renderActiveGame(); animateDeal(state.playerCount, 2);
  }

  function newGame(n = state.playerCount) {
    clearHint();
    state.playerCount = Math.max(2, Math.min(4, Number(n) || 4));
    state.deck = makeDeckSG();
    state.seats = Array.from({ length: state.playerCount }, (_, i) => ({
      idx: i, name: i === 0 ? 'You' : `Bot ${i}`, hand: [], tab: [], score: 0, puddings: 0
    }));
    state.round = 1;
    dealRound();
  }

  function bestDraftIdx(seatIdx) {
    const s = state.seats[seatIdx];
    const left = s.hand.length;
    let best = 0, bestV = -99;
    s.hand.forEach((c, i) => {
      const v = marginalEV(s.tab, c, left);
      if (v > bestV) { bestV = v; best = i; }
    });
    return best;
  }

  function pickCard(userIdx) {
    if (state.phase !== 'play') return;
    // Everyone picks simultaneously
    const uCard = state.seats[0].hand.splice(userIdx, 1)[0];
    if (!uCard) return;
    state.seats[0].tab.push(uCard);
    if (uCard === 'pudding') state.seats[0].puddings++;
    for (let i = 1; i < state.playerCount; i++) {
      const bi = bestDraftIdx(i);
      const bc = state.seats[i].hand.splice(bi, 1)[0];
      state.seats[i].tab.push(bc);
      if (bc === 'pudding') state.seats[i].puddings++;
    }
    Sound.card();

    // Pass hands left
    if (state.seats[0].hand.length > 0) {
      const hands = state.seats.map(s => s.hand);
      for (let i = 0; i < state.playerCount; i++) state.seats[i].hand = hands[(i + 1) % state.playerCount];
      state.status = `Round ${state.round}/3 — ${state.seats[0].hand.length} cards passed to you. Pick 1!`;
      renderActiveGame(); return;
    }

    // Score Round
    const roundStats = state.seats.map(s => ({ s, ...scoreTableau(s.tab) }));
    const maxMaki = Math.max(...roundStats.map(x => x.maki));
    for (const r of roundStats) {
      r.s.score += r.pts + (maxMaki > 0 && r.maki === maxMaki ? 6 : 0);
    }
    pushLog(`Sushi Go R${state.round}: ${state.seats.map(s => `${s.name} ${s.score}`).join(', ')}`);

    if (state.round < 3) {
      state.round++;
      dealRound();
    } else {
      // Pudding bonus/penalty
      const maxP = Math.max(...state.seats.map(s => s.puddings));
      const minP = Math.min(...state.seats.map(s => s.puddings));
      for (const s of state.seats) {
        if (s.puddings === maxP && maxP > minP) s.score += 6;
        else if (s.puddings === minP && maxP > minP) s.score -= 6;
      }
      state.phase = 'done';
      const ranked = state.seats.slice().sort((a, b) => b.score - a.score);
      const win = ranked[0].idx === 0;
      state.status = `🍣 Final: ${ranked[0].name} wins with ${ranked[0].score} pts! (${ranked.map(s => `${s.name}: ${s.score}`).join(', ')})`;
      recordResult('sushigo', win ? 'win' : 'loss');
      if (win) Sound.win(); else Sound.lose();
      renderActiveGame();
    }
  }

  function updateBrain() {
    const me = state.seats[0] || { score: 0, tab: [], puddings: 0 };
    const live = scoreTableau(me.tab).pts;
    setBrainMetrics(`
      <div class="grid grid-cols-2 gap-2">
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-emerald-300">${me.score} (+${live})</div><div class="text-[10px] text-slate-400">Score (+Round Live)</div></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-amber-300">R${state.round}/3 · 🍮${me.puddings}</div><div class="text-[10px] text-slate-400">Round & Puddings</div></div>
      </div>
    `);
  }

  function getHint() {
    if (state.phase !== 'play') return { html: 'Click <strong>New Game</strong>.' };
    const i = bestDraftIdx(0);
    const c = state.seats[0].hand[i];
    return { html: `Highest Marginal-EV draft: <strong>${TYPES[c].icon} ${TYPES[c].name}</strong>.`, cardIdx: i };
  }

  function botPlayTurn() {
    if (state.phase !== 'play') { newGame(); return; }
    pickCard(bestDraftIdx(0));
  }

  function onAction(act, idx) {
    if (act === 'sg-new') newGame();
    else if (act === 'sg-seats') newGame(idx);
    else if (act === 'sg-pick') pickCard(idx);
  }

  function render() {
    const me = state.seats[0] || { hand: [], tab: [], score: 0 };
    const bots = state.seats.slice(1);
    const pills = [2, 3, 4].map(n => `<button data-action="sg-seats" data-idx="${n}" class="px-2 py-1 rounded text-[11px] font-bold ${state.playerCount === n ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}">${n}P</button>`).join('');
    return `
      <div class="flex flex-col gap-3.5 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex items-center gap-1.5">${pills}<button data-action="sg-new" class="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold">New Game</button></div>
        </div>
        ${renderOvalTable({
          seats: bots.map(b => ({
            seatIdx: b.idx, name: b.name,
            sub: `${b.score} pts · 🍮${b.puddings}`,
            extra: `<div class="text-xs mt-1">${b.tab.map(t => TYPES[t].icon).join('') || '—'}</div>`
          })),
          centerHtml: `<div class="text-center"><div class="text-xs font-bold text-amber-300">YOUR PLATE (R${state.round}/3 · +${scoreTableau(me.tab).pts} pts)</div><div class="text-lg mt-1">${me.tab.map(t => TYPES[t].icon).join(' ') || '<span class="text-xs text-slate-400 italic">Pick your first sushi!</span>'}</div></div>`
        })}
        <div class="flex flex-col items-center gap-2">
          <div class="flex flex-wrap justify-center gap-1.5 min-h-[118px] items-center">
            ${me.hand.map((t, i) => renderSushi(t, { playable: state.phase === 'play', action: state.phase === 'play' ? 'sg-pick' : '', idx: i })).join('')}
          </div>
          ${state.phase !== 'play' ? `<button data-action="sg-new" class="px-6 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold">Start Sushi Go!</button>` : ''}
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
