# 💎 Omaha Hold’em (PLO)

> **Category:** Casino & Poker · **Solver Badge:** `Multi-Way 60-Combo PLO` · **Source:** [`js/games/omaha.js`](../../js/games/omaha.js)

2–6 player Pot-Limit Omaha · Exact 2 hole + 3 board cards

---

## Rules & Objective

2 to 6 players get 4 private hole cards and share 5 community cards. You MUST use exactly 2 hole cards and exactly 3 board cards. Pot-Limit betting across Preflop, Flop, Turn, and River.

### Table Features
- Configurable table size (2,3,4,6 players)

## How the AI Works

**Architecture:** Exact 60-Combo PLO Evaluator + Multi-Way Monte Carlo Equity & Pot-Odds EV (2P–6P)

- **Monte Carlo Simulation**: Runs repeated randomized rollouts against unseen opponent cards/draws to estimate win equity or expected penalty before selecting the optimal play or bet sizing.
- **Combo Decomposition & Tempo Control**: Enumerates all legal multi-card structures (pairs, triples, straights, full houses, bombs) and scores each play by hand-shedding tempo, control retention, and high-card conservation.

### Core Engine & Solver Functions
`evalPLO()` · `estimateEquity()` · `botsOpenStreet()` · `deal()` · `advanceStreet()` · `showdown()` · `userAct()` · `bestUserEV()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
