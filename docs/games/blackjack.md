# 🃏 Blackjack

> **Category:** Casino & Poker · **Solver Badge:** `Finite-Shoe EV DP` · **Source:** [`js/games/blackjack.js`](../../js/games/blackjack.js)

6-Deck Shoe • Stand on all 17s • 3:2 Blackjack • Finite-Card-Removal Exact EV

---

## Rules & Objective




## How the AI Works

**Architecture:** Finite-Shoe Removal DP + Hi-Lo True Count

- **Exact Combinatorial / Dynamic Programming Evaluation**: Rather than relying on rough rules of thumb, the solver evaluates exact remaining-deck probabilities or full combinatorial subsets to pick the mathematically highest-EV action.

### Core Engine & Solver Functions
`drawCard()` · `bjVal()` · `handEval()` · `getShoeCounts()` · `countsToProbs()` · `dealerDist()` · `solve()` · `computeExactEVs()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
