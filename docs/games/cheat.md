# 🤥 Cheat / BS (Nói Dối)

> **Category:** Shedding, Rummy & Bluffing · **Solver Badge:** `Bayesian Bluff AI` · **Source:** [`js/games/cheat.js`](../../js/games/cheat.js)

3P–6P bluffing game • Play 1–4 face-down cards claiming rank • Call BS!

---

## Rules & Objective

Players take turns placing 1–4 cards face-down into the pile while claiming they match the current target rank (2→A cycling). Anyone can Call BS! If the claim was a lie, the player takes the whole pile; if truthful, the caller takes the pile. First to 0 cards wins!

### Table Features
- Configurable table size (3,4,5,6 players)

## How the AI Works

**Architecture:** Card-Counting Bayesian Bluff-Probability & Penalty-Pile EV Solver

- **Bayesian & Hypergeometric Card Counting**: Tracks all public discards, eliminated cards, and private hand knowledge to compute exact probabilities of hidden roles, bluffs, or card playability.

### Core Engine & Solver Functions
`nextRank()` · `bluffProbForSeat()` · `resolveCallBS()` · `finishWin()` · `submitPlay()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
