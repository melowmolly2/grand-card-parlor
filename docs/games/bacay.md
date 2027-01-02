# 🧧 Ba Cây (Bài Cào)

> **Category:** Vietnamese & Asian · **Solver Badge:** `Exact 36-Card Odds` · **Source:** [`js/games/bacay.js`](../../js/games/bacay.js)

2P–8P Vietnamese 3-card classic • 10 points highest • ♦ > ♥ > ♣ > ♠

---

## Rules & Objective

Uses a 36-card deck (A–9, where A = 1). Each player gets 3 cards; total mod 10 gives 1–10 points (0 = 10, highest). Ties break by highest suit (♦ > ♥ > ♣ > ♠), then highest rank (A♦ is supreme).

### Table Features
- Configurable table size (2,3,4,6,8 players)

## How the AI Works

**Architecture:** Exact 36-Card Finite-Deck Multi-Way Win Probability Calculator

- **Monte Carlo Simulation**: Runs repeated randomized rollouts against unseen opponent cards/draws to estimate win equity or expected penalty before selecting the optimal play or bet sizing.

### Core Engine & Solver Functions
`makeBCDeck()` · `cardVal()` · `evalBC()` · `initSeats()` · `winProb()` · `deal()` · `settle()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
