// Koi-Koi (Hanafuda) — 48-Card 12-Month Japanese Flower Deck, Yaku Scoring & Koi-Koi vs Stop EV Solver
import { Sound } from '../core/sound.js';
import { shuffle } from '../core/cards.js';
import { recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics, animateDeal } from '../core/ui.js';

export const meta = {
  id: 'koikoi',
  name: 'Koi-Koi (Hanafuda)',
  icon: '🌸',
  badge: 'Yaku & Koi-Koi EV',
  sub: '48-card Japanese Hanafuda • Match months, complete Yaku, call Koi-Koi or Stop',
  algo: 'Yaku-Completion EV & Koi-Koi Risk-Reward Optimizer',
  rules: 'Match cards from your hand to same-month cards on the field, then flip a deck card to match again. Complete Yaku (Brights, Boar-Deer-Butterfly, Ribbons, Animals, Chaff) and choose Stop (bank points) or Koi-Koi (continue for higher score, risking opponent scoring first).'
};

export const engine = (() => {
  const MONTHS = [
    ['Jan Pine','🌲'],['Feb Plum','🌺'],['Mar Cherry','🌸'],['Apr Wisteria','🪻'],
    ['May Iris','🪷'],['Jun Peony','🌹'],['Jul Clover','🍀'],['Aug Moon','🌕'],
    ['Sep Mum','🌼'],['Oct Maple','🍁'],['Nov Willow','🌧️'],['Dec Paulownia','🦅']
  ];
  const TYPE_BADGE = { bright: '☀️', animal: '🦌', ribbon: '🎗️', chaff: '🍃' };

  function makeHanafuda() {
    const typesByMonth = [
      ['bright','ribbon','chaff','chaff'], ['animal','ribbon','chaff','chaff'], ['bright','ribbon','chaff','chaff'],
      ['animal','ribbon','chaff','chaff'], ['animal','ribbon','chaff','chaff'], ['animal','ribbon','chaff','chaff'],
      ['animal','ribbon','chaff','chaff'], ['bright','animal','chaff','chaff'], ['animal','ribbon','chaff','chaff'],
      ['animal','ribbon','chaff','chaff'], ['bright','animal','ribbon','chaff'], ['bright','chaff','chaff','chaff']
    ];
    const deck = []; let id = 0;
    for (let m = 0; m < 12; m++) {
      for (const t of typesByMonth[m]) deck.push({ id: id++, m, type: t, icon: MONTHS[m][1], name: MONTHS[m][0] });
    }
    return shuffle(deck);
  }

  function calcYaku(cap) {
    const br = cap.filter(c => c.type === 'bright').length;
    const an = cap.filter(c => c.type === 'animal').length;
    const rb = cap.filter(c => c.type === 'ribbon').length;
    const ch = cap.filter(c => c.type === 'chaff').length;
    let pts = 0; const names = [];
    if (br >= 5) { pts += 10; names.push('Five Brights (10)'); }
    else if (br === 4) { pts += 8; names.push('Four Brights (8)'); }
    else if (br === 3) { pts += 5; names.push('Three Brights (5)'); }
    if (an >= 5) { pts += an - 4; names.push(`Animals (${an - 4})`); }
    if (rb >= 5) { pts += rb - 4; names.push(`Ribbons (${rb - 4})`); }
    if (ch >= 10) { pts += ch - 9; names.push(`Chaff (${ch - 9})`); }
    return { pts, names };
  }

  function cardVal(c) { return c.type === 'bright' ? 5 : c.type === 'animal' ? 3 : c.type === 'ribbon' ? 2 : 1; }

  function renderHana(c, opts = {}) {
    const bg = c.type === 'bright' ? 'from-amber-200 to-yellow-100 border-amber-500' : c.type === 'animal' ? 'from-emerald-100 to-teal-50 border-emerald-500' : c.type === 'ribbon' ? 'from-rose-100 to-pink-50 border-rose-400' : 'from-slate-100 to-slate-200 border-slate-400';
    return `<button ${opts.action ? `data-action="${opts.action}" data-idx="${opts.idx}"` : ''} class="w-14 h-20 sm:w-16 sm:h-24 rounded-lg bg-gradient-to-b ${bg} border-2 text-slate-900 flex flex-col items-center justify-between p-1 shadow ${opts.playable ? 'hover:-translate-y-1.5 cursor-pointer transition' : ''}">
      <div class="text-[9px] font-black leading-none flex justify-between w-full"><span>M${c.m + 1}</span><span>${TYPE_BADGE[c.type]}</span></div>
      <div class="text-2xl leading-none">${c.icon}</div>
      <div class="text-[8px] font-bold uppercase tracking-tight truncate w-full text-center">${c.type}</div>
    </button>`;
  }

  let state = {
    deck: [], field: [], pHand: [], bHand: [], pCap: [], bCap: [],
    pLastYaku: 0, bLastYaku: 0, scoreP: 0, scoreB: 0, phase: 'idle',
    status: 'Click Deal Round to play Koi-Koi (Hanafuda).'
  };

  function deal() {
    clearHint();
    const d = makeHanafuda();
    state.pHand = d.slice(0, 8); state.bHand = d.slice(8, 16);
    state.field = d.slice(16, 24); state.deck = d.slice(24);
    state.pCap = []; state.bCap = []; state.pLastYaku = 0; state.bLastYaku = 0;
    state.phase = 'play';
    state.status = 'Play a card from your hand to match a same-month field card (M1–M12).';
    Sound.deal(); animateDeal(2, 2); renderActiveGame();
  }

  function resolveCapture(card, capArr) {
    const matchIdx = state.field.findIndex(f => f.m === card.m);
    if (matchIdx >= 0) {
      const taken = state.field.splice(matchIdx, 1)[0];
      capArr.push(card, taken);
      return true;
    }
    state.field.push(card);
    return false;
  }

  function bestHandIdx(hand) {
    let best = 0, bestScore = -99;
    hand.forEach((c, i) => {
      const m = state.field.find(f => f.m === c.m);
      const sc = m ? (cardVal(c) + cardVal(m) + 5) : -cardVal(c);
      if (sc > bestScore) { bestScore = sc; best = i; }
    });
    return best;
  }

  function playUserCard(idx) {
    if (state.phase !== 'play') return;
    const card = state.pHand.splice(idx, 1)[0];
    if (!card) return;
    resolveCapture(card, state.pCap);
    if (state.deck.length) resolveCapture(state.deck.pop(), state.pCap);
    Sound.card();

    const y = calcYaku(state.pCap);
    if (y.pts > state.pLastYaku) {
      state.pLastYaku = y.pts;
      if (!state.pHand.length) { finishRound('player', y.pts, y.names); return; }
      state.phase = 'koikoi';
      state.status = `Yaku completed: ${y.names.join(', ')} (${y.pts} pts)! Stop & Bank or call Koi-Koi?`;
      renderActiveGame(); return;
    }
    botTurn();
  }

  function botTurn() {
    if (!state.bHand.length) { finishRound('draw', 0, []); return; }
    const bi = bestHandIdx(state.bHand);
    const card = state.bHand.splice(bi, 1)[0];
    resolveCapture(card, state.bCap);
    if (state.deck.length) resolveCapture(state.deck.pop(), state.bCap);
    const by = calcYaku(state.bCap);
    if (by.pts > state.bLastYaku) {
      state.bLastYaku = by.pts;
      if (by.pts >= 3 || state.bHand.length <= 2) { finishRound('bot', by.pts, by.names); return; }
      pushLog(`Bot called Koi-Koi at ${by.pts} pts!`);
    }
    if (!state.pHand.length && !state.bHand.length) { finishRound('draw', 0, []); return; }
    state.phase = 'play';
    state.status = 'Your turn — play a card to match a month on the field.';
    renderActiveGame();
  }

  function finishRound(winner, pts, names) {
    state.phase = 'done';
    if (winner === 'player') {
      state.scoreP += pts;
      state.status = `🌸 You won the round (+${pts} pts: ${names.join(', ')})!`;
      recordResult('koikoi', 'win'); Sound.win();
    } else if (winner === 'bot') {
      state.scoreB += pts;
      state.status = `Bot won the round (+${pts} pts: ${names.join(', ')}).`;
      recordResult('koikoi', 'loss'); Sound.lose();
    } else {
      state.status = 'Round ended in a Draw (no new Yaku).';
      recordResult('koikoi', 'push'); Sound.click();
    }
    pushLog(`Koi-Koi: ${state.status}`);
    renderActiveGame();
  }

  function updateBrain() {
    const py = calcYaku(state.pCap);
    setBrainMetrics(`
      <div class="grid grid-cols-2 gap-2">
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-emerald-300">${state.scoreP} – ${state.scoreB}</div><div class="text-[10px] text-slate-400">Match Score</div></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-amber-300">${py.pts} pts</div><div class="text-[10px] text-slate-400">Current Yaku</div></div>
      </div>
    `);
  }

  function getHint() {
    if (state.phase === 'koikoi') return { html: state.pLastYaku >= 3 || state.pHand.length <= 2 ? '<strong>Stop & Bank</strong> — lock in your Yaku points!' : '<strong>Call Koi-Koi</strong> — plenty of cards left to grow your Yaku.' };
    if (state.phase !== 'play') return { html: 'Click <strong>Deal Round</strong>.' };
    const i = bestHandIdx(state.pHand);
    const c = state.pHand[i];
    return { html: `Best play: <strong>M${c.m + 1} ${c.name} (${c.type})</strong>.`, cardIdx: i };
  }

  function botPlayTurn() {
    if (state.phase === 'idle' || state.phase === 'done') { deal(); return; }
    if (state.phase === 'koikoi') {
      if (state.pLastYaku >= 3 || state.pHand.length <= 2) finishRound('player', state.pLastYaku, calcYaku(state.pCap).names);
      else { state.phase = 'play'; botTurn(); }
      return;
    }
    playUserCard(bestHandIdx(state.pHand));
  }

  function onAction(act, idx) {
    if (act === 'kk-deal') deal();
    else if (act === 'kk-play') playUserCard(idx);
    else if (act === 'kk-stop' && state.phase === 'koikoi') finishRound('player', state.pLastYaku, calcYaku(state.pCap).names);
    else if (act === 'kk-koi' && state.phase === 'koikoi') { pushLog('You called Koi-Koi!'); state.phase = 'play'; botTurn(); }
  }

  function render() {
    return `
      <div class="flex flex-col gap-3.5 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="text-xs flex gap-2"><span class="px-2 py-1 rounded bg-slate-950/70">You <strong>${state.scoreP}</strong> · Bot <strong>${state.scoreB}</strong></span><button data-action="kk-deal" class="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 font-bold">New Round</button></div>
        </div>
        <div class="bg-slate-950/45 border border-emerald-700/30 rounded-2xl p-3">
          <div class="text-[10px] uppercase tracking-wider text-amber-300/80 mb-2 text-center">Field (${state.field.length} cards) · Deck ${state.deck.length} · Captured: You ${state.pCap.length} / Bot ${state.bCap.length}</div>
          <div class="flex flex-wrap justify-center gap-1.5 min-h-[96px] items-center">${state.field.map(c => renderHana(c)).join('') || '<span class="text-xs text-slate-400 italic">Click Deal Round to begin</span>'}</div>
        </div>
        <div class="flex flex-col items-center gap-2.5">
          <div class="flex flex-wrap justify-center gap-1.5 min-h-[96px] items-center">
            ${state.pHand.map((c, i) => renderHana(c, { playable: state.phase === 'play', action: state.phase === 'play' ? 'kk-play' : '', idx: i })).join('')}
          </div>
          <div class="flex gap-2">
            ${state.phase === 'idle' || state.phase === 'done' ? `<button data-action="kk-deal" class="px-6 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold">Deal Round</button>`
              : state.phase === 'koikoi' ? `<button data-action="kk-stop" class="px-5 py-2 rounded-xl bg-emerald-600 text-white text-sm font-bold">Stop & Bank (${state.pLastYaku} pts)</button><button data-action="kk-koi" class="px-5 py-2 rounded-xl bg-rose-600 text-white text-sm font-bold">Call Koi-Koi!</button>`
              : ''}
          </div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
