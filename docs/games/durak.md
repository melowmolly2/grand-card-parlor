# 🛡️ Durak (Podkidnoy)

> **Category:** Shedding, Rummy & Bluffing · **Solver Badge:** `Hand-Cost EV Solver` · **Source:** [`js/games/durak.js`](../../js/games/durak.js)

2–6 player 36-card Russian attack/defend battle · Trump conservation

---

## Rules & Objective

2 to 6 players with a 36-card deck (6–A). Attacker attacks the next active player clockwise. Defender beats each attack with higher same-suit or Trump (or Takes the pile). Refill to 6 cards after each bout. Empty your hand after the stock runs out to escape; last player with cards is the Durak!

### Table Features
- Configurable table size (2,3,4,6 players)

## How the AI Works

**Architecture:** Hand-Cost EV Solver (2P–6P Clockwise Attack-Defend & Trump Conservation)

- **EV-Maximizing Heuristic Policy**: Evaluates every legal action using domain-specific state scoring (Hand-Cost EV Solver (2P–6P Clockwise Attack-Defend & Trump Conservation)) and picks the move with maximum expected value.

### Core Engine & Solver Functions
`cardCost()` · `canBeat()` · `nextActive()` · `tableRanks()` · `legalAttacks()` · `legalDefenses()` · `bestAttackChoice()` · `bestDefenseChoice()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
