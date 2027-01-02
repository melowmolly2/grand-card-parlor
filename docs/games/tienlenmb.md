# 🐉 Tiến Lên Miền Bắc

> **Category:** Vietnamese & Asian · **Solver Badge:** `Strict Suit/Color AI` · **Source:** [`js/games/tienlenmb.js`](../../js/games/tienlenmb.js)

2P–4P Northern Tiến Lên • Same-suit singles/straights & same-color pairs

---

## Rules & Objective

Northern Vietnamese Tiến Lên enforces strict matching: singles must beat with the SAME SUIT (except 2s), pairs must match COLOR (red-red or black-black), and straights (3+ cards, no 2s) must be the SAME SUIT! First to shed all cards wins.

### Table Features
- Configurable table size (2,3,4 players)

## How the AI Works

**Architecture:** Strict Northern Combo Partitioner & Tempo Shedding Heuristic

- **Combo Decomposition & Tempo Control**: Enumerates all legal multi-card structures (pairs, triples, straights, full houses, bombs) and scores each play by hand-shedding tempo, control retention, and high-card conservation.

### Core Engine & Solver Functions
`sortTL()` · `classify()` · `canBeat()` · `findLegalMoves()` · `bestMove()` · `advanceTurn()` · `playCards()` · `doPass()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
