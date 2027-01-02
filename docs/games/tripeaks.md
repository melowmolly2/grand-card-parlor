# ⛰️ TriPeaks Solitaire

> **Category:** Solitaire · **Solver Badge:** `Streak DFS Solver` · **Source:** [`js/games/tripeaks.js`](../../js/games/tripeaks.js)

Clear all 3 peaks by chaining cards ±1 rank from the waste (A wraps to K)

---

## Rules & Objective

Click any uncovered card in the 3 peaks whose rank is 1 higher or 1 lower than the Waste card (Aces wrap with Kings and 2s). Longer streaks multiply your score! Draw from Stock when no tableau card matches.


## How the AI Works

**Architecture:** Bounded Depth-First Longest-Chain & Peak-Uncover Lookahead Solver

- **Exact Deadwood Minimization DFS**: Searches all valid meld partitions (sets and runs) to find the true minimum-deadwood hand configuration and evaluates unseen-deck draw/discard EV.
- **Priority Lookahead & Board Search**: Ranks legal moves by hidden-card reveal value, safe foundation promotion, sequence building, and cycle avoidance so the auto-solver never loops.

### Core Engine & Solver Functions
`adj()` · `isExposed()` · `legalMoves()` · `bestMove()` · `playIdx()` · `drawStock()` · `renderRow()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
