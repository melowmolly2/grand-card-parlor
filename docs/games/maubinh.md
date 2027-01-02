# 🐉 Mậu Binh (Chinese Poker)

> **Category:** Vietnamese & Asian · **Solver Badge:** `Partition EV Solver` · **Source:** [`js/games/maubinh.js`](../../js/games/maubinh.js)

2–4 player 13-card Back (5) ≥ Middle (5) ≥ Front (3) arrangement

---

## Rules & Objective

2, 3, or 4 players each receive 13 cards to arrange into Back (5) ≥ Middle (5) ≥ Front (3). Violating order is a Foul (Binh Lủng, -6 chi per opponent). Score chi-by-chi (+1/-1) against every opponent; winning all 3 chis against an opponent scores a Sập Hầm 2× sweep (+6 chi).

### Table Features
- Configurable table size (2,3,4 players)

## How the AI Works

**Architecture:** Structured 13-Card Partition Solver maximizing Expected Chi Wins (2P / 3P / 4P)

- **Combo Decomposition & Tempo Control**: Enumerates all legal multi-card structures (pairs, triples, straights, full houses, bombs) and scores each play by hand-shedding tempo, control retention, and high-card conservation.

### Core Engine & Solver Functions
`chiWinProb()` · `solveOptimalArrangement()` · `deal()` · `autoFillTarget()` · `placeFromPool()` · `removeFromRow()` · `applyOptimalToUser()` · `revealAndScore()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
