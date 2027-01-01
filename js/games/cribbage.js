// Cribbage — Exact 15-Subset Discard EV Solver + Pegging to 31 + Exact Hand & Crib Scorer
import { Sound } from '../core/sound.js';
import { makeDeck, renderCard, cardName, isRed } from '../core/cards.js';
import { recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics, animateDeal, animateCardFlight } from '../core/ui.js';

export const meta = {
  id: 'cribbage',
  name: 'Cribbage',
  icon: '📌',
  badge: 'Exact 15-Discard EV',
  sub: '6-card deal • Exact 15s, pairs, runs & flushes • Pegging to 31',
  algo: 'Exact 46-Cut Discard-EV Integrator + Pegging Point Maximizer',
  rules: 'Discard 2 of 6 cards into the Crib, cut a Starter card, then alternate pegging cards up to 31 (scoring 15s for 2, 31 for 2, pairs, and runs). Finally score your 4-card hand + starter (15s, pairs, runs, flushes, knobs). First to 61 (short board) wins!'
};

export const engine = (() => {
  const cRank = r => (r === 14 ? 1 : r);
  const cVal = r => (r === 14 ? 1 : Math.min(10, r));

  function scoreHand(hand4, starter, isCrib = false) {
    const all = hand4.concat(starter);
    let pts = 0;
    // 15s (all 31 non-empty subsets)
    for (let mask = 1; mask < 32; mask++) {
      let s = 0;
      for (let i = 0; i < 5; i++) if (mask & (1 << i)) s += cVal(all[i].r);
      if (s === 15) pts += 2;
    }
    // Pairs
    for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) if (all[i].r === all[j].r) pts += 2;
    // Runs
    const cnt = {};
    for (const c of all) { const rk = cRank(c.r); cnt[rk] = (cnt[rk] || 0) + 1; }
    const u = Object.keys(cnt).map(Number).sort((a, b) => a - b);
    let bestRun = 0, runPts = 0;
    for (let i = 0; i < u.length; i++) {
      let len = 1, mult = cnt[u[i]];
      for (let j = i + 1; j < u.length && u[j] === u[j - 1] + 1; j++) { len++; mult *= cnt[u[j]]; }
      if (len >= 3 && len > bestRun) { bestRun = len; runPts = len * mult; }
    }
    pts += runPts;
    // Flush
    if (hand4.every(c => c.s === hand4[0].s)) {
      if (starter.s === hand4[0].s) pts += 5;
      else if (!isCrib) pts += 4;
    }
    // Knobs (Jack of starter suit)
    if (hand4.some(c => c.r === 11 && c.s === starter.s)) pts += 1;
    return pts;
  }

  function bestDiscard(hand6, myCrib) {
    const used = new Set(hand6.map(c => `${c.r}${c.s}`));
    const rem = makeDeck(1).filter(c => !used.has(`${c.r}${c.s}`));
    let best = null;
    for (let i = 0; i < 5; i++) {
      for (let j = i + 1; j < 6; j++) {
        const keep = hand6.filter((_, k) => k !== i && k !== j);
        const disc = [hand6[i], hand6[j]];
        let sum = 0;
        for (const cut of rem) sum += scoreHand(keep, cut, false);
        const avgHand = sum / rem.length;
        const cribAdj = (disc[0].r === disc[1].r ? 2 : 0) + (cVal(disc[0].r) + cVal(disc[1].r) === 15 ? 2 : 0) + (disc.some(c => c.r === 5) ? 1.5 : 0);
        const ev = avgHand + (myCrib ? cribAdj * 0.6 : -cribAdj * 0.6);
        if (!best || ev > best.ev) best = { discIdx: [i, j], ev, avgHand };
      }
    }
    return best;
  }

  function pegScore(seq, total) {
    let pts = 0;
    if (total === 15 || total === 31) pts += 2;
    const n = seq.length;
    if (n >= 2 && seq[n - 1].r === seq[n - 2].r) {
      if (n >= 3 && seq[n - 2].r === seq[n - 3].r) pts += 6;
      else pts += 2;
    }
    if (n >= 3) {
      const last3 = seq.slice(-3).map(c => cRank(c.r)).sort((a, b) => a - b);
      if (last3[2] - last3[0] === 2 && last3[1] === last3[0] + 1) pts += 3;
    }
    return pts;
  }

  let state = {
    scoreP: 0, scoreB: 0, dealer: 0, phase: 'idle',
    pHand: [], bHand: [], pPeg: [], bPeg: [], crib: [], starter: null,
    selected: new Set(), pegSeq: [], pegTotal: 0, turn: 0,
    status: 'Click Deal Hand to play Cribbage (first to 61).'
  };

  function deal() {
    clearHint();
    const deck = makeDeck(1);
    state.pHand = deck.slice(0, 6); state.bHand = deck.slice(6, 12);
    state.starter = deck[12]; state.crib = []; state.selected.clear();
    state.pegSeq = []; state.pegTotal = 0; state.phase = 'discard';
    state.status = `Select 2 cards to discard to ${state.dealer === 0 ? 'YOUR' : "BOT'S"} Crib.`;
    Sound.deal(); animateDeal(2, 3); renderActiveGame();
  }

  function confirmDiscard() {
    if (state.selected.size !== 2) return;
    const [i, j] = [...state.selected].sort((a, b) => b - a);
    state.crib.push(state.pHand.splice(i, 1)[0], state.pHand.splice(j, 1)[0]);
    const bd = bestDiscard(state.bHand, state.dealer === 1);
    const [bi, bj] = bd.discIdx.sort((a, b) => b - a);
    state.crib.push(state.bHand.splice(bi, 1)[0], state.bHand.splice(bj, 1)[0]);
    state.pPeg = state.pHand.slice(); state.bPeg = state.bHand.slice();
    state.selected.clear(); state.phase = 'peg'; state.turn = 1 - state.dealer;
    state.status = `Starter: ${cardName(state.starter)}! ${state.turn === 0 ? 'Your pegging lead.' : 'Bot leads pegging...'}`;
    Sound.card();
    if (state.turn === 1) botPegStep();
    else renderActiveGame();
  }

  function finishShow() {
    const pPts = scoreHand(state.pHand, state.starter, false);
    const bPts = scoreHand(state.bHand, state.starter, false);
    const cPts = scoreHand(state.crib, state.starter, true);
    state.scoreP += pPts + (state.dealer === 0 ? cPts : 0);
    state.scoreB += bPts + (state.dealer === 1 ? cPts : 0);
    state.phase = 'done';
    state.dealer = 1 - state.dealer;
    const summary = `Show: You +${pPts}, Bot +${bPts}, Crib (${state.dealer === 1 ? 'Yours' : "Bot's"}) +${cPts}.`;
    if (state.scoreP >= 61 || state.scoreB >= 61) {
      const win = state.scoreP >= state.scoreB;
      state.status = `${win ? '🏆 You won Cribbage' : 'Bot won Cribbage'} (${state.scoreP}–${state.scoreB})! ${summary}`;
      recordResult('cribbage', win ? 'win' : 'loss');
      if (win) Sound.win(); else Sound.lose();
      state.scoreP = 0; state.scoreB = 0;
    } else {
      state.status = `${summary} Score: You ${state.scoreP} – Bot ${state.scoreB}.`;
      Sound.click();
    }
    pushLog(`Cribbage: ${state.status}`);
    renderActiveGame();
  }

  function checkPegProgress() {
    if (!state.pPeg.length && !state.bPeg.length) { finishShow(); return; }
    const pCan = state.pPeg.some(c => state.pegTotal + cVal(c.r) <= 31);
    const bCan = state.bPeg.some(c => state.pegTotal + cVal(c.r) <= 31);
    if (!pCan && !bCan) {
      state.pegSeq = []; state.pegTotal = 0;
      state.status = 'Go! Count resets to 0.';
    }
    if (state.turn === 1 && state.bPeg.some(c => state.pegTotal + cVal(c.r) <= 31)) {
      botPegStep();
    } else if (!state.pPeg.some(c => state.pegTotal + cVal(c.r) <= 31) && state.bPeg.length) {
      state.turn = 1; botPegStep();
    } else {
      state.turn = 0; renderActiveGame();
    }
  }

  function playPeg(idx) {
    if (state.phase !== 'peg') return;
    const c = state.pPeg[idx];
    if (!c || state.pegTotal + cVal(c.r) > 31) return;
    state.pPeg.splice(idx, 1);
    state.pegSeq.push(c); state.pegTotal += cVal(c.r);
    const pts = pegScore(state.pegSeq, state.pegTotal);
    state.scoreP += pts;
    Sound.card(); animateCardFlight(0, cardName(c), isRed(c));
    if (pts) pushLog(`Peg: You played ${cardName(c)} (+${pts} pts)`);
    if (state.pegTotal === 31) { state.pegSeq = []; state.pegTotal = 0; }
    state.turn = 1;
    checkPegProgress();
  }

  function botPegStep() {
    const legal = state.bPeg.map((c, i) => ({ c, i })).filter(x => state.pegTotal + cVal(x.c.r) <= 31);
    if (!legal.length) { state.turn = 0; checkPegProgress(); return; }
    legal.sort((a, b) => pegScore([...state.pegSeq, b.c], state.pegTotal + cVal(b.c.r)) - pegScore([...state.pegSeq, a.c], state.pegTotal + cVal(a.c.r)));
    const pick = legal[0];
    state.bPeg.splice(pick.i, 1);
    state.pegSeq.push(pick.c); state.pegTotal += cVal(pick.c.r);
    const pts = pegScore(state.pegSeq, state.pegTotal);
    state.scoreB += pts;
    animateCardFlight(1, cardName(pick.c), isRed(pick.c));
    if (pts) pushLog(`Peg: Bot played ${cardName(pick.c)} (+${pts} pts)`);
    if (state.pegTotal === 31) { state.pegSeq = []; state.pegTotal = 0; }
    state.turn = 0;
    checkPegProgress();
  }

  function updateBrain() {
    const opt = state.phase === 'discard' ? bestDiscard(state.pHand, state.dealer === 0) : null;
    setBrainMetrics(`
      <div class="grid grid-cols-2 gap-2">
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-emerald-300">${state.scoreP} / 61</div><div class="text-[10px] text-slate-400">Your Pegs</div></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-amber-300">${state.scoreB} / 61</div><div class="text-[10px] text-slate-400">Bot Pegs</div></div>
      </div>
      ${opt ? `<div class="text-[11px] text-teal-300">Exact 46-Cut EV: Discard <strong>${opt.discIdx.map(i => cardName(state.pHand[i])).join(' & ')}</strong> (Avg ${opt.avgHand.toFixed(1)} pts)</div>` : ''}
    `);
  }

  function getHint() {
    if (state.phase === 'discard') {
      const opt = bestDiscard(state.pHand, state.dealer === 0);
      return { html: `Exact 46-cut EV: Discard <strong>${opt.discIdx.map(i => cardName(state.pHand[i])).join(' & ')}</strong> (Expected ${opt.avgHand.toFixed(1)} hand pts).`, cardIdx: opt.discIdx[0] };
    }
    if (state.phase === 'peg') {
      const legal = state.pPeg.map((c, i) => ({ c, i, pts: pegScore([...state.pegSeq, c], state.pegTotal + cVal(c.r)) })).filter(x => state.pegTotal + cVal(x.c.r) <= 31);
      if (legal.length) {
        legal.sort((a, b) => b.pts - a.pts);
        return { html: `Peg <strong>${cardName(legal[0].c)}</strong> (+${legal[0].pts} pts).`, cardIdx: legal[0].i };
      }
    }
    return { html: 'Click <strong>Deal Hand</strong> to continue.' };
  }

  function botPlayTurn() {
    if (state.phase === 'idle' || state.phase === 'done') { deal(); return; }
    if (state.phase === 'discard') {
      const opt = bestDiscard(state.pHand, state.dealer === 0);
      state.selected = new Set(opt.discIdx);
      confirmDiscard(); return;
    }
    if (state.phase === 'peg') {
      const legal = state.pPeg.map((c, i) => ({ c, i, pts: pegScore([...state.pegSeq, c], state.pegTotal + cVal(c.r)) })).filter(x => state.pegTotal + cVal(x.c.r) <= 31);
      if (legal.length) { legal.sort((a, b) => b.pts - a.pts); playPeg(legal[0].i); }
    }
  }

  function onAction(act, idx) {
    if (act === 'cr-deal') deal();
    else if (act === 'cr-sel' && state.phase === 'discard') {
      if (state.selected.has(idx)) state.selected.delete(idx);
      else if (state.selected.size < 2) state.selected.add(idx);
      Sound.click(); renderActiveGame();
    } else if (act === 'cr-confirm' && state.phase === 'discard') confirmDiscard();
    else if (act === 'cr-peg' && state.phase === 'peg') playPeg(idx);
  }

  function render() {
    const cards = state.phase === 'peg' ? state.pPeg : state.pHand;
    return `
      <div class="flex flex-col gap-3.5 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="text-xs flex gap-2"><span class="px-2.5 py-1 rounded-full bg-slate-950/70">You <strong class="text-emerald-300">${state.scoreP}</strong> · Bot <strong class="text-amber-300">${state.scoreB}</strong> / 61</span></div>
        </div>
        <div class="bg-slate-950/45 border border-emerald-700/30 rounded-2xl p-4 flex flex-col items-center gap-2">
          <div class="text-xs font-bold text-amber-300">${state.phase === 'peg' ? `PEGGING COUNT: ${state.pegTotal} / 31` : 'CRIBBAGE TABLE'} ${state.starter && state.phase !== 'discard' && state.phase !== 'idle' ? `· Starter ${cardName(state.starter)}` : ''}</div>
          <div class="flex flex-wrap justify-center gap-1.5 min-h-[90px] items-center">
            ${state.phase === 'peg' ? (state.pegSeq.map(c => renderCard(c, { small: true })).join('') || '<span class="text-xs text-slate-400 italic">Play a card to start count</span>')
              : state.starter && state.phase === 'done' ? renderCard(state.starter)
              : '<span class="text-xs text-emerald-200/60 italic">Discard 2 to Crib, then peg to 31</span>'}
          </div>
        </div>
        <div class="flex flex-col items-center gap-2.5">
          <div class="flex flex-wrap justify-center gap-2 min-h-[94px] items-center">
            ${cards.map((c, i) => {
              const canPeg = state.phase === 'peg' && state.pegTotal + cVal(c.r) <= 31;
              return renderCard(c, {
                playable: state.phase === 'discard' || canPeg,
                selected: state.phase === 'discard' && state.selected.has(i),
                dim: state.phase === 'peg' && !canPeg,
                action: state.phase === 'discard' ? 'cr-sel' : (canPeg ? 'cr-peg' : ''), idx: i
              });
            }).join('')}
          </div>
          <div class="flex gap-2">
            ${state.phase === 'idle' || state.phase === 'done' ? `<button data-action="cr-deal" class="px-6 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold">Deal Hand</button>`
              : state.phase === 'discard' ? `<button data-action="cr-confirm" ${state.selected.size !== 2 ? 'disabled' : ''} class="px-6 py-2 rounded-xl ${state.selected.size === 2 ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-500'} text-sm font-bold">Send 2 to Crib (${state.selected.size}/2)</button>`
              : ''}
          </div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
