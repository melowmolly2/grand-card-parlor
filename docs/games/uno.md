# 🌈 UNO

> **Category:** Shedding, Rummy & Bluffing · **Solver Badge:** `Deck-EV & Color Control` · **Source:** [`js/games/uno.js`](../../js/games/uno.js)

2–8 player action shedding · Skip, Reverse, +2, Wild & +4

---

## Rules & Objective

2 to 8 players match the top discard by Color or Symbol/Number, or play a Wild / Wild +4. Action cards: Skip (next loses turn), Reverse (flips direction), +2 (next draws 2 & skipped), Wild +4 (choose color, next draws 4). First player to 0 cards wins — or enable the "Play for 2nd/3rd" house-rule toggle to keep playing until only 1 player remains!

### Table Features
- Configurable table size (2,3,4,6,8 players)

## How the AI Works

**Architecture:** Remaining-Deck EV + Color-Control & Attack-Timing Solver (2P–8P)

- **Combo Decomposition & Tempo Control**: Enumerates all legal multi-card structures (pairs, triples, straights, full houses, bombs) and scores each play by hand-shedding tempo, control retention, and high-card conservation.

### Core Engine & Solver Functions
`activeSeats()` · `stepActive()` · `makeUnoDeck()` · `renderUnoCard()` · `canPlay()` · `drawOne()` · `bestColorFor()` · `bestBotChoice()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
