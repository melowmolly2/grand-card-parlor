# 🎰 Three Card Poker

> **Category:** Casino & Poker · **Solver Badge:** `Exact Q-6-4 Solver` · **Source:** [`js/games/threecard.js`](../../js/games/threecard.js)

Ante + Pair Plus casino table · Exact optimal Q-6-4 play threshold

---

## Rules & Objective

Place an Ante ($25) and optional Pair Plus ($10) side bet. Receive 3 cards: Play (match Ante) or Fold (forfeit Ante). Dealer qualifies with Queen-high or better. If Dealer doesn't qualify, Ante pays 1:1 and Play pushes. Ante Bonus pays on Straight (1:1), Trips (4:1), Straight Flush (5:1). Pair Plus pays up to 40:1!


## How the AI Works

**Architecture:** Exact Combinatorial Three-Card Poker EV Solver (Optimal Q-6-4 Play Threshold)

- **Exact Combinatorial / Dynamic Programming Evaluation**: Rather than relying on rough rules of thumb, the solver evaluates exact remaining-deck probabilities or full combinatorial subsets to pick the mathematically highest-EV action.

### Core Engine & Solver Functions
`eval3CP()` · `shouldPlayOptimal()` · `deal()` · `resolve()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
