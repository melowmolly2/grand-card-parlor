# 🐉 Pai Gow Poker

> **Category:** Casino & Poker · **Solver Badge:** `Exact 21-Split Solver` · **Source:** [`js/games/paigow.js`](../../js/games/paigow.js)

Split 7 cards into a 5-card High and 2-card Low hand vs Banker

---

## Rules & Objective

Receive 7 cards and select 2 cards for your Low hand (the remaining 5 form your High hand). High must outrank Low. Win BOTH hands to win +1x bet, split 1-1 for a Push, or lose both to lose.


## How the AI Works

**Architecture:** Exhaustive 21-Partition House-Way & Expected-Score Maximizer

- **Exact Combinatorial / Dynamic Programming Evaluation**: Rather than relying on rough rules of thumb, the solver evaluates exact remaining-deck probabilities or full combinatorial subsets to pick the mathematically highest-EV action.
- **Combo Decomposition & Tempo Control**: Enumerates all legal multi-card structures (pairs, triples, straights, full houses, bombs) and scores each play by hand-shedding tempo, control retention, and high-card conservation.

### Core Engine & Solver Functions
`eval2()` · `bestSplit()` · `deal()` · `setHands()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
