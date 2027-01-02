# 🔥 Liêng (3-Card)

> **Category:** Vietnamese & Asian · **Solver Badge:** `Multi-Way 3-Card EV` · **Source:** [`js/games/lieng.js`](../../js/games/lieng.js)

2–8 player Vietnamese 3-card poker · Sáp > Liêng > Ảnh > Điểm

---

## Rules & Objective

2 to 8 players ante $20 and get 3 cards. Ranks: Sáp (trips) > Liêng (3-card straight A-2-3..Q-K-A) > Ảnh (3 face cards) > Điểm (sum mod 10). Check/Call, Raise, All-In, or Fold against up to 7 bots!

### Table Features
- Configurable table size (2,3,4,6,8 players)

## How the AI Works

**Architecture:** Multi-Way 3-Card Equity + Pot-Odds / Bluff-Frequency EV Solver (2P–8P)

- **EV-Maximizing Heuristic Policy**: Evaluates every legal action using domain-specific state scoring (Multi-Way 3-Card Equity + Pot-Odds / Bluff-Frequency EV Solver (2P–8P)) and picks the move with maximum expected value.

### Core Engine & Solver Functions
`evalLieng()` · `computeMultiEquity()` · `deal()` · `showdown()` · `fold()` · `bestUserEV()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
