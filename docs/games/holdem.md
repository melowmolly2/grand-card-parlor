# ♠️ Texas Hold’em

> **Category:** Casino & Poker · **Solver Badge:** `Multi-Way $EV Solver` · **Source:** [`js/games/holdem.js`](../../js/games/holdem.js)

2P–8P No-Limit Ring Table · Rotating blinds, side pots & multi-way EV bots

---

## Rules & Objective

No-Limit Texas Hold’em for 2, 3, 4, 6, or 8 players ($10/$20 blinds, rotating dealer button). Play yourself against up to 7 EV-maximizing bots, or click Watch Bots to spectate an N-bot poker table. Full multi-way side-pot showdown supported.

### Table Features
- Configurable table size (2,3,4,6,8 players)

## How the AI Works

**Architecture:** Multi-Way Monte Carlo Equity + Fold-Equity / Multi-Sizing $EV Maximization (2P–8P)

- **Monte Carlo Simulation**: Runs repeated randomized rollouts against unseen opponent cards/draws to estimate win equity or expected penalty before selecting the optimal play or bet sizing.

### Core Engine & Solver Functions
`initSeats()` · `eval7()` · `mcEquityMulti()` · `computeEVOptimalAction()` · `postChips()` · `nextLivingSeat()` · `nextAbleSeat()` · `isStreetComplete()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
