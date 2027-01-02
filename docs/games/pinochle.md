# 🎺 Pinochle

> **Category:** Trick-Taking & Strategy · **Solver Badge:** `Meld + Counter AI` · **Source:** [`js/games/pinochle.js`](../../js/games/pinochle.js)

48-card double 9–A deck • Melds (Pinochle Q♠J♦, Marriages, Runs) + Counters

---

## Rules & Objective

48-card deck (two copies each of 9, 10, J, Q, K, A). Rank order: A > 10 > K > Q > J > 9. Melds score before play (Pinochle Q♠+J♦ = 40, Trump Marriage = 40, Plain Marriage = 20, Trump Run = 150). Counters (A, 10, K) score 10 pts each during tricks.


## How the AI Works

**Architecture:** Meld-Point Evaluator + Counter-Tracking Trick Solver

- **EV-Maximizing Heuristic Policy**: Evaluates every legal action using domain-specific state scoring (Meld-Point Evaluator + Counter-Tracking Trick Solver) and picks the move with maximum expected value.

### Core Engine & Solver Functions
`scoreMelds()` · `cPow()` · `isCounter()` · `legalIdx()` · `bestIdx()` · `playCard()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
