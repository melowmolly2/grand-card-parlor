# 🎆 Hanabi

> **Category:** Party & Modern · **Solver Badge:** `Bayesian Clue AI` · **Source:** [`js/games/hanabi.js`](../../js/games/hanabi.js)

4P cooperative reverse-hand deduction • You see bots’ cards, not your own!

---

## Rules & Objective

Work together with 3 bots to build 5 firework stacks (Red, Yellow, Green, Blue, White) in order from 1 to 5 (max score 25). You can see everyone else’s cards, NOT your own! Spend 1 Clue token (8 max) to tell a teammate all cards of one Color or one Number in their hand, Play a card onto its firework stack (wrong card burns 1 of 3 Fuse tokens!), or Discard a card to regain +1 Clue token.


## How the AI Works

**Architecture:** Exact Bayesian Clue-Inference & Playability Probability Solver

- **Bayesian & Hypergeometric Card Counting**: Tracks all public discards, eliminated cards, and private hand knowledge to compute exact probabilities of hidden roles, bluffs, or card playability.

### Core Engine & Solver Functions
`score()` · `cardProbs()` · `finishCheck()` · `nextTurn()` · `drawFor()` · `doPlay()` · `doDiscard()` · `doClue()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
