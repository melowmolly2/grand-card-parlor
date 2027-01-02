# 💣 Exploding Kittens

> **Category:** Party & Modern · **Solver Badge:** `8 Expansion Packs` · **Source:** [`js/games/explodingkittens.js`](../../js/games/explodingkittens.js)

2P–5P • Base + Imploding, Streaking, Barking, Zombie, Timebomb, Good/Evil, Rage & Aggro/Creepy

---

## Rules & Objective

Play as many action cards as you want, then Draw 1 card to end your turn. Toggle any combination of all 8 expansion packs in the bar: Imploding (face-up undefusable Imploding Kitten, Reverse, Draw Bottom, Feral Cat, Alter Future, Targeted Attack), Streaking (hold 1 Bomb safely, Super Skip, Future 5×, Swap Top/Bottom, Garbage Collection, Catomic Bomb, Mark, Cat Butt Curse), Barking (Barking pair trap, Bury, Tower of Power stash, Share Future, Potluck, Personal Attack), Zombie (Zombie Defuse + Revive dead players, Dig Deeper, Grave Robber, Feed the Dead, Clone), Timebomb & Mobile (3-turn Timebomb + Defuse Timebomb, Annoy, Search top 5, Discard 2, Slap), Good vs. Evil (Armageddon Godcat/Devilcat bluff, Godcat wild, Raising Heck), Rage Mode (Rage Cat steal token, Super Nope, Betrayal), and Aggro & Creepy (Buried Treasure, Flip Four, Draw From Anywhere, Choose Your Fate).

### Table Features
- Interactive rival target picker when multiple opponents are eligible
- Interactive reaction / counter-play window against rival actions
- Toggleable official & variant expansion packs
- Configurable table size (2,3,4,5 players)

## How the AI Works

**Architecture:** Exact Bomb-Risk, Timebomb Countdown, Face-Up Imploding & Peek-Memory EV Solver

- **Game-Theory Optimal (Nash Equilibrium)**: Computes exact mixed-strategy bluffing and calling frequencies so no opponent adjustment can exploit the bot.
- **Combo Decomposition & Tempo Control**: Enumerates all legal multi-card structures (pairs, triples, straights, full houses, bombs) and scores each play by hand-shedding tempo, control retention, and high-card conservation.

### Core Engine & Solver Functions
`renderEKCard()` · `alive()` · `deadSeats()` · `nextAlive()` · `isLethal()` · `topCard()` · `bombProb()` · `canPairCat()`

## Using the Solver Tools

- **Optimal Hint**: Queries `engine.getHint()` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via `engine.botPlayTurn()`.
- **Watch Bots**: Runs all seats automatically at `1×`, `2×`, or `Fast` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
