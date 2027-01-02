# 🧩 FreeCell

> **Category:** Solitaire · **Solver Badge:** `Best-First Solver` · **Source:** [`js/games/freecell.js`](../../js/games/freecell.js)

Full-information solitaire · 4 free cells, 4 foundations & 8 cascades

---

## Rules & Objective

All 52 cards are dealt face-up into 8 cascades. Build 4 Foundations up by suit (A → K). Build cascades down in alternating colors. Use the 4 Free Cells as temporary single-card storage. Click a card to select, then click any cascade, free cell, or foundation.


## How the AI Works

**Architecture:** Priority Best-First Lookahead Auto-Solver (Safe Foundation Promotion + Buried-Card Uncovering)

- **Combo Decomposition & Tempo Control**: Enumerates all legal multi-card structures (pairs, triples, straights, full houses, bombs) and scores each play by hand-shedding tempo, control retention, and high-card conservation.
- **Priority Lookahead & Board Search**: Ranks legal moves by hidden-card reveal value, safe foundation promotion, sequence building, and cycle avoidance so the auto-solver never loops.

### Core Engine & Solver Functions
`rv()` · `canFound()` · `canCas()` · `newDeal()` · `checkWin()` · `execMove()` · `enumerateMoves()` · `autoFoundations()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
