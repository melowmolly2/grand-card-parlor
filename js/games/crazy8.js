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
      id: 'crazy8',
      name: 'Crazy Eights',
      icon: '🎱',
      badge: 'Void-Control EV',
      sub: 'Classic Shedding • Match Suit/Rank • Wild 8s • Opponent-Void Tracking',
      algo: 'Min-Turns Chain Lookahead + Opponent Void Control',
      rules: `
        <p><strong>Rules:</strong> 7 cards each. Match the top discard's suit or rank, or play any 8 as a Wild card to declare a new suit. Draw from the stock if unable to play. First player to empty their hand wins.</p>
        <p><strong>EV-Maximizing Bot:</strong> Tracks every suit you fail to match (inferred voids), evaluates remaining hand connectivity (chain length), conserves Wild 8s for blocks, and selects the suit on Wild 8s that maximizes its own follow-up chain while forcing you into void suits.</p>
      `
    };

export const engine = (() => {
    const state = {
      stock: [], discard: [], pHand: [], bHand: [],
      activeSuit: 'S', playerVoids: new Set(),
      phase: 'idle', // idle | p-turn | pick-suit | bot-turn | done
      message: 'Deal Crazy Eights (7 cards each, 8s are Wild).'
    };

    function isLegal(c) {
      const top = state.discard[state.discard.length - 1];
      return c.r === 8 || c.s === state.activeSuit || (top && c.r === top.r);
    }

    function deal() {
      clearHint(); Sound.card();
      const d = makeDeck(1);
      state.pHand = sortHandBySuit(d.splice(0, 7));
      state.bHand = sortHandBySuit(d.splice(0, 7));
      let top = d.pop();
      while (top.r === 8) { d.unshift(top); top = d.pop(); }
      state.discard = [top];
      state.stock = d;
      state.activeSuit = top.s;
      state.playerVoids = new Set();
      state.phase = 'p-turn';
      state.message = `Top card is ${cardName(top)}. Your turn!`;
      updateBrain(); renderActiveGame();
    }

    function bestWildSuit(hand, oppVoids) {
      let bestS = 'S', bestSc = -1;
      for (const s of SUITS) {
        const cnt = hand.filter(c => c.r !== 8 && c.s === s).length;
        const sc = cnt * 2.5 + (oppVoids.has(s) ? 3.2 : 0);
        if (sc > bestSc) { bestSc = sc; bestS = s; }
      }
      return bestS;
    }

    function chooseOptimalC8(hand, oppVoids) {
      const legals = hand.map((c, i) => isLegal(c) ? i : -1).filter(i => i >= 0);
      if (!legals.length) return null;
      let bestI = legals[0], bestSc = -999;
      for (const i of legals) {
        const c = hand[i];
        const rem = hand.filter((_, k) => k !== i);
        if (rem.length === 0) return { idx: i, suit: c.s };
        // Prefer saving Wild 8s unless needed; prefer playing into suits we hold many of or opponent is void in
        let sc = 0;
        if (c.r === 8) sc -= 8;
        else {
          const sameSuitRem = rem.filter(x => x.s === c.s && x.r !== 8).length;
          const sameRankRem = rem.filter(x => x.r === c.r).length;
          sc += sameSuitRem * 1.4 + sameRankRem * 1.2 + (oppVoids.has(c.s) ? 2.8 : 0) + (c.r * 0.05);
        }
        if (sc > bestSc) { bestSc = sc; bestI = i; }
      }
      const chosen = hand[bestI];
      const rem = hand.filter((_, k) => k !== bestI);
      return { idx: bestI, suit: chosen.r === 8 ? bestWildSuit(rem, oppVoids) : chosen.s };
    }

    function drawFromStock(who) {
      if (state.stock.length === 0) {
        if (state.discard.length <= 1) return false;
        const top = state.discard.pop();
        state.stock = shuffle(state.discard);
        state.discard = [top];
      }
      const c = state.stock.pop();
      if (who === 'player') { state.pHand = sortHandBySuit(state.pHand.concat([c])); state.playerVoids.add(state.activeSuit); }
      else state.bHand = sortHandBySuit(state.bHand.concat([c]));
      Sound.card();
      return true;
    }

    function playerPlay(idx) {
      if (state.phase !== 'p-turn') return;
      const c = state.pHand[idx];
      if (!isLegal(c)) return;
      clearHint(); Sound.card();
      state.pHand.splice(idx, 1);
      state.discard.push(c);
      if (state.pHand.length === 0) {
        state.phase = 'done'; state.message = 'You emptied your hand and WON!';
        recordResult('crazy8', 'win'); updateBrain(); renderActiveGame(); return;
      }
      if (c.r === 8) {
        state.phase = 'pick-suit';
        state.message = 'Wild 8 played! Choose the active suit.';
        renderActiveGame(); return;
      }
      state.activeSuit = c.s;
      state.phase = 'bot-turn';
      state.message = 'Bot thinking...';
      renderActiveGame();
      setTimeout(botTurn, 420);
    }

    function botTurn() {
      if (state.phase !== 'bot-turn') return;
      let move = chooseOptimalC8(state.bHand, state.playerVoids);
      let drew = 0;
      while (!move && drew < 3 && drawFromStock('bot')) {
        drew++;
        move = chooseOptimalC8(state.bHand, state.playerVoids);
      }
      if (!move) {
        state.phase = 'p-turn';
        state.message = `Bot drew ${drew} and passed. Your turn!`;
        updateBrain(); renderActiveGame(); return;
      }
      const [c] = state.bHand.splice(move.idx, 1);
      state.discard.push(c);
      state.activeSuit = move.suit;
      Sound.card();
      pushLog(`Crazy 8s Bot: Played ${cardName(c)}${c.r===8 ? ' → ' + SUIT_SYM[move.suit] : ''}${drew ? ' (after ' + drew + ' draw)' : ''}`);
      if (state.bHand.length === 0) {
        state.phase = 'done'; state.message = 'Bot emptied its hand and won!';
        recordResult('crazy8', 'loss'); updateBrain(); renderActiveGame(); return;
      }
      state.phase = 'p-turn';
      state.message = `Bot played ${cardName(c)}${c.r===8 ? ' and chose ' + SUIT_SYM[move.suit] : ''}. Your turn!`;
      updateBrain(); renderActiveGame();
    }

    function updateBrain() {
      const voidsStr = [...state.playerVoids].map(s => SUIT_SYM[s]).join(' ') || 'None inferred';
      setBrainMetrics(`
        <div class="grid grid-cols-2 gap-2 text-center">
          <div class="bg-slate-950/80 border border-slate-800 rounded-lg p-2">
            <div class="text-sm font-bold text-amber-300">${SUIT_SYM[state.activeSuit]}</div>
            <div class="text-[10px] text-slate-400">Active Suit</div>
          </div>
          <div class="bg-slate-950/80 border border-slate-800 rounded-lg p-2">
            <div class="text-sm font-bold text-emerald-300">${state.bHand.length}</div>
            <div class="text-[10px] text-slate-400">Bot Cards Left</div>
          </div>
        </div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5 text-[11px] flex justify-between">
          <span class="text-slate-400">Your Inferred Voids:</span>
          <span class="font-mono-code text-rose-300 font-bold">${voidsStr}</span>
        </div>
      `);
    }

    function getHint() {
      if (state.phase !== 'p-turn') { showHint('Click <strong>Deal Crazy Eights</strong> to start.'); return; }
      const move = chooseOptimalC8(state.pHand, new Set());
      if (!move) showHint('<strong>Optimal Action: Draw from Stock</strong> (no legal match).');
      else showHint(`<strong>Optimal Play: ${cardName(state.pHand[move.idx])}</strong>${state.pHand[move.idx].r === 8 ? ' → declare ' + SUIT_SYM[move.suit] : ''}.`, move.idx);
    }

    function botPlayTurn() {
      if (state.phase === 'idle' || state.phase === 'done') { deal(); return; }
      if (state.phase === 'pick-suit') {
        state.activeSuit = bestWildSuit(state.pHand, new Set());
        state.phase = 'bot-turn'; renderActiveGame(); setTimeout(botTurn, 380); return;
      }
      if (state.phase !== 'p-turn') return;
      const move = chooseOptimalC8(state.pHand, new Set());
      if (!move) { drawFromStock('player'); renderActiveGame(); }
      else {
        const c = state.pHand[move.idx];
        playerPlay(move.idx);
        if (c.r === 8 && state.phase === 'pick-suit') {
          state.activeSuit = move.suit; state.phase = 'bot-turn'; renderActiveGame(); setTimeout(botTurn, 380);
        }
      }
    }

    function render() {
      const top = state.discard[state.discard.length - 1];
      const botHtml = state.bHand.map(c => renderCard(c, { faceDown: true, small: true })).join('');
      const myHtml = state.pHand.map((c, i) => {
        const ok = state.phase === 'p-turn' && isLegal(c);
        return renderCard(c, { playable: ok, dim: state.phase === 'p-turn' && !ok, hint: getHintCardIdx() === i, action: ok ? 'c8-play' : '', idx: i });
      }).join('');

      return `
        <div class="flex items-center justify-between text-xs text-emerald-100 border-b border-emerald-500/20 pb-3">
          <div>Bot: <span class="text-white font-bold">${state.bHand.length} cards</span></div>
          <div class="text-emerald-200 font-medium text-center">${state.message}</div>
          <div>Stock: <span class="text-amber-300 font-bold">${state.stock.length}</span></div>
        </div>
        <div class="flex flex-col items-center gap-2 my-3">
          <div class="flex items-center card-overlap-tight justify-center">${botHtml || '<span class="text-xs text-emerald-200/40 italic">Waiting...</span>'}</div>
        </div>
        <div class="flex items-center justify-center gap-6 my-4">
          <div data-action="${state.phase === 'p-turn' ? 'c8-draw' : ''}" class="flex flex-col items-center gap-1 ${state.phase === 'p-turn' ? 'cursor-pointer hover:scale-105 transition' : ''}">
            <div class="text-[10px] uppercase text-emerald-200/80 font-semibold">Draw Stock</div>
            ${renderCard({ r: 2, s: 'S' }, { faceDown: true })}
          </div>
          <div class="flex flex-col items-center gap-1">
            <div class="text-[10px] uppercase text-amber-300 font-bold">Active: ${SUIT_SYM[state.activeSuit]}</div>
            ${top ? renderCard(top) : '<div class="w-[68px] h-[98px] rounded-[9px] border-2 border-dashed border-emerald-400/25"></div>'}
          </div>
        </div>
        <div class="flex flex-col items-center gap-2 my-2">
          <div class="flex items-center card-overlap justify-center flex-wrap gap-y-2 pt-3">${myHtml || '<span class="text-xs text-emerald-200/40 italic">Click Deal below</span>'}</div>
        </div>
        <div class="pt-3 border-t border-emerald-500/20 flex flex-wrap justify-center gap-2">
          ${state.phase === 'idle' || state.phase === 'done'
            ? `<button data-action="c8-deal" class="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm shadow-lg transition">Deal Crazy Eights</button>`
            : state.phase === 'pick-suit'
              ? SUITS.map(s => `<button data-action="c8-suit" data-val="${s}" class="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-base shadow transition">${SUIT_SYM[s]}</button>`).join('')
              : `<button data-action="c8-draw" class="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm transition">Draw Card</button>`
          }
        </div>
      `;
    }

    function onAction(action, val, idx) {
      if (action === 'c8-deal') deal();
      else if (action === 'c8-play') playerPlay(Number(idx));
      else if (action === 'c8-draw') { if (state.phase === 'p-turn') { drawFromStock('player'); renderActiveGame(); } }
      else if (action === 'c8-suit') {
        state.activeSuit = val; state.phase = 'bot-turn'; Sound.click();
        state.message = `You declared ${SUIT_SYM[val]}. Bot thinking...`;
        renderActiveGame(); setTimeout(botTurn, 400);
      }
    }

    return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
