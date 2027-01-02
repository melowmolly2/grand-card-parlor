# ⚜️ Belote / Coinche

> **Category:** Trick-Taking & Strategy · **Solver Badge:** `Trump-Point AI` · **Source:** [`js/games/belote.js`](../../js/games/belote.js)

4P French 32-card partnership • Trump J (20) & 9 (14) • 162 total points

---

## Rules & Objective

32-card deck (7–A), You & North vs East & West. Trump ranks J (20), 9 (14), A (11), 10 (10), K (4), Q (3), 8, 7. Follow suit or trump if void. Last trick scores +10 Dix de Der. First partnership to outscore the other wins the hand.


## How the AI Works

**Architecture:** Partnership Point-Value & Trump-Control Trick Solver

- **EV-Maximizing Heuristic Policy**: Evaluates every legal action using domain-specific state scoring (Partnership Point-Value & Trump-Control Trick Solver) and picks the move with maximum expected value.

### Core Engine & Solver Functions
`cardPts()` · `cardStr()` · `legalIdx()` · `bestIdx()` · `playCard()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
