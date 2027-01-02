# 🐂 6 Nimmt! (Take 6!)

> **Category:** Party & Modern · **Solver Badge:** `Minimax-EV Row AI` · **Source:** [`js/games/take6.js`](../../js/games/take6.js)

2P–5P • Simultaneous play into 4 rows • Avoid taking the 6th card & bullheads!

---

## Rules & Objective

Every player holds 10 numbered cards (1–104). Each turn, everyone simultaneously reveals 1 card. Cards are placed in ascending order onto the row whose last card is closest below it. If your card is the 6th card in a row, you take the other 5 cards as penalty bullheads (🐂)! If your card is lower than all 4 rows, you must pick a row to take and replace it with your card. Lowest bullhead total after 10 cards wins!

### Table Features
- Configurable table size (2,3,4,5 players)

## How the AI Works

**Architecture:** 64-Rollout Monte Carlo Simultaneous-Reveal Bullhead EV Solver

- **Monte Carlo Simulation**: Runs repeated randomized rollouts against unseen opponent cards/draws to estimate win equity or expected penalty before selecting the optimal play or bet sizing.

### Core Engine & Solver Functions
`bulls()` · `rowBulls()` · `bestRowFor()` · `renderNumCard()` · `evalCardsMC()` · `botPickCard()` · `finishRoundCheck()` · `resolvePlays()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
