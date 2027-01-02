# 👑 Đấu Địa Chủ

> **Category:** Vietnamese & Asian · **Solver Badge:** `Landlord 1v2 AI` · **Source:** [`js/games/doudizhu.js`](../../js/games/doudizhu.js)

Dou Dizhu • 54-card deck with Jokers, 3-card kitty, Bombs & Rocket

---

## Rules & Objective

54 cards (with Black & Red Jokers). One player becomes Landlord (20 cards including the 3 kitty cards) vs 2 Peasants (17 cards each). Play Singles, Pairs, Triples, 3+1, 5+ Straights, 4-of-a-Kind Bombs, or Dual-Joker Rocket!


## How the AI Works

**Architecture:** 1v2 Cooperative Peasant vs Landlord Combo-Shedding & Bomb-Preservation Solver

- **Combo Decomposition & Tempo Control**: Enumerates all legal multi-card structures (pairs, triples, straights, full houses, bombs) and scores each play by hand-shedding tempo, control retention, and high-card conservation.

### Core Engine & Solver Functions
`cardLabel()` · `renderDDZCard()` · `sortDDZ()` · `classify()` · `canBeat()` · `legalMoves()` · `assignLandlord()` · `bestMove()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
