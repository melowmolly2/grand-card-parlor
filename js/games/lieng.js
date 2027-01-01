import { Sound } from '../core/sound.js';
import { makeDeck, renderCard } from '../core/cards.js';
import {
  recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics,
  renderOvalTable, animateDeal, animateCardFold, animateChipBet, animatePotSweep
} from '../core/ui.js';

export const meta = {
  id: 'lieng',
  name: 'Liêng (3-Card)',
  icon: '🔥',
  badge: 'Multi-Way 3-Card EV',
  sub: '2–8 player Vietnamese 3-card poker · Sáp > Liêng > Ảnh > Điểm',
  algo: 'Multi-Way 3-Card Equity + Pot-Odds / Bluff-Frequency EV Solver (2P–8P)',
  rules: '2 to 8 players ante $20 and get 3 cards. Ranks: Sáp (trips) > Liêng (3-card straight A-2-3..Q-K-A) > Ảnh (3 face cards) > Điểm (sum mod 10). Check/Call, Raise, All-In, or Fold against up to 7 bots!'
};

export const engine = (() => {
  const BOT_NAMES = ['East Bot', 'North Bot', 'West Bot', 'Bot 4', 'Bot 5', 'Bot 6', 'Bot 7'];
  const state = {
    playerCount: 4,
    player: [],
    bots: [], // [{ name, cards, folded, action }]
    pot: 0,
    bankroll: 1000,
    toCall: 0,
    phase: 'idle',
    status: 'Choose 2P–8P and click Deal Liêng.'
  };

  function evalLieng(cards) {
    const rs = cards.map(c => c.r).sort((a, b) => a - b);
    if (rs[0] === rs[2]) return { score: 4000 + rs[2] * 10, name: `Sáp ${rs[2] === 14 ? 'A' : rs[2]}` };
    const isConsec = (rs[1] === rs[0] + 1 && rs[2] === rs[1] + 1);
    const isA23 = (rs[0] === 2 && rs[1] === 3 && rs[2] === 14);
    if (isConsec || isA23) return { score: 3000 + (isA23 ? 3 : rs[2]) * 10, name: isA23 ? 'Liêng A-2-3' : 'Liêng!' };
    if (cards.every(c => c.r >= 11 && c.r <= 13)) return { score: 2000 + rs[2] * 10, name: 'Ảnh (3 Tây)' };
    const pts = cards.reduce((s, c) => s + (c.r === 14 ? 1 : c.r >= 10 ? 0 : c.r), 0) % 10;
    return { score: pts * 100 + rs[2], name: `${pts} Điểm` };
  }

  function computeMultiEquity(hand, numOpp = 1) {
    const myS = evalLieng(hand).score;
    const used = new Set(hand.map(c => `${c.r}${c.s}`));
    const deck = makeDeck(1).filter(c => !used.has(`${c.r}${c.s}`));
    let wins = 0, ties = 0, N = 200;
    for (let t = 0; t < N; t++) {
      const pool = deck.slice();
      let bestOpp = -1;
      for (let o = 0; o < numOpp; o++) {
        const opp3 = [];
        for (let k = 0; k < 3; k++) {
          const j = Math.floor(Math.random() * pool.length);
          opp3.push(pool.splice(j, 1)[0]);
        }
        const s = evalLieng(opp3).score;
        if (s > bestOpp) bestOpp = s;
      }
      if (myS > bestOpp) wins++; else if (myS === bestOpp) ties++;
    }
    return (wins + 0.5 * ties) / N;
  }

  function deal() {
    clearHint();
    const deck = makeDeck(1);
    state.player = deck.splice(0, 3);
    state.bankroll -= 20;
    state.pot = 20 * state.playerCount;
    state.toCall = 0;
    state.bots = [];

    for (let i = 0; i < state.playerCount - 1; i++) {
      const cards = deck.splice(0, 3);
      const eq = computeMultiEquity(cards, state.playerCount - 1);
      const fair = 1 / state.playerCount;
      let action = 'Checked', folded = false;
      if (eq >= fair * 1.45 || (eq < fair * 0.6 && Math.random() < 0.14)) {
        const raise = eq >= fair * 1.85 ? 80 : 40;
        if (raise > state.toCall) {
          state.pot += raise;
          state.toCall = raise;
          action = `Raised $${raise}`;
        } else {
          state.pot += state.toCall;
          action = `Called $${state.toCall}`;
        }
      } else if (state.toCall > 0) {
        if (eq >= state.toCall / (state.pot + state.toCall) - 0.04) {
          state.pot += state.toCall;
          action = `Called $${state.toCall}`;
        } else {
          folded = true;
          action = 'Folded';
        }
      }
      state.bots.push({ name: BOT_NAMES[i], cards, folded, action });
    }

    state.phase = 'act';
    Sound.card();
    state.status = state.toCall
      ? `${state.playerCount}P Liêng: $${state.toCall} to call. Call, Raise, All-In, or Fold?`
      : `${state.playerCount}P Liêng: Checked to you. Check, Raise $60, or All-In?`;
    pushLog(`Liêng (${state.playerCount}P) dealt. Pot $${state.pot}, to call $${state.toCall}.`);
    renderActiveGame();
    animateDeal(state.playerCount, 2);
    if (state.toCall > 0) animateChipBet(1, state.toCall);
  }

  function showdown(extraBet = 0) {
    if (extraBet > 0) {
      state.bankroll -= extraBet;
      state.pot += extraBet;
      animateChipBet(0, extraBet);
      const raiseAmt = extraBet - state.toCall;
      if (raiseAmt > 0) {
        for (const b of state.bots) {
          if (b.folded) continue;
          const eq = computeMultiEquity(b.cards, Math.max(1, state.bots.filter(x => !x.folded).length));
          const odds = raiseAmt / (state.pot + raiseAmt);
          if (eq < odds - 0.04) { b.folded = true; b.action = 'Folded to raise'; }
          else { state.pot += raiseAmt; b.action = `Called +$${raiseAmt}`; }
        }
      }
    }

    const activeBots = state.bots.filter(b => !b.folded);
    state.phase = 'done';
    if (!activeBots.length) {
      state.bankroll += state.pot;
      recordResult('lieng', 'win');
      state.status = `All bots folded! You win $${state.pot}!`;
      renderActiveGame();
      return;
    }

    const pe = evalLieng(state.player);
    let bestScore = pe.score;
    let winners = ['You'];
    for (const b of activeBots) {
      const be = evalLieng(b.cards);
      if (be.score > bestScore) { bestScore = be.score; winners = [b.name]; }
      else if (be.score === bestScore) winners.push(b.name);
    }

    if (winners.includes('You')) {
      const share = Math.floor(state.pot / winners.length);
      state.bankroll += share;
      animatePotSweep(0, share);
      recordResult('lieng', winners.length === 1 ? 'win' : 'tie');
      state.status = winners.length === 1 ? `You win $${state.pot} with ${pe.name}!` : `Split pot ($${share}) with ${winners.join(', ')}!`;
    } else {
      const wIdx = state.bots.findIndex(b => b.name === winners[0]) + 1;
      animatePotSweep(wIdx || 1, state.pot);
      recordResult('lieng', 'loss');
      state.status = `${winners.join(' & ')} won $${state.pot} (Your hand: ${pe.name}).`;
    }
    pushLog(`Liêng showdown: ${state.status}`);
    renderActiveGame();
  }

  function fold() {
    animateCardFold(0);
    state.phase = 'done';
    recordResult('lieng', 'loss');
    state.status = `You folded. Remaining bots split $${state.pot}.`;
    renderActiveGame();
  }

  function bestUserEV() {
    const activeCount = Math.max(1, state.bots.filter(b => !b.folded).length);
    const eq = computeMultiEquity(state.player, activeCount);
    const callEV = eq * (state.pot + state.toCall) - state.toCall;
    const raiseAmt = state.toCall + 60;
    const raiseEV = 0.25 * state.pot + 0.75 * (eq * (state.pot + raiseAmt * (activeCount + 1)) - raiseAmt);
    let best = 'Fold';
    if (state.toCall === 0) best = raiseEV > eq * state.pot ? 'Raise' : 'Check';
    else if (raiseEV > callEV && raiseEV > 0) best = 'Raise';
    else if (callEV > 0) best = 'Call';
    return { eq, callEV, raiseEV, best };
  }

  function updateBrain() {
    if (state.phase !== 'act') {
      setBrainMetrics(`<div class="flex justify-between"><span class="text-slate-400">Table Size</span><span class="font-bold text-amber-300">${state.playerCount} Players</span></div><div class="flex justify-between"><span class="text-slate-400">Bankroll</span><span class="font-bold">$${state.bankroll}</span></div>`);
      return;
    }
    const { eq, callEV, raiseEV, best } = bestUserEV();
    setBrainMetrics(`
      <div class="flex justify-between"><span class="text-slate-400">Multi-Way Equity</span><span class="font-bold text-emerald-400">${(eq * 100).toFixed(1)}%</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Call / Raise EV</span><span class="font-bold">$${callEV.toFixed(0)} / $${raiseEV.toFixed(0)}</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Optimal Action</span><span class="font-bold text-amber-300">${best}</span></div>
    `);
  }

  function getHint() {
    if (state.phase !== 'act') return { html: 'Click <strong>Deal Liêng</strong> to start.' };
    const { eq, best } = bestUserEV();
    return { html: `Optimal EV: <strong>${best}</strong> (multi-way equity ${(eq * 100).toFixed(1)}%).` };
  }

  function botPlayTurn() {
    if (state.phase !== 'act') { deal(); return; }
    const { best } = bestUserEV();
    if (best === 'Fold') fold();
    else if (best === 'Raise') showdown(state.toCall + 60);
    else showdown(state.toCall);
  }

  function onAction(act, idx) {
    if (act === 'lg-deal') deal();
    else if (act === 'lg-seats') { state.playerCount = idx; deal(); }
    else if (act === 'lg-call') showdown(state.toCall);
    else if (act === 'lg-raise') showdown(state.toCall + 60);
    else if (act === 'lg-allin') showdown(state.toCall + 120);
    else if (act === 'lg-fold') fold();
  }

  function render() {
    const pe = state.player.length ? evalLieng(state.player) : null;
    const seatPills = [2, 3, 4, 6, 8].map(n => `<button data-action="lg-seats" data-idx="${n}" class="px-2 py-1 rounded text-[11px] font-bold ${state.playerCount === n ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}">${n}P</button>`).join('');

    return `
      <div class="flex flex-col gap-4 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex items-center gap-1.5 text-xs">
            ${seatPills}
            <span class="px-2.5 py-1 rounded-full bg-slate-950/70 border border-emerald-500/30">Pot <strong class="text-emerald-300">$${state.pot}</strong></span>
            <span class="px-2.5 py-1 rounded-full bg-slate-950/70 border border-emerald-500/30"><strong class="text-amber-300">$${state.bankroll}</strong></span>
          </div>
        </div>

        ${renderOvalTable({
          seats: state.bots.map(b => ({
            name: b.name,
            sub: `<span class="text-amber-300">${state.phase === 'done' && !b.folded ? evalLieng(b.cards).name : b.action}</span>`,
            extra: `<div class="flex justify-center gap-0.5 mt-1">${b.cards.map(c => renderCard(c, { small: true, faceDown: state.phase === 'act' || b.folded })).join('')}</div>`,
            dim: b.folded
          })),
          centerHtml: `
            <div class="px-4 py-1.5 rounded-full bg-slate-950/75 border border-amber-400/40 text-sm font-bold text-amber-300">POT $${state.pot}</div>
            <div class="text-xs text-emerald-100/80">${state.bots.length ? `${state.playerCount}P Liêng · $20 Ante` : 'Click Deal Liêng to start'}</div>
          `
        })}

        <div class="flex flex-col items-center gap-3">
          <div class="text-xs text-slate-200 font-semibold">Your Hand — ${pe ? pe.name : '—'}</div>
          <div class="flex gap-2 min-h-[98px]">${state.player.map(c => renderCard(c)).join('')}</div>
          <div class="flex flex-wrap justify-center gap-2">
            ${state.phase === 'act' ? `
              <button data-action="lg-call" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold">${state.toCall ? `Call $${state.toCall}` : 'Check'}</button>
              <button data-action="lg-raise" class="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold">Raise +$60</button>
              <button data-action="lg-allin" class="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold">All-In +$120</button>
              <button data-action="lg-fold" class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold">Fold</button>
            ` : `<button data-action="lg-deal" class="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold">Deal Liêng ($20 Ante)</button>`}
          </div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
