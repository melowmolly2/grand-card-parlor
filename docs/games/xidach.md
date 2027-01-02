# 🧧 Xì Dách

> **Category:** Vietnamese & Asian · **Solver Badge:** `Exact Vietnamese DP` · **Source:** [`js/games/xidach.js`](../../js/games/xidach.js)

Vietnamese Blackjack · Xì Bàn, Xì Dách, Ngũ Linh & 16-pt floor

---

## Rules & Objective

Vietnamese Blackjack vs. Nhà Cái (Dealer). Special hands: Xì Bàn (AA, pays 2:1) > Xì Dách (A + 10/J/Q/K, pays 1.5:1) > Ngũ Linh (5 cards with total ≤ 21, pays 2:1) > Normal 16–21. You MUST draw until at least 16 points (Non = penalty). Bust > 21 (Quắc).


## How the AI Works

**Architecture:** Exact Composition-Dependent Finite-Deck DP (Ngũ Linh 5-card ≤ 21 & 16-pt Floor)

- **Exact Combinatorial / Dynamic Programming Evaluation**: Rather than relying on rough rules of thumb, the solver evaluates exact remaining-deck probabilities or full combinatorial subsets to pick the mathematically highest-EV action.
- **Monte Carlo Simulation**: Runs repeated randomized rollouts against unseen opponent cards/draws to estimate win equity or expected penalty before selecting the optimal play or bet sizing.
- **Exact Deadwood Minimization DFS**: Searches all valid meld partitions (sets and runs) to find the true minimum-deadwood hand configuration and evaluates unseen-deck draw/discard EV.

### Core Engine & Solver Functions
`evalXiDach()` · `dfs()` · `exactHitVsStandEV()` · `deal()` · `hit()` · `stand()` · `settle()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
