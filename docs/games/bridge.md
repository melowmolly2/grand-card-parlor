# 🌉 Minibridge

> **Category:** Trick-Taking & Strategy · **Solver Badge:** `24-World PIMC` · **Source:** [`js/games/bridge.js`](../../js/games/bridge.js)

Declarer play · Play both South & face-up Dummy (North) to make contract

---

## Rules & Objective

You are Declarer (South) and also play Dummy (North, laid face-up) against East & West bots. High Card Points (A=4, K=3, Q=2, J=1) set the contract & trump suit (or No Trump). Win at least your target tricks (6 + level) to make the contract!


## How the AI Works

**Architecture:** 24-World Void-Consistent PIMC Trick-Taking Solver (Declarer + Dummy Control)

- **Perfect-Information Monte Carlo (PIMC)**: Samples 24 hidden-card worlds consistent with every observed suit void and played card, runs fast trick-taking rollouts per legal move, and chooses the card with the highest expected contract/point utility.
- **Monte Carlo Simulation**: Runs repeated randomized rollouts against unseen opponent cards/draws to estimate win equity or expected penalty before selecting the optimal play or bet sizing.

### Core Engine & Solver Functions
`hcp()` · `cardPower()` · `legalMoves()` · `trickWinner()` · `rolloutChoose()` · `solvePIMC()` · `deal()` · `playCard()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
