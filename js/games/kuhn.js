import { Sound } from '../core/sound.js';
import {
  SUITS, SUIT_SYM, SUIT_ORDER, RANK_LABEL,
  makeDeck, shuffle, cardKey, cardName, isRed,
  sortHandBySuit, sortHandByRank, renderCard,
  sampleVoidConsistentHands, POKER_NAMES, evalPoker5, evalPoker3
} from '../core/cards.js';
import {
  getHintCardIdx, recordResult, pushLog, showToast,
  showHint, clearHint, renderActiveGame, setBrainMetrics
} from '../core/ui.js';

export const meta = {
      id: 'kuhn',
      name: 'Kuhn Poker',
      icon: '⚖️',
      badge: 'Exact Nash GTO',
      sub: '3-Card (J, Q, K) Solved Game • Provably Unexploitable Nash Equilibrium',
      algo: 'Analytical Nash Equilibrium (α ∈ [0, 1/3])',
      rules: `
        <p><strong>Rules:</strong> Classic 3-card imperfect-information poker (J, Q, K) solved by Harold Kuhn (1950). Both players ante $1. Player 1 acts first (Check/Bet $1), Player 2 responds (Check/Bet or Call/Fold). Higher card wins at showdown.</p>
        <p><strong>Optimal Bot:</strong> Implements the <em>exact analytical Nash Equilibrium</em> parameterized by α ∈ [0, 1/3]. Provably unexploitable: game value is -1/18 as P1 and +1/18 as P2.</p>
      `
    };

