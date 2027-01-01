import { Sound } from '../core/sound.js';
import {
  SUIT_SYM, makeDeck, cardName, sortHandByRank, renderCard
} from '../core/cards.js';
import {
  getHintCardIdx, recordResult, pushLog, showToast,
  clearHint, renderActiveGame, setBrainMetrics
} from '../core/ui.js';

export const meta = {
  id: 'durak',
  name: 'Durak (Podkidnoy)',
  icon: '🛡️',
  badge: 'Hand-Cost EV Solver',
  sub: '2–6 player 36-card Russian attack/defend battle · Trump conservation',
  algo: 'Hand-Cost EV Solver (2P–6P Clockwise Attack-Defend & Trump Conservation)',
  rules: '2 to 6 players with a 36-card deck (6–A). Attacker attacks the next active player clockwise. Defender beats each attack with higher same-suit or Trump (or Takes the pile). Refill to 6 cards after each bout. Empty your hand after the stock runs out to escape; last player with cards is the Durak!'
};

export const engine = (() => {
  const SEATS = ['You', 'East Bot', 'North Bot', 'West Bot', 'Bot 4', 'Bot 5'];
  const state = {
    playerCount: 2,
    stock: [],
    trumpCard: null,
    trumpSuit: 'S',
    hands: [[], []],
    attacker: 0,
    defender: 1,
    table: [],
    phase: 'idle',
    status: 'Choose 2P–6P and click New Match to deal Durak.',
    timer: null
  };

  function cardCost(c) {
    return c.r + (c.s === state.trumpSuit ? (state.stock.length > 0 ? 13 : 9) : 0);
  }
  function canBeat(defCard, atkCard) {
    if (defCard.s === atkCard.s) return defCard.r > atkCard.r;
    return defCard.s === state.trumpSuit && atkCard.s !== state.trumpSuit;
  }
  function nextActive(fromSeat) {
    for (let step = 1; step <= state.playerCount; step++) {
      const s = (fromSeat + step) % state.playerCount;
      if (state.hands[s].length > 0 || state.stock.length > 0) return s;
    }
    return fromSeat;
  }
  function tableRanks() {
    const set = new Set();
    for (const p of state.table) { set.add(p.atk.r); if (p.def) set.add(p.def.r); }
    return set;
  }
  function legalAttacks(seat) {
    const hand = state.hands[seat];
    if (state.table.length >= 6 || state.hands[state.defender].length === 0) return [];
    if (state.table.length === 0) return hand.map((_, i) => i);
    const ranks = tableRanks();
    const out = [];
    hand.forEach((c, i) => { if (ranks.has(c.r)) out.push(i); });
    return out;
  }
  function legalDefenses(seat) {
    const open = state.table.find(p => !p.def);
    if (!open) return [];
    const out = [];
    state.hands[seat].forEach((c, i) => { if (canBeat(c, open.atk)) out.push(i); });
    return out;
  }

  function bestAttackChoice(seat) {
    const legal = legalAttacks(seat);
    if (!legal.length) return { action: 'done', idx: null, reason: 'No matching ranks to throw in.' };
    const hand = state.hands[seat];
    const scored = legal.map(i => {
      const c = hand[i];
      const dupes = hand.filter(x => x.r === c.r).length;
      return { idx: i, card: c, ev: -cardCost(c) + (dupes > 1 ? 2.5 : 0) };
    }).sort((a, b) => b.ev - a.ev);
    if (state.table.length > 0 && state.stock.length > 0 && scored[0].card.s === state.trumpSuit && scored[0].card.r >= 11) {
      return { action: 'done', idx: null, reason: 'Conserve high trump while stock remains.' };
    }
    return { action: 'attack', idx: scored[0].idx, card: scored[0].card, reason: `Lowest hand-cost attack (${cardName(scored[0].card)}).` };
  }

  function bestDefenseChoice(seat) {
    const legal = legalDefenses(seat);
    if (!legal.length) return { action: 'take', idx: null, reason: 'No legal cover — must take pile.' };
    const hand = state.hands[seat];
    const scored = legal.map(i => ({ idx: i, card: hand[i], cost: cardCost(hand[i]) })).sort((a, b) => a.cost - b.cost);
    const best = scored[0];
    if (state.stock.length > 6 && best.card.s === state.trumpSuit && best.card.r >= 13 && state.table.length <= 1) {
      return { action: 'take', idx: null, reason: `Conserving ${cardName(best.card)} beats taking 1 card.` };
    }
    return { action: 'defend', idx: best.idx, card: best.card, reason: `Cheapest legal cover (${cardName(best.card)}).` };
  }

  function refillHands() {
    const order = [state.attacker];
    for (let s = 0; s < state.playerCount; s++) if (s !== state.attacker && s !== state.defender) order.push(s);
    order.push(state.defender);
    for (const s of order) {
      while (state.hands[s].length < 6 && state.stock.length > 0) state.hands[s].push(state.stock.pop());
      state.hands[s] = sortHandByRank(state.hands[s]);
    }
  }

  function checkWinner() {
    if (state.stock.length > 0) return false;
    const stillIn = [];
    for (let s = 0; s < state.playerCount; s++) if (state.hands[s].length > 0) stillIn.push(s);
    if (stillIn.length <= 1 || state.hands[0].length === 0) {
      state.phase = 'done';
      if (state.hands[0].length === 0) {
        recordResult('durak', 'win');
        state.status = 'You emptied your hand and escaped! You win!';
      } else {
        recordResult('durak', 'loss');
        state.status = `${stillIn.length === 1 && stillIn[0] === 0 ? 'You are the Durak!' : `${SEATS[stillIn[0]]} is the Durak!`}`;
      }
      pushLog(`Durak (${state.playerCount}P) ended: ${state.status}`);
      renderActiveGame();
      return true;
    }
    return false;
  }

  function startMatch() {
    clearTimeout(state.timer);
    clearHint();
    const deck = makeDeck(1, 6);
    state.hands = [];
    for (let s = 0; s < state.playerCount; s++) state.hands.push(sortHandByRank(deck.splice(0, 6)));
    state.trumpCard = deck.length ? deck[0] : state.hands[state.playerCount - 1][5];
    state.trumpSuit = state.trumpCard.s;
    state.stock = deck;
    state.table = [];
    let starter = 0, minT = 99;
    for (let s = 0; s < state.playerCount; s++) {
      const m = Math.min(99, ...state.hands[s].filter(c => c.s === state.trumpSuit).map(c => c.r));
      if (m < minT) { minT = m; starter = s; }
    }
    state.attacker = starter;
    state.defender = (starter + 1) % state.playerCount;
    state.phase = 'attack';
    state.status = `${state.playerCount}P Durak · Trump ${SUIT_SYM[state.trumpSuit]}. ${SEATS[state.attacker]} attacks ${SEATS[state.defender]}.`;
    Sound.card();
    pushLog(`Durak (${state.playerCount}P) started. Trump ${SUIT_SYM[state.trumpSuit]}.`);
    renderActiveGame();
    if (state.attacker !== 0) state.timer = setTimeout(runBotStep, 500);
  }

  function doAttack(seat, idx) {
    const legal = legalAttacks(seat);
    if (!legal.includes(idx)) { if (seat === 0) showToast('Must play a rank already on the table.'); return; }
    const [card] = state.hands[seat].splice(idx, 1);
    state.table.push({ atk: card, def: null });
    state.phase = 'defend';
    clearHint();
    Sound.card();
    pushLog(`${SEATS[seat]} attacked ${SEATS[state.defender]} with ${cardName(card)}.`);
    if (checkWinner()) return;
    state.status = state.defender === 0 ? `Defend against ${cardName(card)} or Take Pile.` : `${SEATS[state.defender]} defending...`;
    renderActiveGame();
    if (state.defender !== 0) state.timer = setTimeout(runBotStep, 450);
  }

  function doDefend(seat, idx) {
    const legal = legalDefenses(seat);
    if (!legal.includes(idx)) { if (seat === 0) showToast('Must beat with higher same suit or trump.'); return; }
    const open = state.table.find(p => !p.def);
    open.def = state.hands[seat].splice(idx, 1)[0];
    state.phase = 'attack';
    clearHint();
    Sound.card();
    pushLog(`${SEATS[seat]} defended with ${cardName(open.def)}.`);
    if (checkWinner()) return;
    if (state.attacker === 0) {
      state.status = legalAttacks(0).length ? 'Throw in matching rank or click Bito (Done).' : 'Click Bito (Done) to finish bout.';
      renderActiveGame();
    } else {
      state.status = `${SEATS[state.attacker]} considering throw-in...`;
      renderActiveGame();
      state.timer = setTimeout(runBotStep, 420);
    }
  }

  function doBito() {
    state.table = [];
    refillHands();
    if (checkWinner()) return;
    state.attacker = nextActive(state.attacker);
    state.defender = nextActive(state.attacker);
    state.phase = 'attack';
    clearHint();
    Sound.chip();
    state.status = `Bito! ${SEATS[state.attacker]} attacks ${SEATS[state.defender]}.`;
    renderActiveGame();
    if (state.attacker !== 0) state.timer = setTimeout(runBotStep, 450);
  }

  function doTake(defSeat) {
    for (const p of state.table) { state.hands[defSeat].push(p.atk); if (p.def) state.hands[defSeat].push(p.def); }
    state.table = [];
    refillHands();
    if (checkWinner()) return;
    // Defender skips turn; next active player after defender attacks
    state.attacker = nextActive(defSeat);
    state.defender = nextActive(state.attacker);
    state.phase = 'attack';
    clearHint();
    Sound.lose();
    state.status = `${SEATS[defSeat]} took the pile! ${SEATS[state.attacker]} attacks ${SEATS[state.defender]}.`;
    renderActiveGame();
    if (state.attacker !== 0) state.timer = setTimeout(runBotStep, 450);
  }

  function runBotStep() {
    if (state.phase === 'attack' && state.attacker !== 0) {
      const dec = bestAttackChoice(state.attacker);
      if (dec.action === 'attack') doAttack(state.attacker, dec.idx);
      else doBito();
    } else if (state.phase === 'defend' && state.defender !== 0) {
      const dec = bestDefenseChoice(state.defender);
      if (dec.action === 'defend') doDefend(state.defender, dec.idx);
      else doTake(state.defender);
    }
  }

  function updateBrain() {
    if (state.phase === 'idle') {
      setBrainMetrics(`<div class="text-slate-400">Table Size: <strong class="text-amber-300">${state.playerCount} Players</strong>. Start Durak to inspect Hand-Cost EV.</div>`);
      return;
    }
    const myCost = state.hands[0].reduce((s, c) => s + cardCost(c), 0);
    setBrainMetrics(`
      <div class="flex justify-between"><span class="text-slate-400">Trump / Stock</span><span class="font-bold text-amber-300">${SUIT_SYM[state.trumpSuit]} · ${state.stock.length} left</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Bout</span><span class="font-bold text-emerald-300">${SEATS[state.attacker]} → ${SEATS[state.defender]}</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Your Hand Value</span><span class="font-bold">${myCost} EV pts</span></div>
    `);
  }

  function getHint() {
    if (state.phase === 'idle' || state.phase === 'done') return { html: 'Click <strong>New Match</strong> to deal Durak.' };
    if (state.phase === 'attack' && state.attacker === 0) {
      const dec = bestAttackChoice(0);
      return dec.action === 'attack' ? { html: `Optimal Attack: <strong>${cardName(dec.card)}</strong> — ${dec.reason}`, cardIdx: dec.idx } : { html: `Optimal Action: <strong>Bito (Done)</strong> — ${dec.reason}` };
    }
    if (state.phase === 'defend' && state.defender === 0) {
      const dec = bestDefenseChoice(0);
      return dec.action === 'defend' ? { html: `Optimal Defense: <strong>${cardName(dec.card)}</strong> — ${dec.reason}`, cardIdx: dec.idx } : { html: `Optimal Action: <strong>Take Pile</strong> — ${dec.reason}` };
    }
    return { html: 'Waiting for bots...' };
  }

  function botPlayTurn() {
    if (state.phase === 'idle' || state.phase === 'done') { startMatch(); return; }
    if (state.phase === 'attack' && state.attacker === 0) {
      const dec = bestAttackChoice(0);
      if (dec.action === 'attack') doAttack(0, dec.idx); else doBito();
    } else if (state.phase === 'defend' && state.defender === 0) {
      const dec = bestDefenseChoice(0);
      if (dec.action === 'defend') doDefend(0, dec.idx); else doTake(0);
    }
  }

  function onAction(act, idx) {
    if (act === 'du-new') startMatch();
    else if (act === 'du-seats') { state.playerCount = idx; startMatch(); }
    else if (act === 'du-card') {
      if (state.phase === 'attack' && state.attacker === 0) doAttack(0, idx);
      else if (state.phase === 'defend' && state.defender === 0) doDefend(0, idx);
    } else if (act === 'du-bito' && state.phase === 'attack' && state.attacker === 0 && state.table.length > 0) doBito();
    else if (act === 'du-take' && state.phase === 'defend' && state.defender === 0) doTake(0);
  }

  function render() {
    const myAtk = state.phase === 'attack' && state.attacker === 0;
    const myDef = state.phase === 'defend' && state.defender === 0;
    const legal = new Set(myAtk ? legalAttacks(0) : myDef ? legalDefenses(0) : []);
    const seatPills = [2, 3, 4, 6].map(n => `<button data-action="du-seats" data-idx="${n}" class="px-2 py-1 rounded text-[11px] font-bold ${state.playerCount === n ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}">${n}P</button>`).join('');
    const botGrid = state.playerCount - 1 <= 3 ? `grid-cols-${Math.max(1, state.playerCount - 1)}` : 'grid-cols-2 sm:grid-cols-3';

    return `
      <div class="flex flex-col gap-4 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex items-center gap-1.5 text-xs">
            ${seatPills}
            <span class="px-2.5 py-1 rounded-full bg-slate-950/70 border border-emerald-500/30">Trump <strong class="text-amber-300">${state.trumpCard ? SUIT_SYM[state.trumpSuit] : '—'}</strong></span>
            <span class="px-2.5 py-1 rounded-full bg-slate-950/70 border border-emerald-500/30">Stock <strong>${state.stock.length}</strong></span>
          </div>
        </div>

        <div class="grid ${botGrid} gap-2 text-center text-xs">
          ${Array.from({ length: state.playerCount - 1 }, (_, k) => k + 1).map(s => `
            <div class="bg-slate-950/50 border ${state.attacker === s || state.defender === s ? 'border-amber-400' : 'border-emerald-500/20'} rounded-xl py-2 px-2">
              <div class="font-bold text-slate-200">${SEATS[s]} ${state.attacker === s ? '⚔️' : state.defender === s ? '🛡️' : ''}</div>
              <div class="text-slate-400">${(state.hands[s] || []).length} cards</div>
            </div>
          `).join('')}
        </div>

        <div class="flex flex-col items-center justify-center gap-3 py-4 bg-slate-950/35 rounded-2xl border border-emerald-500/20">
          <div class="flex flex-wrap justify-center gap-3">
            ${state.table.map(p => `<div class="flex flex-col items-center gap-1 bg-slate-950/60 border border-emerald-500/20 rounded-xl p-2">${renderCard(p.atk, { small: true })}${p.def ? `<div class="-mt-6 ml-3">${renderCard(p.def, { small: true })}</div>` : '<span class="text-[10px] text-amber-300 font-bold">OPEN</span>'}</div>`).join('') || '<div class="text-xs text-slate-400 italic py-4">Table clear</div>'}
          </div>
          <div class="flex flex-wrap justify-center gap-2">
            ${state.phase === 'idle' || state.phase === 'done' ? `<button data-action="du-new" class="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold">New Match</button>` : ''}
            ${myAtk && state.table.length > 0 ? `<button data-action="du-bito" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold">Bito (Done)</button>` : ''}
            ${myDef ? `<button data-action="du-take" class="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold">Take Pile</button>` : ''}
          </div>
        </div>

        <div>
          <div class="text-xs text-slate-300 mb-2 font-semibold">Your Hand (${(state.hands[0] || []).length})</div>
          <div class="flex flex-wrap justify-center gap-2">
            ${(state.hands[0] || []).map((c, i) => renderCard(c, { playable: legal.has(i), dim: (myAtk || myDef) && !legal.has(i), hint: getHintCardIdx() === i, action: legal.has(i) ? 'du-card' : '', idx: i })).join('')}
          </div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
