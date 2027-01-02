# 🕷️ Spider Solitaire

> **Category:** Solitaire · **Solver Badge:** `Sequence Lookahead Bot` · **Source:** [`js/games/spider.js`](../../js/games/spider.js)

104-card 10-column solitaire · 1-Suit & 2-Suit modes + auto-clearing K→A runs

---

## Rules & Objective

Build descending sequences (K → A) across 10 columns. You may place any card onto a card 1 rank higher, and move same-suit descending runs together. Complete a same-suit K→A run to clear it automatically (8 runs wins!). Click Stock to deal 10 new cards.


## How the AI Works

**Architecture:** Lookahead Sequence-Building & Hidden-Card Reveal Solver

- **Priority Lookahead & Board Search**: Ranks legal moves by hidden-card reveal value, safe foundation promotion, sequence building, and cycle avoidance so the auto-solver never loops.

### Core Engine & Solver Functions
`rv()` · `makeSpiderDeck()` · `isMovableRun()` · `canDrop()` · `checkCompletedRuns()` · `newDeal()` · `dealStockRow()` · `execMove()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
