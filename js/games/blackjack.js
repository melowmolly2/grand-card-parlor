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
      id: 'blackjack',
      name: 'Blackjack',
      icon: '🃏',
      badge: 'Finite-Shoe EV DP',
      sub: '6-Deck Shoe • Stand on all 17s • 3:2 Blackjack • Finite-Card-Removal Exact EV',
      algo: 'Finite-Shoe Removal DP + Hi-Lo True Count',
      rules: `
        <p><strong>Rules:</strong> 6-deck shoe, dealer stands on all 17s, Blackjack pays 3:2. You may Hit, Stand, Double Down on any 2-card hand, Split pairs (with Double After Split), or Surrender on your initial 2 cards.</p>
        <p><strong>EV-Maximizing Bot:</strong> Removes drawn cards from the live shoe count vector during the draw tree (finite-shoe exact removal) and computes exact Expected Value for Stand, Hit, Double, Split (including DAS), and Surrender.</p>
      `
    };

export const engine = (() => {
    const state = {
      shoe: makeDeck(6),
      runningCount: 0,
      bankroll: 1000,
      bet: 25,
      hands: [],
      activeIdx: 0,
      dealer: [],
      phase: 'betting',
      message: 'Place your bet and deal a hand.'
    };

    function drawCard() {
      if (state.shoe.length < 52) {
        state.shoe = makeDeck(6);
        state.runningCount = 0;
        pushLog('BJ: Reshuffled fresh 6-deck shoe (RC reset to 0).');
      }
      const c = state.shoe.pop();
      if (c.r >= 2 && c.r <= 6) state.runningCount++;
      else if (c.r >= 10) state.runningCount--;
      return c;
    }

    function bjVal(r) {
      if (r === 14) return 11;
      return Math.min(r, 10);
    }

    function handEval(cards) {
      let total = 0, aces = 0;
      for (const c of cards) {
        if (c.r === 14) { total += 11; aces++; }
        else total += Math.min(c.r, 10);
      }
      while (total > 21 && aces > 0) { total -= 10; aces--; }
      const soft = aces > 0 && total <= 21;
      const isBJ = cards.length === 2 && total === 21;
      return { total, soft, isBJ, bust: total > 21 };
    }

    // Live integer count vector [0, 0, c2, c3, ..., c10, c11] + total
    function getShoeCounts() {
      const counts = new Int16Array(12);
      // Include dealer's hidden hole card in unseen shoe counts!
      for (const c of state.shoe) counts[bjVal(c.r)]++;
      if (state.phase === 'playing' && state.dealer.length >= 2) {
        counts[bjVal(state.dealer[1].r)]++;
      }
      let total = 0;
      for (let v = 2; v <= 11; v++) total += counts[v];
      return { counts, total };
    }

    function countsToProbs(counts, total) {
      const probs = new Float64Array(12);
      if (total <= 0) {
        for (let v = 2; v <= 9; v++) probs[v] = 1/13;
        probs[10] = 4/13; probs[11] = 1/13;
        return probs;
      }
      for (let v = 2; v <= 11; v++) probs[v] = counts[v] / total;
      return probs;
    }

    function dealerDist(upVal, counts, total) {
      const probs = countsToProbs(counts, total);
      const memo = new Map();
      function solve(tot, soft) {
        if (tot > 21) return { bust: 1, 17:0, 18:0, 19:0, 20:0, 21:0 };
        if (tot >= 17) {
          const d = { bust: 0, 17:0, 18:0, 19:0, 20:0, 21:0 };
          d[tot] = 1;
          return d;
        }
        const key = (tot << 1) | (soft ? 1 : 0);
        if (memo.has(key)) return memo.get(key);
        const res = { bust: 0, 17:0, 18:0, 19:0, 20:0, 21:0 };
        for (let v = 2; v <= 11; v++) {
          const p = probs[v];
          if (p <= 0) continue;
          let nt = tot + v;
          let ns = soft || v === 11;
          if (nt > 21 && ns) { nt -= 10; ns = false; }
          const sub = solve(nt, ns);
          res.bust += p * sub.bust;
          res[17] += p * sub[17];
          res[18] += p * sub[18];
          res[19] += p * sub[19];
          res[20] += p * sub[20];
          res[21] += p * sub[21];
        }
        memo.set(key, res);
        return res;
      }
      return solve(upVal, upVal === 11);
    }

    // Finite-shoe card-removal EV solver (exact removal on draw 1 + conditioned dealer dist)
    function computeExactEVs(cards, dealerUp) {
      const { counts, total } = getShoeCounts();
      const upVal = bjVal(dealerUp.r);

      function standEVWithCounts(tot, cVec, cTot) {
        if (tot > 21) return -1;
        const dDist = dealerDist(upVal, cVec, cTot);
        let ev = dDist.bust;
        for (let d = 17; d <= 21; d++) {
          if (tot > d) ev += dDist[d];
          else if (tot < d) ev -= dDist[d];
        }
        return ev;
      }

      function continuationBestEV(startTot, startSoft, cVec, cTot) {
        const probs = countsToProbs(cVec, cTot);
        const dDist = dealerDist(upVal, cVec, cTot);
        const standTable = new Float64Array(22);
        for (let t = 4; t <= 21; t++) {
          let ev = dDist.bust;
          for (let d = 17; d <= 21; d++) {
            if (t > d) ev += dDist[d];
            else if (t < d) ev -= dDist[d];
          }
          standTable[t] = ev;
        }
        const memo = new Map();
        function best(tot, soft) {
          if (tot > 21) return -1;
          const key = (tot << 1) | (soft ? 1 : 0);
          if (memo.has(key)) return memo.get(key);
          const sEV = standTable[tot];
          let hEV = 0;
          for (let v = 2; v <= 11; v++) {
            const p = probs[v];
            if (p <= 0) continue;
            let nt = tot + v;
            let ns = soft || v === 11;
            if (nt > 21 && ns) { nt -= 10; ns = false; }
            hEV += p * best(nt, ns);
          }
          const ans = sEV > hEV ? sEV : hEV;
          memo.set(key, ans);
          return ans;
        }
        return best(startTot, startSoft);
      }

      const evInfo = handEval(cards);
      const evStand = standEVWithCounts(evInfo.total, counts, total);

      // Exact finite-shoe removal on the drawn card for Hit & Double!
      let evHit = 0;
      let evDouble = 0;
      for (let v = 2; v <= 11; v++) {
        if (counts[v] <= 0) continue;
        const p = counts[v] / total;
        counts[v]--;
        let nt = evInfo.total + v;
        let ns = evInfo.soft || v === 11;
        if (nt > 21 && ns) { nt -= 10; ns = false; }
        evHit += p * continuationBestEV(nt, ns, counts, total - 1);
        evDouble += p * 2 * standEVWithCounts(nt, counts, total - 1);
        counts[v]++;
      }

      const res = { Stand: evStand, Hit: evHit };
      const hand = state.hands[state.activeIdx];
      if (cards.length === 2 && state.bankroll >= hand.bet) {
        res.Double = evDouble;
      }
      if (cards.length === 2 && state.hands.length === 1) {
        res.Surrender = -0.5;
      }
      if (cards.length === 2 && bjVal(cards[0].r) === bjVal(cards[1].r) && state.hands.length < 3 && state.bankroll >= hand.bet) {
        // Finite-shoe Split EV including Double-After-Split (DAS)
        const singleV = bjVal(cards[0].r);
        let spEV = 0;
        for (let v = 2; v <= 11; v++) {
          if (counts[v] <= 0) continue;
          const p = counts[v] / total;
          counts[v]--;
          let nt = singleV + v;
          let ns = (singleV === 11) || (v === 11);
          if (nt > 21 && ns) { nt -= 10; ns = false; }
          const cont = continuationBestEV(nt, ns, counts, total - 1);
          // Check DAS EV on this post-split 2-card hand
          let dasEV = -99;
          if (singleV !== 11 && state.bankroll >= hand.bet * 2) {
            dasEV = 0;
            for (let v2 = 2; v2 <= 11; v2++) {
              if (counts[v2] <= 0) continue;
              const p2 = counts[v2] / (total - 1);
              let nt2 = nt + v2;
              let ns2 = ns || v2 === 11;
              if (nt2 > 21 && ns2) { nt2 -= 10; ns2 = false; }
              dasEV += p2 * 2 * standEVWithCounts(nt2, counts, total - 1);
            }
          }
          spEV += p * (singleV === 11 ? standEVWithCounts(nt, counts, total - 1) : Math.max(cont, dasEV));
          counts[v]++;
        }
        res.Split = 2 * spEV;
      }

      let bestAct = 'Stand', bestVal = -99;
      for (const [k, v] of Object.entries(res)) {
        if (v > bestVal) { bestVal = v; bestAct = k; }
      }
      return { evs: res, bestAct, bestVal };
    }

    function deal() {
      clearHint();
      if (state.bankroll < state.bet) {
        state.bet = Math.max(10, Math.min(state.bankroll, 25));
        if (state.bankroll < 10) {
          state.bankroll = 1000;
          showToast('Bankroll refilled to $1,000!');
        }
      }
      Sound.card();
      state.bankroll -= state.bet;
      const p1 = drawCard(), d1 = drawCard(), p2 = drawCard(), d2 = drawCard();
      state.hands = [{ cards: [p1, p2], bet: state.bet, done: false, doubled: false, surrendered: false, result: '' }];
      state.activeIdx = 0;
      state.dealer = [d1, d2];
      state.phase = 'playing';
      state.message = 'Your turn. Choose an action or consult the EV Solver.';

      const pe = handEval(state.hands[0].cards);
      const de = handEval(state.dealer);
      if (pe.isBJ || de.isBJ) finishRound();
      else updateBrain();
      renderActiveGame();
    }

    function advanceHand() {
      state.activeIdx++;
      if (state.activeIdx >= state.hands.length) finishRound();
      else { updateBrain(); renderActiveGame(); }
    }

    function act(type) {
      if (state.phase !== 'playing') return;
      clearHint();
      const hand = state.hands[state.activeIdx];
      if (type === 'Hit') {
        Sound.card();
        hand.cards.push(drawCard());
        const e = handEval(hand.cards);
        if (e.bust || e.total === 21) { hand.done = true; advanceHand(); return; }
      } else if (type === 'Stand') {
        Sound.click();
        hand.done = true;
        advanceHand();
        return;
      } else if (type === 'Double') {
        if (hand.cards.length !== 2 || state.bankroll < hand.bet) return;
        Sound.chip();
        state.bankroll -= hand.bet;
        hand.bet *= 2;
        hand.doubled = true;
        hand.cards.push(drawCard());
        hand.done = true;
        advanceHand();
        return;
      } else if (type === 'Surrender') {
        if (hand.cards.length !== 2 || state.hands.length > 1) return;
        Sound.click();
        hand.surrendered = true;
        hand.done = true;
        state.bankroll += Math.floor(hand.bet / 2);
        advanceHand();
        return;
      } else if (type === 'Split') {
        if (hand.cards.length !== 2 || bjVal(hand.cards[0].r) !== bjVal(hand.cards[1].r) || state.bankroll < hand.bet) return;
        Sound.card();
        state.bankroll -= hand.bet;
        const c2 = hand.cards.pop();
        hand.cards.push(drawCard());
        const newHand = { cards: [c2, drawCard()], bet: hand.bet, done: false, doubled: false, surrendered: false, result: '' };
        state.hands.splice(state.activeIdx + 1, 0, newHand);
      }
      updateBrain();
      renderActiveGame();
    }

    function finishRound() {
      state.phase = 'done';
      const anyLive = state.hands.some(h => !h.surrendered && !handEval(h.cards).bust && !(h.cards.length === 2 && handEval(h.cards).isBJ && state.hands.length === 1));
      if (anyLive) {
        while (handEval(state.dealer).total < 17) state.dealer.push(drawCard());
      }
      const de = handEval(state.dealer);
      let net = 0;
      for (const h of state.hands) {
        const pe = handEval(h.cards);
        const naturalBJ = pe.isBJ && state.hands.length === 1;
        if (h.surrendered) { h.result = 'Surrendered (-50%)'; net -= Math.ceil(h.bet / 2); }
        else if (pe.bust) { h.result = `Bust (${pe.total})`; net -= h.bet; }
        else if (naturalBJ && !de.isBJ) { state.bankroll += Math.floor(h.bet * 2.5); h.result = `Blackjack! (+$${Math.floor(h.bet * 1.5)})`; net += Math.floor(h.bet * 1.5); }
        else if (de.isBJ && !naturalBJ) { h.result = 'Dealer Blackjack'; net -= h.bet; }
        else if (de.bust || pe.total > de.total) { state.bankroll += h.bet * 2; h.result = `Win (+$${h.bet})`; net += h.bet; }
        else if (pe.total < de.total) { h.result = `Lose (-$${h.bet})`; net -= h.bet; }
        else { state.bankroll += h.bet; h.result = 'Push ($0)'; }
      }
      if (net > 0) { state.message = `Round won! Net +$${net}.`; recordResult('blackjack', 'win'); }
      else if (net < 0) { state.message = `Dealer wins. Net -$${Math.abs(net)}.`; recordResult('blackjack', 'loss'); }
      else { state.message = 'Push — bet returned.'; recordResult('blackjack', 'tie'); }
      pushLog(`BJ Result: ${state.message} (Dealer ${de.total})`);
      updateBrain();
      renderActiveGame();
    }

    function updateBrain() {
      const decksLeft = Math.max(0.5, state.shoe.length / 52);
      const tc = (state.runningCount / decksLeft).toFixed(1);
      const betAdvice = tc >= 2 ? 'Increase bet (Player Edge +)' : tc <= -1 ? 'Min bet (House Edge)' : 'Standard base bet';
      let evHtml = `<div class="text-slate-400">Deal a hand to run finite-shoe EV DP.</div>`;
      if (state.phase === 'playing') {
        const hand = state.hands[state.activeIdx];
        const { evs, bestAct } = computeExactEVs(hand.cards, state.dealer[0]);
        evHtml = Object.entries(evs).sort((a, b) => b[1] - a[1]).map(([k, v]) => {
          const isBest = k === bestAct;
          const pct = (v * 100).toFixed(2);
          return `
            <div class="flex items-center justify-between px-2.5 py-1.5 rounded-lg ${isBest ? 'bg-emerald-500/20 border border-emerald-500/50 text-emerald-200 font-semibold' : 'bg-slate-950/60 border border-slate-800 text-slate-300'}">
              <span>${isBest ? '★ ' : ''}${k}</span>
              <span class="font-mono-code ${v >= 0 ? 'text-emerald-300' : 'text-rose-300'}">${v >= 0 ? '+' : ''}${pct}% EV</span>
            </div>
          `;
        }).join('');
      }
      setBrainMetrics(`
        <div class="grid grid-cols-3 gap-2 text-center">
          <div class="bg-slate-950/80 border border-slate-800 rounded-lg p-2">
            <div class="text-sm font-bold text-white">${state.runningCount > 0 ? '+' : ''}${state.runningCount}</div>
            <div class="text-[10px] text-slate-400">Running Ct</div>
          </div>
          <div class="bg-slate-950/80 border border-slate-800 rounded-lg p-2">
            <div class="text-sm font-bold text-amber-300">${tc > 0 ? '+' : ''}${tc}</div>
            <div class="text-[10px] text-slate-400">True Count</div>
          </div>
          <div class="bg-slate-950/80 border border-slate-800 rounded-lg p-2">
            <div class="text-sm font-bold text-slate-200">${state.shoe.length}</div>
            <div class="text-[10px] text-slate-400">Cards Left</div>
          </div>
        </div>
        <div class="text-[11px] text-slate-400 bg-slate-950/60 rounded-lg px-2.5 py-1.5 border border-slate-800">
          Hi-Lo Sizing: <span class="text-slate-200 font-medium">${betAdvice}</span>
        </div>
        <div class="space-y-1.5">
          <div class="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Finite-Shoe Exact EVs</div>
          ${evHtml}
        </div>
      `);
    }

    function getHint() {
      if (state.phase !== 'playing') {
        const tc = state.runningCount / Math.max(0.5, state.shoe.length / 52);
        const recBet = tc >= 3 ? 100 : tc >= 1.5 ? 50 : 25;
        showHint(`<strong>Optimal Bet Sizing (Hi-Lo):</strong> True Count is <strong>${tc.toFixed(1)}</strong>. Recommended bet is <strong>$${recBet}</strong>.`);
        return;
      }
      const hand = state.hands[state.activeIdx];
      const { bestAct, bestVal } = computeExactEVs(hand.cards, state.dealer[0]);
      showHint(`<strong>EV-Optimal Play: ${bestAct}</strong> (Exact Finite-Shoe EV: <strong>${bestVal >= 0 ? '+' : ''}${(bestVal * 100).toFixed(2)}%</strong> vs Dealer ${cardName(state.dealer[0])}).`);
    }

    function botPlayTurn() {
      if (state.phase !== 'playing') { deal(); return; }
      const hand = state.hands[state.activeIdx];
      const { bestAct, bestVal } = computeExactEVs(hand.cards, state.dealer[0]);
      pushLog(`BJ Auto-Bot chose ${bestAct} (EV ${(bestVal * 100).toFixed(2)}%)`);
      act(bestAct);
    }

    function render() {
      const de = handEval(state.dealer);
      const showDealerAll = state.phase === 'done';
      const dealerScore = state.dealer.length ? (showDealerAll ? `${de.total}${de.bust ? ' (Bust)' : ''}` : `${bjVal(state.dealer[0].r)} + ?`) : '—';
      const dealerHtml = state.dealer.length
        ? state.dealer.map((c, i) => renderCard(c, { faceDown: !showDealerAll && i === 1 })).join('')
        : `<div class="text-emerald-200/50 text-xs italic py-8">Dealer awaiting deal...</div>`;

      const handsHtml = state.hands.length
        ? state.hands.map((h, idx) => {
            const pe = handEval(h.cards);
            const active = state.phase === 'playing' && idx === state.activeIdx;
            return `
              <div class="flex flex-col items-center gap-2 px-3 py-2 rounded-xl ${active ? 'bg-amber-500/10 ring-1 ring-amber-400/50' : ''}">
                <div class="flex items-center card-overlap">${h.cards.map(c => renderCard(c)).join('')}</div>
                <div class="flex items-center gap-2 text-xs">
                  <span class="px-2 py-0.5 rounded-full bg-slate-950/80 text-white font-bold">${pe.soft ? 'Soft ' : ''}${pe.total}</span>
                  <span class="text-amber-300 font-semibold">$${h.bet}</span>
                  ${h.result ? `<span class="text-emerald-200 font-semibold">${h.result}</span>` : ''}
                </div>
              </div>
            `;
          }).join('')
        : `<div class="text-emerald-200/50 text-xs italic py-8">Select a wager below and click Deal</div>`;

      let controlsHtml = '';
      if (state.phase === 'betting' || state.phase === 'done') {
        const chips = [10, 25, 50, 100, 250];
        controlsHtml = `
          <div class="flex flex-wrap items-center justify-center gap-2">
            ${chips.map(v => `<button data-action="bj-bet" data-val="${v}" class="px-3 py-1.5 rounded-full text-xs font-bold border transition ${state.bet === v ? 'bg-amber-400 text-slate-950 border-amber-300 shadow' : 'bg-slate-900/80 text-amber-200 border-amber-500/40 hover:bg-slate-800'}">$${v}</button>`).join('')}
            <button data-action="bj-deal" class="ml-2 px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm shadow-lg transition">Deal Hand</button>
          </div>
        `;
      } else {
        const h = state.hands[state.activeIdx];
        const canDouble = h.cards.length === 2 && state.bankroll >= h.bet;
        const canSplit = h.cards.length === 2 && bjVal(h.cards[0].r) === bjVal(h.cards[1].r) && state.hands.length < 3 && state.bankroll >= h.bet;
        const canSurrender = h.cards.length === 2 && state.hands.length === 1;
        controlsHtml = `
          <div class="flex flex-wrap items-center justify-center gap-2">
            <button data-action="bj-act" data-val="Hit" class="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm shadow transition">Hit</button>
            <button data-action="bj-act" data-val="Stand" class="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm shadow transition">Stand</button>
            <button data-action="bj-act" data-val="Double" ${canDouble ? '' : 'disabled'} class="px-4 py-2 rounded-xl font-bold text-sm shadow transition ${canDouble ? 'bg-sky-500 hover:bg-sky-400 text-slate-950' : 'bg-slate-800 text-slate-500 cursor-not-allowed'}">Double</button>
            <button data-action="bj-act" data-val="Split" ${canSplit ? '' : 'disabled'} class="px-4 py-2 rounded-xl font-bold text-sm shadow transition ${canSplit ? 'bg-violet-500 hover:bg-violet-400 text-white' : 'bg-slate-800 text-slate-500 cursor-not-allowed'}">Split</button>
            <button data-action="bj-act" data-val="Surrender" ${canSurrender ? '' : 'disabled'} class="px-3.5 py-2 rounded-xl font-semibold text-xs border transition ${canSurrender ? 'bg-rose-950/70 hover:bg-rose-900 text-rose-200 border-rose-500/40' : 'bg-slate-900 text-slate-600 border-slate-800 cursor-not-allowed'}">Surrender</button>
          </div>
        `;
      }

      return `
        <div class="flex items-center justify-between text-xs text-emerald-100/90 border-b border-emerald-500/20 pb-3">
          <div>Bankroll: <span class="text-amber-300 font-extrabold text-sm">$${state.bankroll}</span></div>
          <div class="font-medium text-emerald-200">${state.message}</div>
          <div>Bet: <span class="text-white font-bold">$${state.bet}</span></div>
        </div>
        <div class="flex flex-col items-center gap-2 my-4">
          <div class="text-[11px] uppercase tracking-wider text-emerald-200/80 font-semibold">Dealer &bull; ${dealerScore}</div>
          <div class="flex items-center card-overlap">${dealerHtml}</div>
        </div>
        <div class="flex flex-col items-center gap-2 my-4">
          <div class="text-[11px] uppercase tracking-wider text-emerald-200/80 font-semibold">Your Hand</div>
          <div class="flex flex-wrap items-center justify-center gap-4">${handsHtml}</div>
        </div>
        <div class="pt-3 border-t border-emerald-500/20">${controlsHtml}</div>
      `;
    }

    function onAction(action, val) {
      if (action === 'bj-bet') { state.bet = Number(val); Sound.chip(); renderActiveGame(); }
      else if (action === 'bj-deal') deal();
      else if (action === 'bj-act') act(val);
    }

    return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
