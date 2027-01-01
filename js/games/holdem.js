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
      id: 'holdem',
      name: 'Texas Hold’em',
      icon: '🤠',
      badge: 'Bayesian Range EV',
      sub: 'Heads-Up No-Limit • Action-Conditioned Opponent Range • Direct $EV Maximization',
      algo: 'Bayesian Range-Weighted MC + Direct $EV Maximizer',
      rules: `
        <p><strong>Rules:</strong> Heads-Up No-Limit Texas Hold'em ($10/$20 blinds, $1,000 stacks). Button alternates each hand. Best 5-card hand from 2 hole cards + 5 community cards wins the pot.</p>
        <p><strong>EV-Maximizing Bot:</strong> Maintains a Bayesian opponent hand-strength range updated by your bets/raises/checks, runs 500 range-weighted Monte Carlo rollouts, and directly computes &amp; maximizes dollar EV across Fold, Check/Call, 1/2-Pot Bet, Pot Bet, and All-In (incorporating fold equity).</p>
      `
    };

export const engine = (() => {
    const HAND_NAMES = ['High Card','One Pair','Two Pair','Three of a Kind','Straight','Flush','Full House','Four of a Kind','Straight Flush'];

    function eval5(cards) {
      const ranks = cards.map(c => c.r).sort((a, b) => b - a);
      const flush = cards.every(c => c.s === cards[0].s);
      let straight = false, straightHigh = ranks[0];
      const uniq = [...new Set(ranks)];
      if (uniq.length === 5) {
        if (ranks[0] - ranks[4] === 4) { straight = true; straightHigh = ranks[0]; }
        else if (ranks[0] === 14 && ranks[1] === 5 && ranks[4] === 2) { straight = true; straightHigh = 5; }
      }
      const freq = {};
      for (const r of ranks) freq[r] = (freq[r] || 0) + 1;
      const groups = Object.entries(freq).map(([r, cnt]) => ({ r: Number(r), cnt })).sort((a, b) => b.cnt - a.cnt || b.r - a.r);

      let cat = 0, tie = ranks;
      if (straight && flush) { cat = 8; tie = [straightHigh]; }
      else if (groups[0].cnt === 4) { cat = 7; tie = [groups[0].r, groups[1].r]; }
      else if (groups[0].cnt === 3 && groups[1].cnt === 2) { cat = 6; tie = [groups[0].r, groups[1].r]; }
      else if (flush) { cat = 5; tie = ranks; }
      else if (straight) { cat = 4; tie = [straightHigh]; }
      else if (groups[0].cnt === 3) { cat = 3; tie = [groups[0].r, groups[1].r, groups[2].r]; }
      else if (groups[0].cnt === 2 && groups[1].cnt === 2) { cat = 2; tie = [groups[0].r, groups[1].r, groups[2].r]; }
      else if (groups[0].cnt === 2) { cat = 1; tie = [groups[0].r, groups[1].r, groups[2].r, groups[3].r]; }

      let score = cat * Math.pow(15, 5);
      for (let i = 0; i < tie.length; i++) score += tie[i] * Math.pow(15, 4 - i);
      return { score, cat, name: HAND_NAMES[cat] };
    }

    function eval7(cards) {
      if (cards.length < 5) return { score: 0, cat: 0, name: 'High Card' };
      let best = { score: -1, cat: 0, name: '' };
      const n = cards.length;
      for (let a = 0; a < n - 4; a++)
        for (let b = a + 1; b < n - 3; b++)
          for (let c = b + 1; c < n - 2; c++)
            for (let d = c + 1; d < n - 1; d++)
              for (let e = d + 1; e < n; e++) {
                const res = eval5([cards[a], cards[b], cards[c], cards[d], cards[e]]);
                if (res.score > best.score) best = res;
              }
      return best;
    }

    // Chen-style preflop strength score normalized to [0, 1] for Bayesian range weighting
    function preflopStrength(c1, c2) {
      const hi = Math.max(c1.r, c2.r), lo = Math.min(c1.r, c2.r);
      const pair = hi === lo;
      const suited = c1.s === c2.s;
      const gap = hi - lo;
      let sc = (hi / 14) * 0.55 + (lo / 14) * 0.25;
      if (pair) sc += 0.30 + (hi / 14) * 0.15;
      if (suited) sc += 0.08;
      if (!pair && gap <= 2) sc += 0.05;
      return Math.min(1, sc);
    }

    // Bayesian range-weighted Monte Carlo equity (bias > 0 = opponent showed aggression/strength)
    function mcEquityRange(hole, board, rangeBias = 0, trials = 500) {
      const used = new Set([...hole, ...board].map(cardKey));
      const avail = [];
      for (const s of SUITS) for (let r = 2; r <= 14; r++) {
        if (!used.has(`${r}${s}`)) avail.push({ r, s });
      }
      const needBoard = 5 - board.length;
      let wins = 0, ties = 0, wSum = 0;
      for (let t = 0; t < trials; t++) {
        const k = 2 + needBoard;
        for (let i = 0; i < k; i++) {
          const j = i + Math.floor(Math.random() * (avail.length - i));
          [avail[i], avail[j]] = [avail[j], avail[i]];
        }
        const oppHole = [avail[0], avail[1]];
        const fullBoard = board.concat(avail.slice(2, k));
        const myS = eval7(hole.concat(fullBoard)).score;
        const opS = eval7(oppHole.concat(fullBoard)).score;

        // Bayesian importance weight for opponent's hand given observed aggression
        let w = 1.0;
        if (rangeBias > 0) {
          const pf = preflopStrength(oppHole[0], oppHole[1]);
          const postCat = board.length >= 3 ? eval7(oppHole.concat(board)).cat : 0;
          const handStr = board.length >= 3 ? Math.min(1, 0.35 * pf + 0.22 * postCat) : pf;
          // Aggressive range: polarized (strong hands + small bluff tail)
          w = Math.exp(rangeBias * (handStr - 0.5)) + 0.12;
        } else if (rangeBias < 0) {
          // Capped/passive range: slightly downweight monsters
          const postCat = board.length >= 3 ? eval7(oppHole.concat(board)).cat : 0;
          w = Math.exp(rangeBias * Math.max(0, postCat - 1) * 0.45);
        }

        wSum += w;
        if (myS > opS) wins += w;
        else if (myS === opS) ties += w;
      }
      return wSum > 0 ? (wins + 0.5 * ties) / wSum : 0.5;
    }

    const state = {
      deck: [],
      pStack: 1000,
      bStack: 1000,
      pot: 0,
      pHand: [],
      bHand: [],
      board: [],
      pBet: 0,
      bBet: 0,
      pRangeBias: 0, // Bayesian posterior shift on player's range
      bRangeBias: 0,
      street: 'idle',
      button: 'player',
      turn: 'player',
      actedThisStreet: 0,
      lastBotAnalysis: null,
      message: 'Click Deal Hand to start Heads-Up No-Limit Hold’em.'
    };

    function dealHand() {
      clearHint();
      if (state.pStack < 20) state.pStack = 1000;
      if (state.bStack < 20) state.bStack = 1000;
      Sound.card();
      state.deck = makeDeck(1);
      state.pHand = [state.deck.pop(), state.deck.pop()];
      state.bHand = [state.deck.pop(), state.deck.pop()];
      state.board = [];
      state.pot = 0;
      state.pBet = 0;
      state.bBet = 0;
      state.pRangeBias = 0;
      state.bRangeBias = 0;
      state.street = 'preflop';
      state.actedThisStreet = 0;
      state.button = state.button === 'player' ? 'bot' : 'player';

      const sb = 10, bb = 20;
      if (state.button === 'player') {
        postBet('player', sb); postBet('bot', bb);
        state.turn = 'player';
        state.message = 'You are Button (SB $10). Bot posted BB $20.';
      } else {
        postBet('bot', sb); postBet('player', bb);
        state.turn = 'bot';
        state.message = 'Bot is Button (SB $10). You posted BB $20.';
      }
      renderActiveGame();
      if (state.turn === 'bot') setTimeout(botAct, 420);
      else updateBrain();
    }

    function postBet(who, amt) {
      if (who === 'player') {
        const a = Math.min(amt, state.pStack);
        state.pStack -= a; state.pBet += a; state.pot += a;
      } else {
        const a = Math.min(amt, state.bStack);
        state.bStack -= a; state.bBet += a; state.pot += a;
      }
    }

    function refundUncalledExcess() {
      if (state.pBet > state.bBet && state.bStack === 0) {
        const excess = state.pBet - state.bBet;
        state.pStack += excess;
        state.pot -= excess;
        state.pBet = state.bBet;
      } else if (state.bBet > state.pBet && state.pStack === 0) {
        const excess = state.bBet - state.pBet;
        state.bStack += excess;
        state.pot -= excess;
        state.bBet = state.pBet;
      }
    }

    function streetClosed() {
      if (state.actedThisStreet < 2) return false;
      if (state.pBet === state.bBet) return true;
      if (state.pStack === 0 && state.bBet >= state.pBet) return true;
      if (state.bStack === 0 && state.pBet >= state.bBet) return true;
      return false;
    }

    function nextStreet() {
      state.pBet = 0; state.bBet = 0; state.actedThisStreet = 0;
      if (state.street === 'preflop') { state.street = 'flop'; state.board.push(state.deck.pop(), state.deck.pop(), state.deck.pop()); }
      else if (state.street === 'flop') { state.street = 'turn'; state.board.push(state.deck.pop()); }
      else if (state.street === 'turn') { state.street = 'river'; state.board.push(state.deck.pop()); }
      else { doShowdown(); return; }
      Sound.card();
      if (state.pStack === 0 || state.bStack === 0) {
        while (state.board.length < 5) state.board.push(state.deck.pop());
        doShowdown();
        return;
      }
      state.turn = state.button === 'player' ? 'bot' : 'player';
      state.message = `${state.street.toUpperCase()} dealt. ${state.turn === 'player' ? 'Your turn.' : 'Bot maximizing $EV...'}`;
      renderActiveGame();
      if (state.turn === 'bot') setTimeout(botAct, 460);
      else updateBrain();
    }

    function doShowdown() {
      state.street = 'showdown';
      const pe = eval7(state.pHand.concat(state.board));
      const be = eval7(state.bHand.concat(state.board));
      if (pe.score > be.score) {
        state.pStack += state.pot;
        state.message = `You win $${state.pot} with ${pe.name} vs Bot's ${be.name}!`;
        recordResult('holdem', 'win');
      } else if (be.score > pe.score) {
        state.bStack += state.pot;
        state.message = `Bot wins $${state.pot} with ${be.name} vs your ${pe.name}.`;
        recordResult('holdem', 'loss');
      } else {
        state.pStack += Math.floor(state.pot / 2);
        state.bStack += Math.ceil(state.pot / 2);
        state.message = `Split pot ($${state.pot}) — both hold ${pe.name}.`;
        recordResult('holdem', 'tie');
      }
      pushLog(`Hold'em Showdown: ${state.message}`);
      updateBrain();
      renderActiveGame();
    }

    // Direct $EV Maximization over candidate actions (Fold, Check/Call, 1/2 Pot, Pot, All-In)
    function computeEVOptimalAction(hole, toCall, myStack, oppRangeBias) {
      const eq = mcEquityRange(hole, state.board, oppRangeBias, 480);
      // Equity vs opponent's tighter calling range if we bet/raise
      const eqVsCall = mcEquityRange(hole, state.board, oppRangeBias + 1.8, 280);
      const pot = state.pot;
      const potOdds = toCall > 0 ? toCall / (pot + toCall) : 0;

      const options = [];
      if (toCall === 0) {
        options.push({ action: 'check', raiseAmt: 0, label: 'Check', ev: eq * pot });
      } else {
        options.push({ action: 'fold', raiseAmt: 0, label: 'Fold', ev: 0 });
        const callAmt = Math.min(toCall, myStack);
        options.push({ action: 'call', raiseAmt: callAmt, label: `Call $${callAmt}`, ev: eq * (pot + callAmt) - callAmt });
      }

      const sizes = [
        { name: 'Half-Pot', amt: Math.max(20, Math.round((pot * 0.55) / 10) * 10) },
        { name: 'Pot', amt: Math.max(20, Math.round(pot / 10) * 10) }
      ];
      if (myStack <= pot * 1.8 && myStack > toCall + 20) {
        sizes.push({ name: 'All-In', amt: myStack - toCall });
      }

      for (const sz of sizes) {
        const totalPutIn = Math.min(myStack, toCall + sz.amt);
        if (totalPutIn <= toCall + 10) continue;
        const extraRaise = totalPutIn - toCall;
        // Opponent fold equity estimated from MDF (1 - pot/(pot+bet)) adjusted by their prior range strength
        const baseFoldEq = extraRaise / (pot + toCall + extraRaise);
        const foldEq = Math.max(0.05, Math.min(0.68, baseFoldEq * Math.exp(-0.22 * Math.max(0, oppRangeBias))));
        const evBet = foldEq * pot + (1 - foldEq) * (eqVsCall * (pot + 2 * totalPutIn - toCall) - totalPutIn);
        options.push({
          action: toCall > 0 ? 'raise' : 'bet',
          raiseAmt: totalPutIn,
          label: `${toCall > 0 ? 'Raise' : 'Bet'} $${totalPutIn} (${sz.name})`,
          ev: evBet
        });
      }

      options.sort((a, b) => b.ev - a.ev);
      const best = options[0];
      const reason = `${best.label} maximizes EV ($${best.ev >= 0 ? '+' : ''}${best.ev.toFixed(1)}, Range Eq ${(eq*100).toFixed(1)}%)`;
      return { action: best.action, raiseAmt: best.raiseAmt, eq, eqVsCall, potOdds, options, reason };
    }

    function botAct() {
      if (state.street === 'idle' || state.street === 'showdown' || state.turn !== 'bot') return;
      const toCall = Math.max(0, state.pBet - state.bBet);
      const dec = computeEVOptimalAction(state.bHand, toCall, state.bStack, state.pRangeBias);
      state.lastBotAnalysis = dec;
      pushLog(`Hold'em EV Bot: ${dec.reason}`);

      if (dec.action === 'fold') {
        state.pStack += state.pot;
        state.street = 'showdown';
        state.message = `Bot folded! You win $${state.pot}.`;
        recordResult('holdem', 'win');
        updateBrain();
        renderActiveGame();
        return;
      }
      if (dec.action === 'check') {
        Sound.click(); state.bRangeBias -= 0.4; state.actedThisStreet++; state.message = 'Bot checks.';
      } else if (dec.action === 'call' || state.pStack === 0) {
        Sound.chip(); state.bRangeBias += 0.3; const paid = Math.min(toCall, state.bStack); postBet('bot', paid); state.actedThisStreet++; state.message = `Bot calls $${paid}.`;
      } else {
        Sound.chip();
        const maxEffective = toCall + state.pStack;
        const actualAmt = Math.min(dec.raiseAmt, maxEffective);
        const isRaise = actualAmt > toCall;
        state.bRangeBias += 1.1; postBet('bot', actualAmt);
        state.actedThisStreet = isRaise ? 1 : state.actedThisStreet + 1;
        state.message = isRaise ? `Bot ${toCall > 0 ? 'raises' : 'bets'} $${actualAmt}.` : `Bot calls $${actualAmt}.`;
      }

      if (streetClosed()) { refundUncalledExcess(); nextStreet(); }
      else { state.turn = 'player'; updateBrain(); renderActiveGame(); }
    }

    function playerAct(type, extraAmt = 0) {
      if (state.street === 'idle' || state.street === 'showdown' || state.turn !== 'player') return;
      clearHint();
      const toCall = Math.max(0, state.bBet - state.pBet);
      if (type === 'fold') {
        state.bStack += state.pot; state.street = 'showdown'; state.message = `You folded. Bot wins $${state.pot}.`;
        recordResult('holdem', 'loss'); renderActiveGame(); return;
      }
      if (type === 'check' && toCall === 0) {
        Sound.click(); state.pRangeBias -= 0.4; state.actedThisStreet++;
      } else if (type === 'call') {
        Sound.chip(); state.pRangeBias += 0.35; postBet('player', toCall); state.actedThisStreet++;
      } else if (type === 'bet') {
        Sound.chip();
        const maxEffective = toCall + state.bStack;
        const total = Math.min(state.pStack, toCall + extraAmt, maxEffective);
        const isRaise = total > toCall;
        state.pRangeBias += (extraAmt >= state.pot * 0.8 ? 1.4 : 0.9);
        postBet('player', total);
        state.actedThisStreet = isRaise ? 1 : state.actedThisStreet + 1;
      }

      if (streetClosed()) { refundUncalledExcess(); nextStreet(); }
      else {
        state.turn = 'bot';
        state.message = 'Bot computing Bayesian range-weighted $EV...';
        renderActiveGame();
        setTimeout(botAct, 450);
      }
    }

    function updateBrain() {
      const toCall = Math.max(0, state.bBet - state.pBet);
      const potOdds = toCall > 0 ? ((toCall / (state.pot + toCall)) * 100).toFixed(1) : '0.0';
      const pEq = state.pHand.length ? (mcEquityRange(state.pHand, state.board, state.bRangeBias, 300) * 100).toFixed(1) : '—';
      const bInfo = state.lastBotAnalysis;
      const evRows = bInfo ? bInfo.options.slice(0, 4).map((o, idx) => `
        <div class="flex justify-between px-2 py-1 rounded ${idx === 0 ? 'bg-emerald-500/20 text-emerald-200 font-semibold' : 'bg-slate-950/60 text-slate-300'}">
          <span>${idx === 0 ? '★ ' : ''}${o.label}</span>
          <span class="font-mono-code">$${o.ev >= 0 ? '+' : ''}${o.ev.toFixed(1)}</span>
        </div>
      `).join('') : '<div class="text-slate-400">Deal a hand to view action $EVs.</div>';

      setBrainMetrics(`
        <div class="grid grid-cols-2 gap-2 text-center">
          <div class="bg-slate-950/80 border border-slate-800 rounded-lg p-2">
            <div class="text-sm font-bold text-emerald-300">${pEq}%</div>
            <div class="text-[10px] text-slate-400">Your Range Eq</div>
          </div>
          <div class="bg-slate-950/80 border border-slate-800 rounded-lg p-2">
            <div class="text-sm font-bold text-amber-300">${potOdds}%</div>
            <div class="text-[10px] text-slate-400">Pot Odds</div>
          </div>
        </div>
        <div class="space-y-1">
          <div class="text-[11px] font-semibold text-slate-400 uppercase">Last Bot Action $EVs (Bias ${state.pRangeBias.toFixed(1)})</div>
          ${evRows}
        </div>
      `);
    }

    function getHint() {
      if (state.street === 'idle' || state.street === 'showdown') { showHint('Click <strong>Deal Hand</strong> to start.'); return; }
      const toCall = Math.max(0, state.bBet - state.pBet);
      const dec = computeEVOptimalAction(state.pHand, toCall, state.pStack, state.bRangeBias);
      showHint(`<strong>Max-EV Move: ${dec.options[0].label}</strong> (EV <strong>$${dec.options[0].ev >= 0 ? '+' : ''}${dec.options[0].ev.toFixed(1)}</strong>, Range Equity ${(dec.eq*100).toFixed(1)}%).`);
    }

    function botPlayTurn() {
      if (state.street === 'idle' || state.street === 'showdown') { dealHand(); return; }
      if (state.turn !== 'player') return;
      const toCall = Math.max(0, state.bBet - state.pBet);
      const dec = computeEVOptimalAction(state.pHand, toCall, state.pStack, state.bRangeBias);
      pushLog(`Player EV Auto-Bot: ${dec.options[0].label}`);
      if (dec.action === 'bet' || dec.action === 'raise') playerAct('bet', Math.max(20, dec.raiseAmt - toCall));
      else playerAct(dec.action);
    }

    function render() {
      const showBot = state.street === 'showdown';
      const toCall = Math.max(0, state.bBet - state.pBet);
      const halfPot = Math.max(20, Math.round((state.pot * 0.5) / 10) * 10);
      const fullPot = Math.max(20, Math.round(state.pot / 10) * 10);
      const boardSlots = [0,1,2,3,4].map(i =>
        state.board[i] ? renderCard(state.board[i]) : `<div class="w-[56px] sm:w-[68px] h-[82px] sm:h-[98px] rounded-[9px] border-2 border-dashed border-emerald-400/25 bg-emerald-950/30"></div>`
      ).join('');

      let controls = '';
      if (state.street === 'idle' || state.street === 'showdown') {
        controls = `<div class="flex justify-center"><button data-action="he-deal" class="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm shadow-lg transition">Deal Next Hand</button></div>`;
      } else if (state.turn === 'player') {
        controls = `
          <div class="flex flex-wrap items-center justify-center gap-2">
            <button data-action="he-act" data-val="fold" class="px-3.5 py-2 rounded-xl bg-rose-950/80 hover:bg-rose-900 text-rose-200 border border-rose-500/40 font-bold text-xs sm:text-sm transition">Fold</button>
            ${toCall === 0
              ? `<button data-action="he-act" data-val="check" class="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs sm:text-sm transition">Check</button>`
              : `<button data-action="he-act" data-val="call" class="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs sm:text-sm transition">Call $${Math.min(toCall, state.pStack)}</button>`
            }
            ${state.pStack > toCall ? `
              <button data-action="he-bet" data-val="${halfPot}" class="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs sm:text-sm transition">${toCall > 0 ? 'Raise' : 'Bet'} $${halfPot}</button>
              <button data-action="he-bet" data-val="${fullPot}" class="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs sm:text-sm transition">Pot ($${fullPot})</button>
              <button data-action="he-bet" data-val="${state.pStack}" class="px-3.5 py-2 rounded-xl bg-violet-500 hover:bg-violet-400 text-white font-bold text-xs sm:text-sm transition">All-In ($${state.pStack})</button>
            ` : ''}
          </div>
        `;
      } else {
        controls = `<div class="text-center text-xs text-amber-300 font-semibold animate-pulse">Bot computing Bayesian range-weighted $EV...</div>`;
      }

      const myRank = state.pHand.length && state.board.length >= 3 ? ` &bull; ${eval7(state.pHand.concat(state.board)).name}` : '';
      return `
        <div class="flex items-center justify-between text-xs text-emerald-100 border-b border-emerald-500/20 pb-3">
          <div>Bot Stack: <span class="text-white font-bold">$${state.bStack}</span> ${state.button === 'bot' ? '<span class="ml-1 px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 font-extrabold text-[10px]">D</span>' : ''}</div>
          <div class="px-3 py-1 rounded-full bg-slate-950/75 border border-amber-500/40 text-amber-300 font-extrabold">POT: $${state.pot}</div>
          <div>Your Stack: <span class="text-emerald-300 font-bold">$${state.pStack}</span> ${state.button === 'player' ? '<span class="ml-1 px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 font-extrabold text-[10px]">D</span>' : ''}</div>
        </div>
        <div class="flex flex-col items-center gap-2 my-3">
          <div class="text-[11px] uppercase tracking-wider text-emerald-200/80 font-semibold">Bayesian EV Bot ${state.bBet ? `(Bet $${state.bBet})` : ''}</div>
          <div class="flex items-center gap-2">${state.bHand.length ? state.bHand.map(c => renderCard(c, { faceDown: !showBot })).join('') : '<span class="text-xs text-emerald-200/40 italic">Waiting...</span>'}</div>
        </div>
        <div class="flex flex-col items-center gap-2 my-3">
          <div class="text-[11px] uppercase tracking-wider text-amber-200/90 font-semibold">Community Board &bull; ${state.street.toUpperCase()}</div>
          <div class="flex items-center justify-center gap-1.5 sm:gap-2 flex-wrap">${boardSlots}</div>
          <div class="text-xs text-emerald-100 font-medium text-center mt-1">${state.message}</div>
        </div>
        <div class="flex flex-col items-center gap-2 my-3">
          <div class="text-[11px] uppercase tracking-wider text-emerald-200/80 font-semibold">Your Hand ${state.pBet ? `(Bet $${state.pBet})` : ''}${myRank}</div>
          <div class="flex items-center gap-2">${state.pHand.length ? state.pHand.map(c => renderCard(c)).join('') : '<span class="text-xs text-emerald-200/40 italic">Waiting...</span>'}</div>
        </div>
        <div class="pt-3 border-t border-emerald-500/20">${controls}</div>
      `;
    }

    function onAction(action, val) {
      if (action === 'he-deal') dealHand();
      else if (action === 'he-act') playerAct(val);
      else if (action === 'he-bet') playerAct('bet', Number(val));
    }

    return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
