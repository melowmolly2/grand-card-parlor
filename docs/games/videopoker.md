# 🎰 Video Poker

> **Category:** Casino & Poker · **Solver Badge:** `Exact 32-Hold EV` · **Source:** [`js/games/videopoker.js`](../../js/games/videopoker.js)

9/6 Jacks or Better • Full Paytable (800× Royal) • Exhaustive 32-Mask Solver

---

## Rules & Objective




## How the AI Works

**Architecture:** Exact Combinatorial 32-Hold EV Maximizer

- **Exact Combinatorial / Dynamic Programming Evaluation**: Rather than relying on rough rules of thumb, the solver evaluates exact remaining-deck probabilities or full combinatorial subsets to pick the mathematically highest-EV action.
- **Monte Carlo Simulation**: Runs repeated randomized rollouts against unseen opponent cards/draws to estimate win equity or expected penalty before selecting the optimal play or bet sizing.
- **Exact Deadwood Minimization DFS**: Searches all valid meld partitions (sets and runs) to find the true minimum-deadwood hand configuration and evaluates unseen-deck draw/discard EV.

### Core Engine & Solver Functions
`vpEvalInt()` · `solve32Holds()` · `deal()` · `draw()` · `maskLabel()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
