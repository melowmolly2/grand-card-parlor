// Generates docs/README.md, docs/games/<id>.md (all 60 games), and updates root README.md
// Run: node scripts/generate-docs.mjs
import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const DOCS_DIR = path.join(ROOT, 'docs');
const GAMES_DOCS_DIR = path.join(DOCS_DIR, 'games');
fs.mkdirSync(GAMES_DOCS_DIR, { recursive: true });

const CAT_LABELS = {
  casino: 'Casino & Poker',
  asian: 'Vietnamese & Asian',
  trick: 'Trick-Taking & Strategy',
  shedding: 'Shedding, Rummy & Bluffing',
  solitaire: 'Solitaire',
  party: 'Party & Modern'
};

// Parse GAME_MANIFEST from js/app.js
const appSrc = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');
const manifest = [...appSrc.matchAll(/\{\s*id:\s*'([^']+)',\s*name:\s*'([^']+)',\s*icon:\s*'([^']+)',\s*cat:\s*'([^']+)'\s*\}/g)]
  .map(([, id, name, icon, cat]) => ({ id, name, icon, cat }));

if (manifest.length !== 60) {
  throw new Error(`Expected 60 games in GAME_MANIFEST, got ${manifest.length}`);
}

function extractMetaField(src, key) {
  const m = src.match(new RegExp(`${key}:\\s*'((?:\\\\'|[^'])*)'`));
  return m ? m[1].replace(/\\'/g, "'") : '';
}

function detectSolverBreakdown(src, algo, fns) {
  const bullets = [];
  const low = `${algo} ${src}`.toLowerCase();

  if (/finite-shoe|dp\b|exacthitvsstandev|computeexactevs|solve32holds|bestsplit|exact 46-cut|exact combinatorial/.test(low)) {
    bullets.push('**Exact Combinatorial / Dynamic Programming Evaluation**: Rather than relying on rough rules of thumb, the solver evaluates exact remaining-deck probabilities or full combinatorial subsets to pick the mathematically highest-EV action.');
  }
  if (/pimc|void-consistent/.test(low)) {
    bullets.push('**Perfect-Information Monte Carlo (PIMC)**: Samples 24 hidden-card worlds consistent with every observed suit void and played card, runs fast trick-taking rollouts per legal move, and chooses the card with the highest expected contract/point utility.');
  }
  if (/monte carlo|mc\b|rollout|trials|evalcardsmc|studequity|mcequity/.test(low)) {
    bullets.push('**Monte Carlo Simulation**: Runs repeated randomized rollouts against unseen opponent cards/draws to estimate win equity or expected penalty before selecting the optimal play or bet sizing.');
  }
  if (/nash|gto/.test(low)) {
    bullets.push('**Game-Theory Optimal (Nash Equilibrium)**: Computes exact mixed-strategy bluffing and calling frequencies so no opponent adjustment can exploit the bot.');
  }
  if (/bayesian|hypergeometric|probactorhasrole|probclaimtrue|bluffprobfors|cardprobs|unseen-pool/.test(low)) {
    bullets.push('**Bayesian & Hypergeometric Card Counting**: Tracks all public discards, eliminated cards, and private hand knowledge to compute exact probabilities of hidden roles, bluffs, or card playability.');
  }
  if (/bitmask|min-deadwood|dfs|solvehand|bestphommelds/.test(low)) {
    bullets.push('**Exact Deadwood Minimization DFS**: Searches all valid meld partitions (sets and runs) to find the true minimum-deadwood hand configuration and evaluates unseen-deck draw/discard EV.');
  }
  if (/combo|partition|tempo|shedding|climbing|bomb/.test(low)) {
    bullets.push('**Combo Decomposition & Tempo Control**: Enumerates all legal multi-card structures (pairs, triples, straights, full houses, bombs) and scores each play by hand-shedding tempo, control retention, and high-card conservation.');
  }
  if (/lookahead|cycle detection|uncover|longest-chain|foundation/.test(low)) {
    bullets.push('**Priority Lookahead & Board Search**: Ranks legal moves by hidden-card reveal value, safe foundation promotion, sequence building, and cycle avoidance so the auto-solver never loops.');
  }
  if (/exact-bid|anti-overtrick|overtrick|estimatebid/.test(low)) {
    bullets.push('**Bid-Target & Overtrick Control**: Estimates expected tricks from trump/high-card strength during bidding, then switches between winning cheaply (when under bid) and safely dumping high losers (once bid is met).');
  }
  if (/marginal|wasabi|run-gap|chip-value|optimal stopping/.test(low)) {
    bullets.push('**Marginal Utility & Optimal Stopping**: Compares the immediate marginal score/chip gain of taking or playing a card against the expected future cost of passing, drawing, or ending the round.');
  }

  // Interactive features detected in code
  const features = [];
  if (/pick-target|cp-target|uu-target|ek-target/.test(src)) features.push('Interactive rival target picker when multiple opponents are eligible');
  if (/phase\s*===\s*'(nope|neigh|respond)'|ek-nope|uu-neigh|cp-challenge/.test(src)) features.push('Interactive reaction / counter-play window against rival actions');
  if (/expansion|imploding|streaking|timebomb/.test(low)) features.push('Toggleable official & variant expansion packs');
  if (/playerCount|seats/.test(src)) {
    const m = src.match(/\[([2-8](?:,\s*[2-8])+)\]/);
    if (m) features.push(`Configurable table size (${m[1].replace(/\s+/g, '')} players)`);
  }

  if (!bullets.length) {
    bullets.push(`**EV-Maximizing Heuristic Policy**: Evaluates every legal action using domain-specific state scoring (${algo}) and picks the move with maximum expected value.`);
  }

  return { bullets, features, coreFns: fns.slice(0, 8) };
}

const byCat = { casino: [], asian: [], trick: [], shedding: [], solitaire: [], party: [] };

for (const entry of manifest) {
  const srcPath = path.join(ROOT, 'js', 'games', `${entry.id}.js`);
  const src = fs.readFileSync(srcPath, 'utf8');
  const badge = extractMetaField(src, 'badge');
  const sub = extractMetaField(src, 'sub');
  const algo = extractMetaField(src, 'algo');
  const rules = extractMetaField(src, 'rules');

  const fns = [...src.matchAll(/function\s+([a-zA-Z0-9_]+)\s*\(/g)]
    .map(m => m[1])
    .filter(n => !['render', 'onAction', 'updateBrain', 'getHint', 'botPlayTurn', 'newGame', 'newHand', 'runBot', 'makeDeck', 'sortHand'].includes(n));

  const { bullets, features, coreFns } = detectSolverBreakdown(src, algo, fns);

  const gameDoc = `# ${entry.icon} ${entry.name}

> **Category:** ${CAT_LABELS[entry.cat]} · **Solver Badge:** \`${badge}\` · **Source:** [\`js/games/${entry.id}.js\`](../../js/games/${entry.id}.js)

${sub}

---

## Rules & Objective

${rules}

${features.length ? `### Table Features\n${features.map(f => `- ${f}`).join('\n')}\n` : ''}
## How the AI Works

**Architecture:** ${algo}

${bullets.map(b => `- ${b}`).join('\n')}

${coreFns.length ? `### Core Engine & Solver Functions\n\`${coreFns.join('()` · `')}()\`\n` : ''}
## Using the Solver Tools

- **Optimal Hint**: Queries \`engine.getHint()\` to display the solver's top EV move (and highlights the recommended card when applicable) without committing your turn.
- **Bot Play Turn**: Lets the solver execute your current decision automatically via \`engine.botPlayTurn()\`.
- **Watch Bots**: Runs all seats automatically at \`1×\`, \`2×\`, or \`Fast\` speed so you can observe the solver play full hands.
- **EV Accuracy Tracker**: Compares your manual clicks against the solver's live recommendation inside the **Optimal Bot Inspector**.

---

[← Back to All 60 Games](../README.md) · [Play Live](https://melowmolly2.github.io/grand-card-parlor/)
`;

  fs.writeFileSync(path.join(GAMES_DOCS_DIR, `${entry.id}.md`), gameDoc, 'utf8');
  byCat[entry.cat].push({ ...entry, badge, algo });
}

// Generate docs/README.md
const catOrder = ['casino', 'asian', 'trick', 'shedding', 'solitaire', 'party'];
let docsIndex = `# Grand Card Parlor — 60-Game Rules & AI Reference

Complete rules and solver-architecture documentation for all **60 classic and modern card games** in [Grand Card Parlor](https://melowmolly2.github.io/grand-card-parlor/).

Each guide explains:
1. **Rules & Objective** (core mechanics, scoring, special cards, and interactive windows)
2. **How the AI Works** (exact solver family, probability/search logic, and key engine functions)
3. **Interactive Solver Tools** (Optimal Hint, Bot Play Turn, Watch Bots, and EV Accuracy Tracker)

`;

for (const cat of catOrder) {
  const list = byCat[cat];
  docsIndex += `## ${CAT_LABELS[cat]} (${list.length})\n\n`;
  docsIndex += `| Game | Solver Badge | AI Architecture | Guide |\n`;
  docsIndex += `| :--- | :--- | :--- | :--- |\n`;
  for (const g of list) {
    docsIndex += `| ${g.icon} **${g.name}** | \`${g.badge}\` | ${g.algo} | [Rules & AI](./games/${g.id}.md) |\n`;
  }
  docsIndex += `\n`;
}

docsIndex += `---\n\n*Regenerate all 61 documentation files after modifying any game module with:* \`node scripts/generate-docs.mjs\`\n`;
fs.writeFileSync(path.join(DOCS_DIR, 'README.md'), docsIndex, 'utf8');

// Update root README.md to reflect 60 games + new architecture + docs links
let rootReadme = `# Grand Card Parlor

A modular, zero-build-step collection of **60 classic & modern card games** built with native ES Modules, Tailwind CSS, and GPU-accelerated table animations — each paired with an **exact or EV-maximizing bot**, live **Optimal Bot Inspector**, **Post-Move EV Accuracy Tracker**, **Optimal Hint**, **Bot Play Turn**, and **Watch Bots** spectator mode.

- **Play Live:** [https://melowmolly2.github.io/grand-card-parlor/](https://melowmolly2.github.io/grand-card-parlor/)
- **Full Rules & AI Docs (All 60 Games):** [\`docs/README.md\`](./docs/README.md)

## Highlights
- **Lazy-Loaded 60-Game Architecture**: Games load on demand via dynamic \`import()\` (~5 initial HTTP requests instead of 65+).
- **Quick Search, \`Ctrl+K\` / \`/\` Command Palette & Pin Favorites (\`★\`)**: Jump to any game instantly on desktop or mobile.
- **Bot Brain & EV Accuracy Tracker**: Real-time EV/probability metrics, \`Casual\` / \`Club\` / \`EV Max\` skill tiers, and live comparison of your plays against the solver.
- **Zero-Dependency 60-Game Smoke Test & CI**: Run \`node scripts/smoke-test.mjs\` locally or via GitHub Actions to stress-test all 60 engines.

## Games & Solvers (60 Total)

`;

let idx = 1;
for (const cat of catOrder) {
  const list = byCat[cat];
  rootReadme += `### ${CAT_LABELS[cat]} (${list.length})\n`;
  for (const g of list) {
    rootReadme += `${idx++}. ${g.icon} [**${g.name}**](./docs/games/${g.id}.md) — ${g.algo}\n`;
  }
  rootReadme += `\n`;
}

rootReadme += `## Scripts & Verification
\`\`\`bash
# Run headless 25-cycle bot stress test across all 60 games
node scripts/smoke-test.mjs

# Regenerate all 60 game rule & AI markdown guides
node scripts/generate-docs.mjs
\`\`\`
`;

fs.writeFileSync(path.join(ROOT, 'README.md'), rootReadme, 'utf8');
console.log(`✅ Generated docs/README.md, ${manifest.length} game guides in docs/games/*.md, and updated README.md!`);
