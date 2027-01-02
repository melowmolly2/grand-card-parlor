# 💀 Skull

> **Category:** Party & Modern · **Solver Badge:** `Bluff-Bayes AI` · **Source:** [`js/games/skull.js`](../../js/games/skull.js)

3P–5P • Stack hidden Rose/Skull coasters • Bid & flip without hitting a Skull!

---

## Rules & Objective

Each player has 3 🌸 Roses and 1 💀 Skull. First, place 1 hidden coaster face-down. Then take turns either adding another coaster OR starting a Challenge by bidding how many Roses you can flip (must flip your own stack first!). Rivals can raise the bid or Pass. The highest bidder flips coasters one by one: flip all promised Roses to win 1 point (2 points wins the game!), or hit a Skull and permanently lose 1 coaster!

### Table Features
- Configurable table size (3,4,5 players)

## How the AI Works

**Architecture:** Hypergeometric Skull-Trap & Bluff-Frequency Solver

- **Bayesian & Hypergeometric Card Counting**: Tracks all public discards, eliminated cards, and private hand knowledge to compute exact probabilities of hidden roles, bluffs, or card playability.

### Core Engine & Solver Functions
`alive()` · `totalStack()` · `nextAlive()` · `newRound()` · `placeCoaster()` · `startOrRaiseBid()` · `passBid()` · `beginFlip()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
