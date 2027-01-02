// Hanabi — 4P Cooperative Reverse-Hand Deduction (5 Firework Colors 1-5, 8 Clues, 3 Fuses, Bayesian Bot)
import { Sound } from '../core/sound.js';
import { shuffle } from '../core/cards.js';
import {
  recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics,
  renderOvalTable, animateDeal, animateCardFlight
} from '../core/ui.js';

export const meta = {
  id: 'hanabi',
  name: 'Hanabi',
  icon: '🎆',
  badge: 'Bayesian Clue AI',
  sub: '4P cooperative reverse-hand deduction • You see bots’ cards, not your own!',
  algo: 'Exact Bayesian Clue-Inference & Playability Probability Solver',
  rules: 'Work together with 3 bots to build 5 firework stacks (Red, Yellow, Green, Blue, White) in order from 1 to 5 (max score 25). You can see everyone else’s cards, NOT your own! Spend 1 Clue token (8 max) to tell a teammate all cards of one Color or one Number in their hand, Play a card onto its firework stack (wrong card burns 1 of 3 Fuse tokens!), or Discard a card to regain +1 Clue token.'
};

export const engine = (() => {
  const COLORS = [
    { id: 'R', name: 'Red',    bg: 'from-rose-500 to-red-800 border-rose-300 text-white', dot: 'bg-rose-500' },
    { id: 'Y', name: 'Yellow', bg: 'from-amber-300 to-yellow-600 border-amber-100 text-slate-950', dot: 'bg-amber-400' },
    { id: 'G', name: 'Green',  bg: 'from-emerald-500 to-green-800 border-emerald-300 text-white', dot: 'bg-emerald-500' },
    { id: 'B', name: 'Blue',   bg: 'from-sky-500 to-blue-800 border-sky-300 text-white', dot: 'bg-sky-500' },
    { id: 'W', name: 'White',  bg: 'from-slate-100 to-slate-300 border-white text-slate-950', dot: 'bg-slate-200' }
  ];
  const COUNTS = { 1: 3, 2: 2, 3: 2, 4: 2, 5: 1 };

  let state = {
    hands: [[], [], [], []], // each card: { c, n, knownC, knownN, notC: [], notN: [] }
    deck: [],
    stacks: { R: 0, Y: 0, G: 0, B: 0, W: 0 },
    discard: [],
    clues: 8,
    fuses: 3,
    turn: 0,
    clueTarget: 1, // selected bot for giving clue
    finalTurns: -1,
    phase: 'idle', // idle | play | done
    status: 'Click New Show to launch Hanabi!',
    timer: null
  };

  function score() { return Object.values(state.stacks).reduce((a, b) => a + b, 0); }

  function makeDeck() {
    const d = [];
    for (const col of COLORS) {
      for (let n = 1; n <= 5; n++) {
        for (let k = 0; k < COUNTS[n]; k++) {
          d.push({ c: col.id, n, knownC: null, knownN: null, notC: [], notN: [] });
        }
      }
    }
    return shuffle(d);
  }

  function newGame() {
    clearTimeout(state.timer); clearHint();
    state.deck = makeDeck();
    state.hands = Array.from({ length: 4 }, () => state.deck.splice(0, 4));
    state.stacks = { R: 0, Y: 0, G: 0, B: 0, W: 0 };
    state.discard = [];
    state.clues = 8; state.fuses = 3; state.turn = 0; state.clueTarget = 1; state.finalTurns = -1;
    state.phase = 'play';
    state.status = 'Your turn! Give a Clue to a bot, Play a card, or Discard.';
    Sound.deal();
    pushLog('🎆 Hanabi started — 8 Clues, 3 Fuses. Build all 5 fireworks 1→5!');
    renderActiveGame();
    animateDeal(4, 2);
  }

  // Exact Bayesian probability that card in seatIdx's hand is currently playable (or safely discardable)
  function cardProbs(seatIdx, card) {
    // Count unseen copies of every (c, n) from seatIdx's perspective
    const seen = {};
    const addSeen = (c, n) => { seen[`${c}${n}`] = (seen[`${c}${n}`] || 0) + 1; };
    for (const col of COLORS) for (let n = 1; n <= state.stacks[col.id]; n++) addSeen(col.id, n);
    state.discard.forEach(x => addSeen(x.c, x.n));
    for (let i = 0; i < 4; i++) {
      if (i === seatIdx) continue;
      state.hands[i].forEach(x => addSeen(x.c, x.n));
    }
    let total = 0, playable = 0, useless = 0;
    for (const col of COLORS) {
      if (card.knownC && card.knownC !== col.id) continue;
      if (card.notC.includes(col.id)) continue;
      for (let n = 1; n <= 5; n++) {
        if (card.knownN && card.knownN !== n) continue;
        if (card.notN.includes(n)) continue;
        const rem = Math.max(0, COUNTS[n] - (seen[`${col.id}${n}`] || 0));
        if (!rem) continue;
        total += rem;
        if (state.stacks[col.id] + 1 === n) playable += rem;
        if (n <= state.stacks[col.id]) useless += rem;
      }
    }
    if (!total) return { pPlay: 0, pSafeDiscard: 1 };
    return { pPlay: playable / total, pSafeDiscard: useless / total };
  }

  function finishCheck() {
    const sc = score();
    if (state.fuses <= 0) {
      state.phase = 'done';
      state.status = `💥 All 3 fuses burned! Firework show fizzled (Score: 0).`;
      recordResult('hanabi', 'loss'); Sound.lose(); renderActiveGame(); return true;
    }
    if (sc === 25 || state.finalTurns === 0) {
      state.phase = 'done';
      const grade = sc === 25 ? 'Legendary 25/25!' : sc >= 20 ? 'Excellent!' : sc >= 15 ? 'Solid Show!' : 'Modest Show';
      state.status = `🎆 Show complete! Final Score: ${sc}/25 — ${grade}`;
      recordResult('hanabi', sc >= 18 ? 'win' : 'loss');
      if (sc >= 18) Sound.win(); else Sound.lose();
      renderActiveGame(); return true;
    }
    return false;
  }

  function nextTurn() {
    if (state.finalTurns > 0) state.finalTurns--;
    if (finishCheck()) return;
    state.turn = (state.turn + 1) % 4;
    state.status = state.turn === 0 ? 'Your turn! Play, Discard, or Give a Clue.' : `Bot ${state.turn} deducing...`;
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBot, 640);
  }

  function drawFor(seatIdx) {
    if (state.deck.length) {
      state.hands[seatIdx].push(state.deck.pop());
      if (state.deck.length === 0 && state.finalTurns < 0) {
        state.finalTurns = 4;
        pushLog('⏳ Deck empty — 1 final turn each!');
      }
    }
  }

  function doPlay(seatIdx, cardIdx) {
    if (state.phase !== 'play' || state.turn !== seatIdx) return;
    const h = state.hands[seatIdx];
    const card = h[cardIdx];
    if (!card) return;
    h.splice(cardIdx, 1);
    const who = seatIdx === 0 ? 'You' : `Bot ${seatIdx}`;
    animateCardFlight(seatIdx, `${card.c}${card.n}`, true);
    if (state.stacks[card.c] + 1 === card.n) {
      state.stacks[card.c] = card.n;
      Sound.win();
      if (card.n === 5 && state.clues < 8) {
        state.clues++;
        pushLog(`🎆 ${who} completed ${card.c}5! (+1 Clue token)`);
      } else {
        pushLog(`✨ ${who} played ${card.c}${card.n} cleanly! (Score: ${score()}/25)`);
      }
    } else {
      state.fuses--;
      state.discard.push(card);
      Sound.lose();
      pushLog(`💥 ${who} misplayed ${card.c}${card.n}! Fuse burned (${state.fuses}/3 left).`);
    }
    drawFor(seatIdx);
    nextTurn();
  }

  function doDiscard(seatIdx, cardIdx) {
    if (state.phase !== 'play' || state.turn !== seatIdx) return;
    const h = state.hands[seatIdx];
    const card = h[cardIdx];
    if (!card) return;
    h.splice(cardIdx, 1);
    state.discard.push(card);
    if (state.clues < 8) state.clues++;
    Sound.card();
    pushLog(`♻️ ${seatIdx === 0 ? 'You' : `Bot ${seatIdx}`} discarded ${card.c}${card.n} (Clues: ${state.clues}/8).`);
    drawFor(seatIdx);
    nextTurn();
  }

  function doClue(giverIdx, targetIdx, kind, val) {
    if (state.phase !== 'play' || state.turn !== giverIdx || state.clues <= 0 || giverIdx === targetIdx) return;
    const h = state.hands[targetIdx];
    const matched = [];
    h.forEach((c, i) => {
      if (kind === 'color') {
        if (c.c === val) { c.knownC = val; matched.push(i + 1); }
        else if (!c.notC.includes(val)) c.notC.push(val);
      } else {
        if (c.n === val) { c.knownN = val; matched.push(i + 1); }
        else if (!c.notN.includes(val)) c.notN.push(val);
      }
    });
    if (!matched.length) return;
    state.clues--;
    Sound.chip();
    const who = giverIdx === 0 ? 'You' : `Bot ${giverIdx}`;
    const tgt = targetIdx === 0 ? 'You' : `Bot ${targetIdx}`;
    const colName = kind === 'color' ? COLORS.find(x => x.id === val).name : `#${val}`;
    pushLog(`💡 ${who} clued ${tgt}: ${colName} (slot${matched.length > 1 ? 's' : ''} ${matched.join(', ')})`);
    nextTurn();
  }

  function bestHanabiAction(seatIdx) {
    const h = state.hands[seatIdx];
    // 1. Check if any card has high P(playable)
    let bestPlayIdx = -1, bestP = 0;
    h.forEach((c, i) => {
      const { pPlay } = cardProbs(seatIdx, c);
      if (pPlay > bestP) { bestP = pPlay; bestPlayIdx = i; }
    });
    const playThresh = state.fuses >= 2 ? 0.78 : 0.99;
    if (bestPlayIdx >= 0 && bestP >= playThresh) return { type: 'play', idx: bestPlayIdx, p: bestP };

    // 2. Give a helpful clue if clues > 0 (prioritize immediately playable unknown card!)
    if (state.clues > 0) {
      let bestClue = null, bestVal = -1;
      for (let off = 1; off <= 3; off++) {
        const tgt = (seatIdx + off) % 4;
        const th = state.hands[tgt];
        // Try number clues & color clues
        for (const n of [1, 2, 3, 4, 5]) {
          const hits = th.filter(c => c.n === n);
          if (!hits.length) continue;
          const newlyPlayable = hits.filter(c => state.stacks[c.c] + 1 === c.n && !c.knownN).length;
          const newInfo = hits.filter(c => !c.knownN).length;
          const sc = newlyPlayable * 20 + newInfo * 3 + (tgt === 0 ? 4 : 0);
          if (sc > bestVal && newInfo > 0) { bestVal = sc; bestClue = { type: 'clue', tgt, kind: 'num', val: n }; }
        }
        for (const col of COLORS) {
          const hits = th.filter(c => c.c === col.id);
          if (!hits.length) continue;
          const newlyPlayable = hits.filter(c => state.stacks[c.c] + 1 === c.n && !c.knownC).length;
          const newInfo = hits.filter(c => !c.knownC).length;
          const sc = newlyPlayable * 19 + newInfo * 3 + (tgt === 0 ? 4 : 0);
          if (sc > bestVal && newInfo > 0) { bestVal = sc; bestClue = { type: 'clue', tgt, kind: 'color', val: col.id }; }
        }
      }
      if (bestClue && (bestVal >= 18 || state.clues >= 5)) return bestClue;
    }

    // 3. Discard safest card (highest pSafeDiscard, avoid known 5s)
    let bestDisc = 0, bestSafe = -1;
    h.forEach((c, i) => {
      const { pSafeDiscard } = cardProbs(seatIdx, c);
      const sc = pSafeDiscard * 10 - (c.knownN === 5 ? 20 : 0) - (c.knownC || c.knownN ? 1 : 0);
      if (sc > bestSafe) { bestSafe = sc; bestDisc = i; }
    });
    if (state.clues < 8) return { type: 'discard', idx: bestDisc };
    return { type: 'play', idx: Math.max(0, bestPlayIdx) };
  }

  function runBot() {
    if (state.phase !== 'play' || state.turn === 0) return;
    const act = bestHanabiAction(state.turn);
    if (act.type === 'play') doPlay(state.turn, act.idx);
    else if (act.type === 'clue') doClue(state.turn, act.tgt, act.kind, act.val);
    else doDiscard(state.turn, act.idx);
  }

  function updateBrain() {
    setBrainMetrics(`
      <div class="grid grid-cols-3 gap-1.5">
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-amber-300">🎆 ${score()}/25</div><div class="text-[9px] text-slate-400">Fireworks</div></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-sky-300">💡 ${state.clues}/8</div><div class="text-[9px] text-slate-400">Clues</div></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold ${state.fuses <= 1 ? 'text-rose-400' : 'text-emerald-300'}">💣 ${state.fuses}/3</div><div class="text-[9px] text-slate-400">Fuses</div></div>
      </div>
    `);
  }

  function getHint() {
    if (state.phase !== 'play') return { html: 'Click <strong>New Show</strong>.' };
    if (state.turn !== 0) return { html: 'Wait for teammates.' };
    const act = bestHanabiAction(0);
    if (act.type === 'play') return { html: `Bayesian EV: <strong>Play Slot #${act.idx + 1}</strong> (${(act.p * 100).toFixed(0)}% playable)!`, cardIdx: act.idx };
    if (act.type === 'clue') return { html: `Bayesian EV: <strong>Clue Bot ${act.tgt}</strong> about <strong>${act.kind === 'color' ? COLORS.find(x => x.id === act.val).name : `#${act.val}`}</strong>.` };
    return { html: `Bayesian EV: <strong>Discard Slot #${act.idx + 1}</strong> to regain a Clue token.`, cardIdx: act.idx };
  }

  function botPlayTurn() {
    if (state.phase === 'idle' || state.phase === 'done') { newGame(); return; }
    if (state.turn !== 0) return;
    const act = bestHanabiAction(0);
    if (act.type === 'play') doPlay(0, act.idx);
    else if (act.type === 'clue') doClue(0, act.tgt, act.kind, act.val);
    else doDiscard(0, act.idx);
  }

  function onAction(a, idx) {
    if (a === 'hb-new') newGame();
    else if (a === 'hb-play') doPlay(0, idx);
    else if (a === 'hb-disc') doDiscard(0, idx);
    else if (a === 'hb-tgt') { state.clueTarget = idx; Sound.click(); renderActiveGame(); }
    else if (a.startsWith('hb-cc-')) doClue(0, state.clueTarget, 'color', a.replace('hb-cc-', ''));
    else if (a.startsWith('hb-cn-')) doClue(0, state.clueTarget, 'num', Number(a.replace('hb-cn-', '')));
  }

  function render() {
    const myHand = state.hands[0] || [];
    const tgtHand = state.hands[state.clueTarget] || [];
    const availCols = [...new Set(tgtHand.map(c => c.c))];
    const availNums = [...new Set(tgtHand.map(c => c.n))].sort((a, b) => a - b);

    return `
      <div class="flex flex-col gap-3 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex items-center gap-2">
            <span class="text-[11px] font-bold text-slate-300">Deck: ${state.deck.length}</span>
            <button data-action="hb-new" class="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold">New Show</button>
          </div>
        </div>
        ${renderOvalTable({
          seats: [1, 2, 3].map(i => ({
            seatIdx: i,
            name: `Bot ${i}`,
            badge: state.clueTarget === i ? '<span class="px-1 rounded bg-sky-500 text-slate-950 text-[9px] font-black">CLUE</span>' : '',
            sub: (state.hands[i] || []).map(c => `<span class="inline-block px-1 mx-0.5 rounded font-black text-[10px] ${COLORS.find(x => x.id === c.c).dot} ${c.c === 'Y' || c.c === 'W' ? 'text-slate-950' : 'text-white'}">${c.c}${c.n}</span>`).join(''),
            active: state.phase === 'play' && state.turn === i
          })),
          centerHtml: `
            <div class="flex flex-col items-center gap-2">
              <div class="flex gap-1.5">
                ${COLORS.map(col => `<div class="w-11 h-14 rounded-lg bg-gradient-to-b ${col.bg} border-2 flex flex-col items-center justify-center shadow"><span class="text-[9px] font-bold opacity-80">${col.id}</span><span class="text-lg font-black">${state.stacks[col.id]}</span></div>`).join('')}
              </div>
              <div class="text-[10px] font-bold text-amber-200">💡 ${state.clues}/8 Clues · 💣 ${state.fuses}/3 Fuses · Score ${score()}/25</div>
            </div>
          `
        })}
        <div class="flex flex-col items-center gap-2">
          <div class="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Your Hidden Hand (Clues Received)</div>
          <div class="flex flex-wrap justify-center gap-2">
            ${myHand.map((c, i) => {
              const { pPlay } = cardProbs(0, c);
              const colInfo = c.knownC ? COLORS.find(x => x.id === c.knownC) : null;
              const bg = colInfo ? `bg-gradient-to-b ${colInfo.bg}` : 'bg-gradient-to-b from-slate-800 to-slate-950 border-slate-600 text-slate-200';
              return `
                <div class="flex flex-col items-center gap-1">
                  <div class="w-20 h-24 rounded-xl border-2 ${bg} p-1.5 flex flex-col items-center justify-between shadow-lg">
                    <span class="text-[9px] font-bold opacity-80">Slot #${i + 1}</span>
                    <span class="text-xl font-black">${c.knownN ?? '?'}</span>
                    <span class="text-[9px] font-bold ${pPlay >= 0.8 ? 'text-emerald-300' : 'opacity-75'}">${(pPlay * 100).toFixed(0)}% play</span>
                  </div>
                  ${state.phase === 'play' && state.turn === 0 ? `
                    <div class="flex gap-1">
                      <button data-action="hb-play" data-idx="${i}" class="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold">Play</button>
                      <button data-action="hb-disc" data-idx="${i}" class="px-1.5 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-slate-200 text-[10px] font-bold">Disc</button>
                    </div>
                  ` : ''}
                </div>
              `;
            }).join('')}
          </div>
          ${state.phase === 'idle' || state.phase === 'done'
            ? `<button data-action="hb-new" class="px-6 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold">Start Hanabi Show</button>`
            : state.turn === 0 && state.clues > 0 ? `
              <div class="flex flex-wrap items-center justify-center gap-1.5 bg-slate-950/60 border border-slate-800 rounded-xl px-3 py-1.5">
                <span class="text-[10px] font-bold text-sky-300">Give Clue:</span>
                ${[1, 2, 3].map(b => `<button data-action="hb-tgt" data-idx="${b}" class="px-2 py-0.5 rounded text-[10px] font-bold ${state.clueTarget === b ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-300'}">Bot ${b}</button>`).join('')}
                <span class="text-slate-600">|</span>
                ${availCols.map(cid => {
                  const col = COLORS.find(x => x.id === cid);
                  return `<button data-action="hb-cc-${cid}" class="px-2 py-0.5 rounded text-[10px] font-black ${col.dot} ${cid === 'Y' || cid === 'W' ? 'text-slate-950' : 'text-white'}">${col.name}</button>`;
                }).join('')}
                ${availNums.map(n => `<button data-action="hb-cn-${n}" class="px-2 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-white text-[10px] font-black">#${n}</button>`).join('')}
              </div>
            ` : ''}
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