export const engine = (() => {
    const CARDS = [{ r: 11, s: 'S' }, { r: 12, s: 'H' }, { r: 13, s: 'D' }];
    const state = {
      alpha: 0.17, pBank: 100, bBank: 100, handsPlayed: 0,
      pCard: null, bCard: null, pIsFirst: true, history: '', pot: 0, phase: 'idle',
      message: 'Deal a Kuhn Poker hand. Both players ante $1.'
    };

    function nashProbs(cardRank, hist, alpha) {
      if (hist === '') {
        if (cardRank === 11) return { Bet: alpha, Check: 1 - alpha };
        if (cardRank === 12) return { Bet: 0, Check: 1 };
        return { Bet: 3 * alpha, Check: 1 - 3 * alpha };
      }
      if (hist === 'c') {
        if (cardRank === 11) return { Bet: 1/3, Check: 2/3 };
        if (cardRank === 12) return { Bet: 0, Check: 1 };
        return { Bet: 1, Check: 0 };
      }
      if (hist === 'b') {
        if (cardRank === 11) return { Call: 0, Fold: 1 };
        if (cardRank === 12) return { Call: 1/3, Fold: 2/3 };
        return { Call: 1, Fold: 0 };
      }
      if (hist === 'cb') {
        if (cardRank === 11) return { Call: 0, Fold: 1 };
        if (cardRank === 12) return { Call: alpha + 1/3, Fold: 2/3 - alpha };
        return { Call: 1, Fold: 0 };
      }
      return {};
    }

    function sampleNash(probs) {
      const entries = Object.entries(probs);
      const u = Math.random();
      let acc = 0;
      for (const [k, p] of entries) { acc += p; if (u <= acc) return k; }
      return entries[entries.length - 1][0];
    }

    function deal() {
      clearHint(); Sound.card();
      const d = shuffle(CARDS);
      state.pCard = d[0]; state.bCard = d[1];
      state.pIsFirst = state.handsPlayed % 2 === 0;
      state.handsPlayed++;
      state.pBank -= 1; state.bBank -= 1; state.pot = 2; state.history = ''; state.phase = 'playing';
      state.message = state.pIsFirst ? 'You are Player 1 (First to Act).' : 'Bot is Player 1 (Acting first)...';
      renderActiveGame();
      if (!state.pIsFirst) setTimeout(botAct, 400);
      else updateBrain();
    }

    function botAct() {
      if (state.phase !== 'playing') return;
      const probs = nashProbs(state.bCard.r, state.history, state.alpha);
      const choice = sampleNash(probs);
      const pStr = Object.entries(probs).map(([k, v]) => `${k}:${(v*100).toFixed(0)}%`).join(' / ');
      pushLog(`Kuhn Nash Bot (${state.history || 'root'}): chose ${choice} [${pStr}]`);
      applyMove('bot', choice);
    }

    function applyMove(who, move) {
      if (move === 'Bet' || move === 'Call') {
        Sound.chip();
        if (who === 'player') state.pBank -= 1; else state.bBank -= 1;
        state.pot += 1;
      } else Sound.click();
      const code = move === 'Check' ? 'c' : move === 'Bet' ? 'b' : move === 'Call' ? 'C' : 'F';
      state.history += code;

      if (code === 'F') {
        state.phase = 'done';
        if (who === 'bot') { state.pBank += state.pot; state.message = `Bot folded! You win $${state.pot}.`; recordResult('kuhn', 'win'); }
        else { state.bBank += state.pot; state.message = `You folded. Bot wins $${state.pot}.`; recordResult('kuhn', 'loss'); }
        updateBrain(); renderActiveGame(); return;
      }
      if (state.history === 'cc' || code === 'C') {
        state.phase = 'done';
        if (state.pCard.r > state.bCard.r) {
          state.pBank += state.pot;
          state.message = `Showdown! Your ${cardName(state.pCard)} beats Bot's ${cardName(state.bCard)} (+$${state.pot}).`;
          recordResult('kuhn', 'win');
        } else {
          state.bBank += state.pot;
          state.message = `Showdown! Bot's ${cardName(state.bCard)} beats your ${cardName(state.pCard)}.`;
          recordResult('kuhn', 'loss');
        }
        updateBrain(); renderActiveGame(); return;
      }

      const nextIsPlayer = (who === 'bot');
      state.message = nextIsPlayer ? `Bot chose ${move}. Your turn.` : `You chose ${move}. Bot deciding...`;
      updateBrain(); renderActiveGame();
      if (!nextIsPlayer) setTimeout(botAct, 400);
    }

    function updateBrain() {
      const a = state.alpha;
      setBrainMetrics(`
        <div class="bg-slate-950/80 border border-slate-800 rounded-lg p-2.5 space-y-2">
          <div class="flex items-center justify-between">
            <span class="text-slate-300 font-semibold">Nash Parameter α</span>
            <span class="font-mono-code text-amber-300 font-bold">${a.toFixed(2)} (max 0.33)</span>
          </div>
          <input type="range" min="0" max="0.33" step="0.01" value="${a}" data-action="kuhn-alpha" class="w-full accent-amber-400 cursor-pointer" />
          <div class="text-[10px] text-slate-400">Exact Game Value: P1 = -1/18 (-$0.056), P2 = +1/18 (+$0.056)</div>
        </div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5 space-y-1 text-[11px]">
          <div class="font-semibold text-emerald-300 uppercase mb-1">Exact Nash Equilibrium Table</div>
          <div class="flex justify-between"><span>P1 Jack (Init):</span><span class="font-mono-code">Bet ${(a*100).toFixed(0)}%</span></div>
          <div class="flex justify-between"><span>P1 King (Init):</span><span class="font-mono-code">Bet ${(3*a*100).toFixed(0)}%</span></div>
          <div class="flex justify-between"><span>P1 Queen (vs Bet):</span><span class="font-mono-code">Call ${((a+1/3)*100).toFixed(0)}%</span></div>
          <div class="flex justify-between"><span>P2 Jack (vs Check):</span><span class="font-mono-code">Bluff 33%</span></div>
          <div class="flex justify-between"><span>P2 Queen (vs Bet):</span><span class="font-mono-code">Call 33%</span></div>
        </div>
      `);
    }

    function getHint() {
      if (state.phase !== 'playing') { showHint('Click <strong>Deal Kuhn Hand</strong> to play.'); return; }
      const probs = nashProbs(state.pCard.r, state.history, state.alpha);
      const txt = Object.entries(probs).map(([k, v]) => `<strong>${k} ${(v*100).toFixed(0)}%</strong>`).join(' / ');
      showHint(`<strong>Exact Nash Mixed Strategy (${cardName(state.pCard)}):</strong> ${txt}.`);
    }

    function botPlayTurn() {
      if (state.phase !== 'playing') { deal(); return; }
      const probs = nashProbs(state.pCard.r, state.history, state.alpha);
      const choice = sampleNash(probs);
      pushLog(`Player Nash Auto-Bot: ${choice}`);
      applyMove('player', choice);
    }

    function render() {
      const facingBet = state.history === 'b' || state.history === 'cb';
      const isPlayerTurn = state.phase === 'playing' && (
        (state.pIsFirst && (state.history === '' || state.history === 'cb')) ||
        (!state.pIsFirst && (state.history === 'c' || state.history === 'b'))
      );
      let controls = '';
      if (state.phase !== 'playing') {
        controls = `<div class="flex justify-center"><button data-action="kuhn-deal" class="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm shadow-lg transition">Deal Kuhn Hand</button></div>`;
      } else if (isPlayerTurn) {
        controls = facingBet
          ? `<div class="flex justify-center gap-3">
              <button data-action="kuhn-act" data-val="Fold" class="px-5 py-2 rounded-xl bg-rose-950/80 hover:bg-rose-900 text-rose-200 border border-rose-500/40 font-bold text-sm transition">Fold</button>
              <button data-action="kuhn-act" data-val="Call" class="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition">Call $1</button>
             </div>`
          : `<div class="flex justify-center gap-3">
              <button data-action="kuhn-act" data-val="Check" class="px-5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm transition">Check</button>
              <button data-action="kuhn-act" data-val="Bet" class="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition">Bet $1</button>
             </div>`;
      } else {
        controls = `<div class="text-center text-xs text-amber-300 font-semibold">Nash Bot acting...</div>`;
      }
      return `
        <div class="flex items-center justify-between text-xs text-emerald-100 border-b border-emerald-500/20 pb-3">
          <div>Bot Bank: <span class="text-white font-bold">$${state.bBank}</span></div>
          <div class="px-3 py-1 rounded-full bg-slate-950/75 border border-amber-500/40 text-amber-300 font-extrabold">POT: $${state.pot}</div>
          <div>Your Bank: <span class="text-emerald-300 font-bold">$${state.pBank}</span></div>
        </div>
        <div class="flex flex-col items-center gap-5 my-6">
          <div class="flex flex-col items-center gap-2">
            <div class="text-[11px] uppercase tracking-wider text-emerald-200/80 font-semibold">Nash Bot ${!state.pIsFirst ? '(P1)' : '(P2)'}</div>
            ${state.bCard ? renderCard(state.bCard, { faceDown: state.phase !== 'done' }) : '<div class="text-xs text-emerald-200/40 italic py-6">Waiting...</div>'}
          </div>
          <div class="px-4 py-2 rounded-xl bg-slate-950/60 border border-emerald-500/25 text-xs sm:text-sm text-emerald-100 text-center max-w-md">${state.message}</div>
          <div class="flex flex-col items-center gap-2">
            <div class="text-[11px] uppercase tracking-wider text-emerald-200/80 font-semibold">You ${state.pIsFirst ? '(P1)' : '(P2)'}</div>
            ${state.pCard ? renderCard(state.pCard) : '<div class="text-xs text-emerald-200/40 italic py-6">Waiting...</div>'}
          </div>
        </div>
        <div class="pt-3 border-t border-emerald-500/20">${controls}</div>
      `;
    }

    function onAction(action, val) {
      if (action === 'kuhn-deal') deal();
      else if (action === 'kuhn-act') applyMove('player', val);
      else if (action === 'kuhn-alpha') { state.alpha = Number(val); updateBrain(); }
    }

    return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
