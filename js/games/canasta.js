// Canasta — Double-Deck + Wild 2s, Melds of 3+ Same Rank & 7-Card Natural (+500) / Mixed (+300) Canasta Bonuses
import { Sound } from '../core/sound.js';
import { makeDeck, renderCard, cardName, sortHandByRank, isRed } from '../core/cards.js';
import { recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics, animateDeal, animateCardFlight } from '../core/ui.js';

export const meta = {
  id: 'canasta',
  name: 'Canasta',
  icon: '🧺',
  badge: 'Wild-Meld EV',
  sub: 'Double deck • 2s are Wild • Build 7-card Canastas (+500 Natural / +300 Mixed)',
  algo: 'Canasta Wild-Card Allocation & 7-Card Bonus Maximizer',
  rules: 'Uses a double 52-card deck (104 cards) where all 2s are Wild! Draw 2 cards (or take the pile), meld 3+ cards of the same rank (at least 2 naturals), and discard 1 card. Completing a 7-card meld forms a Canasta (+500 Natural / +300 Mixed)!'
};

export const engine = (() => {
  const isWild = c => c.r === 2;
  const cPts = c => (c.r === 2 || c.r === 14 ? 20 : c.r >= 8 ? 10 : 5);

  function validCanastaMeld(cards) {
    if (cards.length < 3) return false;
    const nats = cards.filter(c => !isWild(c));
    if (nats.length < 2) return false;
    return nats.every(c => c.r === nats[0].r);
  }

  function scoreMelds(melds) {
    let total = 0;
    for (const m of melds) {
      total += m.reduce((s, c) => s + cPts(c), 0);
      if (m.length >= 7) total += m.some(isWild) ? 300 : 500;
    }
    return total;
  }

  let state = {
    stock: [], discard: [], pHand: [], bHand: [], pMelds: [], bMelds: [],
    step: 'idle', selected: new Set(), status: 'Click New Game to play Canasta.'
  };

  function newGame() {
    clearHint();
    const deck = makeDeck(2);
    state.pHand = sortHandByRank(deck.slice(0, 15));
    state.bHand = sortHandByRank(deck.slice(15, 30));
    state.stock = deck.slice(30);
    state.discard = [state.stock.pop()];
    state.pMelds = []; state.bMelds = []; state.selected.clear();
    state.step = 'draw';
    state.status = 'Draw 2 cards from Stock (or take the Discard pile) to begin your turn.';
    Sound.deal(); animateDeal(2, 3); renderActiveGame();
  }

  function findBotMeld(hand) {
    const byR = {};
    for (const c of hand) if (!isWild(c)) (byR[c.r] ||= []).push(c);
    const wilds = hand.filter(isWild);
    for (const grp of Object.values(byR)) {
      if (grp.length >= 3) return grp.slice(0, 3);
      if (grp.length === 2 && wilds.length) return [...grp, wilds[0]];
    }
    return null;
  }

  function finishGame() {
    state.step = 'done';
    const pS = scoreMelds(state.pMelds) - state.pHand.reduce((s, c) => s + cPts(c), 0);
    const bS = scoreMelds(state.bMelds) - state.bHand.reduce((s, c) => s + cPts(c), 0);
    const win = pS >= bS;
    state.status = `${win ? '🧺 You win Canasta' : 'Bot wins Canasta'} (${pS} vs ${bS} pts)!`;
    recordResult('canasta', win ? 'win' : 'loss');
    if (win) Sound.win(); else Sound.lose();
    pushLog(`Canasta: ${state.status}`);
    renderActiveGame();
  }

  function botTurn() {
    if (state.stock.length < 2) { finishGame(); return; }
    state.bHand = sortHandByRank([...state.bHand, state.stock.pop(), state.stock.pop()]);
    let m;
    while ((m = findBotMeld(state.bHand)) && state.bHand.length > m.length) {
      const ids = new Set(m.map(c => c.id));
      state.bHand = state.bHand.filter(c => !ids.has(c.id));
      const existing = state.bMelds.find(em => em.find(c => !isWild(c))?.r === m.find(c => !isWild(c))?.r);
      if (existing) existing.push(...m); else state.bMelds.push(m);
    }
    const discIdx = state.bHand.findIndex(c => !isWild(c));
    const c = state.bHand.splice(discIdx >= 0 ? discIdx : 0, 1)[0];
    if (c) state.discard.push(c);
    if (!state.bHand.length || state.stock.length < 2) { finishGame(); return; }
    state.step = 'draw';
    state.status = 'Your turn — draw 2 from Stock or take Discard.';
    renderActiveGame();
  }

  function updateBrain() {
    setBrainMetrics(`
      <div class="grid grid-cols-2 gap-2">
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-emerald-300">${scoreMelds(state.pMelds)}</div><div class="text-[10px] text-slate-400">Your Meld Score</div></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-amber-300">${scoreMelds(state.bMelds)}</div><div class="text-[10px] text-slate-400">Bot Meld Score</div></div>
      </div>
    `);
  }

  function getHint() {
    if (state.step === 'idle' || state.step === 'done') return { html: 'Click <strong>New Game</strong>.' };
    if (state.step === 'draw') return { html: 'Draw <strong>2 cards from Stock</strong> to grow Canasta melds.' };
    const m = findBotMeld(state.pHand);
    return { html: m ? `Meld <strong>${m.map(cardName).join(' ')}</strong> (2s are wild)!` : 'Select 1 non-wild card and click <strong>Discard</strong>.' };
  }

  function botPlayTurn() {
    if (state.step === 'idle' || state.step === 'done') { newGame(); return; }
    if (state.step === 'draw') { onAction('cn-stock'); return; }
    const m = findBotMeld(state.pHand);
    if (m && state.pHand.length > m.length) {
      const ids = new Set(m.map(c => c.id));
      state.pHand = state.pHand.filter(c => !ids.has(c.id));
      state.pMelds.push(m); renderActiveGame(); return;
    }
    const di = state.pHand.findIndex(c => !isWild(c));
    state.selected = new Set([di >= 0 ? di : 0]);
    onAction('cn-throw');
  }

  function onAction(act, idx) {
    if (act === 'cn-new') newGame();
    else if (act === 'cn-stock' && state.step === 'draw') {
      if (state.stock.length < 2) { finishGame(); return; }
      state.pHand = sortHandByRank([...state.pHand, state.stock.pop(), state.stock.pop()]);
      Sound.card(); state.step = 'meld';
      state.status = 'Meld 3+ same rank (2s are Wild) or select 1 card to Discard.';
      renderActiveGame();
    } else if (act === 'cn-sel' && state.step === 'meld') {
      if (state.selected.has(idx)) state.selected.delete(idx); else state.selected.add(idx);
      Sound.click(); renderActiveGame();
    } else if (act === 'cn-meld' && state.step === 'meld') {
      const ch = [...state.selected].map(i => state.pHand[i]).filter(Boolean);
      if (validCanastaMeld(ch)) {
        const ids = new Set(ch.map(c => c.id));
        state.pHand = state.pHand.filter(c => !ids.has(c.id));
        const r = ch.find(c => !isWild(c)).r;
        const ex = state.pMelds.find(em => em.find(c => !isWild(c))?.r === r);
        if (ex) ex.push(...ch); else state.pMelds.push(ch);
        state.selected.clear(); Sound.win();
        if (!state.pHand.length) { finishGame(); return; }
        renderActiveGame();
      } else { state.status = 'Invalid Canasta meld (need 3+ same rank with at least 2 naturals).'; renderActiveGame(); }
    } else if (act === 'cn-throw' && state.step === 'meld' && state.selected.size === 1) {
      const i = [...state.selected][0];
      const c = state.pHand.splice(i, 1)[0];
      if (c) { state.discard.push(c); animateCardFlight(0, cardName(c), isRed(c)); }
      state.selected.clear(); Sound.card();
      if (!state.pHand.length) { finishGame(); return; }
      botTurn();
    }
  }

  function render() {
    const topD = state.discard[state.discard.length - 1];
    return `
      <div class="flex flex-col gap-3.5 h-full justify-between">
        <div class="flex items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <button data-action="cn-new" class="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold">New Game</button>
        </div>
        <div class="bg-slate-950/45 border border-emerald-700/30 rounded-2xl p-4 flex flex-col items-center gap-3">
          <div class="flex items-center gap-6 text-xs">
            <div class="flex flex-col items-center gap-1"><span class="text-slate-300">Stock (${state.stock.length})</span>${state.stock.length ? renderCard(state.stock[0], { small: true, faceDown: true, playable: state.step === 'draw', action: 'cn-stock' }) : ''}</div>
            <div class="flex flex-col items-center gap-1"><span class="text-amber-300">Discard (${state.discard.length})</span>${topD ? renderCard(topD, { small: true }) : ''}</div>
          </div>
          <div class="text-[11px] text-emerald-300">Your Melds: ${state.pMelds.map(m => `[${m.length}×${cardName(m[0]).slice(0,-1)}${m.length>=7?'★':''}]`).join(' ') || 'None'} · Bot Melds: ${state.bMelds.length} (${state.bHand.length} in hand)</div>
        </div>
        <div class="flex flex-col items-center gap-2">
          <div class="flex flex-wrap justify-center card-overlap min-h-[94px] items-center">
            ${state.pHand.map((c, i) => renderCard(c, { playable: state.step === 'meld', selected: state.selected.has(i), action: 'cn-sel', idx: i })).join('')}
          </div>
          <div class="flex gap-2">
            ${state.step === 'idle' || state.step === 'done' ? `<button data-action="cn-new" class="px-6 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold">Deal New Game</button>`
              : state.step === 'draw' ? `<button data-action="cn-stock" class="px-5 py-2 rounded-xl bg-emerald-600 text-white text-sm font-bold">Draw 2 from Stock</button>`
              : `<button data-action="cn-meld" class="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">Meld (${state.selected.size})</button><button data-action="cn-throw" ${state.selected.size !== 1 ? 'disabled' : ''} class="px-4 py-2 rounded-xl ${state.selected.size === 1 ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-500'} text-xs font-bold">Discard</button>`}
          </div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
