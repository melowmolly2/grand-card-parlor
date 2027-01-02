# 🍸 Gin Rummy

> **Category:** Shedding, Rummy & Bluffing · **Solver Badge:** `Exact Deck-EV Solver` · **Source:** [`js/games/gin.js`](../../js/games/gin.js)

10-Card Melding • Exact 1-Ply Unseen-Card Expectation + Knock-EV Maximizer

---

## Rules & Objective




## How the AI Works

**Architecture:** Exact Min-Deadwood DFS + Full Unseen-Deck EV

- **Exact Deadwood Minimization DFS**: Searches all valid meld partitions (sets and runs) to find the true minimum-deadwood hand configuration and evaluates unseen-deck draw/discard EV.

### Core Engine & Solver Functions
`cardPts()` · `solveHand()` · `dfs()` · `minDWAfterBestDiscard()` · `expectedNextTurnDW()` · `getUnseenFor()` · `bestDiscardEV()` · `shouldKnockEV()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
