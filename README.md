# Grand Card Parlor

A collection of 6 classic card games playable in the browser, each paired with an EV-maximizing or exact Nash bot and a live **Optimal Bot Inspector**.

## Games & Bots
- **Blackjack**: Finite-shoe card-removal EV DP (Stand, Hit, Double, Split with DAS, Surrender) + Hi-Lo True Count.
- **Heads-Up Texas Hold’em**: Bayesian action-conditioned range-weighted Monte Carlo equity + direct `$EV` maximization (with fold equity) across Fold, Check/Call, Half-Pot, Pot, and All-In.
- **Kuhn Poker**: Exact analytical Nash Equilibrium ($\alpha \in [0, 1/3]$).
- **Gin Rummy**: Exact bitmask min-deadwood DFS + full unseen-deck 1-ply expected deadwood for Stock vs. Discard draws, discard selection, and Knock-EV quadrature.
- **Hearts**: 24-world void-consistent PIMC determinization with multi-trick rollout EV minimization (including Shoot-the-Moon swings).
- **Spades**: 24-world void-consistent PIMC determinization with multi-trick contract-EV maximization (Nil cover, bid completion, and bag avoidance).

## Play Live
[Grand Card Parlor on GitHub Pages](https://melowmolly2.github.io/grand-card-parlor/)
