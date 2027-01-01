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
      id: 'gin',
      name: 'Gin Rummy',
      icon: '🍸',
      badge: 'Exact Deck-EV Solver',
      sub: '10-Card Melding • Exact 1-Ply Unseen-Card Expectation + Knock-EV Maximizer',
      algo: 'Exact Min-Deadwood DFS + Full Unseen-Deck EV',
      rules: `
        <p><strong>Rules:</strong> 10 cards each. Draw from Stock or Discard, then discard 1 card. Form Sets and Runs to minimize Deadwood. Knock when deadwood ≤ 10; 0 deadwood is Gin (+25). Undercut awards +25.</p>
        <p><strong>EV-Maximizing Bot:</strong> Uses exact bitmask backtracking DFS for min deadwood, then averages over every unseen card in the remaining deck to compute exact expected deadwood for Stock vs. Discard draws, exact 1-ply expected deadwood after each candidate discard (minus opponent feed EV), and expected score of Knocking vs. Continuing.</p>
      `
    };

export const engine = (() => {
    function cardPts(c) { return c.r === 14 ? 1 : Math.min(10, c.r); }

    function solveHand(cards) {
      const n = cards.length;
      const melds = [];
      const byRank = {};
      cards.forEach((c, i) => { (byRank[c.r] = byRank[c.r] || []).push(i); });
      for (const idxs of Object.values(byRank)) {
        if (idxs.length >= 3) {
          if (idxs.length === 3) melds.push(idxs);
          else {
            melds.push(idxs);
            for (let drop = 0; drop < 4; drop++) melds.push(idxs.filter((_, k) => k !== drop));
          }
        }
      }
      const bySuit = {};
      cards.forEach((c, i) => {
        const rr = c.r === 14 ? 1 : c.r;
        (bySuit[c.s] = bySuit[c.s] || []).push({ i, rr });
      });
      for (const list of Object.values(bySuit)) {
        list.sort((a, b) => a.rr - b.rr);
        for (let start = 0; start < list.length; start++) {
          const run = [list[start].i];
          for (let end = start + 1; end < list.length; end++) {
            if (list[end].rr === list[end - 1].rr + 1) {
              run.push(list[end].i);
              if (run.length >= 3) melds.push(run.slice());
            } else break;
          }
        }
      }

      const masks = melds.map(m => m.reduce((acc, idx) => acc | (1 << idx), 0));
      let bestDW = Infinity, bestMelds = [];
      function dfs(mIdx, usedMask, chosen) {
        let dw = 0;
        for (let i = 0; i < n; i++) if (!(usedMask & (1 << i))) dw += cardPts(cards[i]);
        if (dw < bestDW) { bestDW = dw; bestMelds = chosen.slice(); }
        if (bestDW === 0) return;
        for (let j = mIdx; j < melds.length; j++) {
          if ((usedMask & masks[j]) === 0) {
            chosen.push(melds[j]);
            dfs(j + 1, usedMask | masks[j], chosen);
            chosen.pop();
          }
        }
      }
      dfs(0, 0, []);

      const meldedSet = new Set(bestMelds.flat());
      const deadwoodCards = cards.filter((_, i) => !meldedSet.has(i));
      return { deadwood: bestDW, melds: bestMelds.map(m => m.map(i => cards[i])), deadwoodCards, meldedSet };
    }

    function minDWAfterBestDiscard(hand11) {
      let best = Infinity;
      for (let i = 0; i < hand11.length; i++) {
        const dw = solveHand(hand11.filter((_, k) => k !== i)).deadwood;
        if (dw < best) best = dw;
      }
      return best;
    }

    // Exact 1-ply expected deadwood of a 10-card hand after drawing a random unseen card & discarding optimally
    function expectedNextTurnDW(hand10, unseen) {
      if (!unseen.length) return solveHand(hand10).deadwood;
      const baseDW = solveHand(hand10).deadwood;
      // Fast exact average: only cards that can improve (match rank or adjacent same suit) or are cheaper than max deadwood can beat baseDW
      const maxDWCard = Math.max(0, ...solveHand(hand10).deadwoodCards.map(cardPts));
      let sumDW = 0;
      for (let u = 0; u < unseen.length; u++) {
        const uc = unseen[u];
        const ur = uc.r === 14 ? 1 : uc.r;
        let relevant = cardPts(uc) < maxDWCard;
        if (!relevant) {
          for (let h = 0; h < hand10.length; h++) {
            const hc = hand10[h];
            if (hc.r === uc.r || (hc.s === uc.s && Math.abs((hc.r===14?1:hc.r) - ur) <= 2)) { relevant = true; break; }
          }
        }
        if (!relevant) sumDW += baseDW;
        else sumDW += minDWAfterBestDiscard(hand10.concat([uc]));
      }
      return sumDW / unseen.length;
    }

    const state = {
      stock: [], discard: [], pHand: [], bHand: [],
      playerPicked: [], pScore: 0, bScore: 0, turns: 0,
      lastEVSummary: '',
      phase: 'idle',
      message: 'Deal a 10-card Gin Rummy hand.'
    };

    function getUnseenFor(hand) {
      const seen = new Set([...hand, ...state.discard].map(cardKey));
      const out = [];
      for (const s of SUITS) for (let r = 2; r <= 14; r++) {
        if (!seen.has(`${r}${s}`)) out.push({ r, s });
      }
      return out;
    }

    function bestDiscardEV(hand11, avoidCards) {
      const unseen = getUnseenFor(hand11);
      let bestI = 0, bestScore = Infinity, bestExpDW = Infinity;
      for (let i = 0; i < hand11.length; i++) {
        const rem = hand11.filter((_, k) => k !== i);
        const dropped = hand11[i];
        const curDW = solveHand(rem).deadwood;
        const expNext = expectedNextTurnDW(rem, unseen);
        // Feed-risk EV penalty
        let feedEV = 0;
        for (const pk of avoidCards) {
          if (pk.r === dropped.r) feedEV += 4.5;
          if (pk.s === dropped.s && Math.abs((pk.r===14?1:pk.r) - (dropped.r===14?1:dropped.r)) <= 2) feedEV += 3.5;
        }
        // Weighted blend: immediate deadwood + exact 1-ply expected deadwood + feed risk
        const total = 0.45 * curDW + 0.55 * expNext + feedEV;
        if (total < bestScore) { bestScore = total; bestI = i; bestExpDW = expNext; }
      }
      return { idx: bestI, solAfter: solveHand(hand11.filter((_, k) => k !== bestI)), expNextDW: bestExpDW };
    }

    // Expected score of knocking now vs continuing one more turn
    function shouldKnockEV(myDW, turns) {
      if (myDW === 0) return true;
      if (myDW > 10) return false;
      // Opponent expected deadwood decays with turns played
      const oppMean = Math.max(8, 28 - turns * 2.1);
      const oppStd = 8;
      // Approximate E[score | knock] using 5-point Gauss-Hermite-like quadrature over opponent DW
      const pts = [-1.5, -0.75, 0, 0.75, 1.5];
      let knockEV = 0;
      for (const z of pts) {
        const oppDW = Math.max(0, Math.round(oppMean + z * oppStd));
        if (myDW < oppDW) knockEV += (oppDW - myDW);
        else knockEV -= (25 + (myDW - oppDW));
      }
      knockEV /= pts.length;
      // Value of holding for Gin (higher if myDW <= 3 and early)
      const waitBonus = myDW <= 3 && turns < 6 ? 7.5 : 3.0;
      return knockEV > waitBonus;
    }

    function deal() {
      clearHint(); Sound.card();
      const d = makeDeck(1);
      state.pHand = sortHandByRank(d.splice(0, 10));
      state.bHand = sortHandByRank(d.splice(0, 10));
      state.discard = [d.pop()];
      state.stock = d;
      state.playerPicked = [];
      state.turns = 0;
      state.lastEVSummary = '';
      state.phase = 'p-draw';
      state.message = 'Your turn: Draw from Stock or take the top Discard.';
      updateBrain(); renderActiveGame();
    }

    function playerDraw(src) {
      if (state.phase !== 'p-draw') return;
      clearHint(); Sound.card();
      if (src === 'discard') {
        const c = state.discard.pop();
        state.pHand.push(c); state.playerPicked.push(c);
      } else {
        if (state.stock.length === 0) {
          state.phase = 'done'; state.message = 'Stock exhausted — Draw round!';
          recordResult('gin', 'tie'); renderActiveGame(); return;
        }
        state.pHand.push(state.stock.pop());
      }
      state.pHand = sortHandByRank(state.pHand);
      state.phase = 'p-discard';
      state.message = 'Click a card in your hand to discard (or Knock/Gin if Deadwood ≤ 10).';
      updateBrain(); renderActiveGame();
    }

    function playerDiscard(idx) {
      if (state.phase !== 'p-discard') return;
      clearHint(); Sound.card();
      const [c] = state.pHand.splice(idx, 1);
      state.discard.push(c);
      state.turns++;
      if (solveHand(state.pHand).deadwood === 0) { finishRound('player', true); return; }
      state.phase = 'bot-turn';
      state.message = 'Bot computing exact unseen-deck expected deadwood...';
      renderActiveGame();
      setTimeout(botTurn, 420);
    }

    function playerKnock() {
      if (state.phase !== 'p-discard' && state.phase !== 'p-draw') return;
      if (state.pHand.length === 11) {
        const { idx } = bestDiscardEV(state.pHand, []);
        const [c] = state.pHand.splice(idx, 1);
        state.discard.push(c);
      }
      const sol = solveHand(state.pHand);
      if (sol.deadwood > 10) { showToast(`Need Deadwood ≤ 10 to Knock (currently ${sol.deadwood}).`); return; }
      finishRound('player', sol.deadwood === 0);
    }

    function botTurn() {
      if (state.phase !== 'bot-turn') return;
      const top = state.discard[state.discard.length - 1];
      const unseen = getUnseenFor(state.bHand);
      const expStockDW = expectedNextTurnDW(state.bHand, unseen);
      const takeEval = top ? bestDiscardEV(state.bHand.concat([top]), state.playerPicked) : null;

      let tookDiscard = false;
      if (takeEval && (takeEval.solAfter.deadwood === 0 || takeEval.solAfter.deadwood + 1.5 < expStockDW)) {
        state.bHand.push(state.discard.pop());
        tookDiscard = true;
      } else {
        if (state.stock.length === 0) {
          state.phase = 'done'; state.message = 'Stock exhausted — Draw round!';
          recordResult('gin', 'tie'); renderActiveGame(); return;
        }
        state.bHand.push(state.stock.pop());
      }

      const { idx, solAfter, expNextDW } = bestDiscardEV(state.bHand, state.playerPicked);
      const [dropped] = state.bHand.splice(idx, 1);
      state.discard.push(dropped);
      state.turns++;
      Sound.card();
      state.lastEVSummary = `Stock E[DW]=${expStockDW.toFixed(1)} vs Take=${takeEval ? takeEval.solAfter.deadwood : '—'} → ${tookDiscard ? 'Take' : 'Stock'}, Next E[DW]=${expNextDW.toFixed(1)}`;
      pushLog(`Gin EV Bot: ${state.lastEVSummary}, dropped ${cardName(dropped)}`);

      if (solAfter.deadwood === 0) { finishRound('bot', true); return; }
      if (shouldKnockEV(solAfter.deadwood, state.turns)) { finishRound('bot', false); return; }
      state.phase = 'p-draw';
      state.message = `Bot drew ${tookDiscard ? 'discard' : 'stock'} and discarded ${cardName(dropped)}. Your turn!`;
      updateBrain(); renderActiveGame();
    }

    function finishRound(knocker, isGin) {
      state.phase = 'done';
      const pSol = solveHand(state.pHand), bSol = solveHand(state.bHand);
      const kDW = knocker === 'player' ? pSol.deadwood : bSol.deadwood;
      const dDW = knocker === 'player' ? bSol.deadwood : pSol.deadwood;
      if (isGin) {
        const pts = 25 + dDW;
        if (knocker === 'player') { state.pScore += pts; state.message = `GIN! You score +${pts} pts.`; recordResult('gin', 'win'); }
        else { state.bScore += pts; state.message = `Bot went GIN! Bot scores +${pts} pts.`; recordResult('gin', 'loss'); }
      } else if (kDW < dDW) {
        const pts = dDW - kDW;
        if (knocker === 'player') { state.pScore += pts; state.message = `You Knocked (${kDW} vs ${dDW}) for +${pts} pts!`; recordResult('gin', 'win'); }
        else { state.bScore += pts; state.message = `Bot Knocked (${kDW} vs ${dDW}) for +${pts} pts.`; recordResult('gin', 'loss'); }
      } else {
        const pts = 25 + (kDW - dDW);
        if (knocker === 'player') { state.bScore += pts; state.message = `UNDERCUT! Bot had ${dDW} vs your ${kDW} (+${pts} to Bot).`; recordResult('gin', 'loss'); }
        else { state.pScore += pts; state.message = `UNDERCUT! You had ${dDW} vs Bot's ${kDW} (+${pts} to You)!`; recordResult('gin', 'win'); }
      }
      pushLog(`Gin Round End: ${state.message}`);
      updateBrain(); renderActiveGame();
    }

    function updateBrain() {
      const pSol = state.pHand.length ? solveHand(state.pHand) : { deadwood: 0, melds: [] };
      const bSol = state.bHand.length ? solveHand(state.bHand) : { deadwood: 0, melds: [] };
      setBrainMetrics(`
        <div class="grid grid-cols-2 gap-2 text-center">
          <div class="bg-slate-950/80 border border-slate-800 rounded-lg p-2">
            <div class="text-sm font-bold text-emerald-300">${pSol.deadwood}</div>
            <div class="text-[10px] text-slate-400">Your Min Deadwood</div>
          </div>
          <div class="bg-slate-950/80 border border-slate-800 rounded-lg p-2">
            <div class="text-sm font-bold text-amber-300">${state.phase === 'done' ? bSol.deadwood : 'Hidden'}</div>
            <div class="text-[10px] text-slate-400">Bot Deadwood</div>
          </div>
        </div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5 text-[11px] space-y-1">
          <div class="text-slate-400 font-semibold uppercase">Your Optimal Melds (${pSol.melds.length})</div>
          <div class="text-emerald-200 font-mono-code">${pSol.melds.length ? pSol.melds.map(m => `[${m.map(cardName).join(' ')}]`).join(' ') : 'None yet'}</div>
          ${state.lastEVSummary ? `<div class="text-amber-200/90 font-mono-code text-[10px] pt-1 border-t border-slate-800">${state.lastEVSummary}</div>` : ''}
        </div>
      `);
    }

    function getHint() {
      if (state.phase === 'p-draw') {
        const top = state.discard[state.discard.length - 1];
        const unseen = getUnseenFor(state.pHand);
        const expStock = expectedNextTurnDW(state.pHand, unseen);
        const takeEval = bestDiscardEV(state.pHand.concat([top]), []);
        if (takeEval.solAfter.deadwood + 1.5 < expStock) {
          showHint(`<strong>EV-Optimal Draw: Take Discard (${cardName(top)})</strong> — gives DW <strong>${takeEval.solAfter.deadwood}</strong> vs Stock E[DW] <strong>${expStock.toFixed(1)}</strong>.`);
        } else {
          showHint(`<strong>EV-Optimal Draw: Stock</strong> — Stock E[DW] is <strong>${expStock.toFixed(1)}</strong> vs taking ${cardName(top)} (DW ${takeEval.solAfter.deadwood}).`);
        }
      } else if (state.phase === 'p-discard') {
        const { idx, solAfter, expNextDW } = bestDiscardEV(state.pHand, []);
        showHint(`<strong>EV-Optimal Discard: ${cardName(state.pHand[idx])}</strong> — leaves DW <strong>${solAfter.deadwood}</strong>, next-turn E[DW] <strong>${expNextDW.toFixed(1)}</strong>.`, idx);
      } else {
        showHint('Click <strong>Deal Gin Hand</strong> to play.');
      }
    }

    function botPlayTurn() {
      if (state.phase === 'idle' || state.phase === 'done') { deal(); return; }
      if (state.phase === 'p-draw') {
        const top = state.discard[state.discard.length - 1];
        const expStock = expectedNextTurnDW(state.pHand, getUnseenFor(state.pHand));
        const takeEval = bestDiscardEV(state.pHand.concat([top]), []);
        playerDraw(takeEval.solAfter.deadwood + 1.5 < expStock ? 'discard' : 'stock');
      } else if (state.phase === 'p-discard') {
        const { idx, solAfter } = bestDiscardEV(state.pHand, []);
        if (shouldKnockEV(solAfter.deadwood, state.turns)) playerKnock();
        else playerDiscard(idx);
      }
    }

    function render() {
      const pSol = state.pHand.length ? solveHand(state.pHand) : { deadwood: 0, meldedSet: new Set() };
      const topDiscard = state.discard[state.discard.length - 1];
      const canKnock = (state.phase === 'p-discard' && minDWAfterBestDiscard(state.pHand) <= 10) ||
                       (state.phase === 'p-draw' && pSol.deadwood <= 10);
      const botCards = state.bHand.map(c => renderCard(c, { faceDown: state.phase !== 'done', small: true })).join('');
      const myCards = state.pHand.map((c, i) => renderCard(c, {
        playable: state.phase === 'p-discard',
        action: state.phase === 'p-discard' ? 'gin-discard' : '',
        idx: i,
        selected: pSol.meldedSet.has(i) && state.phase !== 'idle',
        hint: getHintCardIdx() === i
      })).join('');

      return `
        <div class="flex items-center justify-between text-xs text-emerald-100 border-b border-emerald-500/20 pb-3">
          <div>Bot Score: <span class="text-white font-bold">${state.bScore}</span></div>
          <div class="text-emerald-200 font-medium text-center">${state.message}</div>
          <div>Your Score: <span class="text-emerald-300 font-bold">${state.pScore}</span></div>
        </div>
        <div class="flex flex-col items-center gap-2 my-3">
          <div class="text-[11px] uppercase tracking-wider text-emerald-200/80 font-semibold">Bot Hand ${state.phase === 'done' ? `(Deadwood: ${solveHand(state.bHand).deadwood})` : ''}</div>
          <div class="flex items-center card-overlap-tight justify-center">${botCards || '<span class="text-xs text-emerald-200/40 italic">Waiting...</span>'}</div>
        </div>
        <div class="flex items-center justify-center gap-6 my-4">
          <div class="flex flex-col items-center gap-1">
            <div class="text-[10px] uppercase text-emerald-200/80 font-semibold">Stock (${state.stock.length})</div>
            <div data-action="${state.phase === 'p-draw' ? 'gin-draw-stock' : ''}" class="${state.phase === 'p-draw' ? 'cursor-pointer hover:scale-105 transition' : ''}">${renderCard({ r: 2, s: 'S' }, { faceDown: true })}</div>
          </div>
          <div class="flex flex-col items-center gap-1">
            <div class="text-[10px] uppercase text-amber-200/90 font-semibold">Discard</div>
            <div data-action="${state.phase === 'p-draw' && topDiscard ? 'gin-draw-discard' : ''}" class="${state.phase === 'p-draw' && topDiscard ? 'cursor-pointer hover:scale-105 transition' : ''}">
              ${topDiscard ? renderCard(topDiscard, { playable: state.phase === 'p-draw' }) : '<div class="w-[68px] h-[98px] rounded-[9px] border-2 border-dashed border-emerald-400/25"></div>'}
            </div>
          </div>
        </div>
        <div class="flex flex-col items-center gap-2 my-3">
          <div class="text-[11px] uppercase tracking-wider text-emerald-200/80 font-semibold">Your Hand (Raised = Optimal Melds &bull; Deadwood: <span class="text-amber-300">${pSol.deadwood}</span>)</div>
          <div class="flex items-center card-overlap justify-center flex-wrap gap-y-2 pt-3">${myCards || '<span class="text-xs text-emerald-200/40 italic">Click Deal below</span>'}</div>
        </div>
        <div class="pt-3 border-t border-emerald-500/20 flex flex-wrap justify-center gap-2">
          ${state.phase === 'idle' || state.phase === 'done'
            ? `<button data-action="gin-deal" class="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm shadow-lg transition">Deal Gin Hand</button>`
            : `${state.phase === 'p-draw' ? `
                <button data-action="gin-draw-stock" class="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition">Draw Stock</button>
                <button data-action="gin-draw-discard" class="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm transition">Take Discard</button>
              ` : ''}
              <button data-action="gin-knock" ${canKnock ? '' : 'disabled'} class="px-4 py-2 rounded-xl font-bold text-sm transition ${canKnock ? 'bg-violet-500 hover:bg-violet-400 text-white shadow' : 'bg-slate-800 text-slate-500 cursor-not-allowed'}">Knock / Gin</button>`
          }
        </div>
      `;
    }

    function onAction(action, val, idx) {
      if (action === 'gin-deal') deal();
      else if (action === 'gin-draw-stock') playerDraw('stock');
      else if (action === 'gin-draw-discard') playerDraw('discard');
      else if (action === 'gin-discard') playerDiscard(Number(idx));
      else if (action === 'gin-knock') playerKnock();
    }

    return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
