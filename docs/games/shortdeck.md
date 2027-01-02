# ⚡ Short Deck (6+)

> **Category:** Casino & Poker · **Solver Badge:** `6+ Hold'em EV` · **Source:** [`js/games/shortdeck.js`](../../js/games/shortdeck.js)

36-card deck (6–A) • Flush beats Full House • $0 lockout

---

## Rules & Objective

Cards 2–5 are removed (36-card deck). Ace plays low in A-6-7-8-9 straights. Because flushes are rarer than full houses in a 36-card deck, Flush beats Full House! Everyone antes $10, button posts $20. Players hitting $0 are locked out.

### Table Features
- Configurable table size (2,3,4,6 players)

## How the AI Works

**Architecture:** 6+ Multi-Way Monte Carlo Equity (400 trials) + $EV Maximization

- **Monte Carlo Simulation**: Runs repeated randomized rollouts against unseen opponent cards/draws to estimate win equity or expected penalty before selecting the optimal play or bet sizing.

### Core Engine & Solver Functions
`makeShortDeck()` · `evalSD5()` · `evalSD7()` · `mcEquity()` · `initSeats()` · `living()` · `inHand()` · `able()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
