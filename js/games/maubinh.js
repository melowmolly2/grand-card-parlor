import { Sound } from '../core/sound.js';
import {
  SUITS, SUIT_SYM, SUIT_ORDER, RANK_LABEL,
  makeDeck, shuffle, cardKey, cardName, isRed,
  sortHandBySuit, sortHandByRank, renderCard,
  POKER_NAMES, evalPoker5, evalPoker3
} from '../core/cards.js';
import {
  getHintCardIdx, recordResult, pushLog, showToast,
  showHint, clearHint, renderActiveGame, setBrainMetrics
} from '../core/ui.js';

export const meta = {
  id: 'maubinh',
  name: 'Mậu Binh (Chinese Poker)',
  icon: '🐉',
  badge: 'Partition EV Solver',
  sub: '13-card Back (5) ≥ Middle (5) ≥ Front (3) poker arrangement',
  algo: 'Structured 13-Card Partition Solver maximizing Expected Chi Wins (evalPoker5 + evalPoker3)',
  rules: 'Arrange 13 cards into 3 poker hands: Back (5 cards) ≥ Middle (5 cards) ≥ Front (3 cards). Violating Back ≥ Middle ≥ Front is a Foul (Binh Lủng, -6 pts). Compare each chi against the Bot (+1/-1 per chi). Winning all 3 chis scores a Sập Hầm 2× sweep (+6 pts).'
};

