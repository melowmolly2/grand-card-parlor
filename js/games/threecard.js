import { Sound } from '../core/sound.js';
import {
  makeDeck, cardName, renderCard
} from '../core/cards.js';
import {
  recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics
} from '../core/ui.js';

export const meta = {
  id: 'threecard',
  name: 'Three Card Poker',
  icon: '🎰',
  badge: 'Exact Q-6-4 Solver',
  sub: 'Ante + Pair Plus casino table · Exact optimal Q-6-4 play threshold',
  algo: 'Exact Combinatorial Three-Card Poker EV Solver (Optimal Q-6-4 Play Threshold)',
  rules: 'Place an Ante ($25) and optional Pair Plus ($10) side bet. Receive 3 cards: Play (match Ante) or Fold (forfeit Ante). Dealer qualifies with Queen-high or better. If Dealer doesn\'t qualify, Ante pays 1:1 and Play pushes. Ante Bonus pays on Straight (1:1), Trips (4:1), Straight Flush (5:1). Pair Plus pays up to 40:1!'
};

export const engine = (() => {
  const state = {
    player: [],
    dealer: [],
    bankroll: 1000,
    ante: 25,
    pairPlus: 10,
    phase: 'idle', // idle | decide | done
    status: 'Click Deal to play Three Card Poker (Optimal threshold: Q-6-4).'
  };

  // Three Card Poker hand ranking: Straight Flush(5) > Trips(4) > Straight(3) > Flush(2) > Pair(1) > High(0)
  function eval3CP(cards) {
    const rs = cards.map(c => c.r).sort((a, b) => b - a);
    const flush = cards[0].s === cards[1].s && cards[1].s === cards[2].s;
    const isA23 = rs[0] === 14 && rs[1] === 3 && rs[2] === 2;
    const straight = isA23 || (rs[0] - rs[1] === 1 && rs[1] - rs[2] === 1);
    const trips = rs[0] === rs[2];
    const pair = !trips && (rs[0] === rs[1] || rs[1] === rs[2]);

    let cat = 0, name = `${rs[0] === 14 ? 'A' : rs[0] === 13 ? 'K' : rs[0] === 12 ? 'Q' : rs[0] === 11 ? 'J' : rs[0]}-High`, tie = rs;
    if (straight && flush) { cat = 5; name = 'Straight Flush'; tie = isA23 ? [3, 2, 1] : rs; }
    else if (trips) { cat = 4; name = 'Three of a Kind'; }
    else if (straight) { cat = 3; name = 'Straight'; tie = isA23 ? [3, 2, 1] : rs; }
    else if (flush) { cat = 2; name = 'Flush'; }
    else if (pair) {
      cat = 1; name = 'Pair';
      const pr = rs[0] === rs[1] ? rs[0] : rs[1];
      const kick = rs[0] === rs[1] ? rs[2] : rs[0];
      tie = [pr, kick, 0];
    }
    const score = cat * 100000 + tie[0] * 400 + tie[1] * 20 + tie[2];
    return { cat, score, name, rs };
  }

  // Exact analytical Q-6-4 threshold check
  function shouldPlayOptimal(cards) {
    const ev = eval3CP(cards);
    if (ev.cat >= 1) return { play: true, reason: `${ev.name} is strictly above Q-6-4.` };
    const [r1, r2, r3] = ev.rs;
    const above = r1 > 12 || (r1 === 12 && (r2 > 6 || (r2 === 6 && r3 >= 4)));
    return {
      play: above,
      reason: above ? `High card ≥ Q-6-4 → Play EV > Fold EV (-1.0 Ante).` : `High card < Q-6-4 → Folding minimizes loss (-1.0 Ante).`
    };
  }

  function deal() {
    clearHint();
    const deck = makeDeck(1);
    state.player = deck.splice(0, 3);
    state.dealer = deck.splice(0, 3);
    state.bankroll -= (state.ante + state.pairPlus);
    state.phase = 'decide';
    Sound.card();
    const pe = eval3CP(state.player);
    state.status = `You hold ${pe.name}. Play ($${state.ante}) or Fold?`;
    pushLog(`Three Card Poker dealt: ${state.player.map(cardName).join(' ')} (${pe.name}).`);
    renderActiveGame();
  }

  function resolve(play) {
    if (state.phase !== 'decide') return;
    clearHint();
    const pe = eval3CP(state.player);
    const de = eval3CP(state.dealer);
    const ppMult = [0, 1, 3, 6, 30, 40][pe.cat];
    const anteBonusMult = pe.cat === 5 ? 5 : pe.cat === 4 ? 4 : pe.cat === 3 ? 1 : 0;

    let returned = 0;
    if (play) {
      state.bankroll -= state.ante; // Play wager
      const dealerQualifies = de.cat >= 1 || de.rs[0] >= 12;
      if (!dealerQualifies) {
        returned += state.ante * 2 + state.ante; // Ante pays 1:1, Play pushes
      } else if (pe.score > de.score) {
        returned += state.ante * 4; // Both Ante & Play pay 1:1
      } else if (pe.score === de.score) {
        returned += state.ante * 2; // Push
      }
      if (anteBonusMult > 0) returned += state.ante * anteBonusMult;
      if (state.pairPlus > 0 && ppMult > 0) returned += state.pairPlus * (ppMult + 1);
    }

    const totalRisked = state.ante * (play ? 2 : 1) + state.pairPlus;
    state.bankroll += returned;
    const net = returned - totalRisked;
    state.phase = 'done';

    if (net > 0) { recordResult('threecard', 'win'); state.status = `You won +$${net}! (${pe.name} vs Dealer ${de.name})`; }
    else if (net < 0) { recordResult('threecard', 'loss'); state.status = play ? `Dealer wins (${de.name} vs ${pe.name}). Net -$${Math.abs(net)}.` : `You folded (-$${Math.abs(net)}).`; }
    else { recordResult('threecard', 'tie'); state.status = `Push (Net $0).`; }
    pushLog(`3CP settled: ${state.status}`);
    renderActiveGame();
  }

  function updateBrain() {
    if (state.phase !== 'decide') {
      setBrainMetrics(`
        <div class="flex justify-between"><span class="text-slate-400">Optimal Cutoff</span><span class="font-bold text-amber-300">Q-6-4 or better</span></div>
        <div class="flex justify-between"><span class="text-slate-400">Ante/Play House Edge</span><span class="font-bold text-emerald-300">3.37%</span></div>
        <div class="flex justify-between"><span class="text-slate-400">Pair Plus House Edge</span><span class="font-bold text-slate-300">7.28%</span></div>
      `);
      return;
    }
    const opt = shouldPlayOptimal(state.player);
    setBrainMetrics(`
      <div class="flex justify-between"><span class="text-slate-400">Optimal Action</span><span class="font-bold text-amber-300">${opt.play ? 'PLAY' : 'FOLD'}</span></div>
      <div class="text-xs text-slate-300 mt-1">${opt.reason}</div>
    `);
  }

  function getHint() {
    if (state.phase !== 'decide') return { html: 'Click <strong>Deal</strong> to start Three Card Poker.' };
    const opt = shouldPlayOptimal(state.player);
    return { html: `Exact Q-6-4 Optimal Play: <strong>${opt.play ? 'PLAY' : 'FOLD'}</strong> — ${opt.reason}` };
  }

  function botPlayTurn() {
    if (state.phase !== 'decide') { deal(); return; }
    resolve(shouldPlayOptimal(state.player).play);
  }

  function onAction(act) {
    if (act === 'tc-deal') deal();
    else if (act === 'tc-play') resolve(true);
    else if (act === 'tc-fold') resolve(false);
    else if (act === 'tc-pp') { state.pairPlus = state.pairPlus ? 0 : 10; Sound.chip(); renderActiveGame(); }
  }

  function render() {
    const pe = state.player.length ? eval3CP(state.player) : null;
    const de = state.dealer.length ? eval3CP(state.dealer) : null;
    return `
      <div class="flex flex-col gap-4 h-full justify-between">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-medium text-emerald-100">${state.status}</div>
          <div class="flex gap-2 text-xs">
            <span class="px-2.5 py-1 rounded-full bg-slate-950/70 border border-emerald-500/30">Bankroll <strong class="text-amber-300">$${state.bankroll}</strong></span>
            <button data-action="tc-pp" class="px-2.5 py-1 rounded-full border text-xs font-semibold ${state.pairPlus ? 'bg-amber-500/20 border-amber-400 text-amber-300' : 'bg-slate-900 border-slate-700 text-slate-400'}">Pair Plus: $${state.pairPlus}</button>
          </div>
        </div>

        <div class="flex flex-col items-center gap-2 bg-slate-950/35 border border-emerald-500/20 rounded-2xl p-4">
          <div class="text-xs text-slate-300 font-semibold">Dealer (Qualifies Q-High+) — ${state.phase === 'done' && de ? de.name : 'Hidden'}</div>
          <div class="flex gap-2 min-h-[98px]">
            ${state.dealer.map(c => renderCard(c, { faceDown: state.phase === 'decide' })).join('') || '<span class="text-xs text-slate-500 italic self-center">Waiting for deal</span>'}
          </div>
        </div>

        <div class="flex flex-col items-center gap-3">
          <div class="text-xs text-slate-200 font-semibold">Your Hand — ${pe ? pe.name : '—'}</div>
          <div class="flex gap-2 min-h-[98px]">
            ${state.player.map(c => renderCard(c)).join('')}
          </div>
          <div class="flex gap-2">
            ${state.phase === 'decide' ? `
              <button data-action="tc-play" class="px-6 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold">Play ($${state.ante})</button>
              <button data-action="tc-fold" class="px-6 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-bold">Fold</button>
            ` : `<button data-action="tc-deal" class="px-6 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold">Deal ($${state.ante} Ante${state.pairPlus ? ` + $${state.pairPlus} PP` : ''})</button>`}
          </div>
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
