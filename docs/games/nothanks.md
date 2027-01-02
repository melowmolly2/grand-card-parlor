# 🙅 No Thanks!

> **Category:** Party & Modern · **Solver Badge:** `Run-EV Auction AI` · **Source:** [`js/games/nothanks.js`](../../js/games/nothanks.js)

3P–5P • Cards 3–35 • Pay 1 chip to pass or take card + pot • Runs only score lowest!

---

## Rules & Objective

24 cards from 3–35 are played in sequence (9 removed randomly). On your turn, either Take the face-up card (plus all chips on it) or pay 1 chip to say "No Thanks!" and pass. Consecutive runs of cards in your tableau only score the LOWEST card in each run! Each chip subtracts 1 from your score. Lowest score wins!

### Table Features
- Configurable table size (3,4,5 players)

## How the AI Works

**Architecture:** Marginal Run-Gap & Chip-Value EV Solver

- **Monte Carlo Simulation**: Runs repeated randomized rollouts against unseen opponent cards/draws to estimate win equity or expected penalty before selecting the optimal play or bet sizing.
- **Marginal Utility & Optimal Stopping**: Compares the immediate marginal score/chip gain of taking or playing a card against the expected future cost of passing, drawing, or ending the round.

### Core Engine & Solver Functions
`calcScore()` · `marginalCost()` · `botDecision()` · `act()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