export const engine = (() => {
  const state = {
    pool: [],
    back: [],   // 5
    mid: [],    // 5
    front: [],  // 3
    targetRow: 'back',
    botBack: [],
    botMid: [],
    botFront: [],
    phase: 'idle', // idle | arrange | done
    status: 'Click Deal 13 Cards to arrange your Mậu Binh hand.',
    summary: null,
    myOptimal: null
  };

  // Expected win probability approximation of a poker hand in each chi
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
    // front (3-card: 0=High, 1=Pair, 3=Trips)
    const base = c === 3 ? 0.98 : c === 1 ? 0.68 : 0.24;
    return Math.min(0.995, base + (evalObj.score % Math.pow(15, 5)) / Math.pow(15, 5) * 0.22);
  }

  function solveOptimalArrangement(cards13) {
    const n = cards13.length;
    // Generate all 1287 5-card subsets, score them, keep top candidates for Back
    const combos5 = [];
    for (let a = 0; a < n; a++)
      for (let b = a + 1; b < n; b++)
        for (let c = b + 1; c < n; c++)
          for (let d = c + 1; d < n; d++)
            for (let e = d + 1; e < n; e++) {
              const mask = (1 << a) | (1 << b) | (1 << c) | (1 << d) | (1 << e);
              const hand = [cards13[a], cards13[b], cards13[c], cards13[d], cards13[e]];
              const ev = evalPoker5(hand);
              combos5.push({ mask, idxs: [a, b, c, d, e], ev });
            }
    combos5.sort((x, y) => y.ev.score - x.ev.score);

    // Search top 70 Back hands x all 56 remaining 5-card Middle hands
    const topBack = combos5.slice(0, 70);
    let best = null;
    let bestEV = -999;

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

                const pB = chiWinProb(bk.ev, 'back');
                const pM = chiWinProb(midEv, 'mid');
                const pF = chiWinProb(frontEv, 'front');
                // Expected net chis + sweep bonus weight
                const ev = (2 * pB - 1) + (2 * pM - 1) + (2 * pF - 1) + 3 * (pB * pM * pF) - 3 * ((1 - pB) * (1 - pM) * (1 - pF));
                if (ev > bestEV) {
                  bestEV = ev;
                  best = {
                    back: bk.idxs.map(i => cards13[i]),
                    mid: midHand,
                    front: frontHand,
                    ev,
                    bkEv: bk.ev,
                    midEv,
                    frontEv
                  };
                }
              }
    }
    return best;
  }

  function deal() {
    clearHint();
    const deck = makeDeck(1);
    const my13 = sortHandByRank(deck.slice(0, 13));
    const bot13 = sortHandByRank(deck.slice(13, 26));
    state.pool = my13.slice();
    state.back = [];
    state.mid = [];
    state.front = [];
    state.targetRow = 'back';
    state.summary = null;

    const botSol = solveOptimalArrangement(bot13);
    state.botBack = botSol.back;
    state.botMid = botSol.mid;
    state.botFront = botSol.front;
    state.myOptimal = solveOptimalArrangement(my13);
    state.phase = 'arrange';
    state.status = 'Place 5 cards in Back, 5 in Middle, and 3 in Front (Back ≥ Middle ≥ Front).';
    Sound.card();
    pushLog('Mậu Binh dealt: 13 cards each. Bot solved optimal 3-chi partition.');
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
    const destCap = dest === 'front' ? 3 : 5;
    if (state[dest].length >= destCap) return;
    const [c] = state.pool.splice(idx, 1);
    state[dest].push(c);
    autoFillTarget();
    Sound.click();
    renderActiveGame();
  }

  function removeFromRow(row, idx) {
    if (state.phase !== 'arrange') return;
    const [c] = state[row].splice(idx, 1);
    state.pool.push(c);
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
    pushLog(`Applied optimal Mậu Binh partition (EV ${state.myOptimal.ev.toFixed(2)}).`);
    renderActiveGame();
  }

  function revealAndScore() {
    if (state.back.length !== 5 || state.mid.length !== 5 || state.front.length !== 3) {
      showToast('Place all 13 cards first (5 Back, 5 Middle, 3 Front).');
      return;
    }
    const myB = evalPoker5(state.back), myM = evalPoker5(state.mid), myF = evalPoker3(state.front);
    const botB = evalPoker5(state.botBack), botM = evalPoker5(state.botMid), botF = evalPoker3(state.botFront);
    const fouled = (myB.score < myM.score) || (myM.score < myF.score);

    let net = 0;
    const details = [];
    if (fouled) {
      net = -6;
      details.push({ name: 'Binh Lủng (Foul)', my: 'Invalid order', bot: 'Valid', pts: -6 });
    } else {
      const cmp = (a, b) => a > b ? 1 : a < b ? -1 : 0;
      const rB = cmp(myB.score, botB.score);
      const rM = cmp(myM.score, botM.score);
      const rF = cmp(myF.score, botF.score);
      details.push({ name: 'Back (5)', my: myB.name, bot: botB.name, pts: rB });
      details.push({ name: 'Middle (5)', my: myM.name, bot: botM.name, pts: rM });
      details.push({ name: 'Front (3)', my: myF.name, bot: botF.name, pts: rF });
      net = rB + rM + rF;
      if (rB === 1 && rM === 1 && rF === 1) { net = 6; details.push({ name: 'Sập Hầm (3-Chi Sweep 2×)', my: 'Sweep!', bot: '—', pts: '+3 bonus' }); }
      else if (rB === -1 && rM === -1 && rF === -1) { net = -6; details.push({ name: 'Bị Sập Hầm (Swept 2×)', my: '—', bot: 'Sweep!', pts: '-3 penalty' }); }
    }

    state.summary = { net, fouled, details };
    state.phase = 'done';
    if (net > 0) { recordResult('maubinh', 'win'); state.status = `You won Mậu Binh (+${net} chi)!`; }
    else if (net < 0) { recordResult('maubinh', 'loss'); state.status = fouled ? 'Binh Lủng (Foul)! -6 chi.' : `Bot won Mậu Binh (${net} chi).`; }
    else { recordResult('maubinh', 'tie'); state.status = 'Split Mậu Binh (0 chi).'; }
    pushLog(`Mậu Binh showdown: net ${net >= 0 ? '+' : ''}${net} chi.`);
    renderActiveGame();
  }

  function updateBrain() {
    if (!state.myOptimal) {
      setBrainMetrics('<div class="text-slate-400">Deal Mậu Binh to inspect the 13-card Partition EV Solver.</div>');
      return;
    }
    const o = state.myOptimal;
    setBrainMetrics(`
      <div class="flex justify-between"><span class="text-slate-400">Optimal Expected Chi</span><span class="font-bold text-amber-300">${o.ev >= 0 ? '+' : ''}${o.ev.toFixed(2)}</span></div>
      <div class="mt-2 pt-2 border-t border-slate-800 space-y-1 text-xs">
        <div class="flex justify-between"><span class="text-slate-400">Opt Back (5)</span><span class="text-emerald-300 font-semibold">${o.bkEv.name}</span></div>
        <div class="flex justify-between"><span class="text-slate-400">Opt Middle (5)</span><span class="text-emerald-300 font-semibold">${o.midEv.name}</span></div>
        <div class="flex justify-between"><span class="text-slate-400">Opt Front (3)</span><span class="text-emerald-300 font-semibold">${o.frontEv.name}</span></div>
      </div>
    `);
  }

  function getHint() {
    if (state.phase !== 'arrange' || !state.myOptimal) return { html: 'Click <strong>Deal 13 Cards</strong> to start.' };
    const o = state.myOptimal;
    return {
      html: `Optimal Partition (EV <strong>${o.ev >= 0 ? '+' : ''}${o.ev.toFixed(2)}</strong>): Back <strong>${o.bkEv.name}</strong> (${o.back.map(cardName).join(' ')}), Mid <strong>${o.midEv.name}</strong>, Front <strong>${o.frontEv.name}</strong>.`
    };
  }

  function botPlayTurn() {
    if (state.phase !== 'arrange') { deal(); return; }
    applyOptimalToUser();
    revealAndScore();
  }

  function onAction(act, idx) {
    if (act === 'mb-deal') deal();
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
    }
    else if (act === 'mb-reveal') revealAndScore();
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
        <div class="flex flex-wrap gap-1.5 min-h-[78px] items-center">
          ${cards.map((c, i) => renderCard(c, { small: true, playable: state.phase === 'arrange', action: state.phase === 'arrange' ? `mb-rm-${rowKey}` : '', idx: i })).join('')}
          ${cards.length === 0 ? `<span class="text-xs text-slate-500 italic">Click cards below to place here</span>` : ''}
        </div>
      </div>
    `;
  }

  function render() {
    const ready = state.back.length === 5 && state.mid.length === 5 && state.front.length === 3;
    let foulWarn = '';
    if (ready) {
      const b = evalPoker5(state.back).score, m = evalPoker5(state.mid).score, f = evalPoker3(state.front).score;
      if (b < m || m < f) foulWarn = '<span class="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 text-xs font-bold">⚠ Binh Lủng (Foul: Back ≥ Mid ≥ Front violated)</span>';
    }

    const botReveal = state.phase === 'done' ? `
      <div class="bg-slate-950/75 border border-amber-400/30 rounded-xl p-3 space-y-2">
        <div class="text-xs font-bold uppercase text-amber-300">Bot's Optimal Arrangement & Showdown</div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
          <div><div class="text-slate-400 mb-1">Back: ${evalPoker5(state.botBack).name}</div><div class="flex flex-wrap gap-1">${state.botBack.map(c => renderCard(c, { small: true })).join('')}</div></div>
          <div><div class="text-slate-400 mb-1">Mid: ${evalPoker5(state.botMid).name}</div><div class="flex flex-wrap gap-1">${state.botMid.map(c => renderCard(c, { small: true })).join('')}</div></div>
          <div><div class="text-slate-400 mb-1">Front: ${evalPoker3(state.botFront).name}</div><div class="flex flex-wrap gap-1">${state.botFront.map(c => renderCard(c, { small: true })).join('')}</div></div>
        </div>
        <div class="pt-2 border-t border-slate-800 space-y-1 text-xs">
          ${state.summary.details.map(d => `<div class="flex justify-between"><span class="text-slate-400">${d.name}</span><span>You: <strong>${d.my}</strong> vs Bot: <strong>${d.bot}</strong></span><span class="font-bold ${d.pts > 0 ? 'text-emerald-400' : d.pts < 0 ? 'text-rose-400' : 'text-slate-300'}">${d.pts}</span></div>`).join('')}
        </div>
      </div>
    ` : '';

    return `
      <div class="flex flex-col gap-3.5 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex flex-wrap gap-2">
            ${foulWarn}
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
              <span class="text-xs text-slate-300">Unplaced Cards (${state.pool.length}) — placing into <strong class="text-amber-300 uppercase">${state.targetRow}</strong></span>
              <div class="flex gap-2">
                <button data-action="mb-opt" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-amber-400/40 text-amber-300 text-xs font-semibold">Optimal Arrange</button>
                <button data-action="mb-clear" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs">Clear</button>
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
