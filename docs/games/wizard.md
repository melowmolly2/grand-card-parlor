# 🧙 Wizard

> **Category:** Trick-Taking & Strategy · **Solver Badge:** `Exact-Bid Trick EV` · **Source:** [`js/games/wizard.js`](../../js/games/wizard.js)

4P escalating-hand exact-bid trick-taker • 4 Wizards (always win) & 4 Jesters (always lose)

---

## Rules & Objective

60-card deck: 52 standard cards plus 4 Wizards (🧙 always win the trick; first Wizard played wins) and 4 Jesters (🃏 always lose). Each round deals 1 more card (Rounds 1–10). Bid the exact number of tricks you will win: hit your bid for +20 + 10×tricks; miss by k for −10×k!


## How the AI Works

**Architecture:** Trump-Adjusted Exact-Bid & Overtrick-Avoidance EV Solver

- **Bid-Target & Overtrick Control**: Estimates expected tricks from trump/high-card strength during bidding, then switches between winning cheaply (when under bid) and safely dumping high losers (once bid is met).

### Core Engine & Solver Functions
`cardText()` · `estimateBid()` · `startRound()` · `leadSuitOf()` · `isLegal()` · `trickWinner()` · `submitBid()` · `playCard()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
