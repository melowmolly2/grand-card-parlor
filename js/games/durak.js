import { Sound } from '../core/sound.js';
import {
  SUITS, SUIT_SYM, SUIT_ORDER, RANK_LABEL,
  makeDeck, shuffle, cardKey, cardName, isRed,
  sortHandBySuit, sortHandByRank, renderCard
} from '../core/cards.js';
import {
  getHintCardIdx, recordResult, pushLog, showToast,
  showHint, clearHint, renderActiveGame, setBrainMetrics
} from '../core/ui.js';

export const meta = {
  id: 'durak',
  name: 'Durak (Podkidnoy)',
  icon: '🛡️',
  badge: 'Hand-Cost EV Solver',
  sub: '36-card Russian attack/defend battle · Trump conservation',
  algo: 'Hand-Cost EV Solver (Trump Conservation, Matching-Rank Throw-Ins & Take-vs-Defend EV)',
  rules: '36-card deck (6–A). Bottom stock card sets Trump. Attacker plays a card; Defender must beat it with a higher card of the same suit or a Trump (or Take the pile). Attacker can throw in additional cards matching any rank on the table (up to 6 attacks). Refill to 6 cards after each bout. Empty your hand after the stock runs out to win!'
};

export const engine = (() => {
  const state = {
    stock: [],
    trumpCard: null,
    trumpSuit: 'S',
    hands: [[], []], // 0 = You, 1 = Bot
    attacker: 0,
    table: [], // [{ atk, def }]
    phase: 'idle', // idle | attack | defend | done
    status: 'Click New Match to deal Durak (Podkidnoy).',
    timer: null
  };

  function cardCost(c) {
    // Higher cost = more valuable card to keep (trumps worth much more while stock > 0)
    const trumpBonus = state.stock.length > 0 ? 13 : 9;
    return c.r + (c.s === state.trumpSuit ? trumpBonus : 0);
  }

  function canBeat(defCard, atkCard) {
    if (defCard.s === atkCard.s) return defCard.r > atkCard.r;
    return defCard.s === state.trumpSuit && atkCard.s !== state.trumpSuit;
  }

  function tableRanks() {
    const set = new Set();
    for (const pair of state.table) {
      set.add(pair.atk.r);
      if (pair.def) set.add(pair.def.r);
    }
    return set;
  }

  function legalAttacks(seat) {
    const hand = state.hands[seat];
    const defSeat = 1 - seat;
    if (state.table.length >= 6 || state.hands[defSeat].length === 0) return [];
    if (state.table.length === 0) return hand.map((_, i) => i);
    const ranks = tableRanks();
    const out = [];
    hand.forEach((c, i) => { if (ranks.has(c.r)) out.push(i); });
    return out;
  }

  function legalDefenses(seat) {
    const openPair = state.table.find(p => !p.def);
    if (!openPair) return [];
    const out = [];
    state.hands[seat].forEach((c, i) => { if (canBeat(c, openPair.atk)) out.push(i); });
    return out;
  }

  function bestAttackChoice(seat) {
    const legal = legalAttacks(seat);
    if (!legal.length) return { action: 'done', idx: null, reason: 'No matching ranks to throw in.' };
    const hand = state.hands[seat];
    // Score each legal attack: prefer lowest cost; bonus if we have a pair of that rank
    const scored = legal.map(i => {
      const c = hand[i];
      const dupes = hand.filter(x => x.r === c.r).length;
      const ev = -cardCost(c) + (dupes > 1 ? 2.5 : 0);
      return { idx: i, card: c, ev, cost: cardCost(c) };
    }).sort((a, b) => b.ev - a.ev);

    // If throwing in (table already non-empty), avoid throwing high trumps while stock > 0
    if (state.table.length > 0 && state.stock.length > 0 && scored[0].card.s === state.trumpSuit && scored[0].card.r >= 11) {
      return { action: 'done', idx: null, reason: 'Conserve high trump while stock remains.' };
    }
    return { action: 'attack', idx: scored[0].idx, card: scored[0].card, ev: scored[0].ev, reason: `Lowest hand-cost attack (${cardName(scored[0].card)}).` };
  }

  function bestDefenseChoice(seat) {
    const legal = legalDefenses(seat);
    if (!legal.length) return { action: 'take', idx: null, reason: 'No legal defense — must take pile.' };
    const hand = state.hands[seat];
    const scored = legal.map(i => ({ idx: i, card: hand[i], cost: cardCost(hand[i]) })).sort((a, b) => a.cost - b.cost);
    const best = scored[0];
    // Take-vs-Defend EV: if stock > 4 and defending costs an Ace/King of trump for a small 1-card pile, sometimes better to take if pile <= 2 and card is high trump
    const pileCards = state.table.length * 2 - 1;
    if (state.stock.length > 6 && best.card.s === state.trumpSuit && best.card.r >= 13 && pileCards <= 1) {
      return { action: 'take', idx: null, reason: `Conserving ${cardName(best.card)} beats taking 1 card.` };
    }
    return { action: 'defend', idx: best.idx, card: best.card, cost: best.cost, reason: `Cheapest legal cover (${cardName(best.card)}).` };
  }

  function refillHands() {
    const order = [state.attacker, 1 - state.attacker];
    for (const s of order) {
      while (state.hands[s].length < 6 && state.stock.length > 0) {
        state.hands[s].push(state.stock.pop());
      }
      state.hands[s] = sortHandByRank(state.hands[s]);
    }
  }

  function checkWinner() {
    if (state.stock.length > 0) return false;
    const uEmpty = state.hands[0].length === 0;
    const bEmpty = state.hands[1].length === 0;
    if (!uEmpty && !bEmpty) return false;
    state.phase = 'done';
    if (uEmpty && bEmpty) { recordResult('durak', 'tie'); state.status = 'Draw! Both emptied hands simultaneously.'; }
    else if (uEmpty) { recordResult('durak', 'win'); state.status = 'You win! Bot is the Durak (Fool)!'; }
    else { recordResult('durak', 'loss'); state.status = 'Bot wins — you are the Durak!'; }
    pushLog(`Durak match ended: ${state.status}`);
    renderActiveGame();
    return true;
  }

  function startMatch() {
    clearTimeout(state.timer);
    clearHint();
    const deck = makeDeck(1, 6); // 36 cards
    state.hands = [sortHandByRank(deck.splice(0, 6)), sortHandByRank(deck.splice(0, 6))];
    state.trumpCard = deck[0]; // bottom card of stock
    state.trumpSuit = state.trumpCard.s;
    state.stock = deck;
    state.table = [];
    // Lowest trump starts as attacker
    const minT = s => Math.min(99, ...state.hands[s].filter(c => c.s === state.trumpSuit).map(c => c.r));
    state.attacker = minT(0) <= minT(1) ? 0 : 1;
    state.phase = 'attack';
    state.status = `Trump is ${SUIT_SYM[state.trumpSuit]} (${cardName(state.trumpCard)}). ${state.attacker === 0 ? 'You attack first!' : 'Bot attacks first.'}`;
    Sound.card();
    pushLog(`Durak started. Trump: ${SUIT_SYM[state.trumpSuit]}. ${state.attacker === 0 ? 'You' : 'Bot'} attack first.`);
    renderActiveGame();
    if (state.attacker === 1) state.timer = setTimeout(runBotStep, 550);
  }

  function doAttack(seat, idx) {
    const legal = legalAttacks(seat);
    if (!legal.includes(idx)) { if (seat === 0) showToast('Can only attack with a rank already on the table.'); return; }
    const [card] = state.hands[seat].splice(idx, 1);
    state.table.push({ atk: card, def: null });
    state.phase = 'defend';
    clearHint();
    Sound.card();
    pushLog(`${seat === 0 ? 'You' : 'Bot'} attacked with ${cardName(card)}.`);
    if (checkWinner()) return;
    if (seat === 0) {
      state.status = `Bot is defending against ${cardName(card)}...`;
      renderActiveGame();
      state.timer = setTimeout(runBotStep, 500);
    } else {
      state.status = `Defend against ${cardName(card)} (higher ${SUIT_SYM[card.s]} or ${SUIT_SYM[state.trumpSuit]} trump), or Take Pile.`;
      renderActiveGame();
    }
  }

  function doDefend(seat, idx) {
    const legal = legalDefenses(seat);
    if (!legal.includes(idx)) { if (seat === 0) showToast('Must beat with higher same suit or trump.'); return; }
    const openPair = state.table.find(p => !p.def);
    const [card] = state.hands[seat].splice(idx, 1);
    openPair.def = card;
    state.phase = 'attack';
    clearHint();
    Sound.card();
    pushLog(`${seat === 0 ? 'You' : 'Bot'} defended with ${cardName(card)}.`);
    if (checkWinner()) return;
    if (state.attacker === 0) {
      const more = legalAttacks(0).length > 0;
      state.status = more ? 'Throw in a matching rank, or click Bito (Done) to end bout.' : 'No matching ranks to throw in — click Bito (Done).';
      renderActiveGame();
    } else {
      state.status = 'Bot considering throw-in...';
      renderActiveGame();
      state.timer = setTimeout(runBotStep, 500);
    }
  }

  function doBito() {
    state.table = [];
    refillHands();
    if (checkWinner()) return;
    state.attacker = 1 - state.attacker;
    state.phase = 'attack';
    clearHint();
    Sound.chip();
    pushLog(`Bito! Bout discarded. ${state.attacker === 0 ? 'Your' : "Bot's"} turn to attack.`);
    state.status = state.attacker === 0 ? 'Bito! Your turn to attack.' : 'Bito! Bot attacks next.';
    renderActiveGame();
    if (state.attacker === 1) state.timer = setTimeout(runBotStep, 550);
  }

  function doTake(defSeat) {
    for (const pair of state.table) {
      state.hands[defSeat].push(pair.atk);
      if (pair.def) state.hands[defSeat].push(pair.def);
    }
    state.table = [];
    refillHands();
    if (checkWinner()) return;
    // Attacker keeps the attack
    state.phase = 'attack';
    clearHint();
    Sound.lose();
    pushLog(`${defSeat === 0 ? 'You' : 'Bot'} took the pile! ${state.attacker === 0 ? 'You' : 'Bot'} attack again.`);
    state.status = defSeat === 0 ? 'You took the pile. Bot attacks again.' : 'Bot took the pile! Your turn to attack again.';
    renderActiveGame();
    if (state.attacker === 1) state.timer = setTimeout(runBotStep, 550);
  }

  function runBotStep() {
    if (state.phase === 'attack' && state.attacker === 1) {
      const dec = bestAttackChoice(1);
      if (dec.action === 'attack') doAttack(1, dec.idx);
      else doBito();
    } else if (state.phase === 'defend' && state.attacker === 0) {
      const dec = bestDefenseChoice(1);
      if (dec.action === 'defend') doDefend(1, dec.idx);
      else doTake(1);
    }
  }

  function updateBrain() {
    if (state.phase === 'idle') {
      setBrainMetrics('<div class="text-slate-400">Start Durak to inspect Hand-Cost EV & Trump Conservation.</div>');
      return;
    }
    const myCost = state.hands[0].reduce((s, c) => s + cardCost(c), 0);
    const botTrumps = state.hands[1].filter(c => c.s === state.trumpSuit).length;
    setBrainMetrics(`
      <div class="flex justify-between"><span class="text-slate-400">Trump Suit</span><span class="font-bold text-amber-300">${SUIT_SYM[state.trumpSuit]} (${cardName(state.trumpCard)})</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Stock Left</span><span class="font-bold">${state.stock.length} cards</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Your Hand Value</span><span class="font-bold text-emerald-300">${myCost} EV pts</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Role</span><span class="font-bold">${state.attacker === 0 ? 'Attacker' : 'Defender'}</span></div>
    `);
  }

  function getHint() {
    if (state.phase === 'idle' || state.phase === 'done') return { html: 'Click <strong>New Match</strong> to deal Durak.' };
    if (state.phase === 'attack' && state.attacker === 0) {
      const dec = bestAttackChoice(0);
      return dec.action === 'attack'
        ? { html: `Optimal Attack: <strong>${cardName(dec.card)}</strong> — ${dec.reason}`, cardIdx: dec.idx }
        : { html: `Optimal Action: <strong>Bito (Done)</strong> — ${dec.reason}` };
    }
    if (state.phase === 'defend' && state.attacker === 1) {
      const dec = bestDefenseChoice(0);
      return dec.action === 'defend'
        ? { html: `Optimal Defense: <strong>${cardName(dec.card)}</strong> — ${dec.reason}`, cardIdx: dec.idx }
        : { html: `Optimal Action: <strong>Take Pile</strong> — ${dec.reason}` };
    }
    return { html: 'Waiting for bot...' };
  }

  function botPlayTurn() {
    if (state.phase === 'idle' || state.phase === 'done') { startMatch(); return; }
    if (state.phase === 'attack' && state.attacker === 0) {
      const dec = bestAttackChoice(0);
      if (dec.action === 'attack') doAttack(0, dec.idx);
      else doBito();
    } else if (state.phase === 'defend' && state.attacker === 1) {
      const dec = bestDefenseChoice(0);
      if (dec.action === 'defend') doDefend(0, dec.idx);
      else doTake(0);
    }
  }

  function onAction(act, idx) {
    if (act === 'du-new') startMatch();
    else if (act === 'du-card') {
      if (state.phase === 'attack' && state.attacker === 0) doAttack(0, idx);
      else if (state.phase === 'defend' && state.attacker === 1) doDefend(0, idx);
    }
    else if (act === 'du-bito' && state.phase === 'attack' && state.attacker === 0 && state.table.length > 0) doBito();
    else if (act === 'du-take' && state.phase === 'defend' && state.attacker === 1) doTake(0);
  }

  function render() {
    const myTurnAtk = state.phase === 'attack' && state.attacker === 0;
    const myTurnDef = state.phase === 'defend' && state.attacker === 1;
    const legal = new Set(myTurnAtk ? legalAttacks(0) : myTurnDef ? legalDefenses(0) : []);

    const tableHtml = state.table.length
      ? state.table.map(p => `
          <div class="flex flex-col items-center gap-1 bg-slate-950/60 border border-emerald-500/20 rounded-xl p-2">
            ${renderCard(p.atk, { small: true })}
            ${p.def ? `<div class="-mt-6 ml-3">${renderCard(p.def, { small: true })}</div>` : '<span class="text-[10px] text-amber-300 font-bold">UNDEFENDED</span>'}
          </div>
        `).join('')
      : '<div class="text-xs text-slate-400 italic py-6">Table clear — ready for attack</div>';

    return `
      <div class="flex flex-col gap-4 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex gap-2 text-xs">
            <span class="px-2.5 py-1 rounded-full bg-slate-950/70 border border-emerald-500/30">Trump <strong class="text-amber-300">${state.trumpCard ? SUIT_SYM[state.trumpSuit] : '—'}</strong></span>
            <span class="px-2.5 py-1 rounded-full bg-slate-950/70 border border-emerald-500/30">Stock <strong>${state.stock.length}</strong></span>
          </div>
        </div>

        <div class="flex items-center justify-between bg-slate-950/50 border border-emerald-500/20 rounded-xl px-4 py-2.5 text-xs">
          <span class="font-bold text-slate-200">Optimal Bot (${state.hands[1].length} cards)</span>
          <div class="flex gap-1">${state.hands[1].slice(0, 8).map(() => '<div class="w-5 h-7 rounded bg-indigo-900 border border-indigo-400/50"></div>').join('')}${state.hands[1].length > 8 ? `<span class="text-slate-400">+${state.hands[1].length - 8}</span>` : ''}</div>
        </div>

        <div class="flex flex-col items-center justify-center gap-3 py-4 bg-slate-950/35 rounded-2xl border border-emerald-500/20">
          <div class="flex flex-wrap justify-center gap-3">${tableHtml}</div>
          <div class="flex flex-wrap justify-center gap-2">
            ${state.phase === 'idle' || state.phase === 'done' ? `<button data-action="du-new" class="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold">New Match</button>` : ''}
            ${myTurnAtk && state.table.length > 0 ? `<button data-action="du-bito" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold">Bito (Done Attacking)</button>` : ''}
            ${myTurnDef ? `<button data-action="du-take" class="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold">Take Pile</button>` : ''}
          </div>
        </div>

        <div>
          <div class="text-xs text-slate-300 mb-2 font-semibold">Your Hand (${state.hands[0].length}) — ${myTurnAtk ? 'Select card to Attack' : myTurnDef ? 'Select card to Defend' : 'Wait'}</div>
          <div class="flex flex-wrap justify-center gap-2">
            ${state.hands[0].map((c, i) => {
              const playable = legal.has(i);
              const dim = (myTurnAtk || myTurnDef) && !playable;
              return renderCard(c, { playable, dim, hint: getHintCardIdx() === i, action: playable ? 'du-card' : '', idx: i });
            }).join('')}
          </div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
