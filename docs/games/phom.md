# 🎴 Phỏm (Tá Lả)

> **Category:** Vietnamese & Asian · **Solver Badge:** `Deadwood DFS + EV` · **Source:** [`js/games/phom.js`](../../js/games/phom.js)

2–4 player Vietnamese rummy · Eat (Ăn), Hạ phỏm, Gửi bài & Ù

---

## Rules & Objective

2 to 4 players get 9 cards (first player gets 10 and discards first). Over 4 rounds, draw from stock or Eat (Ăn) the previous player's discard if it completes a Phỏm (3+ set or 3+ suited run), then discard 1 card. Zero deadwood = instant Ù win! After 4 rounds, players lay down melds (Hạ phỏm), lay off deadwood onto existing melds (Gửi bài), and lowest deadwood wins (0 melds = Móm, last place).

### Table Features
- Configurable table size (2,3,4 players)

## How the AI Works

**Architecture:** Exact Bitmask Min-Deadwood DFS + Unseen-Deck Eat/Discard EV + Feed Avoidance (2P–4P)

- **Exact Deadwood Minimization DFS**: Searches all valid meld partitions (sets and runs) to find the true minimum-deadwood hand configuration and evaluates unseen-deck draw/discard EV.

### Core Engine & Solver Functions
`phomVal()` · `phomRankNum()` · `findAllMelds()` · `bestPhomMelds()` · `dfs()` · `canEatCard()` · `canLayOffOnMeld()` · `evaluateDiscardEV()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
