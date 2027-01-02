# 🗡️ Coup

> **Category:** Party & Modern · **Solver Badge:** `Bluff & Challenge EV` · **Source:** [`js/games/coup.js`](../../js/games/coup.js)

2P–5P hidden-role bluffing • Duke, Assassin, Captain, Contessa • Challenge lies!

---

## Rules & Objective

Start with 2 hidden Influence cards and 2 Coins. Take Income (+1), Foreign Aid (+2, blockable by Duke), Tax (+3 as Duke), Steal (+2 as Captain), Assassinate (3 coins as Assassin, blockable by Contessa), or Coup (7 coins, unblockable). You can BLUFF any role — but if challenged and caught, you lose an Influence!

### Table Features
- Interactive rival target picker when multiple opponents are eligible
- Interactive reaction / counter-play window against rival actions
- Configurable table size (2,3,4,5 players)

## How the AI Works

**Architecture:** Role-Probability Bluff, Challenge & Influence-Preservation EV Solver

- **Bayesian & Hypergeometric Card Counting**: Tracks all public discards, eliminated cards, and private hand knowledge to compute exact probabilities of hidden roles, bluffs, or card playability.

### Core Engine & Solver Functions
`alive()` · `probActorHasRole()` · `deadCopiesOf()` · `nextAlive()` · `loseInfluence()` · `checkWinner()` · `advanceTurn()` · `executeResolvedAction()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
