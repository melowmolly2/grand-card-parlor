import { Sound } from '../core/sound.js';
import {
  makeDeck, cardName, sortHandByRank, renderCard,
  evalPoker5, evalPoker3
} from '../core/cards.js';
import {
  recordResult, pushLog, showToast,
  clearHint, renderActiveGame, setBrainMetrics
} from '../core/ui.js';

export const meta = {
  id: 'maubinh',
  name: 'Mậu Binh (Chinese Poker)',
  icon: '🐉',
  badge: 'Partition EV Solver',
  sub: '2–4 player 13-card Back (5) ≥ Middle (5) ≥ Front (3) arrangement',
  algo: 'Structured 13-Card Partition Solver maximizing Expected Chi Wins (2P / 3P / 4P)',
  rules: '2, 3, or 4 players each receive 13 cards to arrange into Back (5) ≥ Middle (5) ≥ Front (3). Violating order is a Foul (Binh Lủng, -6 chi per opponent). Score chi-by-chi (+1/-1) against every opponent; winning all 3 chis against an opponent scores a Sập Hầm 2× sweep (+6 chi).'
};

export const engine = (() => {
  const BOT_NAMES = ['East Bot', 'North Bot', 'West Bot'];
  const state = {
    playerCount: 4, // 2, 3, or 4
    pool: [],
    back: [],
    mid: [],
    front: [],
    targetRow: 'back',
    bots: [], // [{ name, back, mid, front }]
    phase: 'idle',
    status: 'Choose 2P / 3P / 4P and click Deal 13 Cards.',
    summary: null,
    myOptimal: null
  };

  function chiWinProb(evalObj, pos) {
    const c = evalObj.cat;
    if (pos === 'back') {
      const base = [0.05, 0.14, 0.34, 0.50, 0.66, 0.78, 0.90, 0.97, 0.995][c] || 0.1;
      return Math.min(0.995, base + (evalObj.score % Math.pow(15, 5)) / Math.pow(15, 5) * 0.10);
    }
    if (pos === 'mid') {
      const base = [0.12, 0.38, 0.68, 0.80, 0.89, 0.94, 0.98, 0.995, 0.999][c] || 0.1;
      return Math.min(0.999, base + (evalObj.score % Math.pow(15, 5)) / Math.pow(15, 5) * 0.14);
    }
    const base = c === 3 ? 0.98 : c === 1 ? 0.68 : 0.24;
    return Math.min(0.995, base + (evalObj.score % Math.pow(15, 5)) / Math.pow(15, 5) * 0.22);
  }

  function solveOptimalArrangement(cards13) {
    const n = cards13.length;
    const combos5 = [];
    for (let a = 0; a < n; a++)
      for (let b = a + 1; b < n; b++)
        for (let c = b + 1; c < n; c++)
          for (let d = c + 1; d < n; d++)
            for (let e = d + 1; e < n; e++) {
              const mask = (1 << a) | (1 << b) | (1 << c) | (1 << d) | (1 << e);
              const hand = [cards13[a], cards13[b], cards13[c], cards13[d], cards13[e]];
              combos5.push({ mask, idxs: [a, b, c, d, e], ev: evalPoker5(hand) });
            }
    combos5.sort((x, y) => y.ev.score - x.ev.score);
    const topBack = combos5.slice(0, 55);
    let best = null, bestEV = -999;

    for (const bk of topBack) {
      const rem8 = [];
      for (let i = 0; i < n; i++) if (!(bk.mask & (1 << i))) rem8.push(i);
      for (let a = 0; a < 8; a++)
        for (let b = a + 1; b < 8; b++)
          for (let c = b + 1; c < 8; c++)
            for (let d = c + 1; d < 8; d++)
              for (let e = d + 1; e < 8; e++) {
                const midIdx = [rem8[a], rem8[b], rem8[c], rem8[d], rem8[e]];
                const midHand = midIdx.map(i => cards13[i]);
                const midEv = evalPoker5(midHand);
                if (bk.ev.score < midEv.score) continue;
                const usedMid = new Set(midIdx);
                const frontHand = rem8.filter(i => !usedMid.has(i)).map(i => cards13[i]);
                const frontEv = evalPoker3(frontHand);
                if (midEv.score < frontEv.score) continue;
                const pB = chiWinProb(bk.ev, 'back'), pM = chiWinProb(midEv, 'mid'), pF = chiWinProb(frontEv, 'front');
                const ev = (2 * pB - 1) + (2 * pM - 1) + (2 * pF - 1) + 3 * (pB * pM * pF) - 3 * ((1 - pB) * (1 - pM) * (1 - pF));
                if (ev > bestEV) {
                  bestEV = ev;
                  best = { back: bk.idxs.map(i => cards13[i]), mid: midHand, front: frontHand, ev, bkEv: bk.ev, midEv, frontEv };
                }
              }
    }
    return best;
  }

  function deal() {
    clearHint();
    const deck = makeDeck(1);
    const my13 = sortHandByRank(deck.slice(0, 13));
    state.pool = my13.slice();
    state.back = []; state.mid = []; state.front = [];
    state.targetRow = 'back';
    state.summary = null;
    state.bots = [];
    for (let b = 0; b < state.playerCount - 1; b++) {
      const b13 = sortHandByRank(deck.slice((b + 1) * 13, (b + 2) * 13));
      const sol = solveOptimalArrangement(b13);
      state.bots.push({ name: BOT_NAMES[b], back: sol.back, mid: sol.mid, front: sol.front, bkEv: sol.bkEv, midEv: sol.midEv, frontEv: sol.frontEv });
    }
    state.myOptimal = solveOptimalArrangement(my13);
    state.phase = 'arrange';
    state.status = `${state.playerCount}P Mậu Binh: Place 5 Back, 5 Middle, 3 Front (Back ≥ Mid ≥ Front).`;
    Sound.card();
    pushLog(`Mậu Binh (${state.playerCount}P) dealt: ${state.bots.length} bot(s) solved optimal partitions.`);
    renderActiveGame();
  }

  function autoFillTarget() {
    if (state.back.length < 5) state.targetRow = 'back';
    else if (state.mid.length < 5) state.targetRow = 'mid';
    else if (state.front.length < 3) state.targetRow = 'front';
  }

  function placeFromPool(idx) {
    if (state.phase !== 'arrange' || idx < 0 || idx >= state.pool.length) return;
    const cap = state.targetRow === 'front' ? 3 : 5;
    if (state[state.targetRow].length >= cap) autoFillTarget();
    const dest = state.targetRow;
    if (state[dest].length >= (dest === 'front' ? 3 : 5)) return;
    state[dest].push(state.pool.splice(idx, 1)[0]);
    autoFillTarget();
    Sound.click();
    renderActiveGame();
  }

  function removeFromRow(row, idx) {
    if (state.phase !== 'arrange') return;
    state.pool.push(state[row].splice(idx, 1)[0]);
    state.pool = sortHandByRank(state.pool);
    state.targetRow = row;
    Sound.click();
    renderActiveGame();
  }

  function applyOptimalToUser() {
    if (state.phase !== 'arrange' || !state.myOptimal) return;
    state.back = state.myOptimal.back.slice();
    state.mid = state.myOptimal.mid.slice();
    state.front = state.myOptimal.front.slice();
    state.pool = [];
    Sound.chip();
    renderActiveGame();
  }

  function revealAndScore() {
    if (state.back.length !== 5 || state.mid.length !== 5 || state.front.length !== 3) {
      showToast('Place all 13 cards first (5 Back, 5 Middle, 3 Front).');
      return;
    }
    const myB = evalPoker5(state.back), myM = evalPoker5(state.mid), myF = evalPoker3(state.front);
    const fouled = (myB.score < myM.score) || (myM.score < myF.score);
    const cmp = (a, b) => a > b ? 1 : a < b ? -1 : 0;

    let totalNet = 0;
    const vsRows = state.bots.map(bot => {
      if (fouled) { totalNet -= 6; return { name: bot.name, back: bot.bkEv.name, mid: bot.midEv.name, front: bot.frontEv.name, net: -6, tag: 'Binh Lủng' }; }
      const rB = cmp(myB.score, bot.bkEv.score);
      const rM = cmp(myM.score, bot.midEv.score);
      const rF = cmp(myF.score, bot.frontEv.score);
      let net = rB + rM + rF;
      let tag = '';
      if (rB === 1 && rM === 1 && rF === 1) { net = 6; tag = 'Sập Hầm 2×!'; }
      else if (rB === -1 && rM === -1 && rF === -1) { net = -6; tag = 'Swept 2×'; }
      totalNet += net;
      return { name: bot.name, back: bot.bkEv.name, mid: bot.midEv.name, front: bot.frontEv.name, net, tag };
    });

    state.summary = { totalNet, fouled, vsRows };
    state.phase = 'done';
    if (totalNet > 0) { recordResult('maubinh', 'win'); state.status = `You won ${state.playerCount}P Mậu Binh (+${totalNet} total chi)!`; }
    else if (totalNet < 0) { recordResult('maubinh', 'loss'); state.status = fouled ? `Binh Lủng (Foul)! ${totalNet} chi.` : `Finished ${totalNet} chi across ${state.bots.length} opponent(s).`; }
    else { recordResult('maubinh', 'tie'); state.status = 'Even split (0 total chi).'; }
    pushLog(`Mậu Binh (${state.playerCount}P): net ${totalNet >= 0 ? '+' : ''}${totalNet} chi.`);
    renderActiveGame();
  }

  function updateBrain() {
    if (!state.myOptimal) {
      setBrainMetrics(`<div class="text-slate-400">Table Size: <strong class="text-amber-300">${state.playerCount} Players</strong>. Deal to inspect Partition EV.</div>`);
      return;
    }
    const o = state.myOptimal;
    setBrainMetrics(`
      <div class="flex justify-between"><span class="text-slate-400">Table Size</span><span class="font-bold text-amber-300">${state.playerCount} Players</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Opt EV per Opp</span><span class="font-bold text-emerald-300">${o.ev >= 0 ? '+' : ''}${o.ev.toFixed(2)} chi</span></div>
      <div class="mt-2 pt-2 border-t border-slate-800 space-y-1 text-xs">
        <div class="flex justify-between"><span class="text-slate-400">Back (5)</span><span class="text-emerald-300">${o.bkEv.name}</span></div>
        <div class="flex justify-between"><span class="text-slate-400">Middle (5)</span><span class="text-emerald-300">${o.midEv.name}</span></div>
        <div class="flex justify-between"><span class="text-slate-400">Front (3)</span><span class="text-emerald-300">${o.frontEv.name}</span></div>
      </div>
    `);
  }

  function getHint() {
    if (state.phase !== 'arrange' || !state.myOptimal) return { html: 'Click <strong>Deal 13 Cards</strong> to start.' };
    const o = state.myOptimal;
    return { html: `Optimal Partition: Back <strong>${o.bkEv.name}</strong> (${o.back.map(cardName).join(' ')}), Mid <strong>${o.midEv.name}</strong>, Front <strong>${o.frontEv.name}</strong>.` };
  }

  function botPlayTurn() {
    if (state.phase !== 'arrange') { deal(); return; }
    applyOptimalToUser();
    revealAndScore();
  }

  function onAction(act, idx) {
    if (act === 'mb-deal') deal();
    else if (act === 'mb-seats') { state.playerCount = idx; deal(); }
    else if (act === 'mb-target-back') { state.targetRow = 'back'; renderActiveGame(); }
    else if (act === 'mb-target-mid') { state.targetRow = 'mid'; renderActiveGame(); }
    else if (act === 'mb-target-front') { state.targetRow = 'front'; renderActiveGame(); }
    else if (act === 'mb-pick') placeFromPool(idx);
    else if (act === 'mb-rm-back') removeFromRow('back', idx);
    else if (act === 'mb-rm-mid') removeFromRow('mid', idx);
    else if (act === 'mb-rm-front') removeFromRow('front', idx);
    else if (act === 'mb-opt') applyOptimalToUser();
    else if (act === 'mb-clear') {
      state.pool = sortHandByRank([...state.pool, ...state.back, ...state.mid, ...state.front]);
      state.back = []; state.mid = []; state.front = []; state.targetRow = 'back';
      renderActiveGame();
    } else if (act === 'mb-reveal') revealAndScore();
  }

  function renderRow(label, rowKey, cards, cap, evalFn) {
    const active = state.phase === 'arrange' && state.targetRow === rowKey;
    const rankStr = cards.length === cap ? evalFn(cards).name : `${cards.length}/${cap}`;
    return `
      <div class="bg-slate-950/55 border ${active ? 'border-amber-400' : 'border-emerald-500/25'} rounded-xl p-2.5">
        <div class="flex justify-between items-center text-xs mb-1.5">
          <button data-action="mb-target-${rowKey}" class="font-bold ${active ? 'text-amber-300' : 'text-slate-200'}">${label}</button>
          <span class="text-emerald-300 font-semibold">${rankStr}</span>
        </div>
        <div class="flex flex-wrap gap-1 min-h-[76px] items-center">
          ${cards.map((c, i) => renderCard(c, { small: true, playable: state.phase === 'arrange', action: state.phase === 'arrange' ? `mb-rm-${rowKey}` : '', idx: i })).join('') || '<span class="text-xs text-slate-500 italic">Click cards below</span>'}
        </div>
      </div>
    `;
  }

  function render() {
    const ready = state.back.length === 5 && state.mid.length === 5 && state.front.length === 3;
    const seatPills = [2, 3, 4].map(n => `<button data-action="mb-seats" data-idx="${n}" class="px-2 py-1 rounded text-[11px] font-bold ${state.playerCount === n ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}">${n}P</button>`).join('');

    const botReveal = state.phase === 'done' && state.summary ? `
      <div class="bg-slate-950/75 border border-amber-400/30 rounded-xl p-3 space-y-2">
        <div class="text-xs font-bold uppercase text-amber-300">Showdown vs ${state.bots.length} Optimal Bot(s) — Net ${state.summary.totalNet >= 0 ? '+' : ''}${state.summary.totalNet} chi</div>
        <div class="space-y-1.5 text-xs">
          ${state.summary.vsRows.map(r => `
            <div class="flex flex-wrap justify-between items-center gap-2 bg-slate-900/70 rounded-lg px-2.5 py-1.5">
              <span class="font-bold text-slate-200">${r.name}</span>
              <span class="text-slate-400">B: ${r.back} · M: ${r.mid} · F: ${r.front}</span>
              <span class="font-bold ${r.net > 0 ? 'text-emerald-400' : r.net < 0 ? 'text-rose-400' : 'text-slate-300'}">${r.net >= 0 ? '+' : ''}${r.net} ${r.tag}</span>
            </div>
          `).join('')}
        </div>
      </div>
    ` : '';

    return `
      <div class="flex flex-col gap-3.5 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex items-center gap-1.5">
            ${seatPills}
            <button data-action="mb-deal" class="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold">Deal 13 Cards</button>
          </div>
        </div>

        ${state.phase !== 'idle' ? `
          <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            ${renderRow('Back (5 · Strongest)', 'back', state.back, 5, evalPoker5)}
            ${renderRow('Middle (5)', 'mid', state.mid, 5, evalPoker5)}
            ${renderRow('Front (3 · Weakest)', 'front', state.front, 3, evalPoker3)}
          </div>
        ` : ''}

        ${botReveal}

        ${state.phase === 'arrange' ? `
          <div class="space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-xs text-slate-300">Unplaced (${state.pool.length}) → <strong class="text-amber-300 uppercase">${state.targetRow}</strong></span>
              <div class="flex gap-2">
                <button data-action="mb-opt" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-amber-400/40 text-amber-300 text-xs font-semibold">Optimal Arrange</button>
                <button data-action="mb-clear" class="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs">Clear</button>
                <button data-action="mb-reveal" class="px-4 py-1.5 rounded-lg ${ready ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950' : 'bg-slate-800 text-slate-500'} text-xs font-bold">Reveal & Score</button>
              </div>
            </div>
            <div class="flex flex-wrap justify-center gap-1.5">
              ${state.pool.map((c, i) => renderCard(c, { playable: true, action: 'mb-pick', idx: i })).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
