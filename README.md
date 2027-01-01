# Grand Card Parlor

A modular, zero-build-step collection of **27 classic card games** built with native ES Modules, Tailwind CSS, and smooth card/table animations — each paired with an **exact or EV-maximizing bot**, live **Optimal Bot Inspector**, **Optimal Hint**, and **Bot Play Turn** auto-play.

**Live Demo:** https://melowmolly2.github.io/grand-card-parlor/

## Games & Solvers (27 Total)

### Casino & Poker (7)
1. **Blackjack** — Exact Composition-Dependent Finite-Shoe DP + Hi-Lo True Count
2. **Heads-Up Texas Hold'em** — Monte Carlo Equity + Fold-Equity / Multi-Sizing EV
3. **Omaha Hold'em (PLO)** — Exact 60-Combo Evaluator (2 hole + 3 board) + Monte Carlo PLO EV
4. **Kuhn Poker** — Exact Analytical Nash Equilibrium (GTO)
5. **Video Poker (9/6 Jacks or Better)** — Exact 32-Hold Exhaustive Combinatorial EV
6. **Three Card Poker** — Exact Q-6-4 Optimal Play Threshold + Pair Plus EV
7. **Baccarat (Punto Banco)** — Exact Composition-Dependent Finite-Shoe EV

### Vietnamese & Asian Classics (7)
8. **Tiến Lên Miền Nam** — Tempo / Control & Bomb-Conservation EV Solver
9. **Phỏm (Tá Lả)** — Exact Bitmask Min-Deadwood DFS + Eat/Discard EV + Feed Avoidance
10. **Mậu Binh (Chinese Poker)** — Structured 13-Card Partition Solver maximizing Expected Chi Wins
11. **Sâm Lốc** — Tempo EV + Opening *Báo Sâm* Probability Solver
12. **Xì Dách (Vietnamese Blackjack)** — Exact Composition-Dependent DP (*Xì Bàn*, *Xì Dách*, *Ngũ Linh*, 16-pt floor)
13. **Big Two (Đại Lão Nhị)** — 5-Card Poker Combo Decomposition & Tempo EV Solver
14. **Liêng (3-Card)** — Exact 3-Card Equity + Pot-Odds / Bluff-Frequency EV Solver

### Trick-Taking (5)
15. **Hearts** — 24-World Void-Consistent PIMC + Shoot-the-Moon Guard
16. **Spades** — 24-World Void-Consistent PIMC + Bid-Target Control
17. **Euchre** — 24-World Void-Consistent PIMC + Right/Left Bower Bidding & Play
18. **Minibridge** — 24-World Void-Consistent PIMC Declarer + Dummy Control
19. **Oh Hell** — Exact-Bid PIMC with Anti-Overtrick Ducking Control

### Shedding, Rummy & Battle (5)
20. **Gin Rummy** — Exact Bitmask Min-Deadwood DFS + 1-Ply Unseen-Deck EV
21. **Durak (Podkidnoy)** — Hand-Cost EV Solver (Trump Conservation & Take-vs-Defend)
22. **Crazy Eights** — Remaining-Deck EV & Suit-Control Solver
23. **UNO** — Remaining-Deck EV + Color-Control & Attack-Timing Solver
24. **President (Daifugō)** — Tempo & Pair-Preservation EV with Revolution Rank Inversion

### Solitaire (3)
25. **Klondike Solitaire (Draw 1)** — Priority Lookahead Auto-Solver with Cycle Detection
26. **FreeCell** — Best-First Lookahead Auto-Solver
27. **Spider Solitaire (1-Suit / 2-Suit)** — Sequence-Building & Hidden-Card Reveal Lookahead Solver

## Animations & Architecture
- **Hardware-accelerated animations**: staggered card deal-in (`cardDealIn`), springy hover/selection lift, pulsing emerald Optimal Hint beacon (`hintPulse`), smooth arena switch transitions, win confetti burst particles + felt glow, and subtle loss table-shake (respecting `prefers-reduced-motion`).
- **Modular ES structure**: `index.html`, `styles.css`, `js/app.js`, `js/core/{sound,cards,ui}.js`, and `js/games/*.js` (27 self-contained modules).
