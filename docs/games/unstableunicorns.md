# 🦄 Unstable Unicorns

> **Category:** Party & Modern · **Solver Badge:** `Stable-EV + Neigh AI` · **Source:** [`js/games/unstableunicorns.js`](../../js/games/unstableunicorns.js)

2P–5P • First to 7 Unicorns wins • Play Magic, Steal & interactive Neigh reactions!

---

## Rules & Objective

Start with 1 Baby Unicorn in your stable. On your turn, Draw 1 card and play 1 card (or Draw a 2nd card). Play Unicorns to reach 7 in your stable, or play Magic cards (Unicorn Poison, Change of Luck, Glitter Bomb, Targeted Destruction) to sabotage rivals. Any rival action can be canceled with Neigh!

### Table Features
- Interactive rival target picker when multiple opponents are eligible
- Interactive reaction / counter-play window against rival actions
- Configurable table size (2,3,4,5 players)

## How the AI Works

**Architecture:** Stable-Progress Tempo & Neigh-Threat EV Solver

- **Combo Decomposition & Tempo Control**: Enumerates all legal multi-card structures (pairs, triples, straights, full houses, bombs) and scores each play by hand-shedding tempo, control retention, and high-card conservation.

### Core Engine & Solver Functions
`checkWin()` · `resolveCard()` · `playCard()` · `resolveNeigh()` · `drawTurn()` · `bestUnicornPlay()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
