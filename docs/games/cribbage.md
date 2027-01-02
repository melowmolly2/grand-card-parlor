# 📌 Cribbage

> **Category:** Trick-Taking & Strategy · **Solver Badge:** `Exact 15-Discard EV` · **Source:** [`js/games/cribbage.js`](../../js/games/cribbage.js)

6-card deal • Exact 15s, pairs, runs & flushes • Pegging to 31

---

## Rules & Objective

Discard 2 of 6 cards into the Crib, cut a Starter card, then alternate pegging cards up to 31 (scoring 15s for 2, 31 for 2, pairs, and runs). Finally score your 4-card hand + starter (15s, pairs, runs, flushes, knobs). First to 61 (short board) wins!


## How the AI Works

**Architecture:** Exact 46-Cut Discard-EV Integrator + Pegging Point Maximizer

- **Exact Combinatorial / Dynamic Programming Evaluation**: Rather than relying on rough rules of thumb, the solver evaluates exact remaining-deck probabilities or full combinatorial subsets to pick the mathematically highest-EV action.
- **Game-Theory Optimal (Nash Equilibrium)**: Computes exact mixed-strategy bluffing and calling frequencies so no opponent adjustment can exploit the bot.

### Core Engine & Solver Functions
`scoreHand()` · `bestDiscard()` · `pegScore()` · `deal()` · `confirmDiscard()` · `finishShow()` · `checkPegProgress()` · `playPeg()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
