# ♠️ Spades

> **Category:** Trick-Taking & Strategy · **Solver Badge:** `PIMC Contract EV` · **Source:** [`js/games/spades.js`](../../js/games/spades.js)

2v2 Partnership Trick-Taking • Void-Consistent Determinization + Contract-EV Search

---

## Rules & Objective




## How the AI Works

**Architecture:** PIMC (24 Void-Consistent Worlds × Contract EV)

- **Perfect-Information Monte Carlo (PIMC)**: Samples 24 hidden-card worlds consistent with every observed suit void and played card, runs fast trick-taking rollouts per legal move, and chooses the card with the highest expected contract/point utility.
- **Monte Carlo Simulation**: Runs repeated randomized rollouts against unseen opponent cards/draws to estimate win equity or expected penalty before selecting the optimal play or bet sizing.
- **Priority Lookahead & Board Search**: Ranks legal moves by hidden-card reveal value, safe foundation promotion, sequence building, and cycle avoidance so the auto-solver never loops.
- **Bid-Target & Overtrick Control**: Estimates expected tricks from trump/high-card strength during bidding, then switches between winning cheaply (when under bid) and safely dumping high losers (once bid is met).

### Core Engine & Solver Functions
`estimateBid()` · `deal()` · `submitBid()` · `legalFor()` · `legalIndices()` · `trickWinner()` · `fastSpadesPolicy()` · `contractUtility()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
