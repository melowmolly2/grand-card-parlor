# 👑 President (Daifugō)

> **Category:** Shedding, Rummy & Bluffing · **Solver Badge:** `Revolution & Tempo EV` · **Source:** [`js/games/president.js`](../../js/games/president.js)

2–6 player climbing game · 4-of-a-kind triggers Revolution (flips ranks!)

---

## Rules & Objective

2 to 6 players split the 52-card deck evenly. Normal rank order: 3 (low) → A → 2 (high). Play a Single, Pair, Triple, or Quad of the same rank beating the previous play (same count). Playing a 4-of-a-kind triggers a REVOLUTION, flipping rank order so 3 is highest and 2 is lowest! First to empty their hand becomes President!

### Table Features
- Configurable table size (2,3,4,6 players)

## How the AI Works

**Architecture:** Tempo & Pair-Preservation EV Solver (Revolution-Aware Rank Inversion, 2P–6P)

- **Combo Decomposition & Tempo Control**: Enumerates all legal multi-card structures (pairs, triples, straights, full houses, bombs) and scores each play by hand-shedding tempo, control retention, and high-card conservation.

### Core Engine & Solver Functions
`presRank()` · `sortPres()` · `enumeratePlays()` · `bestBotPlay()` · `newDeal()` · `executePlay()` · `executePass()` · `advanceTurn()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
