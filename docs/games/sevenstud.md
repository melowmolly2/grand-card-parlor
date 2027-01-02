# 🎩 7-Card Stud

> **Category:** Casino & Poker · **Solver Badge:** `Upcard-Aware MC` · **Source:** [`js/games/sevenstud.js`](../../js/games/sevenstud.js)

2 down, 4 up, 1 down • Classic fixed-limit stud with visible dead cards

---

## Rules & Objective

No community board! Every player gets 2 hole cards + 1 face-up door card (3rd St), then face-up 4th, 5th, and 6th streets, and a face-down 7th river card. Best 5-of-7 poker hand wins the pot.

### Table Features
- Configurable table size (2,3,4,5 players)

## How the AI Works

**Architecture:** Dead-Upcard-Aware Monte Carlo 7-Card Equity (320 trials) + $EV Solver

- **Monte Carlo Simulation**: Runs repeated randomized rollouts against unseen opponent cards/draws to estimate win equity or expected penalty before selecting the optimal play or bet sizing.
- **Marginal Utility & Optimal Stopping**: Compares the immediate marginal score/chip gain of taking or playing a card against the expected future cost of passing, drawing, or ending the round.

### Core Engine & Solver Functions
`evalBest7()` · `initSeats()` · `studEquity()` · `dealHand()` · `advanceStreet()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
