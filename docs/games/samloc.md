# 🌪️ Sâm Lốc

> **Category:** Vietnamese & Asian · **Solver Badge:** `Tempo & Báo Sâm EV` · **Source:** [`js/games/samloc.js`](../../js/games/samloc.js)

2–5 player 10-card Northern Vietnamese climbing game · No suit tie-breaks

---

## Rules & Objective

2 to 5 players get 10 cards each. Rank order: 3 (low) → A → 2 (high), with NO suit hierarchy (you must strictly beat the rank). Valid combos: Single, Pair, Triple, Straight (3+ cards, A-2-3 valid, no 2-high wrap), and Quads (beats any single 2). You cannot finish on a 2 (Thối 2). Declare Báo Sâm on turn 1 if you think nobody can block your run!

### Table Features
- Configurable table size (2,3,4,5 players)

## How the AI Works

**Architecture:** Tempo / Control EV Solver + Opening Báo Sâm Unstoppable-Line Probability (2P–5P)

- **Combo Decomposition & Tempo Control**: Enumerates all legal multi-card structures (pairs, triples, straights, full houses, bombs) and scores each play by hand-shedding tempo, control retention, and high-card conservation.

### Core Engine & Solver Functions
`samRank()` · `sortSam()` · `classifyCombo()` · `beats()` · `enumeratePlays()` · `estimateBaoSamEV()` · `bestBotPlay()` · `newDeal()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
