# 🏝️ Caribbean Stud

> **Category:** Casino & Poker · **Solver Badge:** `Exact Call/Fold EV` · **Source:** [`js/games/caribbean.js`](../../js/games/caribbean.js)

5-card casino poker • Dealer qualifies with Ace-King or better

---

## Rules & Objective

Post a $25 Ante and receive 5 cards while seeing 1 Dealer upcard. Fold (lose Ante) or Call (+$50). Dealer qualifies with A-K or better; if not, Ante pays 1:1. If Dealer qualifies and you win, Call pays up to 100:1 (Royal Flush).


## How the AI Works

**Architecture:** Monte Carlo Call-vs-Fold Exact Payout EV (500 trials vs Dealer Upcard)

- **Monte Carlo Simulation**: Runs repeated randomized rollouts against unseen opponent cards/draws to estimate win equity or expected penalty before selecting the optimal play or bet sizing.

### Core Engine & Solver Functions
`qualifies()` · `callEV()` · `deal()` · `decide()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
