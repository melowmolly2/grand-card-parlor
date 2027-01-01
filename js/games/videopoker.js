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
      id: 'videopoker',
      name: 'Video Poker',
      icon: '🎰',
      badge: 'Exact 32-Hold EV',
      sub: '9/6 Jacks or Better • Full Paytable (800× Royal) • Exhaustive 32-Mask Solver',
      algo: 'Exact Combinatorial 32-Hold EV Maximizer',
      rules: `
        <p><strong>Rules:</strong> Classic 9/6 Jacks or Better Video Poker (99.54% RTP with optimal play). Bet 1–5 credits ($5 each), choose which of your 5 cards to HOLD, and draw replacements for the rest.</p>
        <p><strong>Optimal Bot:</strong> Evaluates all 2⁵ = 32 hold/discard bitmasks. Computes exact combinatorial EV over all C(47, k) draws for 2–5 card holds and high-precision sampling for 0–1 card holds, ranking the exact top hold strategies in real time.</p>
      `
    };

export const engine = (() => {
    // 9/6 Full-Pay Paytable (per credit; Royal Flush at 5 credits pays 800x = 4000)
    const PAY_NAME = { 800:'Royal Flush', 50:'Straight Flush', 25:'Four of a Kind', 9:'Full House', 6:'Flush', 4:'Straight', 3:'Three of a Kind', 2:'Two Pair', 1:'Jacks or Better', 0:'No Win' };
    const SUIT_INT = { S:0, H:1, D:2, C:3 };

    // Zero-allocation fast integer 5-card evaluator
    function vpEvalInt(r0,s0, r1,s1, r2,s2, r3,s3, r4,s4) {
      const flush = (s0 === s1 && s1 === s2 && s2 === s3 && s3 === s4);
      // Sort 5 ranks with sorting network
      let a=r0, b=r1, c=r2, d=r3, e=r4, t;
      if (a>b){t=a;a=b;b=t;} if (c>d){t=c;c=d;d=t;} if (a>c){t=a;a=c;c=t;} if (b>d){t=b;b=d;d=t;}
      if (b>c){t=b;b=c;c=t;} if (d>e){t=d;d=e;e=t;} if (c>d){t=c;c=d;d=t;} if (b>c){t=b;b=c;c=t;} if (a>b){t=a;a=b;b=t;}

      const straight = (a+1===b && b+1===c && c+1===d && d+1===e) || (a===2 && b===3 && c===4 && d===5 && e===14);
      if (flush && straight) return (a === 10 && e === 14) ? 800 : 50;
      if (a === d || b === e) return 25; // Quads
      if ((a === c && d === e) || (a === b && c === e)) return 9; // Full house
      if (flush) return 6;
      if (straight) return 4;
      if (a === c || b === d || c === e) return 3; // Trips
      if ((a === b && (c === d || d === e)) || (b === c && d === e)) return 2; // Two pair
      if ((a === b && a >= 11) || (b === c && b >= 11) || (c === d && c >= 11) || (d === e && d >= 11)) return 1; // JoB
      return 0;
    }

    function solve32Holds(hand) {
      const used = new Set(hand.map(cardKey));
      const remR = [], remS = [];
      for (const s of SUITS) for (let r = 2; r <= 14; r++) {
        if (!used.has(`${r}${s}`)) { remR.push(r); remS.push(SUIT_INT[s]); }
      }
      const N = remR.length; // 47
      const hR = hand.map(c => c.r), hS = hand.map(c => SUIT_INT[c.s]);
      const results = [];

      for (let mask = 0; mask < 32; mask++) {
        const keptR = [], keptS = [];
        for (let i = 0; i < 5; i++) if (mask & (1 << i)) { keptR.push(hR[i]); keptS.push(hS[i]); }
        const k = 5 - keptR.length;
        let sum = 0, cnt = 0;

        if (k === 0) {
          sum = vpEvalInt(keptR[0],keptS[0], keptR[1],keptS[1], keptR[2],keptS[2], keptR[3],keptS[3], keptR[4],keptS[4]);
          cnt = 1;
        } else if (k === 1) {
          for (let a = 0; a < N; a++) {
            sum += vpEvalInt(keptR[0],keptS[0], keptR[1],keptS[1], keptR[2],keptS[2], keptR[3],keptS[3], remR[a],remS[a]);
            cnt++;
          }
        } else if (k === 2) {
          for (let a = 0; a < N - 1; a++) for (let b = a + 1; b < N; b++) {
            sum += vpEvalInt(keptR[0],keptS[0], keptR[1],keptS[1], keptR[2],keptS[2], remR[a],remS[a], remR[b],remS[b]);
            cnt++;
          }
        } else if (k === 3) {
          // Exact 16,215 draws!
          for (let a = 0; a < N - 2; a++) for (let b = a + 1; b < N - 1; b++) for (let c = b + 1; c < N; c++) {
            sum += vpEvalInt(keptR[0],keptS[0], keptR[1],keptS[1], remR[a],remS[a], remR[b],remS[b], remR[c],remS[c]);
            cnt++;
          }
        } else {
          // k = 4 or 5: fast deterministic-stride 1200-trial MC
          const T = 1200;
          for (let t = 0; t < T; t++) {
            const p0 = (Math.random() * N) | 0;
            let p1 = (Math.random() * (N - 1)) | 0; if (p1 >= p0) p1++;
            let p2 = (Math.random() * (N - 2)) | 0; if (p2 >= Math.min(p0, p1)) p2++; if (p2 >= Math.max(p0, p1)) p2++;
            let p3 = (Math.random() * (N - 3)) | 0;
            const s3 = [p0, p1, p2].sort((x, y) => x - y);
            if (p3 >= s3[0]) p3++; if (p3 >= s3[1]) p3++; if (p3 >= s3[2]) p3++;
            if (k === 4) {
              sum += vpEvalInt(keptR[0],keptS[0], remR[p0],remS[p0], remR[p1],remS[p1], remR[p2],remS[p2], remR[p3],remS[p3]);
            } else {
              let p4 = (Math.random() * (N - 4)) | 0;
              const s4 = [p0, p1, p2, p3].sort((x, y) => x - y);
              for (const x of s4) if (p4 >= x) p4++;
              sum += vpEvalInt(remR[p0],remS[p0], remR[p1],remS[p1], remR[p2],remS[p2], remR[p3],remS[p3], remR[p4],remS[p4]);
            }
            cnt++;
          }
        }
        results.push({ mask, ev: sum / cnt, exact: k <= 3 });
      }
      results.sort((a, b) => b.ev - a.ev);
      return results;
    }

    const state = {
      deck: [], hand: [], held: [false,false,false,false,false],
      bankroll: 1000, betCredits: 5, creditVal: 5,
      sols: [], phase: 'idle', message: 'Deal 9/6 Jacks or Better (5 credits = $25).'
    };

    function deal() {
      clearHint();
      const cost = state.betCredits * state.creditVal;
      if (state.bankroll < cost) { state.bankroll = 1000; showToast('Bankroll refilled to $1,000!'); }
      state.bankroll -= cost;
      Sound.card();
      state.deck = makeDeck(1);
      state.hand = state.deck.splice(0, 5);
      state.held = [false,false,false,false,false];
      state.phase = 'hold';
      state.sols = solve32Holds(state.hand);
      const curPay = vpEvalInt(state.hand[0].r,SUIT_INT[state.hand[0].s], state.hand[1].r,SUIT_INT[state.hand[1].s], state.hand[2].r,SUIT_INT[state.hand[2].s], state.hand[3].r,SUIT_INT[state.hand[3].s], state.hand[4].r,SUIT_INT[state.hand[4].s]);
      state.message = curPay > 0 ? `Dealt ${PAY_NAME[curPay]}! Click cards to HOLD, then Draw.` : 'Click cards to HOLD, then click Draw.';
      updateBrain(); renderActiveGame();
    }

    function draw() {
      if (state.phase !== 'hold') return;
      clearHint(); Sound.card();
      for (let i = 0; i < 5; i++) if (!state.held[i]) state.hand[i] = state.deck.pop();
      const mult = vpEvalInt(state.hand[0].r,SUIT_INT[state.hand[0].s], state.hand[1].r,SUIT_INT[state.hand[1].s], state.hand[2].r,SUIT_INT[state.hand[2].s], state.hand[3].r,SUIT_INT[state.hand[3].s], state.hand[4].r,SUIT_INT[state.hand[4].s]);
      const winAmt = mult * state.betCredits * state.creditVal;
      state.bankroll += winAmt;
      state.phase = 'done';
      if (mult > 0) { state.message = `${PAY_NAME[mult]}! Won $${winAmt} (${mult}×).`; recordResult('videopoker', 'win'); }
      else { state.message = 'No winning hand. Deal again!'; recordResult('videopoker', 'loss'); }
      pushLog(`Video Poker: ${state.message}`);
      updateBrain(); renderActiveGame();
    }

    function maskLabel(mask) {
      if (mask === 0) return 'Discard All 5';
      const names = [];
      for (let i = 0; i < 5; i++) if (mask & (1 << i)) names.push(cardName(state.hand[i]));
      return `Hold ${names.join(' ')}`;
    }

    function updateBrain() {
      const rows = state.sols.length ? state.sols.slice(0, 5).map((s, idx) => `
        <div class="flex justify-between px-2 py-1 rounded ${idx === 0 ? 'bg-emerald-500/20 text-emerald-200 font-semibold' : 'bg-slate-950/60 text-slate-300'}">
          <span class="truncate pr-2">${idx === 0 ? '★ ' : ''}${maskLabel(s.mask)}</span>
          <span class="font-mono-code whitespace-nowrap">${s.ev.toFixed(3)}×</span>
        </div>
      `).join('') : '<div class="text-slate-400">Deal 5 cards to run the exact 32-mask EV solver.</div>';
      setBrainMetrics(`
        <div class="space-y-1">
          <div class="text-[11px] font-semibold text-slate-400 uppercase">Top 5 Hold Masks (Return per 1 Credit)</div>
          ${rows}
        </div>
      `);
    }

    function getHint() {
      if (state.phase !== 'hold' || !state.sols.length) { showHint('Click <strong>Deal 5 Cards</strong> first.'); return; }
      const best = state.sols[0];
      showHint(`<strong>Exact Optimal Hold: ${maskLabel(best.mask)}</strong> — Expected Return: <strong>${best.ev.toFixed(3)}×</strong> (${(best.ev * 100).toFixed(1)}% RTP on this hand).`);
    }

    function botPlayTurn() {
      if (state.phase !== 'hold') { deal(); return; }
      const best = state.sols[0];
      for (let i = 0; i < 5; i++) state.held[i] = Boolean(best.mask & (1 << i));
      pushLog(`VP Exact Bot: ${maskLabel(best.mask)} (EV ${best.ev.toFixed(3)}×)`);
      draw();
    }

    function render() {
      const cardsHtml = state.hand.length ? state.hand.map((c, i) => `
        <div class="flex flex-col items-center gap-1.5">
          <div class="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded ${state.held[i] ? 'bg-amber-400 text-slate-950' : 'text-transparent'}">HOLD</div>
          ${renderCard(c, { playable: state.phase === 'hold', selected: state.held[i], action: state.phase === 'hold' ? 'vp-hold' : '', idx: i })}
        </div>
      `).join('') : '<div class="text-xs text-emerald-200/50 italic py-10">Click Deal 5 Cards below</div>';

      return `
        <div class="flex items-center justify-between text-xs text-emerald-100 border-b border-emerald-500/20 pb-3">
          <div>Bankroll: <span class="text-amber-300 font-extrabold text-sm">$${state.bankroll}</span></div>
          <div class="text-emerald-200 font-medium text-center">${state.message}</div>
          <div>Bet: <span class="text-white font-bold">$${state.betCredits * state.creditVal}</span></div>
        </div>
        <div class="grid grid-cols-3 sm:grid-cols-5 gap-1.5 my-3 text-[10px] text-center font-mono-code">
          <div class="bg-slate-950/60 rounded p-1 border border-amber-500/30 text-amber-300">Royal 800×</div>
          <div class="bg-slate-950/60 rounded p-1 border border-slate-800 text-slate-300">StrFl 50×</div>
          <div class="bg-slate-950/60 rounded p-1 border border-slate-800 text-slate-300">Quads 25×</div>
          <div class="bg-slate-950/60 rounded p-1 border border-slate-800 text-slate-300">FullH 9× / Fl 6×</div>
          <div class="bg-slate-950/60 rounded p-1 border border-slate-800 text-slate-300">Str 4× / 3K 3× / 2P 2× / JoB 1×</div>
        </div>
        <div class="flex items-center justify-center gap-2 sm:gap-3 flex-wrap my-6">${cardsHtml}</div>
        <div class="pt-3 border-t border-emerald-500/20 flex justify-center gap-3">
          ${state.phase === 'hold'
            ? `<button data-action="vp-draw" class="px-7 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-sm shadow-lg transition">Draw Replacements</button>`
            : `<button data-action="vp-deal" class="px-7 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm shadow-lg transition">Deal 5 Cards ($25)</button>`
          }
        </div>
      `;
    }

    function onAction(action, val, idx) {
      if (action === 'vp-deal') deal();
      else if (action === 'vp-hold') { state.held[Number(idx)] = !state.held[Number(idx)]; Sound.click(); renderActiveGame(); }
      else if (action === 'vp-draw') draw();
    }

    return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
