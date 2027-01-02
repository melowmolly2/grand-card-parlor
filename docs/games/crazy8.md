# 8️⃣ Crazy Eights

> **Category:** Shedding, Rummy & Bluffing · **Solver Badge:** `Multi-Seat Deck EV` · **Source:** [`js/games/crazy8.js`](../../js/games/crazy8.js)

2P–6P shedding game · Wild 8s & dominant-suit EV control

---

## Rules & Objective

2, 3, 4, or 6 players match the top discard by Suit or Rank, or play any 8 (Wild) to declare the next active suit. If unable to play, draw from the stock. First player to empty their hand wins!

### Table Features
- Configurable table size (2,3,4,6 players)

## How the AI Works

**Architecture:** Remaining-Deck EV & Dominant-Suit Control Solver (2P / 3P / 4P / 6P)

- **Combo Decomposition & Tempo Control**: Enumerates all legal multi-card structures (pairs, triples, straights, full houses, bombs) and scores each play by hand-shedding tempo, control retention, and high-card conservation.

### Core Engine & Solver Functions
`canPlay()` · `drawOne()` · `bestSuitFor()` · `bestBotMove()` · `newDeal()` · `finishPlay()` · `playIdx()` · `doDraw()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
