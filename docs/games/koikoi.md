# 🌸 Koi-Koi (Hanafuda)

> **Category:** Vietnamese & Asian · **Solver Badge:** `Yaku & Koi-Koi EV` · **Source:** [`js/games/koikoi.js`](../../js/games/koikoi.js)

48-card Japanese Hanafuda • Match months, complete Yaku, call Koi-Koi or Stop

---

## Rules & Objective

Match cards from your hand to same-month cards on the field, then flip a deck card to match again. Complete Yaku (Brights, Boar-Deer-Butterfly, Ribbons, Animals, Chaff) and choose Stop (bank points) or Koi-Koi (continue for higher score, risking opponent scoring first).


## How the AI Works

**Architecture:** Yaku-Completion EV & Koi-Koi Risk-Reward Optimizer

- **EV-Maximizing Heuristic Policy**: Evaluates every legal action using domain-specific state scoring (Yaku-Completion EV & Koi-Koi Risk-Reward Optimizer) and picks the move with maximum expected value.

### Core Engine & Solver Functions
`makeHanafuda()` · `calcYaku()` · `cardVal()` · `renderHana()` · `deal()` · `resolveCapture()` · `bestHandIdx()` · `playUserCard()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
