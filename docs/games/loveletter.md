# 💌 Love Letter

> **Category:** Party & Modern · **Solver Badge:** `Bayesian Deduction AI` · **Source:** [`js/games/loveletter.js`](../../js/games/loveletter.js)

2P–4P 16-card deduction • Guard, Priest, Baron, Handmaid, Prince, King, Countess, Princess

---

## Rules & Objective

Each turn draw 1 card and play 1 of your 2 cards. Guard (1) guesses a rival's card (2–8); Priest (2) peeks; Baron (3) compares hands (lower is out); Handmaid (4) grants immunity; Prince (5) forces discard; King (6) trades hands; Countess (7) must be played with King/Prince; Princess (8) loses if discarded. Last survivor or highest card when deck empties wins!

### Table Features
- Configurable table size (2,3,4 players)

## How the AI Works

**Architecture:** Card-Counting Unseen-Pool Probability & Expected-Elimination Solver

- **Bayesian & Hypergeometric Card Counting**: Tracks all public discards, eliminated cards, and private hand knowledge to compute exact probabilities of hidden roles, bluffs, or card playability.

### Core Engine & Solver Functions
`renderLLCard()` · `alive()` · `nextAlive()` · `mostLikelyUnseenRole()` · `checkEnd()` · `playRole()` · `bestIdx()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
