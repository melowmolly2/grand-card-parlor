# Grand Card Parlor

A modular, zero-build-step collection of **15 classic card games** built with native ES Modules and Tailwind CSS — each paired with an **exact or EV-maximizing bot**, live **Optimal Bot Inspector**, **Optimal Hint**, and **Bot Play Turn** auto-play.

**Live Demo:** https://melowmolly2.github.io/grand-card-parlor/

## Games & Solvers (15 Total)

| # | Game | Solver Architecture |
|---|---|---|
| 1 | **Blackjack** | Exact Composition-Dependent Finite-Shoe DP + Hi-Lo True Count |
| 2 | **Heads-Up Texas Hold'em** | Monte Carlo Equity + Exact Fold-Equity / Multi-Sizing EV Maximization |
| 3 | **Kuhn Poker** | Exact Analytical Nash Equilibrium (GTO Mixed Strategy) |
| 4 | **Gin Rummy** | Exact Bitmask Min-Deadwood DFS + 1-Ply Unseen-Deck EV |
| 5 | **Hearts** | 24-World Void-Consistent PIMC + Shoot-the-Moon Guard |
| 6 | **Spades** | 24-World Void-Consistent PIMC + Bid-Target Control |
| 7 | **Tiến Lên Miền Nam** | Tempo / Control & Bomb-Conservation EV Solver |
| 8 | **Phỏm (Tá Lả)** | Exact Bitmask Min-Deadwood DFS + Eat/Discard EV + Feed Avoidance |
| 9 | **Mậu Binh (Chinese Poker)** | Structured 13-Card Partition Solver maximizing Expected Chi Wins |
| 10 | **Euchre** | 24-World Void-Consistent PIMC + Right/Left Bower Bidding & Play |
| 11 | **Durak (Podkidnoy)** | Hand-Cost EV Solver (Trump Conservation, Throw-Ins & Take-vs-Defend) |
| 12 | **Video Poker (9/6 Jacks or Better)** | Exact 32-Hold Exhaustive Combinatorial EV Solver |
| 13 | **Baccarat (Punto Banco)** | Exact Composition-Dependent Finite-Shoe EV (Banker / Player / Tie) |
| 14 | **Crazy Eights** | Exact Remaining-Deck EV & Suit-Control Solver |
| 15 | **Klondike Solitaire (Draw 1)** | Priority Lookahead Auto-Solver with Cycle Detection |

## Modular Project Structure

```text
grand-card-parlor/
├── index.html          # Clean HTML shell loading styles.css + js/app.js
├── styles.css          # Felt table, card animations, solitaire stack styles
├── js/
│   ├── app.js          # Game registry, tab router, event bus & modal wiring
│   ├── core/
│   │   ├── sound.js    # Web Audio API synthesized card/chip/win/lose SFX
│   │   ├── cards.js    # Deck, card renderer, poker evaluators, PIMC sampler
│   │   └── ui.js       # Shared stats, decision log, hints, toast & re-render
│   └── games/          # Self-contained game modules ({ meta, engine })
│       ├── blackjack.js
│       ├── holdem.js
│       ├── kuhn.js
│       ├── gin.js
│       ├── hearts.js
│       ├── spades.js
│       ├── tienlen.js
│       ├── phom.js
│       ├── maubinh.js
│       ├── euchre.js
│       ├── durak.js
│       ├── videopoker.js
│       ├── baccarat.js
│       ├── crazy8.js
│       └── klondike.js
└── .nojekyll
```

### Adding a New Game
1. Create `js/games/mygame.js` exporting `meta` (`{ id, name, icon, badge, sub, algo, rules }`) and `engine` (`{ render, onAction, updateBrain, getHint, botPlayTurn }`).
2. Import it in `js/app.js` and add it to `GAME_MODULES`.
