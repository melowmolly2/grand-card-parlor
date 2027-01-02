# 🔺 Pyramid Solitaire

> **Category:** Solitaire · **Solver Badge:** `Sum-13 Solver` · **Source:** [`js/games/pyramid.js`](../../js/games/pyramid.js)

Clear the 7-row pyramid by pairing exposed cards that sum to 13 (Kings clear solo)

---

## Rules & Objective

Select any two uncovered cards (from the Pyramid or Waste) whose values sum to 13 (A=1, J=11, Q=12). Kings (13) are removed with a single click! Clear all 28 pyramid cards to win.


## How the AI Works

**Architecture:** Pyramid Pair-Removal & Uncover-Priority Solver

- **Priority Lookahead & Board Search**: Ranks legal moves by hidden-card reveal value, safe foundation promotion, sequence building, and cycle avoidance so the auto-solver never loops.

### Core Engine & Solver Functions
`rowOf()` · `idxAt()` · `isFree()` · `cardAt()` · `removeLoc()` · `findMove()` · `clickLoc()` · `checkEnd()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
