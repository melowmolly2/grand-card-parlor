# Grand Card Parlor

A collection of **10 classic card games** playable in the browser, each paired with an EV-maximizing or exact combinatorial/Nash bot and a live **Optimal Bot Inspector**.

## Games & Bots
1. **Blackjack**: Finite-shoe card-removal EV DP (Stand, Hit, Double, Split with DAS, Surrender) + Hi-Lo True Count.
2. **Heads-Up Texas Hold’em**: Bayesian action-conditioned range-weighted Monte Carlo equity + direct `$EV` maximization with fold equity.
3. **Kuhn Poker**: Exact analytical Nash Equilibrium ($\alpha \in [0, 1/3]$).
4. **Gin Rummy**: Exact bitmask min-deadwood DFS + full unseen-deck 1-ply expected deadwood & Knock-EV quadrature.
5. **Hearts**: 24-world void-consistent PIMC determinization with multi-trick rollout EV minimization.
6. **Spades**: 24-world void-consistent PIMC determinization with multi-trick contract-EV maximization.
7. **Tiến Lên Miền Nam**: Min-turn combo partitioner (Singles, Pairs, Triples, Straights, Tứ Quý, 3 Đôi Thông) + control-card retention EV.
8. **Video Poker (9/6 Jacks or Better)**: Exhaustive 32-hold combinatorial EV maximizer over all $2^5 = 32$ hold masks.
9. **Baccarat (Punto Banco)**: Live 8-deck shoe-composition EV simulator for Banker, Player, and Tie.
10. **Crazy Eights**: Opponent void-tracking + min-turns chain lookahead and wild-suit EV selection.

## Play Live
[Grand Card Parlor on GitHub Pages](https://melowmolly2.github.io/grand-card-parlor/)
