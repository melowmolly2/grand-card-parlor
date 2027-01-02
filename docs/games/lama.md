# 🦙 L.A.M.A.

> **Category:** Party & Modern · **Solver Badge:** `Quit-EV Solver` · **Source:** [`js/games/lama.js`](../../js/games/lama.js)

2P–5P • Cards 1–6 + Llama (10 pts) • Quit early or go out to drop a penalty chip!

---

## Rules & Objective

Play a card equal to or 1 higher than the discard pile (6 → 🦙 → 1), Draw 1 card, or Quit the round. Remaining cards score once per UNIQUE rank (1–6 = face value, 🦙 = 10). If you empty your hand, you discard 1 chip (even a 10-point chip)! Lowest score wins!

### Table Features
- Configurable table size (2,3,4,5 players)

## How the AI Works

**Architecture:** Optimal Stopping & Unique-Rank Penalty EV Solver

- **Combo Decomposition & Tempo Control**: Enumerates all legal multi-card structures (pairs, triples, straights, full houses, bombs) and scores each play by hand-shedding tempo, control retention, and high-card conservation.
- **Marginal Utility & Optimal Stopping**: Compares the immediate marginal score/chip gain of taking or playing a card against the expected future cost of passing, drawing, or ending the round.

### Core Engine & Solver Functions
`handPenalty()` · `finishRound()` · `nextTurn()` · `play()` · `draw()` · `quit()` · `expectedDrawPenalty()` · `bestPlayIndex()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
