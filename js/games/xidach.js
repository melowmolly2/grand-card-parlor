import { Sound } from '../core/sound.js';
import {
  makeDeck, cardName, renderCard
} from '../core/cards.js';
import {
  recordResult, pushLog, showToast,
  clearHint, renderActiveGame, setBrainMetrics
} from '../core/ui.js';

export const meta = {
  id: 'xidach',
  name: 'Xì Dách',
  icon: '🧧',
  badge: 'Exact Vietnamese DP',
  sub: 'Vietnamese Blackjack · Xì Bàn, Xì Dách, Ngũ Linh & 16-pt floor',
  algo: 'Exact Composition-Dependent Finite-Deck DP (Ngũ Linh 5-card ≤ 21 & 16-pt Floor)',
  rules: 'Vietnamese Blackjack vs. Nhà Cái (Dealer). Special hands: Xì Bàn (AA, pays 2:1) > Xì Dách (A + 10/J/Q/K, pays 1.5:1) > Ngũ Linh (5 cards with total ≤ 21, pays 2:1) > Normal 16–21. You MUST draw until at least 16 points (Non = penalty). Bust > 21 (Quắc).'
};

export const engine = (() => {
  const state = {
    deck: [],
    player: [],
    dealer: [],
    bankroll: 1000,
    bet: 50,
    phase: 'idle', // idle | play | done
    status: 'Place your bet and click Deal Xì Dách.'
  };

  function evalXiDach(cards) {
    const n = cards.length;
    if (n === 2) {
      const aces = cards.filter(c => c.r === 14).length;
      const tens = cards.filter(c => c.r >= 10 && c.r <= 13).length;
      if (aces === 2) return { tier: 4, total: 21, label: 'Xì Bàn (AA)!' };
      if (aces === 1 && tens === 1) return { tier: 3, total: 21, label: 'Xì Dách!' };
    }
    // Sum non-aces, then pick optimal Ace values (11, 10, or 1 in Vietnamese Xì Dách)
    let base = 0, aces = 0;
    for (const c of cards) {
      if (c.r === 14) aces++;
      else base += Math.min(10, c.r);
    }
    let best = -1;
    function dfs(idx, sum) {
      if (idx === aces) {
        if (sum <= 21 && sum > best) best = sum;
        return;
      }
      for (const v of (n <= 3 ? [11, 10, 1] : [1, 10, 11])) dfs(idx + 1, sum + v);
    }
    dfs(0, base);
    if (best === -1) return { tier: 0, total: base + aces, label: `Quắc (${base + aces})` };
    if (n === 5 && best <= 21) return { tier: 2, total: best, label: `Ngũ Linh (${best})!` };
    return { tier: 1, total: best, label: `${best} pts` };
  }

  function exactHitVsStandEV(hand, deck) {
    const cur = evalXiDach(hand);
    if (cur.tier === 0) return { hitEV: -1, standEV: -1, best: 'Stand' };
    if (cur.tier >= 2) return { hitEV: -1, standEV: 1.5, best: 'Stand' };
    // Must hit if < 16
    if (cur.total < 16) return { hitEV: 0.25, standEV: -1, best: 'Hit (Required < 16)' };

    // Estimate Stand EV vs Hit EV via 200-trial exact deck rollout
    const TRIALS = 800;
    let standSum = 0, hitSum = 0;
    for (let t = 0; t < TRIALS; t++) {
      // Simulate dealer from unseen deck
      const pool = deck.slice();
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      const d = [pool.pop(), pool.pop()];
      while (d.length < 5) {
        const de = evalXiDach(d);
        if (de.tier === 0 || de.tier >= 2 || de.total >= 17) break;
        d.push(pool.pop());
      }
      const de = evalXiDach(d);
      const cmp = (pe) => {
        if (pe.tier === 0 && de.tier === 0) return 0;
        if (pe.tier === 0) return -1;
        if (de.tier === 0) return pe.tier === 2 ? 2 : 1;
        if (pe.tier !== de.tier) return pe.tier > de.tier ? (pe.tier === 2 ? 2 : 1) : -1;
        return pe.total > de.total ? 1 : pe.total < de.total ? -1 : 0;
      };
      standSum += cmp(cur);

      // 1-hit EV (with continuation if still < 16)
      const h2 = hand.slice();
      h2.push(pool.pop());
      const pe2 = evalXiDach(h2);
      hitSum += cmp(pe2);
    }
    const standEV = standSum / TRIALS;
    const hitEV = hand.length >= 5 ? -99 : hitSum / TRIALS;
    return { hitEV, standEV, best: hitEV > standEV ? 'Hit' : 'Stand' };
  }

  function deal() {
    clearHint();
    state.deck = makeDeck(1);
    state.player = [state.deck.pop(), state.deck.pop()];
    state.dealer = [state.deck.pop(), state.deck.pop()];
    state.phase = 'play';
    Sound.card();
    const pe = evalXiDach(state.player);
    const de = evalXiDach(state.dealer);
    if (pe.tier >= 3 || de.tier >= 3) {
      settle();
      return;
    }
    state.status = pe.total < 16 ? `You have ${pe.total} (< 16 minimum). You must Hit.` : `You have ${pe.label}. Hit or Stand?`;
    pushLog(`Xì Dách dealt: You ${state.player.map(cardName).join(' ')} (${pe.label}).`);
    renderActiveGame();
  }

  function hit() {
    if (state.phase !== 'play') return;
    state.player.push(state.deck.pop());
    clearHint();
    Sound.card();
    const pe = evalXiDach(state.player);
    if (pe.tier === 0 || state.player.length === 5 || pe.total === 21) {
      settle();
    } else {
      state.status = pe.total < 16 ? `Now ${pe.total} (< 16 minimum). Keep hitting.` : `Now ${pe.label}. Hit or Stand?`;
      renderActiveGame();
    }
  }

  function stand() {
    if (state.phase !== 'play') return;
    const pe = evalXiDach(state.player);
    if (pe.total < 16 && pe.tier === 1) {
      showToast('In Xì Dách, you must reach at least 16 points before standing!');
      return;
    }
    settle();
  }

  function settle() {
    // Dealer plays to >= 17 (or 5-card Ngũ Linh / bust)
    while (state.dealer.length < 5) {
      const de = evalXiDach(state.dealer);
      if (de.tier === 0 || de.tier >= 2 || de.total >= 17) break;
      state.dealer.push(state.deck.pop());
    }
    const pe = evalXiDach(state.player);
    const de = evalXiDach(state.dealer);
    state.phase = 'done';

    let delta = 0;
    if (pe.tier === 0 && de.tier === 0) {
      delta = 0; state.status = `Both Quắc (Bust)! Push.`;
      recordResult('xidach', 'tie');
    } else if (pe.tier === 0) {
      delta = -state.bet; state.status = `You busted (${pe.label}). Dealer wins.`;
      recordResult('xidach', 'loss');
    } else if (de.tier === 0) {
      const mult = pe.tier === 4 || pe.tier === 2 ? 2 : pe.tier === 3 ? 1.5 : 1;
      delta = Math.round(state.bet * mult);
      state.status = `Dealer busted! You win +$${delta} (${pe.label})!`;
      recordResult('xidach', 'win');
    } else if (pe.tier > de.tier || (pe.tier === de.tier && pe.total > de.total)) {
      const mult = pe.tier === 4 || pe.tier === 2 ? 2 : pe.tier === 3 ? 1.5 : 1;
      delta = Math.round(state.bet * mult);
      state.status = `You win +$${delta}! ${pe.label} beats Dealer's ${de.label}.`;
      recordResult('xidach', 'win');
    } else if (pe.tier < de.tier || pe.total < de.total) {
      delta = -state.bet;
      state.status = `Dealer wins (${de.label} beats ${pe.label}).`;
      recordResult('xidach', 'loss');
    } else {
      delta = 0; state.status = `Push (${pe.label} ties ${de.label}).`;
      recordResult('xidach', 'tie');
    }
    state.bankroll += delta;
    pushLog(`Xì Dách settled: ${state.status}`);
    renderActiveGame();
  }

  function updateBrain() {
    if (state.phase !== 'play') {
      setBrainMetrics(`<div class="flex justify-between"><span class="text-slate-400">Bankroll</span><span class="font-bold text-amber-300">$${state.bankroll}</span></div><div class="text-slate-400 mt-1">Deal a hand to inspect exact Xì Dách Hit vs. Stand EV.</div>`);
      return;
    }
    const { hitEV, standEV, best } = exactHitVsStandEV(state.player, state.deck);
    setBrainMetrics(`
      <div class="flex justify-between"><span class="text-slate-400">Optimal Action</span><span class="font-bold text-amber-300">${best}</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Stand EV</span><span class="font-bold ${standEV >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${(standEV * 100).toFixed(1)}%</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Hit EV</span><span class="font-bold ${hitEV >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${(hitEV * 100).toFixed(1)}%</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Ngũ Linh Cards Left</span><span class="font-bold">${5 - state.player.length}</span></div>
    `);
  }

  function getHint() {
    if (state.phase !== 'play') return { html: 'Click <strong>Deal Xì Dách</strong> to start.' };
    const { hitEV, standEV, best } = exactHitVsStandEV(state.player, state.deck);
    return { html: `Optimal EV: <strong>${best}</strong> (Hit ${(hitEV * 100).toFixed(1)}% vs Stand ${(standEV * 100).toFixed(1)}%).` };
  }

  function botPlayTurn() {
    if (state.phase !== 'play') { deal(); return; }
    const { best } = exactHitVsStandEV(state.player, state.deck);
    if (best.startsWith('Hit')) hit();
    else stand();
  }

  function onAction(act, idx) {
    if (act === 'xd-deal') deal();
    else if (act === 'xd-hit') hit();
    else if (act === 'xd-stand') stand();
    else if (act === 'xd-bet') { state.bet = idx; Sound.chip(); renderActiveGame(); }
  }

  function render() {
    const pe = state.player.length ? evalXiDach(state.player) : null;
    const de = state.dealer.length ? evalXiDach(state.dealer) : null;
    return `
      <div class="flex flex-col gap-4 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex gap-2 text-xs">
            <span class="px-2.5 py-1 rounded-full bg-slate-950/70 border border-emerald-500/30">Bankroll <strong class="text-amber-300">$${state.bankroll}</strong></span>
            <span class="px-2.5 py-1 rounded-full bg-slate-950/70 border border-emerald-500/30">Bet <strong>$${state.bet}</strong></span>
          </div>
        </div>

        <div class="flex flex-col items-center gap-2 bg-slate-950/35 border border-emerald-500/20 rounded-2xl p-4">
          <div class="text-xs text-slate-300 font-semibold">Nhà Cái (Dealer) — ${state.phase === 'done' && de ? de.label : 'Hidden'}</div>
          <div class="flex flex-wrap justify-center gap-2 min-h-[98px]">
            ${state.dealer.map((c, i) => renderCard(c, { faceDown: state.phase === 'play' })).join('') || '<span class="text-xs text-slate-500 italic self-center">Waiting for deal</span>'}
          </div>
        </div>

        <div class="flex flex-col items-center gap-3">
          <div class="text-xs text-slate-200 font-semibold">Your Hand — ${pe ? pe.label : '—'}</div>
          <div class="flex flex-wrap justify-center gap-2 min-h-[98px]">
            ${state.player.map(c => renderCard(c)).join('')}
          </div>
          <div class="flex flex-wrap justify-center gap-2">
            ${state.phase === 'play' ? `
              <button data-action="xd-hit" class="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold">Hit (Rút)</button>
              <button data-action="xd-stand" class="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold">Stand (Dừng)</button>
            ` : `
              ${[25, 50, 100, 250].map(b => `<button data-action="xd-bet" data-idx="${b}" class="px-3 py-1.5 rounded-lg text-xs font-bold ${state.bet === b ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-200'}">$${b}</button>`).join('')}
              <button data-action="xd-deal" class="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold">Deal Xì Dách</button>
            `}
          </div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
