# 🀄 Big Two (Đại Lão Nhị)

> **Category:** Vietnamese & Asian · **Solver Badge:** `5-Card Combo EV` · **Source:** [`js/games/bigtwo.js`](../../js/games/bigtwo.js)

13-card Cantonese/Asian climbing · Poker 5-card combos & 2♠ highest

---

## Rules & Objective

4 players get 13 cards. 3♦ leads first. Suit order: ♦ < ♣ < ♥ < ♠; Rank order: 3 → A → 2 (2♠ is highest). Play Singles, Pairs, Triples, or 5-Card Poker Combos (Straight < Flush < Full House < Four-of-a-Kind+1 < Straight Flush). First to 0 cards wins!


## How the AI Works

**Architecture:** Combo-Decomposition & Tempo EV Solver (5-Card Poker Hierarchy + 2♠ Control)

- **Combo Decomposition & Tempo Control**: Enumerates all legal multi-card structures (pairs, triples, straights, full houses, bombs) and scores each play by hand-shedding tempo, control retention, and high-card conservation.

### Core Engine & Solver Functions
`b2Rank()` · `cardScore()` · `sortB2()` · `classifyB2()` · `beats()` · `enumeratePlays()` · `bestBotPlay()` · `newDeal()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
