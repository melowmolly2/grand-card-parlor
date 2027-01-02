# 🃏 5-Card Draw

> **Category:** Casino & Poker · **Solver Badge:** `32-Mask Draw EV` · **Source:** [`js/games/fivecarddraw.js`](../../js/games/fivecarddraw.js)

Classic 5-card poker • Discard 0–5 cards & draw replacements

---

## Rules & Objective

Each player antes $10 and receives 5 private cards. After an opening bet/call round, players select 0–5 cards to discard and draw replacements. A final betting round leads to a 5-card poker showdown.

### Table Features
- Configurable table size (2,3,4,6 players)

## How the AI Works

**Architecture:** 32-Subset Discard-EV Monte Carlo Solver + Post-Draw Showdown EV

- **Monte Carlo Simulation**: Runs repeated randomized rollouts against unseen opponent cards/draws to estimate win equity or expected penalty before selecting the optimal play or bet sizing.

### Core Engine & Solver Functions
`initSeats()` · `bestDiscardMask()` · `dealHand()` · `executeDraw()` · `resolveBet()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
