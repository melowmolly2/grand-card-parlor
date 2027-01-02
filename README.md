# Grand Card Parlor

A modular, zero-build-step collection of **60 classic & modern card games** built with native ES Modules, Tailwind CSS, and GPU-accelerated table animations — each paired with an **exact or EV-maximizing bot**, live **Optimal Bot Inspector**, **Post-Move EV Accuracy Tracker**, **Optimal Hint**, **Bot Play Turn**, and **Watch Bots** spectator mode.

- **Play Live:** [https://melowmolly2.github.io/grand-card-parlor/](https://melowmolly2.github.io/grand-card-parlor/)
- **Full Rules & AI Docs (All 60 Games):** [`docs/README.md`](./docs/README.md)

## Highlights
- **Lazy-Loaded 60-Game Architecture**: Games load on demand via dynamic `import()` (~5 initial HTTP requests instead of 65+).
- **Quick Search, `Ctrl+K` / `/` Command Palette & Pin Favorites (`★`)**: Jump to any game instantly on desktop or mobile.
- **Bot Brain & EV Accuracy Tracker**: Real-time EV/probability metrics, `Casual` / `Club` / `EV Max` skill tiers, and live comparison of your plays against the solver.
- **Zero-Dependency 60-Game Smoke Test & CI**: Run `node scripts/smoke-test.mjs` locally or via GitHub Actions to stress-test all 60 engines.

## Games & Solvers (60 Total)

### Casino & Poker (12)
1. 🃏 [**Blackjack**](./docs/games/blackjack.md) — Finite-Shoe Removal DP + Hi-Lo True Count
2. ♠️ [**Texas Hold’em**](./docs/games/holdem.md) — Multi-Way Monte Carlo Equity + Fold-Equity / Multi-Sizing $EV Maximization (2P–8P)
3. ⚡ [**Short Deck (6+)**](./docs/games/shortdeck.md) — 6+ Multi-Way Monte Carlo Equity (400 trials) + $EV Maximization
4. 💎 [**Omaha Hold’em (PLO)**](./docs/games/omaha.md) — Exact 60-Combo PLO Evaluator + Multi-Way Monte Carlo Equity & Pot-Odds EV (2P–6P)
5. 🃏 [**5-Card Draw**](./docs/games/fivecarddraw.md) — 32-Subset Discard-EV Monte Carlo Solver + Post-Draw Showdown EV
6. 🎩 [**7-Card Stud**](./docs/games/sevenstud.md) — Dead-Upcard-Aware Monte Carlo 7-Card Equity (320 trials) + $EV Solver
7. 🐉 [**Pai Gow Poker**](./docs/games/paigow.md) — Exhaustive 21-Partition House-Way & Expected-Score Maximizer
8. 🏝️ [**Caribbean Stud**](./docs/games/caribbean.md) — Monte Carlo Call-vs-Fold Exact Payout EV (500 trials vs Dealer Upcard)
9. ⚖️ [**Kuhn Poker**](./docs/games/kuhn.md) — Analytical Nash Equilibrium (α ∈ [0, 1/3])
10. 🎰 [**Video Poker**](./docs/games/videopoker.md) — Exact Combinatorial 32-Hold EV Maximizer
11. 🎰 [**Three Card Poker**](./docs/games/threecard.md) — Exact Combinatorial Three-Card Poker EV Solver (Optimal Q-6-4 Play Threshold)
12. 💎 [**Baccarat**](./docs/games/baccarat.md) — 8-Deck Live Shoe Composition EV Simulator

### Vietnamese & Asian (12)
13. 🐉 [**Tiến Lên**](./docs/games/tienlen.md) — Min-Turn Combo Partition + Control-Card EV (2P–4P)
14. 🐉 [**Tiến Lên Miền Bắc**](./docs/games/tienlenmb.md) — Strict Northern Combo Partitioner & Tempo Shedding Heuristic
15. 🎴 [**Phỏm (Tá Lả)**](./docs/games/phom.md) — Exact Bitmask Min-Deadwood DFS + Unseen-Deck Eat/Discard EV + Feed Avoidance (2P–4P)
16. 🐉 [**Mậu Binh (Chinese Poker)**](./docs/games/maubinh.md) — Structured 13-Card Partition Solver maximizing Expected Chi Wins (2P / 3P / 4P)
17. 🌪️ [**Sâm Lốc**](./docs/games/samloc.md) — Tempo / Control EV Solver + Opening Báo Sâm Unstoppable-Line Probability (2P–5P)
18. 🧧 [**Xì Dách**](./docs/games/xidach.md) — Exact Composition-Dependent Finite-Deck DP (Ngũ Linh 5-card ≤ 21 & 16-pt Floor)
19. 🀄 [**Big Two (Đại Lão Nhị)**](./docs/games/bigtwo.md) — Combo-Decomposition & Tempo EV Solver (5-Card Poker Hierarchy + 2♠ Control)
20. 🔥 [**Liêng (3-Card)**](./docs/games/lieng.md) — Multi-Way 3-Card Equity + Pot-Odds / Bluff-Frequency EV Solver (2P–8P)
21. 🧧 [**Ba Cây (Bài Cào)**](./docs/games/bacay.md) — Exact 36-Card Finite-Deck Multi-Way Win Probability Calculator
22. 👑 [**Đấu Địa Chủ**](./docs/games/doudizhu.md) — 1v2 Cooperative Peasant vs Landlord Combo-Shedding & Bomb-Preservation Solver
23. 🌸 [**Koi-Koi (Hanafuda)**](./docs/games/koikoi.md) — Yaku-Completion EV & Koi-Koi Risk-Reward Optimizer
24. 🐉 [**Tichu**](./docs/games/tichu.md) — Partnership Combo-Climbing, Trick-Control & Tichu EV Solver

### Trick-Taking & Strategy (10)
25. ♥️ [**Hearts**](./docs/games/hearts.md) — PIMC (24 Void-Consistent Worlds × Multi-Trick EV)
26. ♠️ [**Spades**](./docs/games/spades.md) — PIMC (24 Void-Consistent Worlds × Contract EV)
27. ⚜️ [**Euchre**](./docs/games/euchre.md) — 24-World Void-Consistent PIMC + Right/Left Bower Bidding & Rollout Policy
28. 🌉 [**Minibridge**](./docs/games/bridge.md) — 24-World Void-Consistent PIMC Trick-Taking Solver (Declarer + Dummy Control)
29. 🎯 [**Oh Hell**](./docs/games/ohhell.md) — Void-Consistent PIMC Targeting Exact Remaining Tricks (Anti-Overtrick Control, 3P–6P)
30. 📌 [**Cribbage**](./docs/games/cribbage.md) — Exact 46-Cut Discard-EV Integrator + Pegging Point Maximizer
31. ⚜️ [**Belote / Coinche**](./docs/games/belote.md) — Partnership Point-Value & Trump-Control Trick Solver
32. 🦅 [**Skat**](./docs/games/skat.md) — Skat Soloist-vs-Defenders Point-Value & Jack-Control Solver
33. 🎺 [**Pinochle**](./docs/games/pinochle.md) — Meld-Point Evaluator + Counter-Tracking Trick Solver
34. 🧙 [**Wizard**](./docs/games/wizard.md) — Trump-Adjusted Exact-Bid & Overtrick-Avoidance EV Solver

### Shedding, Rummy & Bluffing (8)
35. 🍸 [**Gin Rummy**](./docs/games/gin.md) — Exact Min-Deadwood DFS + Full Unseen-Deck EV
36. 🛡️ [**Durak (Podkidnoy)**](./docs/games/durak.md) — Hand-Cost EV Solver (2P–6P Clockwise Attack-Defend & Trump Conservation)
37. 8️⃣ [**Crazy Eights**](./docs/games/crazy8.md) — Remaining-Deck EV & Dominant-Suit Control Solver (2P / 3P / 4P / 6P)
38. 🌈 [**UNO**](./docs/games/uno.md) — Remaining-Deck EV + Color-Control & Attack-Timing Solver (2P–8P)
39. 👑 [**President (Daifugō)**](./docs/games/president.md) — Tempo & Pair-Preservation EV Solver (Revolution-Aware Rank Inversion, 2P–6P)
40. 🤥 [**Cheat / BS (Nói Dối)**](./docs/games/cheat.md) — Card-Counting Bayesian Bluff-Probability & Penalty-Pile EV Solver
41. 📚 [**Rummy 500**](./docs/games/rummy500.md) — Set/Run Meld Extractor & Deadwood Minimization Solver
42. 🧺 [**Canasta**](./docs/games/canasta.md) — Canasta Wild-Card Allocation & 7-Card Bonus Maximizer

### Solitaire (6)
43. 🏔️ [**Klondike Solitaire**](./docs/games/klondike.md) — Priority Lookahead Solver (Safe Foundation Promotion, Hidden-Card Reveal Maximization & Cycle Detection)
44. 🧩 [**FreeCell**](./docs/games/freecell.md) — Priority Best-First Lookahead Auto-Solver (Safe Foundation Promotion + Buried-Card Uncovering)
45. 🕷️ [**Spider Solitaire**](./docs/games/spider.md) — Lookahead Sequence-Building & Hidden-Card Reveal Solver
46. ⛰️ [**TriPeaks Solitaire**](./docs/games/tripeaks.md) — Bounded Depth-First Longest-Chain & Peak-Uncover Lookahead Solver
47. 🔺 [**Pyramid Solitaire**](./docs/games/pyramid.md) — Pyramid Pair-Removal & Uncover-Priority Solver
48. 🏔️ [**Yukon Solitaire**](./docs/games/yukon.md) — Foundation-Priority & Hidden-Card Uncover Heuristic Solver

### Party & Modern (12)
49. 💣 [**Exploding Kittens**](./docs/games/explodingkittens.md) — Exact Bomb-Risk, Timebomb Countdown, Face-Up Imploding & Peek-Memory EV Solver
50. 💌 [**Love Letter**](./docs/games/loveletter.md) — Card-Counting Unseen-Pool Probability & Expected-Elimination Solver
51. 🗡️ [**Coup**](./docs/games/coup.md) — Role-Probability Bluff, Challenge & Influence-Preservation EV Solver
52. 🍣 [**Sushi Go!**](./docs/games/sushigo.md) — Marginal Set-Completion & Wasabi Multiplier Drafting EV Solver
53. 🐂 [**6 Nimmt! (Take 6!)**](./docs/games/take6.md) — 64-Rollout Monte Carlo Simultaneous-Reveal Bullhead EV Solver
54. 🙅 [**No Thanks!**](./docs/games/nothanks.md) — Marginal Run-Gap & Chip-Value EV Solver
55. 💀 [**Skull**](./docs/games/skull.md) — Hypergeometric Skull-Trap & Bluff-Frequency Solver
56. 🪳 [**Cockroach Poker**](./docs/games/cockroach.md) — Bayesian Claim-Credibility & Penalty-Count EV Solver
57. 🎪 [**SCOUT**](./docs/games/scout.md) — Contiguous Set/Run Window & Scout-Insertion EV Solver
58. 🦙 [**L.A.M.A.**](./docs/games/lama.md) — Optimal Stopping & Unique-Rank Penalty EV Solver
59. 🦄 [**Unstable Unicorns**](./docs/games/unstableunicorns.md) — Stable-Progress Tempo & Neigh-Threat EV Solver
60. 🎆 [**Hanabi**](./docs/games/hanabi.md) — Exact Bayesian Clue-Inference & Playability Probability Solver

## Scripts & Verification
```bash
# Run headless 25-cycle bot stress test across all 60 games
node scripts/smoke-test.mjs

# Regenerate all 60 game rule & AI markdown guides
node scripts/generate-docs.mjs
```
