# 🦅 Skat

> **Category:** Trick-Taking & Strategy · **Solver Badge:** `3P Jack-Trump AI` · **Source:** [`js/games/skat.js`](../../js/games/skat.js)

3-player German classic • 4 Jacks are top trumps • Reach 61+ of 120 points

---

## Rules & Objective

32-card deck (7–A), 10 cards each + 2-card Skat. All 4 Jacks are permanent top trumps (J♣ > J♠ > J♥ > J♦), followed by trump suit A-10-K-Q-9-8-7. Card points: A=11, 10=10, K=4, Q=3, J=2 (120 total). Soloist (You) needs 61+ points to win!


## How the AI Works

**Architecture:** Skat Soloist-vs-Defenders Point-Value & Jack-Control Solver

- **EV-Maximizing Heuristic Policy**: Evaluates every legal action using domain-specific state scoring (Skat Soloist-vs-Defenders Point-Value & Jack-Control Solver) and picks the move with maximum expected value.

### Core Engine & Solver Functions
`isTrump()` · `effSuit()` · `cPower()` · `legalIdx()` · `bestIdx()` · `playCard()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
