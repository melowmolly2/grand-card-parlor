# ⚜️ Euchre

> **Category:** Trick-Taking & Strategy · **Solver Badge:** `24-World Bower PIMC` · **Source:** [`js/games/euchre.js`](../../js/games/euchre.js)

2v2 24-card partnership trick-taking · Right & Left Bowers

---

## Rules & Objective

24-card deck (9–A). You & North vs. East & West. Bid to name Trump from the upcard (Round 1) or any other suit (Round 2). Right Bower (J of trump) is highest, Left Bower (J of same color) is 2nd highest and counts as Trump suit! Makers score +1 (3–4 tricks) or +2 (5 tricks); Defenders score +2 for a Euchre (3+ tricks).


## How the AI Works

**Architecture:** 24-World Void-Consistent PIMC + Right/Left Bower Bidding & Rollout Policy

- **Perfect-Information Monte Carlo (PIMC)**: Samples 24 hidden-card worlds consistent with every observed suit void and played card, runs fast trick-taking rollouts per legal move, and chooses the card with the highest expected contract/point utility.
- **Monte Carlo Simulation**: Runs repeated randomized rollouts against unseen opponent cards/draws to estimate win equity or expected penalty before selecting the optimal play or bet sizing.

### Core Engine & Solver Functions
`effSuit()` · `cardPower()` · `legalMoves()` · `handStrengthForTrump()` · `trickWinner()` · `rolloutChooseCard()` · `solvePIMC()` · `dealHand()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
