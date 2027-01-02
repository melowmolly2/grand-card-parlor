# 🐉 Tiến Lên

> **Category:** Vietnamese & Asian · **Solver Badge:** `Combo-Turns EV` · **Source:** [`js/games/tienlen.js`](../../js/games/tienlen.js)

Tiến Lên Miền Nam (2–4 Players) • 3♠ / Lowest Leads • 2s & Bombs (Tứ Quý / 3 Đôi Thông)

---

## Rules & Objective



### Table Features
- Configurable table size (2,3,4 players)

## How the AI Works

**Architecture:** Min-Turn Combo Partition + Control-Card EV (2P–4P)

- **Combo Decomposition & Tempo Control**: Enumerates all legal multi-card structures (pairs, triples, straights, full houses, bombs) and scores each play by hand-shedding tempo, control retention, and high-card conservation.

### Core Engine & Solver Functions
`tlRank()` · `tlPower()` · `sortTL()` · `classifyCombo()` · `beatsTL()` · `generateCombos()` · `estimateTurns()` · `deal()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
