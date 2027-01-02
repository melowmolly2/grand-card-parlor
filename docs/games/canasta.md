# 🧺 Canasta

> **Category:** Shedding, Rummy & Bluffing · **Solver Badge:** `Wild-Meld EV` · **Source:** [`js/games/canasta.js`](../../js/games/canasta.js)

Double deck • 2s are Wild • Build 7-card Canastas (+500 Natural / +300 Mixed)

---

## Rules & Objective

Uses a double 52-card deck (104 cards) where all 2s are Wild! Draw 2 cards (or take the pile), meld 3+ cards of the same rank (at least 2 naturals), and discard 1 card. Completing a 7-card meld forms a Canasta (+500 Natural / +300 Mixed)!


## How the AI Works

**Architecture:** Canasta Wild-Card Allocation & 7-Card Bonus Maximizer

- **EV-Maximizing Heuristic Policy**: Evaluates every legal action using domain-specific state scoring (Canasta Wild-Card Allocation & 7-Card Bonus Maximizer) and picks the move with maximum expected value.

### Core Engine & Solver Functions
`validCanastaMeld()` · `scoreMelds()` · `findBotMeld()` · `finishGame()` · `botTurn()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
