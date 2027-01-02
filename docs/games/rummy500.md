# 📚 Rummy 500

> **Category:** Shedding, Rummy & Bluffing · **Solver Badge:** `Meld-EV Solver` · **Source:** [`js/games/rummy500.js`](../../js/games/rummy500.js)

2P–4P classic Rummy • Draw stock/discard, meld sets & runs, score points

---

## Rules & Objective

Draw from Stock or the Discard pile, lay down valid Melds (3+ of a kind or 3+ suited sequence) for points (A=15, Face/10=10, 2–9=5), and discard 1 card to end your turn. Round ends when a player empties their hand or stock runs out.

### Table Features
- Configurable table size (2,3,4 players)

## How the AI Works

**Architecture:** Set/Run Meld Extractor & Deadwood Minimization Solver

- **EV-Maximizing Heuristic Policy**: Evaluates every legal action using domain-specific state scoring (Set/Run Meld Extractor & Deadwood Minimization Solver) and picks the move with maximum expected value.

### Core Engine & Solver Functions
`isValidMeld()` · `findFirstMeld()` · `finishRound()` · `doDraw()` · `doDiscard()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
