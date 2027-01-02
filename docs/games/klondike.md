# 🏔️ Klondike Solitaire

> **Category:** Solitaire · **Solver Badge:** `Lookahead Auto-Solver` · **Source:** [`js/games/klondike.js`](../../js/games/klondike.js)

Classic Draw-1 Solitaire · 7 tableau columns & 4 foundations

---

## Rules & Objective

Build 4 Foundations up by suit from Ace to King. Build Tableau columns down in alternating colors (red on black). Empty columns accept Kings only. Click Stock to draw 1 card to Waste. Click a card to select, then click destination column or foundation.


## How the AI Works

**Architecture:** Priority Lookahead Solver (Safe Foundation Promotion, Hidden-Card Reveal Maximization & Cycle Detection)

- **Priority Lookahead & Board Search**: Ranks legal moves by hidden-card reveal value, safe foundation promotion, sequence building, and cycle avoidance so the auto-solver never loops.

### Core Engine & Solver Functions
`rankVal()` · `canMoveToFoundation()` · `canMoveToTableau()` · `newDeal()` · `checkWin()` · `flipExposed()` · `drawStock()` · `executeMove()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
