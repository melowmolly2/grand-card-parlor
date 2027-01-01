import { Sound } from '../core/sound.js';
import {
  makeDeck, cardName, renderCard, evalPoker5
} from '../core/cards.js';
import {
  recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics
} from '../core/ui.js';

export const meta = {
  id: 'omaha',
  name: 'Omaha Hold’em (PLO)',
  icon: '💎',
  badge: 'Exact 60-Combo PLO EV',
  sub: '4 hole cards (must use exact 2 hole + exact 3 board) · Pot-Limit EV bot',
  algo: 'Exact 60-Combination PLO Evaluator + Monte Carlo Equity & Pot-Odds EV Maximization',
  rules: 'Each player gets 4 private hole cards and shares 5 community cards (Flop, Turn, River). You MUST use exactly 2 of your 4 hole cards and exactly 3 of the 5 board cards to form your best 5-card poker hand. Pot-Limit betting across 4 streets.'
};

export const engine = (() => {
  const state = {
    deck: [],
    player: [],
    bot: [],
    board: [],
    pot: 0,
    bankroll: 1000,
    toCall: 0,
    street: 0, // 0=preflop, 1=flop, 2=turn, 3=river
    phase: 'idle', // idle | act | done
    status: 'Click Deal PLO to start Heads-Up Pot-Limit Omaha.'
  };

  function evalPLO(hole4, board) {
    if (board.length < 3) return { score: 0, name: 'Preflop' };
    let best = null;
    for (let h1 = 0; h1 < 4; h1++) {
      for (let h2 = h1 + 1; h2 < 4; h2++) {
        for (let b1 = 0; b1 < board.length; b1++) {
          for (let b2 = b1 + 1; b2 < board.length; b2++) {
            for (let b3 = b2 + 1; b3 < board.length; b3++) {
              const ev = evalPoker5([hole4[h1], hole4[h2], board[b1], board[b2], board[b3]]);
              if (!best || ev.score > best.score) best = ev;
            }
          }
        }
      }
    }
    return best;
  }

  function estimateEquity(hole4, board, trials = 90) {
    const used = new Set([...hole4, ...board].map(c => `${c.r}${c.s}`));
    const rem = makeDeck(1).filter(c => !used.has(`${c.r}${c.s}`));
    let wins = 0, ties = 0;
    const needBoard = 5 - board.length;
    for (let t = 0; t < trials; t++) {
      // Partial Fisher-Yates for 4 + needBoard cards
      const pool = rem.slice();
      const pick = [];
      for (let k = 0; k < 4 + needBoard; k++) {
        const j = k + Math.floor(Math.random() * (pool.length - k));
        [pool[k], pool[j]] = [pool[j], pool[k]];
        pick.push(pool[k]);
      }
      const opp4 = pick.slice(0, 4);
      const fullBoard = [...board, ...pick.slice(4)];
      const myEv = evalPLO(hole4, fullBoard).score;
      const opEv = evalPLO(opp4, fullBoard).score;
      if (myEv > opEv) wins++;
      else if (myEv === opEv) ties++;
    }
    return (wins + 0.5 * ties) / trials;
  }

  function botOpenStreet() {
    const eq = estimateEquity(state.bot, state.board, 70);
    const halfPot = Math.max(20, Math.round(state.pot * 0.5 / 10) * 10);
    if (eq >= 0.58 || (eq < 0.30 && Math.random() < 0.16)) {
      const bet = eq >= 0.74 ? Math.min(state.pot, halfPot * 2) : halfPot;
      state.pot += bet;
      state.toCall = bet;
      state.status = `Bot bet $${bet} on ${['Preflop', 'Flop', 'Turn', 'River'][state.street]}. Call, Pot-Raise, or Fold?`;
      pushLog(`PLO Bot bet $${bet} (${['Preflop', 'Flop', 'Turn', 'River'][state.street]}).`);
    } else {
      state.toCall = 0;
      state.status = `Bot checked on ${['Preflop', 'Flop', 'Turn', 'River'][state.street]}. Check or Bet?`;
    }
  }

  function deal() {
    clearHint();
    state.deck = makeDeck(1);
    state.player = state.deck.splice(0, 4);
    state.bot = state.deck.splice(0, 4);
    state.board = [];
    state.bankroll -= 20;
    state.pot = 40;
    state.street = 0;
    state.phase = 'act';
    Sound.card();
    botOpenStreet();
    renderActiveGame();
  }

  function advanceStreet() {
    state.street++;
    if (state.street === 1) state.board.push(state.deck.pop(), state.deck.pop(), state.deck.pop());
    else if (state.street === 2 || state.street === 3) state.board.push(state.deck.pop());
    else {
      showdown();
      return;
    }
    Sound.card();
    botOpenStreet();
    renderActiveGame();
  }

  function showdown() {
    const pe = evalPLO(state.player, state.board);
    const be = evalPLO(state.bot, state.board);
    state.phase = 'done';
    if (pe.score > be.score) {
      state.bankroll += state.pot;
      recordResult('omaha', 'win');
      state.status = `You win $${state.pot}! ${pe.name} beats Bot's ${be.name}.`;
    } else if (pe.score < be.score) {
      recordResult('omaha', 'loss');
      state.status = `Bot wins $${state.pot} (${be.name} beats ${pe.name}).`;
    } else {
      state.bankroll += Math.floor(state.pot / 2);
      recordResult('omaha', 'tie');
      state.status = `Split pot ($${Math.floor(state.pot / 2)} each) — both ${pe.name}.`;
    }
    pushLog(`PLO Showdown: You ${pe.name} vs Bot ${be.name}.`);
    renderActiveGame();
  }

  function userAct(kind) {
    if (state.phase !== 'act') return;
    clearHint();
    if (kind === 'fold') {
      state.phase = 'done';
      recordResult('omaha', 'loss');
      state.status = `You folded. Bot wins $${state.pot}.`;
      pushLog('You folded in PLO.');
      renderActiveGame();
      return;
    }
    if (kind === 'call') {
      state.bankroll -= state.toCall;
      state.pot += state.toCall;
      state.toCall = 0;
      Sound.chip();
      advanceStreet();
      return;
    }
    // Pot-limit bet / raise
    const raiseSize = Math.max(40, Math.round(state.pot * 0.75 / 10) * 10);
    const totalPay = state.toCall + raiseSize;
    state.bankroll -= totalPay;
    state.pot += totalPay;
    Sound.chip();
    const botEq = estimateEquity(state.bot, state.board, 70);
    const potOdds = raiseSize / (state.pot + raiseSize);
    if (botEq < potOdds - 0.04) {
      state.bankroll += state.pot;
      state.phase = 'done';
      recordResult('omaha', 'win');
      state.status = `Bot folded to your $${raiseSize} bet! You win $${state.pot}.`;
      pushLog(`PLO Bot folded (eq ${(botEq * 100).toFixed(0)}% < odds ${(potOdds * 100).toFixed(0)}%).`);
      renderActiveGame();
      return;
    }
    state.pot += raiseSize;
    state.toCall = 0;
    pushLog(`PLO Bot called your $${raiseSize} raise.`);
    advanceStreet();
  }

  function bestUserEV() {
    const eq = estimateEquity(state.player, state.board, 90);
    const callEV = eq * (state.pot + state.toCall) - state.toCall;
    const betSz = Math.max(40, Math.round(state.pot * 0.75 / 10) * 10);
    const raiseEV = 0.28 * state.pot + 0.72 * (eq * (state.pot + (state.toCall + betSz) * 2) - (state.toCall + betSz));
    let best = 'Fold';
    if (state.toCall === 0) best = raiseEV > eq * state.pot ? 'Bet Pot' : 'Check';
    else if (raiseEV > callEV && raiseEV > 0) best = 'Raise Pot';
    else if (callEV > 0) best = 'Call';
    return { eq, callEV, raiseEV, best };
  }

  function updateBrain() {
    if (state.phase !== 'act') {
      setBrainMetrics(`<div class="flex justify-between"><span class="text-slate-400">Bankroll</span><span class="font-bold text-amber-300">$${state.bankroll}</span></div><div class="text-slate-400 mt-1">Deal PLO to inspect 60-combo Omaha equity & Pot-Limit EV.</div>`);
      return;
    }
    const { eq, callEV, raiseEV, best } = bestUserEV();
    const curHand = state.board.length >= 3 ? evalPLO(state.player, state.board).name : 'Preflop (4 cards)';
    setBrainMetrics(`
      <div class="flex justify-between"><span class="text-slate-400">Current Best (2+3)</span><span class="font-bold text-emerald-300">${curHand}</span></div>
      <div class="flex justify-between"><span class="text-slate-400">PLO Equity</span><span class="font-bold text-amber-300">${(eq * 100).toFixed(1)}%</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Call / Raise EV</span><span class="font-bold">$${callEV.toFixed(0)} / $${raiseEV.toFixed(0)}</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Optimal Action</span><span class="font-bold text-amber-300">${best}</span></div>
    `);
  }

  function getHint() {
    if (state.phase !== 'act') return { html: 'Click <strong>Deal PLO</strong> to start.' };
    const { eq, best } = bestUserEV();
    return { html: `Optimal PLO EV: <strong>${best}</strong> (Monte Carlo equity ${(eq * 100).toFixed(1)}%).` };
  }

  function botPlayTurn() {
    if (state.phase !== 'act') { deal(); return; }
    const { best } = bestUserEV();
    if (best === 'Fold') userAct('fold');
    else if (best.includes('Bet') || best.includes('Raise')) userAct('raise');
    else userAct('call');
  }

  function onAction(act) {
    if (act === 'om-deal') deal();
    else if (act === 'om-call') userAct('call');
    else if (act === 'om-raise') userAct('raise');
    else if (act === 'om-fold') userAct('fold');
  }

  function render() {
    const myHand = state.board.length >= 3 && state.player.length ? evalPLO(state.player, state.board).name : '4 Hole Cards';
    return `
      <div class="flex flex-col gap-4 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex gap-2 text-xs">
            <span class="px-2.5 py-1 rounded-full bg-slate-950/70 border border-emerald-500/30">Bankroll <strong class="text-amber-300">$${state.bankroll}</strong></span>
            <span class="px-2.5 py-1 rounded-full bg-slate-950/70 border border-emerald-500/30">Pot <strong class="text-emerald-300">$${state.pot}</strong></span>
          </div>
        </div>

        <div class="flex flex-col items-center gap-1.5">
          <div class="text-xs text-slate-400">Bot (4 Hole Cards)</div>
          <div class="flex gap-1.5 min-h-[74px]">
            ${state.bot.map(c => renderCard(c, { small: true, faceDown: state.phase === 'act' })).join('') || '<span class="text-xs text-slate-500 italic self-center">—</span>'}
          </div>
        </div>

        <div class="flex flex-col items-center gap-2 py-3 bg-slate-950/35 border border-emerald-500/20 rounded-2xl">
          <div class="text-[11px] text-amber-300 uppercase font-semibold">Community Board (Use Exactly 3)</div>
          <div class="flex flex-wrap justify-center gap-2 min-h-[98px] items-center">
            ${state.board.map(c => renderCard(c)).join('') || '<span class="text-xs text-slate-500 italic">Preflop — no board yet</span>'}
          </div>
        </div>

        <div class="flex flex-col items-center gap-2.5">
          <div class="text-xs text-slate-200 font-semibold">Your Hand (Use Exactly 2) — <span class="text-emerald-300">${myHand}</span></div>
          <div class="flex gap-2 min-h-[98px]">
            ${state.player.map(c => renderCard(c)).join('')}
          </div>
          <div class="flex flex-wrap justify-center gap-2">
            ${state.phase === 'act' ? `
              <button data-action="om-call" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold">${state.toCall ? `Call $${state.toCall}` : 'Check'}</button>
              <button data-action="om-raise" class="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold">${state.toCall ? 'Raise Pot' : 'Bet Pot'}</button>
              <button data-action="om-fold" class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold">Fold</button>
            ` : `<button data-action="om-deal" class="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold">Deal PLO ($20 Blind)</button>`}
          </div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
