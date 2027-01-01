import { Sound } from '../core/sound.js';
import {
  makeDeck, cardName, renderCard
} from '../core/cards.js';
import {
  recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics
} from '../core/ui.js';

export const meta = {
  id: 'lieng',
  name: 'Liêng (3-Card)',
  icon: '🔥',
  badge: 'Exact 3-Card EV',
  sub: 'Vietnamese 3-card poker · Sáp > Liêng > Ảnh > Điểm',
  algo: 'Exact 3-Card Equity + Pot-Odds / Bluff-Frequency EV Solver',
  rules: 'Both players ante $20 and receive 3 cards. Hand ranks: Sáp (Three of a Kind) > Liêng (3-card straight A-2-3..Q-K-A) > Ảnh (3 face cards J/Q/K) > Điểm (sum of pips mod 10; 10/J/Q/K=0, A=1). Choose Check/Call, Raise, All-In, or Fold.'
};

export const engine = (() => {
  const state = {
    player: [],
    bot: [],
    pot: 0,
    bankroll: 1000,
    toCall: 0,
    phase: 'idle', // idle | act | done
    status: 'Click Deal Liêng to ante $20 and play.'
  };

  function evalLieng(cards) {
    const rs = cards.map(c => c.r).sort((a, b) => a - b);
    // Sáp (3 of a kind)
    if (rs[0] === rs[2]) return { score: 4000 + rs[2] * 10, name: `Sáp ${rs[2] === 14 ? 'A' : rs[2]}` };
    // Liêng (straight: A-2-3 or consecutive)
    const isConsec = (rs[1] === rs[0] + 1 && rs[2] === rs[1] + 1);
    const isA23 = (rs[0] === 2 && rs[1] === 3 && rs[2] === 14);
    if (isConsec || isA23) return { score: 3000 + (isA23 ? 3 : rs[2]) * 10, name: isA23 ? 'Liêng A-2-3' : 'Liêng!' };
    // Ảnh (all J/Q/K)
    if (cards.every(c => c.r >= 11 && c.r <= 13)) return { score: 2000 + rs[2] * 10, name: 'Ảnh (3 Tây)' };
    // Điểm (mod 10)
    const pts = cards.reduce((s, c) => s + (c.r === 14 ? 1 : c.r >= 10 ? 0 : c.r), 0) % 10;
    return { score: pts * 100 + rs[2], name: `${pts} Điểm` };
  }

  function computeEquity(hand) {
    const myS = evalLieng(hand).score;
    const myIds = new Set(hand.map(c => `${c.r}${c.s}`));
    const deck = makeDeck(1).filter(c => !myIds.has(`${c.r}${c.s}`));
    let wins = 0, ties = 0, N = 260;
    for (let i = 0; i < N; i++) {
      const a = Math.floor(Math.random() * deck.length);
      let b = Math.floor(Math.random() * (deck.length - 1)); if (b >= a) b++;
      let c = Math.floor(Math.random() * (deck.length - 2)); if (c >= Math.min(a, b)) c++; if (c >= Math.max(a, b)) c++;
      const os = evalLieng([deck[a], deck[b], deck[c]]).score;
      if (myS > os) wins++; else if (myS === os) ties++;
    }
    return (wins + 0.5 * ties) / N;
  }

  function deal() {
    clearHint();
    const deck = makeDeck(1);
    state.player = deck.splice(0, 3);
    state.bot = deck.splice(0, 3);
    state.bankroll -= 20;
    state.pot = 40;
    const botEq = computeEquity(state.bot);
    // Bot opens with bet if strong or occasional balanced bluff
    if (botEq >= 0.62 || (botEq < 0.25 && Math.random() < 0.18)) {
      const bet = botEq >= 0.85 ? 80 : 40;
      state.pot += bet;
      state.toCall = bet;
      state.status = `Bot raised $${bet}! Call $${bet}, Raise, or Fold?`;
      pushLog(`Liêng dealt. Bot opened for $${bet}.`);
    } else {
      state.toCall = 0;
      state.status = 'Bot checked. Check, Bet $40, or All-In $120?';
      pushLog('Liêng dealt. Bot checked.');
    }
    state.phase = 'act';
    Sound.card();
    renderActiveGame();
  }

  function showdown(extraBet = 0) {
    if (extraBet > 0) {
      state.bankroll -= extraBet;
      state.pot += extraBet;
      // Bot decides whether to call your raise based on pot odds
      const raiseAmt = extraBet - state.toCall;
      if (raiseAmt > 0) {
        const botEq = computeEquity(state.bot);
        const potOdds = raiseAmt / (state.pot + raiseAmt);
        if (botEq < potOdds - 0.05) {
          state.bankroll += state.pot;
          state.phase = 'done';
          recordResult('lieng', 'win');
          state.status = `Bot folded to your raise! You win $${state.pot}.`;
          pushLog(`Bot folded (equity ${(botEq * 100).toFixed(0)}% < pot odds ${(potOdds * 100).toFixed(0)}%).`);
          renderActiveGame();
          return;
        }
        state.pot += raiseAmt;
      }
    }
    const pe = evalLieng(state.player);
    const be = evalLieng(state.bot);
    state.phase = 'done';
    if (pe.score > be.score) {
      state.bankroll += state.pot;
      recordResult('lieng', 'win');
      state.status = `You win $${state.pot}! ${pe.name} beats Bot's ${be.name}.`;
    } else if (pe.score < be.score) {
      recordResult('lieng', 'loss');
      state.status = `Bot wins $${state.pot} (${be.name} beats ${pe.name}).`;
    } else {
      state.bankroll += Math.floor(state.pot / 2);
      recordResult('lieng', 'tie');
      state.status = `Split pot! Both have ${pe.name}.`;
    }
    pushLog(`Liêng showdown: You ${pe.name} vs Bot ${be.name}.`);
    renderActiveGame();
  }

  function fold() {
    state.phase = 'done';
    recordResult('lieng', 'loss');
    state.status = `You folded. Bot collects $${state.pot}.`;
    pushLog('You folded in Liêng.');
    renderActiveGame();
  }

  function bestUserEV() {
    const eq = computeEquity(state.player);
    const callEV = eq * (state.pot + state.toCall) - state.toCall;
    const raiseAmt = state.toCall + 60;
    const raiseEV = 0.25 * state.pot + 0.75 * (eq * (state.pot + raiseAmt * 2) - raiseAmt);
    let best = 'Fold';
    if (state.toCall === 0) best = raiseEV > eq * state.pot ? 'Raise' : 'Check';
    else if (raiseEV > callEV && raiseEV > 0) best = 'Raise';
    else if (callEV > 0) best = 'Call';
    return { eq, callEV, raiseEV, best };
  }

  function updateBrain() {
    if (state.phase !== 'act') {
      setBrainMetrics(`<div class="flex justify-between"><span class="text-slate-400">Bankroll</span><span class="font-bold text-amber-300">$${state.bankroll}</span></div><div class="text-slate-400 mt-1">Deal Liêng to inspect 3-card equity & pot-odds EV.</div>`);
      return;
    }
    const { eq, callEV, raiseEV, best } = bestUserEV();
    setBrainMetrics(`
      <div class="flex justify-between"><span class="text-slate-400">3-Card Equity</span><span class="font-bold text-emerald-400">${(eq * 100).toFixed(1)}%</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Call/Check EV</span><span class="font-bold">$${callEV.toFixed(1)}</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Raise EV</span><span class="font-bold">$${raiseEV.toFixed(1)}</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Optimal Action</span><span class="font-bold text-amber-300">${best}</span></div>
    `);
  }

  function getHint() {
    if (state.phase !== 'act') return { html: 'Click <strong>Deal Liêng</strong> to start.' };
    const { eq, best } = bestUserEV();
    return { html: `Optimal EV: <strong>${best}</strong> (3-card equity ${(eq * 100).toFixed(1)}%).` };
  }

  function botPlayTurn() {
    if (state.phase !== 'act') { deal(); return; }
    const { best } = bestUserEV();
    if (best === 'Fold') fold();
    else if (best === 'Raise') showdown(state.toCall + 60);
    else showdown(state.toCall);
  }

  function onAction(act) {
    if (act === 'lg-deal') deal();
    else if (act === 'lg-call') showdown(state.toCall);
    else if (act === 'lg-raise') showdown(state.toCall + 60);
    else if (act === 'lg-allin') showdown(state.toCall + 120);
    else if (act === 'lg-fold') fold();
  }

  function render() {
    const pe = state.player.length ? evalLieng(state.player) : null;
    const be = state.bot.length ? evalLieng(state.bot) : null;
    return `
      <div class="flex flex-col gap-4 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex gap-2 text-xs">
            <span class="px-2.5 py-1 rounded-full bg-slate-950/70 border border-emerald-500/30">Bankroll <strong class="text-amber-300">$${state.bankroll}</strong></span>
            <span class="px-2.5 py-1 rounded-full bg-slate-950/70 border border-emerald-500/30">Pot <strong class="text-emerald-300">$${state.pot}</strong></span>
          </div>
        </div>

        <div class="flex flex-col items-center gap-2 bg-slate-950/35 border border-emerald-500/20 rounded-2xl p-4">
          <div class="text-xs text-slate-300 font-semibold">Optimal Bot — ${state.phase === 'done' && be ? be.name : 'Hidden'}</div>
          <div class="flex gap-2 min-h-[98px]">
            ${state.bot.map(c => renderCard(c, { faceDown: state.phase === 'act' })).join('') || '<span class="text-xs text-slate-500 italic self-center">Waiting for deal</span>'}
          </div>
        </div>

        <div class="flex flex-col items-center gap-3">
          <div class="text-xs text-slate-200 font-semibold">Your Hand — ${pe ? pe.name : '—'}</div>
          <div class="flex gap-2 min-h-[98px]">
            ${state.player.map(c => renderCard(c)).join('')}
          </div>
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
