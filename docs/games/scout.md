# 🎪 SCOUT

> **Category:** Party & Modern · **Solver Badge:** `Combo-Window AI` · **Source:** [`js/games/scout.js`](../../js/games/scout.js)

3P–5P • Cannot reorder hand! • Flip once, beat sets/runs, or Scout cards from the table

---

## Rules & Objective

Each card has a top/bottom number (you may flip your entire hand once at the start of the round). You CANNOT reorder your hand! Play a contiguous slice of matching numbers (Set) or consecutive numbers (Run) stronger than the active play (longer always wins; sets beat runs of equal length), OR Scout either end card from the active play to insert anywhere in your hand (giving its owner +1 pt). First to empty hand wins the round!

### Table Features
- Configurable table size (3,4,5 players)

## How the AI Works

**Architecture:** Contiguous Set/Run Window & Scout-Insertion EV Solver

- **Combo Decomposition & Tempo Control**: Enumerates all legal multi-card structures (pairs, triples, straights, full houses, bombs) and scores each play by hand-shedding tempo, control retention, and high-card conservation.

### Core Engine & Solver Functions
`isValidCombo()` · `beats()` · `findBestMove()` · `buildDeck()` · `endRound()` · `playSlice()` · `scoutEnd()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
