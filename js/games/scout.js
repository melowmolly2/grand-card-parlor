// SCOUT — 3P-5P Modern Ladder-Climbing (No Reordering! Flip Hand Once, Scout Active Play)
import { Sound } from '../core/sound.js';
import { shuffle } from '../core/cards.js';
import {
  recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics,
  renderOvalTable, animateDeal
} from '../core/ui.js';

export const meta = {
  id: 'scout',
  name: 'SCOUT',
  icon: '🎪',
  badge: 'Combo-Window AI',
  sub: '3P–5P • Cannot reorder hand! • Flip once, beat sets/runs, or Scout cards from the table',
  algo: 'Contiguous Set/Run Window & Scout-Insertion EV Solver',
  rules: 'Each card has a top/bottom number (you may flip your entire hand once at the start of the round). You CANNOT reorder your hand! Play a contiguous slice of matching numbers (Set) or consecutive numbers (Run) stronger than the active play (longer always wins; sets beat runs of equal length), OR Scout either end card from the active play to insert anywhere in your hand (giving its owner +1 pt). First to empty hand wins the round!'
};

export const engine = (() => {
  function isValidCombo(cards) {
    if (!cards.length) return null;
    const vals = cards.map(c => c.val);
    if (vals.length === 1) return { len: 1, isSet: true, high: vals[0] };
    const allSame = vals.every(v => v === vals[0]);
    if (allSame) return { len: vals.length, isSet: true, high: vals[0] };
    let inc = true, dec = true;
    for (let i = 1; i < vals.length; i++) {
      if (vals[i] !== vals[i - 1] + 1) inc = false;
      if (vals[i] !== vals[i - 1] - 1) dec = false;
    }
    if (inc || dec) return { len: vals.length, isSet: false, high: Math.max(...vals) };
    return null;
  }

  function beats(a, b) {
    if (!a) return false;
    if (!b) return true;
    if (a.len !== b.len) return a.len > b.len;
    if (a.isSet !== b.isSet) return a.isSet;
    return a.high > b.high;
  }

  function findBestMove(hand, activeCombo) {
    let best = null;
    for (let l = 0; l < hand.length; l++) {
      for (let r = l + 1; r <= hand.length; r++) {
        const combo = isValidCombo(hand.slice(l, r));
        if (combo && beats(combo, activeCombo)) {
          if (!best || combo.len > best.combo.len || (combo.len === best.combo.len && combo.high > best.combo.high)) {
            best = { l, r, combo };
          }
        }
      }
    }
    return best;
  }

  function buildDeck(n) {
    const pairs = [];
    const maxV = n <= 3 ? 9 : 10;
    for (let a = 1; a <= maxV; a++) {
      for (let b = a + 1; b <= maxV; b++) {
        pairs.push(Math.random() < 0.5 ? { val: a, flip: b } : { val: b, flip: a });
      }
    }
    return shuffle(pairs);
  }

  let state = {
    playerCount: 4, seats: [], turn: 0, phase: 'idle', // idle | flip | play | done
    active: null, activeOwner: -1, selStart: -1, selEnd: -1,
    status: 'Click New Game to play SCOUT!', timer: null
  };

  function newGame(n = state.playerCount) {
    clearTimeout(state.timer); clearHint();
    state.playerCount = Math.max(3, Math.min(5, Number(n) || 4));
    const deck = buildDeck(state.playerCount);
    const each = Math.floor(deck.length / state.playerCount);
    state.seats = Array.from({ length: state.playerCount }, (_, i) => ({
      idx: i, name: i === 0 ? 'You' : `Bot ${i}`,
      hand: deck.splice(0, each), pts: 0
    }));
    state.active = null; state.activeOwner = -1; state.selStart = -1; state.selEnd = -1;
    state.turn = 0; state.phase = 'flip';
    state.status = 'Round start: Keep your hand or Flip it upside-down once (then you cannot reorder)!';
    Sound.deal();
    pushLog(`SCOUT (${state.playerCount}P) dealt — keep or flip your hand!`);
    renderActiveGame();
    animateDeal(state.playerCount, 2);
  }

  function endRound(winnerIdx) {
    state.phase = 'done';
    state.seats.forEach(s => { if (s.idx !== winnerIdx) s.pts -= s.hand.length; });
    const w = state.seats[winnerIdx];
    state.status = w.idx === 0 ? `🏆 You emptied your hand and WON SCOUT! (${w.pts} pts)` : `${w.name} went out first! (You: ${state.seats[0].pts} pts)`;
    recordResult('scout', w.idx === 0 ? 'win' : 'loss');
    if (w.idx === 0) Sound.win(); else Sound.lose();
    renderActiveGame();
  }

  function playSlice(seatIdx, l, r) {
    const s = state.seats[seatIdx];
    const slice = s.hand.slice(l, r);
    const combo = isValidCombo(slice);
    const curCombo = state.active ? isValidCombo(state.active) : null;
    if (!combo || !beats(combo, curCombo)) return;
    if (state.active) s.pts += state.active.length;
    s.hand.splice(l, r - l);
    state.active = slice;
    state.activeOwner = seatIdx;
    state.selStart = -1; state.selEnd = -1;
    Sound.card();
    pushLog(`${s.name} played [${slice.map(c => c.val).join('-')}]!`);
    if (s.hand.length === 0) { endRound(seatIdx); return; }
    state.turn = (seatIdx + 1) % state.playerCount;
    if (state.turn === state.activeOwner) {
      pushLog(`Everyone passed back to ${s.name} — table cleared!`);
      state.active = null; state.activeOwner = -1;
    }
    state.status = state.turn === 0 ? 'Your turn: select a contiguous set/run to Show, or Scout!' : `${state.seats[state.turn].name} thinking...`;
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBot, 600);
  }

  function scoutEnd(seatIdx, end) {
    if (!state.active || !state.active.length) return;
    const card = end === 'left' ? state.active.shift() : state.active.pop();
    if (state.activeOwner >= 0) state.seats[state.activeOwner].pts++;
    if (!state.active.length) { state.active = null; state.activeOwner = -1; }
    const s = state.seats[seatIdx];
    // Insert at best adjacent match index
    let ins = s.hand.findIndex(c => c.val === card.val || Math.abs(c.val - card.val) === 1);
    if (ins < 0) ins = s.hand.length;
    s.hand.splice(ins, 0, card);
    Sound.chip();
    pushLog(`${s.name} scouted ${card.val} (${end}) into their hand (+1 pt to owner).`);
    state.turn = (seatIdx + 1) % state.playerCount;
    state.status = state.turn === 0 ? 'Your turn!' : `${state.seats[state.turn].name} thinking...`;
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBot, 600);
  }

  function runBot() {
    if (state.phase !== 'play' || state.turn === 0) return;
    const curCombo = state.active ? isValidCombo(state.active) : null;
    const mv = findBestMove(state.seats[state.turn].hand, curCombo);
    if (mv) playSlice(state.turn, mv.l, mv.r);
    else scoutEnd(state.turn, Math.random() < 0.5 ? 'left' : 'right');
  }

  function updateBrain() {
    const me = state.seats[0];
    if (!me) return;
    const cur = state.active ? isValidCombo(state.active) : null;
    const mv = findBestMove(me.hand, cur);
    setBrainMetrics(`
      <div class="grid grid-cols-2 gap-2">
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-emerald-300">${me.pts} pts</div><div class="text-[10px] text-slate-400">Your Score</div></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-amber-300">${mv ? `${mv.combo.len}-card` : 'Scout'}</div><div class="text-[10px] text-slate-400">Best Move</div></div>
      </div>
    `);
  }

  function getHint() {
    if (state.phase === 'flip') return { html: 'Pick <strong>Keep</strong> or <strong>Flip Hand</strong> based on which side gives longer matching/consecutive runs.' };
    if (state.phase !== 'play') return { html: 'Click <strong>New Game</strong>.' };
    const mv = findBestMove(state.seats[0].hand, state.active ? isValidCombo(state.active) : null);
    if (mv) return { html: `Select cards <strong>${mv.l + 1}–${mv.r}</strong> (${state.seats[0].hand.slice(mv.l, mv.r).map(c => c.val).join('-')}) and click <strong>Show!</strong>` };
    return { html: 'No legal play beats the table — click <strong>Scout Left</strong> or <strong>Scout Right</strong>.' };
  }

  function botPlayTurn() {
    if (state.phase === 'idle' || state.phase === 'done') { newGame(); return; }
    if (state.phase === 'flip') { state.phase = 'play'; renderActiveGame(); return; }
    if (state.turn !== 0) return;
    const mv = findBestMove(state.seats[0].hand, state.active ? isValidCombo(state.active) : null);
    if (mv) playSlice(0, mv.l, mv.r);
    else scoutEnd(0, 'left');
  }

  function onAction(a, idx) {
    if (a === 'sc-new') newGame();
    else if (a === 'sc-seats') newGame(idx);
    else if (a === 'sc-keep') { state.phase = 'play'; renderActiveGame(); }
    else if (a === 'sc-flip') {
      state.seats[0].hand = state.seats[0].hand.map(c => ({ val: c.flip, flip: c.val })).reverse();
      state.phase = 'play';
      pushLog('You flipped your hand upside-down!');
      renderActiveGame();
    } else if (a === 'sc-card') {
      const i = Number(idx);
      if (state.selStart < 0) { state.selStart = i; state.selEnd = i + 1; }
      else if (i < state.selStart) state.selStart = i;
      else if (i >= state.selEnd) state.selEnd = i + 1;
      else { state.selStart = i; state.selEnd = i + 1; }
      renderActiveGame();
    } else if (a === 'sc-show') {
      if (state.selStart >= 0) playSlice(0, state.selStart, state.selEnd);
    } else if (a === 'sc-scout-l') scoutEnd(0, 'left');
    else if (a === 'sc-scout-r') scoutEnd(0, 'right');
  }

  function render() {
    const me = state.seats[0] || { hand: [], pts: 0 };
    const bots = state.seats.slice(1);
    const pills = [3, 4, 5].map(n => `<button data-action="sc-seats" data-idx="${n}" class="px-2 py-1 rounded text-[11px] font-bold ${state.playerCount === n ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}">${n}P</button>`).join('');
    const selSlice = state.selStart >= 0 ? me.hand.slice(state.selStart, state.selEnd) : [];
    const selCombo = isValidCombo(selSlice);
    const curCombo = state.active ? isValidCombo(state.active) : null;
    const canShow = state.phase === 'play' && state.turn === 0 && selCombo && beats(selCombo, curCombo);

    return `
      <div class="flex flex-col gap-3 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex items-center gap-1.5">${pills}<button data-action="sc-new" class="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold">New Game</button></div>
        </div>
        ${renderOvalTable({
          seats: bots.map(b => ({ seatIdx: b.idx, name: b.name, sub: `${b.hand.length}c · ${b.pts} pts`, active: state.phase === 'play' && state.turn === b.idx })),
          centerHtml: state.active ? `
            <div class="flex flex-col items-center gap-1.5">
              <div class="text-[11px] text-amber-300 font-bold">Active (${state.seats[state.activeOwner].name}):</div>
              <div class="flex gap-1">${state.active.map(c => `<div class="w-12 h-16 rounded-xl bg-amber-400 border-2 border-white text-slate-950 flex items-center justify-center font-black text-xl shadow">${c.val}</div>`).join('')}</div>
            </div>
          ` : '<div class="text-xs text-slate-300 italic">Open lead — play any Set or Run!</div>'
        })}
        <div class="flex flex-col items-center gap-2">
          <div class="flex flex-wrap justify-center gap-1 items-center min-h-[78px]">
            ${me.hand.map((c, i) => {
              const sel = i >= state.selStart && i < state.selEnd;
              return `<button data-action="${state.phase === 'play' && state.turn === 0 ? 'sc-card' : ''}" data-idx="${i}" class="w-11 h-16 rounded-xl border-2 flex flex-col items-center justify-between py-1 shadow transition ${sel ? 'bg-amber-400 border-white text-slate-950 -translate-y-2' : 'bg-slate-900 border-cyan-400/70 text-white'}"><span class="text-sm font-black leading-none">${c.val}</span><span class="text-[8px] opacity-60">${c.flip}</span></button>`;
            }).join('')}
          </div>
          <div class="flex flex-wrap justify-center gap-2">
            ${state.phase === 'flip' ? `
              <button data-action="sc-keep" class="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">Keep This Side</button>
              <button data-action="sc-flip" class="px-4 py-2 rounded-xl bg-purple-600 text-white text-xs font-bold">🔄 Flip Hand Upside-Down</button>
            ` : state.phase === 'play' && state.turn === 0 ? `
              <button data-action="sc-show" ${!canShow ? 'disabled' : ''} class="px-4 py-2 rounded-xl ${canShow ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-slate-700 opacity-50'} text-white text-xs font-bold">▶ Show (${selSlice.map(c => c.val).join('-') || 'select'})</button>
              ${state.active ? `<button data-action="sc-scout-l" class="px-3 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold">Scout Left (${state.active[0].val})</button><button data-action="sc-scout-r" class="px-3 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold">Scout Right (${state.active[state.active.length - 1].val})</button>` : ''}
            ` : state.phase === 'idle' || state.phase === 'done' ? `<button data-action="sc-new" class="px-6 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold">Deal New Game</button>` : '<span class="text-xs text-slate-400 italic">Bots playing...</span>'}
          </div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
