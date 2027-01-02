# ⚖️ Kuhn Poker

> **Category:** Casino & Poker · **Solver Badge:** `Exact Nash GTO` · **Source:** [`js/games/kuhn.js`](../../js/games/kuhn.js)

3-Card (J, Q, K) Solved Game • Provably Unexploitable Nash Equilibrium

---

## Rules & Objective




## How the AI Works

**Architecture:** Analytical Nash Equilibrium (α ∈ [0, 1/3])

- **Game-Theory Optimal (Nash Equilibrium)**: Computes exact mixed-strategy bluffing and calling frequencies so no opponent adjustment can exploit the bot.

### Core Engine & Solver Functions
`nashProbs()` · `sampleNash()` · `deal()` · `botAct()` · `applyMove()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
