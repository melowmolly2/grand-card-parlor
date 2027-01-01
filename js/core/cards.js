// Shared card primitives, rendering, poker hand evaluator, and PIMC determinizer
export const SUITS = ['S', 'H', 'D', 'C'];
export const SUIT_SYM = { S: '♠', H: '♥', D: '♦', C: '♣' };
export const SUIT_ORDER = { C: 0, D: 1, S: 2, H: 3 };
export const RANK_LABEL = { 2:'2',3:'3',4:'4',5:'5',6:'6',7:'7',8:'8',9:'9',10:'10',11:'J',12:'Q',13:'K',14:'A' };

export function makeDeck(decks = 1, minRank = 2) {
  const out = [];
  let uid = 0;
  for (let d = 0; d < decks; d++) {
    for (const s of SUITS) {
      for (let r = minRank; r <= 14; r++) {
        out.push({ r, s, id: `${r}${s}_${uid++}` });
      }
    }
  }
  return shuffle(out);
}

export function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function cardKey(c) { return `${c.r}${c.s}`; }
export function cardName(c) { return `${RANK_LABEL[c.r]}${SUIT_SYM[c.s]}`; }
export function isRed(c) { return c.s === 'H' || c.s === 'D'; }

export function sortHandBySuit(hand) {
  return hand.slice().sort((a, b) => (SUIT_ORDER[a.s] - SUIT_ORDER[b.s]) || (a.r - b.r));
}

export function sortHandByRank(hand) {
  return hand.slice().sort((a, b) => (a.r - b.r) || (SUIT_ORDER[a.s] - SUIT_ORDER[b.s]));
}

export function renderCard(c, opts = {}) {
  const { faceDown = false, small = false, playable = false, selected = false, dim = false, hint = false, action = '', idx = '', extra = '' } = opts;
  const cls = ['playing-card'];
  if (small) cls.push('card-sm');
  if (faceDown) {
    cls.push('card-back');
    return `<div class="${cls.join(' ')}" ${action ? `data-action="${action}" data-idx="${idx}"` : ''} ${extra}></div>`;
  }
  cls.push(isRed(c) ? 'card-red' : 'card-black');
  if (playable) cls.push('card-playable');
  if (selected) cls.push('card-selected');
  if (dim) cls.push('card-dim');
  if (hint) cls.push('card-hint');
  const rk = RANK_LABEL[c.r];
  const sy = SUIT_SYM[c.s];
  const cornerSize = small ? 'text-[11px] leading-none' : 'text-xs leading-none';
  const centerSize = small ? 'text-xl' : 'text-2xl sm:text-3xl';
  return `
    <div class="${cls.join(' ')}" ${action ? `data-action="${action}" data-idx="${idx}"` : ''} ${extra} title="${rk}${sy}">
      <div class="${cornerSize} font-bold flex flex-col items-center w-fit">
        <span>${rk}</span><span>${sy}</span>
      </div>
      <div class="absolute inset-0 flex items-center justify-center pointer-events-none ${centerSize} opacity-90">${sy}</div>
      <div class="${cornerSize} font-bold flex flex-col items-center w-fit self-end rotate-180">
        <span>${rk}</span><span>${sy}</span>
      </div>
    </div>
  `;
}

// Void-consistent opponent hand sampler for 4-player PIMC trick-taking games
export function sampleVoidConsistentHands(mySeat, myHand, handSizes, playedSet, voids, minRank = 2, validSuits = SUITS) {
  const unseen = [];
  for (const s of validSuits) for (let r = minRank; r <= 14; r++) {
    const k = `${r}${s}`;
    if (!playedSet.has(k) && !myHand.some(c => cardKey(c) === k)) unseen.push({ r, s });
  }
  const others = [0, 1, 2, 3].filter(s => s !== mySeat);

  for (let attempt = 0; attempt < 12; attempt++) {
    const pool = shuffle(unseen);
    const res = [[], [], [], []];
    res[mySeat] = myHand.slice();
    let ok = true;
    for (const c of pool) {
      const cands = others.filter(s => res[s].length < handSizes[s] && !voids[s].has(c.s));
      if (!cands.length) { ok = false; break; }
      const pick = cands[Math.floor(Math.random() * cands.length)];
      res[pick].push(c);
    }
    if (ok) return res;
  }
  const pool = shuffle(unseen);
  const res = [[], [], [], []];
  res[mySeat] = myHand.slice();
  let p = 0;
  for (const s of others) {
    res[s] = pool.slice(p, p + handSizes[s]);
    p += handSizes[s];
  }
  return res;
}

// Shared 5-card & 3-card Poker Evaluators (used by Hold'em and Mậu Binh)
export const POKER_NAMES = ['High Card','One Pair','Two Pair','Three of a Kind','Straight','Flush','Full House','Four of a Kind','Straight Flush'];

export function evalPoker5(cards) {
  const ranks = cards.map(c => c.r).sort((a, b) => b - a);
  const flush = cards.every(c => c.s === cards[0].s);
  let straight = false, straightHigh = ranks[0];
  const uniq = [...new Set(ranks)];
  if (uniq.length === 5) {
    if (ranks[0] - ranks[4] === 4) { straight = true; straightHigh = ranks[0]; }
    else if (ranks[0] === 14 && ranks[1] === 5 && ranks[4] === 2) { straight = true; straightHigh = 5; }
  }
  const freq = {};
  for (const r of ranks) freq[r] = (freq[r] || 0) + 1;
  const groups = Object.entries(freq).map(([r, cnt]) => ({ r: Number(r), cnt })).sort((a, b) => b.cnt - a.cnt || b.r - a.r);

  let cat = 0, tie = ranks;
  if (straight && flush) { cat = 8; tie = [straightHigh]; }
  else if (groups[0].cnt === 4) { cat = 7; tie = [groups[0].r, groups[1].r]; }
  else if (groups[0].cnt === 3 && groups[1].cnt === 2) { cat = 6; tie = [groups[0].r, groups[1].r]; }
  else if (flush) { cat = 5; tie = ranks; }
  else if (straight) { cat = 4; tie = [straightHigh]; }
  else if (groups[0].cnt === 3) { cat = 3; tie = [groups[0].r, groups[1].r, groups[2].r]; }
  else if (groups[0].cnt === 2 && groups[1].cnt === 2) { cat = 2; tie = [groups[0].r, groups[1].r, groups[2].r]; }
  else if (groups[0].cnt === 2) { cat = 1; tie = [groups[0].r, groups[1].r, groups[2].r, groups[3].r]; }

  let score = cat * Math.pow(15, 5);
  for (let i = 0; i < tie.length; i++) score += tie[i] * Math.pow(15, 4 - i);
  return { score, cat, name: POKER_NAMES[cat] };
}

export function evalPoker3(cards) {
  const ranks = cards.map(c => c.r).sort((a, b) => b - a);
  const freq = {};
  for (const r of ranks) freq[r] = (freq[r] || 0) + 1;
  const groups = Object.entries(freq).map(([r, cnt]) => ({ r: Number(r), cnt })).sort((a, b) => b.cnt - a.cnt || b.r - a.r);
  let cat = 0, tie = ranks;
  if (groups[0].cnt === 3) { cat = 3; tie = [groups[0].r, 0, 0]; }
  else if (groups[0].cnt === 2) { cat = 1; tie = [groups[0].r, groups[1].r, 0]; }
  let score = cat * Math.pow(15, 5) + tie[0] * Math.pow(15, 4) + (tie[1] || 0) * Math.pow(15, 3) + (tie[2] || 0) * Math.pow(15, 2);
  return { score, cat, name: POKER_NAMES[cat] };
}
