# 💎 Baccarat

> **Category:** Casino & Poker · **Solver Badge:** `Live Shoe EV` · **Source:** [`js/games/baccarat.js`](../../js/games/baccarat.js)

8-Deck Punto Banco • Automatic 3rd-Card Tableau • Live Composition EV

---

## Rules & Objective




## How the AI Works

**Architecture:** 8-Deck Live Shoe Composition EV Simulator

- **Monte Carlo Simulation**: Runs repeated randomized rollouts against unseen opponent cards/draws to estimate win equity or expected penalty before selecting the optimal play or bet sizing.

### Core Engine & Solver Functions
`bacVal()` · `handTot()` · `drawCard()` · `computeLiveEV()` · `deal()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
