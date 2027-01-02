# 🪳 Cockroach Poker

> **Category:** Party & Modern · **Solver Badge:** `Bluff-Call EV AI` · **Source:** [`js/games/cockroach.js`](../../js/games/cockroach.js)

3P–5P • Pass face-down critters with a claim • Collect 4 of a kind and you lose!

---

## Rules & Objective

Pass a critter card face-down to a rival and claim what it is (truth or bluff). The receiver calls True or False — guess RIGHT and the sender keeps the card face-up; guess WRONG and the receiver keeps it! First player to collect 4 of the same critter (or run out of cards) loses.

### Table Features
- Configurable table size (3,4,5 players)

## How the AI Works

**Architecture:** Bayesian Claim-Credibility & Penalty-Count EV Solver

- **Bayesian & Hypergeometric Card Counting**: Tracks all public discards, eliminated cards, and private hand knowledge to compute exact probabilities of hidden roles, bluffs, or card playability.

### Core Engine & Solver Functions
`countOf()` · `maxPenalty()` · `checkLoss()` · `resolveGuess()` · `probClaimTrue()` · `runBotSend()` · `humanSend()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
