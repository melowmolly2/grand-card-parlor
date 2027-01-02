# 🐉 Tichu

> **Category:** Vietnamese & Asian · **Solver Badge:** `Partnership Climbing EV` · **Source:** [`js/games/tichu.js`](../../js/games/tichu.js)

4P partnership climbing (You & Bot 2 vs Bot 1 & Bot 3) • Mah Jong, Dog, Phoenix, Dragon

---

## Rules & Objective

Team up with Bot 2 against Bot 1 & Bot 3. Beat the previous combo (Single, Pair, Triple, Straight 5+, Full House, Consecutive Pairs, or 4-of-a-Kind Bomb) or Pass. Special cards: Mah Jong (1, leads first), Dog (passes lead to partner), Phoenix (wild / +0.5 single, −25 pts), Dragon (beats any single, +25 pts, gives trick to rivals). Point cards: 5 (+5), 10 (+10), K (+10). Call Small Tichu (+100) or Grand Tichu (+200) before playing your first card to bet you finish 1st!


## How the AI Works

**Architecture:** Partnership Combo-Climbing, Trick-Control & Tichu EV Solver

- **Combo Decomposition & Tempo Control**: Enumerates all legal multi-card structures (pairs, triples, straights, full houses, bombs) and scores each play by hand-shedding tempo, control retention, and high-card conservation.

### Core Engine & Solver Functions
`cardLabel()` · `classifyCombo()` · `beats()` · `activeSeats()` · `nextActive()` · `scoreHand()` · `checkRoundEnd()` · `playCards()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
