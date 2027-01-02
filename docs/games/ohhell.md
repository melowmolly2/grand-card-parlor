# 🎯 Oh Hell

> **Category:** Trick-Taking & Strategy · **Solver Badge:** `Exact-Bid PIMC` · **Source:** [`js/games/ohhell.js`](../../js/games/ohhell.js)

3–6 player exact-trick prediction · Hit your exact bid (+10 + bid) or lose points

---

## Rules & Objective

3 to 6 players bid exact tricks they will win each round (7 → 1 cards). Trump suit is set by the top stock card. Dealer cannot make total bids equal total tricks (Hook Rule). Hit your exact bid for +10 + bid points; miss by k tricks (over OR under!) for -k points.

### Table Features
- Configurable table size (3,4,5,6 players)

## How the AI Works

**Architecture:** Void-Consistent PIMC Targeting Exact Remaining Tricks (Anti-Overtrick Control, 3P–6P)

- **Perfect-Information Monte Carlo (PIMC)**: Samples 24 hidden-card worlds consistent with every observed suit void and played card, runs fast trick-taking rollouts per legal move, and chooses the card with the highest expected contract/point utility.
- **Monte Carlo Simulation**: Runs repeated randomized rollouts against unseen opponent cards/draws to estimate win equity or expected penalty before selecting the optimal play or bet sizing.
- **Bid-Target & Overtrick Control**: Estimates expected tricks from trump/high-card strength during bidding, then switches between winning cheaply (when under bid) and safely dumping high losers (once bid is met).

### Core Engine & Solver Functions
`cardPower()` · `legalMoves()` · `trickWinner()` · `estimateOptimalBid()` · `solveExactBidPlay()` · `startRound()` · `submitBid()` · `playCard()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
