# Grand Card Parlor — 60-Game Rules & AI Reference

Complete rules and solver-architecture documentation for all **60 classic and modern card games** in [Grand Card Parlor](https://melowmolly2.github.io/grand-card-parlor/).

Each guide explains:
1. **Rules & Objective** (core mechanics, scoring, special cards, and interactive windows)
2. **How the AI Works** (exact solver family, probability/search logic, and key engine functions)
3. **Interactive Solver Tools** (Optimal Hint, Bot Play Turn, Watch Bots, and EV Accuracy Tracker)

## Casino & Poker (12)

| Game | Solver Badge | AI Architecture | Guide |
| :--- | :--- | :--- | :--- |
| 🃏 **Blackjack** | `Finite-Shoe EV DP` | Finite-Shoe Removal DP + Hi-Lo True Count | [Rules & AI](./games/blackjack.md) |
| ♠️ **Texas Hold’em** | `Multi-Way $EV Solver` | Multi-Way Monte Carlo Equity + Fold-Equity / Multi-Sizing $EV Maximization (2P–8P) | [Rules & AI](./games/holdem.md) |
| ⚡ **Short Deck (6+)** | `6+ Hold'em EV` | 6+ Multi-Way Monte Carlo Equity (400 trials) + $EV Maximization | [Rules & AI](./games/shortdeck.md) |
| 💎 **Omaha Hold’em (PLO)** | `Multi-Way 60-Combo PLO` | Exact 60-Combo PLO Evaluator + Multi-Way Monte Carlo Equity & Pot-Odds EV (2P–6P) | [Rules & AI](./games/omaha.md) |
| 🃏 **5-Card Draw** | `32-Mask Draw EV` | 32-Subset Discard-EV Monte Carlo Solver + Post-Draw Showdown EV | [Rules & AI](./games/fivecarddraw.md) |
| 🎩 **7-Card Stud** | `Upcard-Aware MC` | Dead-Upcard-Aware Monte Carlo 7-Card Equity (320 trials) + $EV Solver | [Rules & AI](./games/sevenstud.md) |
| 🐉 **Pai Gow Poker** | `Exact 21-Split Solver` | Exhaustive 21-Partition House-Way & Expected-Score Maximizer | [Rules & AI](./games/paigow.md) |
| 🏝️ **Caribbean Stud** | `Exact Call/Fold EV` | Monte Carlo Call-vs-Fold Exact Payout EV (500 trials vs Dealer Upcard) | [Rules & AI](./games/caribbean.md) |
| ⚖️ **Kuhn Poker** | `Exact Nash GTO` | Analytical Nash Equilibrium (α ∈ [0, 1/3]) | [Rules & AI](./games/kuhn.md) |
| 🎰 **Video Poker** | `Exact 32-Hold EV` | Exact Combinatorial 32-Hold EV Maximizer | [Rules & AI](./games/videopoker.md) |
| 🎰 **Three Card Poker** | `Exact Q-6-4 Solver` | Exact Combinatorial Three-Card Poker EV Solver (Optimal Q-6-4 Play Threshold) | [Rules & AI](./games/threecard.md) |
| 💎 **Baccarat** | `Live Shoe EV` | 8-Deck Live Shoe Composition EV Simulator | [Rules & AI](./games/baccarat.md) |

## Vietnamese & Asian (12)

| Game | Solver Badge | AI Architecture | Guide |
| :--- | :--- | :--- | :--- |
| 🐉 **Tiến Lên** | `Combo-Turns EV` | Min-Turn Combo Partition + Control-Card EV (2P–4P) | [Rules & AI](./games/tienlen.md) |
| 🐉 **Tiến Lên Miền Bắc** | `Strict Suit/Color AI` | Strict Northern Combo Partitioner & Tempo Shedding Heuristic | [Rules & AI](./games/tienlenmb.md) |
| 🎴 **Phỏm (Tá Lả)** | `Deadwood DFS + EV` | Exact Bitmask Min-Deadwood DFS + Unseen-Deck Eat/Discard EV + Feed Avoidance (2P–4P) | [Rules & AI](./games/phom.md) |
| 🐉 **Mậu Binh (Chinese Poker)** | `Partition EV Solver` | Structured 13-Card Partition Solver maximizing Expected Chi Wins (2P / 3P / 4P) | [Rules & AI](./games/maubinh.md) |
| 🌪️ **Sâm Lốc** | `Tempo & Báo Sâm EV` | Tempo / Control EV Solver + Opening Báo Sâm Unstoppable-Line Probability (2P–5P) | [Rules & AI](./games/samloc.md) |
| 🧧 **Xì Dách** | `Exact Vietnamese DP` | Exact Composition-Dependent Finite-Deck DP (Ngũ Linh 5-card ≤ 21 & 16-pt Floor) | [Rules & AI](./games/xidach.md) |
| 🀄 **Big Two (Đại Lão Nhị)** | `5-Card Combo EV` | Combo-Decomposition & Tempo EV Solver (5-Card Poker Hierarchy + 2♠ Control) | [Rules & AI](./games/bigtwo.md) |
| 🔥 **Liêng (3-Card)** | `Multi-Way 3-Card EV` | Multi-Way 3-Card Equity + Pot-Odds / Bluff-Frequency EV Solver (2P–8P) | [Rules & AI](./games/lieng.md) |
| 🧧 **Ba Cây (Bài Cào)** | `Exact 36-Card Odds` | Exact 36-Card Finite-Deck Multi-Way Win Probability Calculator | [Rules & AI](./games/bacay.md) |
| 👑 **Đấu Địa Chủ** | `Landlord 1v2 AI` | 1v2 Cooperative Peasant vs Landlord Combo-Shedding & Bomb-Preservation Solver | [Rules & AI](./games/doudizhu.md) |
| 🌸 **Koi-Koi (Hanafuda)** | `Yaku & Koi-Koi EV` | Yaku-Completion EV & Koi-Koi Risk-Reward Optimizer | [Rules & AI](./games/koikoi.md) |
| 🐉 **Tichu** | `Partnership Climbing EV` | Partnership Combo-Climbing, Trick-Control & Tichu EV Solver | [Rules & AI](./games/tichu.md) |

## Trick-Taking & Strategy (10)

| Game | Solver Badge | AI Architecture | Guide |
| :--- | :--- | :--- | :--- |
| ♥️ **Hearts** | `PIMC Rollout EV` | PIMC (24 Void-Consistent Worlds × Multi-Trick EV) | [Rules & AI](./games/hearts.md) |
| ♠️ **Spades** | `PIMC Contract EV` | PIMC (24 Void-Consistent Worlds × Contract EV) | [Rules & AI](./games/spades.md) |
| ⚜️ **Euchre** | `24-World Bower PIMC` | 24-World Void-Consistent PIMC + Right/Left Bower Bidding & Rollout Policy | [Rules & AI](./games/euchre.md) |
| 🌉 **Minibridge** | `24-World PIMC` | 24-World Void-Consistent PIMC Trick-Taking Solver (Declarer + Dummy Control) | [Rules & AI](./games/bridge.md) |
| 🎯 **Oh Hell** | `Exact-Bid PIMC` | Void-Consistent PIMC Targeting Exact Remaining Tricks (Anti-Overtrick Control, 3P–6P) | [Rules & AI](./games/ohhell.md) |
| 📌 **Cribbage** | `Exact 15-Discard EV` | Exact 46-Cut Discard-EV Integrator + Pegging Point Maximizer | [Rules & AI](./games/cribbage.md) |
| ⚜️ **Belote / Coinche** | `Trump-Point AI` | Partnership Point-Value & Trump-Control Trick Solver | [Rules & AI](./games/belote.md) |
| 🦅 **Skat** | `3P Jack-Trump AI` | Skat Soloist-vs-Defenders Point-Value & Jack-Control Solver | [Rules & AI](./games/skat.md) |
| 🎺 **Pinochle** | `Meld + Counter AI` | Meld-Point Evaluator + Counter-Tracking Trick Solver | [Rules & AI](./games/pinochle.md) |
| 🧙 **Wizard** | `Exact-Bid Trick EV` | Trump-Adjusted Exact-Bid & Overtrick-Avoidance EV Solver | [Rules & AI](./games/wizard.md) |

## Shedding, Rummy & Bluffing (8)

| Game | Solver Badge | AI Architecture | Guide |
| :--- | :--- | :--- | :--- |
| 🍸 **Gin Rummy** | `Exact Deck-EV Solver` | Exact Min-Deadwood DFS + Full Unseen-Deck EV | [Rules & AI](./games/gin.md) |
| 🛡️ **Durak (Podkidnoy)** | `Hand-Cost EV Solver` | Hand-Cost EV Solver (2P–6P Clockwise Attack-Defend & Trump Conservation) | [Rules & AI](./games/durak.md) |
| 8️⃣ **Crazy Eights** | `Multi-Seat Deck EV` | Remaining-Deck EV & Dominant-Suit Control Solver (2P / 3P / 4P / 6P) | [Rules & AI](./games/crazy8.md) |
| 🌈 **UNO** | `Deck-EV & Color Control` | Remaining-Deck EV + Color-Control & Attack-Timing Solver (2P–8P) | [Rules & AI](./games/uno.md) |
| 👑 **President (Daifugō)** | `Revolution & Tempo EV` | Tempo & Pair-Preservation EV Solver (Revolution-Aware Rank Inversion, 2P–6P) | [Rules & AI](./games/president.md) |
| 🤥 **Cheat / BS (Nói Dối)** | `Bayesian Bluff AI` | Card-Counting Bayesian Bluff-Probability & Penalty-Pile EV Solver | [Rules & AI](./games/cheat.md) |
| 📚 **Rummy 500** | `Meld-EV Solver` | Set/Run Meld Extractor & Deadwood Minimization Solver | [Rules & AI](./games/rummy500.md) |
| 🧺 **Canasta** | `Wild-Meld EV` | Canasta Wild-Card Allocation & 7-Card Bonus Maximizer | [Rules & AI](./games/canasta.md) |

## Solitaire (6)

| Game | Solver Badge | AI Architecture | Guide |
| :--- | :--- | :--- | :--- |
| 🏔️ **Klondike Solitaire** | `Lookahead Auto-Solver` | Priority Lookahead Solver (Safe Foundation Promotion, Hidden-Card Reveal Maximization & Cycle Detection) | [Rules & AI](./games/klondike.md) |
| 🧩 **FreeCell** | `Best-First Solver` | Priority Best-First Lookahead Auto-Solver (Safe Foundation Promotion + Buried-Card Uncovering) | [Rules & AI](./games/freecell.md) |
| 🕷️ **Spider Solitaire** | `Sequence Lookahead Bot` | Lookahead Sequence-Building & Hidden-Card Reveal Solver | [Rules & AI](./games/spider.md) |
| ⛰️ **TriPeaks Solitaire** | `Streak DFS Solver` | Bounded Depth-First Longest-Chain & Peak-Uncover Lookahead Solver | [Rules & AI](./games/tripeaks.md) |
| 🔺 **Pyramid Solitaire** | `Sum-13 Solver` | Pyramid Pair-Removal & Uncover-Priority Solver | [Rules & AI](./games/pyramid.md) |
| 🏔️ **Yukon Solitaire** | `Stack-Move Solver` | Foundation-Priority & Hidden-Card Uncover Heuristic Solver | [Rules & AI](./games/yukon.md) |

## Party & Modern (12)

| Game | Solver Badge | AI Architecture | Guide |
| :--- | :--- | :--- | :--- |
| 💣 **Exploding Kittens** | `8 Expansion Packs` | Exact Bomb-Risk, Timebomb Countdown, Face-Up Imploding & Peek-Memory EV Solver | [Rules & AI](./games/explodingkittens.md) |
| 💌 **Love Letter** | `Bayesian Deduction AI` | Card-Counting Unseen-Pool Probability & Expected-Elimination Solver | [Rules & AI](./games/loveletter.md) |
| 🗡️ **Coup** | `Bluff & Challenge EV` | Role-Probability Bluff, Challenge & Influence-Preservation EV Solver | [Rules & AI](./games/coup.md) |
| 🍣 **Sushi Go!** | `Marginal-EV Draft AI` | Marginal Set-Completion & Wasabi Multiplier Drafting EV Solver | [Rules & AI](./games/sushigo.md) |
| 🐂 **6 Nimmt! (Take 6!)** | `Minimax-EV Row AI` | 64-Rollout Monte Carlo Simultaneous-Reveal Bullhead EV Solver | [Rules & AI](./games/take6.md) |
| 🙅 **No Thanks!** | `Run-EV Auction AI` | Marginal Run-Gap & Chip-Value EV Solver | [Rules & AI](./games/nothanks.md) |
| 💀 **Skull** | `Bluff-Bayes AI` | Hypergeometric Skull-Trap & Bluff-Frequency Solver | [Rules & AI](./games/skull.md) |
| 🪳 **Cockroach Poker** | `Bluff-Call EV AI` | Bayesian Claim-Credibility & Penalty-Count EV Solver | [Rules & AI](./games/cockroach.md) |
| 🎪 **SCOUT** | `Combo-Window AI` | Contiguous Set/Run Window & Scout-Insertion EV Solver | [Rules & AI](./games/scout.md) |
| 🦙 **L.A.M.A.** | `Quit-EV Solver` | Optimal Stopping & Unique-Rank Penalty EV Solver | [Rules & AI](./games/lama.md) |
| 🦄 **Unstable Unicorns** | `Stable-EV + Neigh AI` | Stable-Progress Tempo & Neigh-Threat EV Solver | [Rules & AI](./games/unstableunicorns.md) |
| 🎆 **Hanabi** | `Bayesian Clue AI` | Exact Bayesian Clue-Inference & Playability Probability Solver | [Rules & AI](./games/hanabi.md) |

---

*Regenerate all 61 documentation files after modifying any game module with:* `node scripts/generate-docs.mjs`
