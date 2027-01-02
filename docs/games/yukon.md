# 🏔️ Yukon Solitaire

> **Category:** Solitaire · **Solver Badge:** `Stack-Move Solver` · **Source:** [`js/games/yukon.js`](../../js/games/yukon.js)

All 52 cards dealt to 7 columns • Move any face-up group regardless of sequence

---

## Rules & Objective

No stock pile — all 52 cards are dealt into 7 columns! Unlike Klondike, you may pick up ANY face-up card together with every card on top of it (even if unsorted) and drop it onto a column whose bottom card is opposite color and 1 rank higher. Kings fill empty columns.


## How the AI Works

**Architecture:** Foundation-Priority & Hidden-Card Uncover Heuristic Solver

- **Monte Carlo Simulation**: Runs repeated randomized rollouts against unseen opponent cards/draws to estimate win equity or expected penalty before selecting the optimal play or bet sizing.
- **Priority Lookahead & Board Search**: Ranks legal moves by hidden-card reveal value, safe foundation promotion, sequence building, and cycle avoidance so the auto-solver never loops.

### Core Engine & Solver Functions
`canToFound()` · `canToCol()` · `flipTops()` · `checkWin()` · `findBestMove()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
