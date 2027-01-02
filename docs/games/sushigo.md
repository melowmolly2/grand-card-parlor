# 🍣 Sushi Go!

> **Category:** Party & Modern · **Solver Badge:** `Marginal-EV Draft AI` · **Source:** [`js/games/sushigo.js`](../../js/games/sushigo.js)

2P–4P pick-and-pass sushi drafting • 3 rounds • Tempura, Sashimi, Wasabi & Pudding

---

## Rules & Objective

Pick 1 sushi card from your hand and simultaneously pass the remaining hand left! Tempura (2 = 5 pts), Sashimi (3 = 10 pts), Dumplings (1/3/6/10/15), Nigiri (1/2/3 pts, 3× if played after Wasabi), Maki (most icons = +6 pts), and Pudding (+6 most / -6 fewest after Round 3).

### Table Features
- Configurable table size (2,3,4 players)

## How the AI Works

**Architecture:** Marginal Set-Completion & Wasabi Multiplier Drafting EV Solver

- **Marginal Utility & Optimal Stopping**: Compares the immediate marginal score/chip gain of taking or playing a card against the expected future cost of passing, drawing, or ending the round.

### Core Engine & Solver Functions
`renderSushi()` · `scoreTableau()` · `marginalEV()` · `makeDeckSG()` · `dealRound()` · `bestDraftIdx()` · `pickCard()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
