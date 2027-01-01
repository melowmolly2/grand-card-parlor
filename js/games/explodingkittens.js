// Exploding Kittens — Base + All 4 Expansions (Imploding, Streaking, Barking, Zombie Kittens)
import { Sound } from '../core/sound.js';
import { shuffle } from '../core/cards.js';
import {
  recordResult, pushLog, clearHint, renderActiveGame, setBrainMetrics,
  renderOvalTable, animateDeal, animateCardFlight, triggerTableShake
} from '../core/ui.js';

export const meta = {
  id: 'explodingkittens',
  name: 'Exploding Kittens',
  icon: '💣',
  badge: 'All 4 Expansions',
  sub: '2P–5P • Base + Imploding, Streaking, Barking & Zombie Kittens',
  algo: 'Exact Bomb-Risk, Face-Up Imploding & Peek-Memory EV Solver',
  rules: 'Play as many action cards as you want, then Draw 1 card to end your turn. Toggle any combination of the 4 official expansion packs in the bar: Imploding Kittens (face-up undefusable Imploding Kitten, Reverse, Draw from Bottom, Feral Cat, Alter Future, Targeted Attack), Streaking Kittens (secretly hold 1 Bomb, Super Skip, See Future 5×, Swap Top/Bottom, Garbage Collection, Catomic Bomb, Mark, Curse of the Cat Butt), Barking Kittens (Barking pair trap, Bury, Tower of Power stash, Share Future, Potluck, Personal Attack), and Zombie Kittens (Zombie Defuse + Revive dead players, Dig Deeper, Grave Robber, Feed the Dead, Clone).'
};

export const engine = (() => {
  const CARDS = {
    // Base Game
    bomb:           { name: 'Exploding Kitten', icon: '💣', pack: 'base',      bg: 'from-rose-600 to-red-900 border-rose-400 text-white', desc: 'Explode unless Defused!' },
    defuse:         { name: 'Defuse',           icon: '🔧', pack: 'base',      bg: 'from-emerald-500 to-teal-800 border-emerald-300 text-white', desc: 'Save & re-insert Bomb' },
    attack:         { name: 'Attack (2×)',      icon: '⚡', pack: 'base',      bg: 'from-amber-500 to-orange-700 border-amber-300 text-slate-950', desc: 'End turn, next takes 2' },
    skip:           { name: 'Skip',             icon: '⏭️', pack: 'base',      bg: 'from-sky-500 to-blue-700 border-sky-300 text-white', desc: 'End turn without draw' },
    future:         { name: 'See Future 3×',    icon: '🔮', pack: 'base',      bg: 'from-fuchsia-500 to-purple-800 border-fuchsia-300 text-white', desc: 'Peek top 3 deck cards' },
    shuffle:        { name: 'Shuffle',          icon: '🔀', pack: 'base',      bg: 'from-indigo-500 to-slate-800 border-indigo-300 text-white', desc: 'Shuffle the draw pile' },
    favor:          { name: 'Favor',            icon: '🎁', pack: 'base',      bg: 'from-pink-500 to-rose-700 border-pink-300 text-white', desc: 'Steal a card from rival' },
    nope:           { name: 'Nope',             icon: '🚫', pack: 'base',      bg: 'from-red-700 to-slate-900 border-red-400 text-white', desc: 'Cancel an action card' },
    taco:           { name: 'Taco Cat',         icon: '🌮', pack: 'base',      bg: 'from-yellow-300 to-amber-500 border-yellow-200 text-slate-950', desc: 'Pair = Steal random' },
    melon:          { name: 'Cattermelon',      icon: '🍉', pack: 'base',      bg: 'from-lime-400 to-emerald-600 border-lime-200 text-slate-950', desc: 'Pair = Steal random' },
    beard:          { name: 'Beard Cat',        icon: '🧔', pack: 'base',      bg: 'from-orange-300 to-amber-600 border-orange-200 text-slate-950', desc: 'Pair = Steal random' },

    // Imploding Kittens
    imploding_down: { name: 'Imploding (Down)', icon: '🌀', pack: 'imploding', bg: 'from-violet-600 to-purple-950 border-violet-300 text-white', desc: 'Flips face-up into deck' },
    imploding_up:   { name: 'Imploding (UP!)',  icon: '☄️', pack: 'imploding', bg: 'from-fuchsia-600 to-rose-950 border-fuchsia-300 text-white', desc: 'Cannot be Defused!' },
    reverse:        { name: 'Reverse',          icon: '🔄', pack: 'imploding', bg: 'from-cyan-500 to-blue-800 border-cyan-300 text-white', desc: 'Flip direction & skip' },
    draw_bottom:    { name: 'Draw Bottom',      icon: '⬇️', pack: 'imploding', bg: 'from-teal-500 to-emerald-800 border-teal-300 text-white', desc: 'Draw bottom card' },
    feral:          { name: 'Feral Cat',        icon: '🐾', pack: 'imploding', bg: 'from-amber-400 to-yellow-600 border-amber-200 text-slate-950', desc: 'Wild Cat for pairs' },
    alter3:         { name: 'Alter Future 3×',  icon: '✨', pack: 'imploding', bg: 'from-purple-500 to-indigo-800 border-purple-300 text-white', desc: 'Peek & reorder top 3' },
    target_attack:  { name: 'Targeted Attack',  icon: '🎯', pack: 'imploding', bg: 'from-orange-500 to-red-700 border-orange-300 text-white', desc: 'Pick rival to take 2×' },

    // Streaking Kittens
    streaking:      { name: 'Streaking Cat',    icon: '🏃', pack: 'streaking', bg: 'from-pink-400 to-fuchsia-700 border-pink-200 text-white', desc: 'Hold 1 Bomb safely!' },
    super_skip:     { name: 'Super Skip',       icon: '⏩', pack: 'streaking', bg: 'from-blue-500 to-indigo-800 border-blue-300 text-white', desc: 'End ALL owed turns' },
    future5:        { name: 'See Future 5×',    icon: '🔭', pack: 'streaking', bg: 'from-violet-500 to-fuchsia-800 border-violet-300 text-white', desc: 'Peek top 5 deck cards' },
    swap_tb:        { name: 'Swap Top/Bot',     icon: '↕️', pack: 'streaking', bg: 'from-slate-500 to-slate-800 border-slate-300 text-white', desc: 'Swap top & bottom' },
    garbage:        { name: 'Garbage Coll.',    icon: '🗑️', pack: 'streaking', bg: 'from-lime-600 to-emerald-900 border-lime-300 text-white', desc: 'All put 1 card in deck' },
    catomic:        { name: 'Catomic Bomb',     icon: '☢️', pack: 'streaking', bg: 'from-yellow-500 to-red-800 border-yellow-300 text-slate-950', desc: 'Put ALL Bombs on top!' },
    mark:           { name: 'Mark',             icon: '👁️', pack: 'streaking', bg: 'from-amber-600 to-stone-800 border-amber-300 text-white', desc: 'Reveal a rival card' },
    curse:          { name: 'Cat Butt Curse',   icon: '🙈', pack: 'streaking', bg: 'from-stone-600 to-neutral-900 border-stone-400 text-white', desc: 'Blind rival next turn' },

    // Barking Kittens
    barking:        { name: 'Barking Kitten',   icon: '🐶', pack: 'barking',   bg: 'from-amber-500 to-yellow-800 border-amber-300 text-slate-950', desc: 'Match = rival explodes' },
    alter_now:      { name: 'Alter Future NOW', icon: '⚡', pack: 'barking',   bg: 'from-fuchsia-600 to-violet-900 border-fuchsia-300 text-white', desc: 'Reorder top 3 cards' },
    bury:           { name: 'Bury',             icon: '🕳️', pack: 'barking',   bg: 'from-amber-700 to-stone-900 border-amber-400 text-white', desc: 'Draw top & hide in deck' },
    personal_attack:{ name: 'Personal Attack',  icon: '🔥', pack: 'barking',   bg: 'from-red-500 to-orange-800 border-red-300 text-white', desc: 'Take 3 turns yourself' },
    share_future:   { name: 'Share Future',     icon: '🤝', pack: 'barking',   bg: 'from-purple-600 to-pink-800 border-purple-300 text-white', desc: 'Reorder & show next' },
    potluck:        { name: 'Potluck',          icon: '🍲', pack: 'barking',   bg: 'from-emerald-600 to-green-900 border-emerald-300 text-white', desc: 'Each puts 1 card on top' },
    tower:          { name: 'Tower of Power',   icon: '🏰', pack: 'barking',   bg: 'from-yellow-400 to-amber-700 border-yellow-200 text-slate-950', desc: '6-card anti-steal stash' },

    // Zombie Kittens
    zombie:         { name: 'Zombie Kitten',    icon: '🧟', pack: 'zombie',    bg: 'from-lime-500 to-green-900 border-lime-300 text-slate-950', desc: 'Defuse + Revive dead!' },
    feed_dead:      { name: 'Feed the Dead',    icon: '🧠', pack: 'zombie',    bg: 'from-emerald-700 to-slate-900 border-emerald-400 text-white', desc: 'Give 1 card to dead' },
    grave_robber:   { name: 'Grave Robber',     icon: '⚰️', pack: 'zombie',    bg: 'from-slate-600 to-zinc-900 border-slate-400 text-white', desc: 'Loot discard / dead' },
    dig_deeper:     { name: 'Dig Deeper',       icon: '⛏️', pack: 'zombie',    bg: 'from-cyan-600 to-teal-900 border-cyan-300 text-white', desc: 'Peek top: keep or 2nd' },
    clone:          { name: 'Clone',            icon: '🧬', pack: 'zombie',    bg: 'from-indigo-500 to-fuchsia-800 border-indigo-300 text-white', desc: 'Copy last discard card' }
  };

  const CAT_TYPES = new Set(['taco', 'melon', 'beard', 'feral']);
  const PASSIVE_ONLY = new Set(['bomb', 'defuse', 'zombie', 'nope', 'streaking']);
  const PACK_LIST = [
    { key: 'imploding', label: 'Imploding', icon: '🌀' },
    { key: 'streaking', label: 'Streaking', icon: '🏃' },
    { key: 'barking',   label: 'Barking',   icon: '🐶' },
    { key: 'zombie',    label: 'Zombie',    icon: '🧟' }
  ];

  function renderEKCard(type, opts = {}) {
    const info = CARDS[type] || CARDS.skip;
    const sz = opts.small ? 'w-14 h-20 text-[9px]' : 'w-20 h-28 sm:w-24 sm:h-32 text-[10px]';
    const blinded = opts.blind;
    const bg = blinded ? 'from-stone-700 to-stone-950 border-stone-500 text-stone-300' : info.bg;
    return `<button ${opts.action ? `data-action="${opts.action}" data-idx="${opts.idx}"` : ''} class="${sz} rounded-xl bg-gradient-to-b ${bg} border-2 p-1.5 flex flex-col items-center justify-between shadow-lg ${opts.playable ? 'hover:-translate-y-2 cursor-pointer transition' : 'opacity-90'}">
      <div class="font-black leading-tight text-center truncate w-full">${blinded ? '???' : info.name}</div>
      <div class="${opts.small ? 'text-xl' : 'text-3xl'} leading-none">${blinded ? '🙈' : info.icon}</div>
      <div class="text-[8px] leading-tight text-center opacity-90">${opts.small ? '' : (blinded ? 'Blinded!' : info.desc)}</div>
    </button>`;
  }

  let state = {
    playerCount: 4,
    exp: { imploding: true, streaking: true, barking: true, zombie: true },
    seats: [],
    deck: [],
    discard: [],
    turn: 0,
    dir: 1,
    turnsLeft: 1,
    phase: 'idle', // idle | play | reinsert | alter | dig | target | done
    reinsertCard: 'bomb',
    reinsertSource: 'defuse',
    alterCount: 3,
    alterShare: false,
    digCard: null,
    barkingOwner: -1,
    peek: null,
    status: 'Click Deal Game to play Exploding Kittens!',
    timer: null
  };

  function alive() { return state.seats.filter(s => !s.dead); }
  function deadSeats() { return state.seats.filter(s => s.dead); }
  function nextAlive(from, dir = state.dir) {
    const n = state.seats.length;
    for (let k = 1; k <= n; k++) {
      const i = ((from + k * dir) % n + n) % n;
      if (!state.seats[i].dead) return i;
    }
    return 0;
  }

  function isLethal(card) {
    return card === 'bomb' || card === 'imploding_up';
  }

  function topCard() {
    return state.deck.length ? state.deck[state.deck.length - 1] : null;
  }

  function bombProb(seatIdx = 0) {
    if (!state.deck.length) return 0;
    if (topCard() === 'imploding_up') return 1;
    const s = state.seats[seatIdx];
    const hasStreakingSlot = s && s.hand.includes('streaking') && !s.hand.includes('bomb');
    const lethalCount = state.deck.filter(c => c === 'imploding_up' || (c === 'bomb' && !hasStreakingSlot)).length;
    return lethalCount / state.deck.length;
  }

  function canPairCat(hand, idx) {
    const t = hand[idx];
    if (!CAT_TYPES.has(t)) return -1;
    for (let i = 0; i < hand.length; i++) {
      if (i === idx) continue;
      if (!CAT_TYPES.has(hand[i])) continue;
      if (t === 'feral' || hand[i] === 'feral' || hand[i] === t) return i;
    }
    return -1;
  }

  function newGame(n = state.playerCount) {
    clearTimeout(state.timer); clearHint();
    state.playerCount = Math.max(2, Math.min(5, Number(n) || 4));
    const base = [
      ...Array(4).fill('attack'), ...Array(4).fill('skip'), ...Array(4).fill('future'),
      ...Array(4).fill('shuffle'), ...Array(4).fill('favor'), ...Array(4).fill('nope'),
      ...Array(3).fill('taco'), ...Array(3).fill('melon'), ...Array(3).fill('beard')
    ];
    if (state.exp.imploding) {
      base.push('reverse', 'reverse', 'draw_bottom', 'draw_bottom', 'feral', 'feral', 'alter3', 'alter3', 'target_attack', 'target_attack');
    }
    if (state.exp.streaking) {
      base.push('streaking', 'super_skip', 'future5', 'swap_tb', 'garbage', 'catomic', 'mark', 'curse');
    }
    if (state.exp.barking) {
      base.push('barking', 'barking', 'alter_now', 'bury', 'bury', 'personal_attack', 'share_future', 'potluck', 'tower');
    }
    if (state.exp.zombie) {
      base.push('feed_dead', 'grave_robber', 'dig_deeper', 'dig_deeper', 'clone', 'clone');
    }

    let pool = shuffle(base);
    state.seats = Array.from({ length: state.playerCount }, (_, i) => ({
      idx: i,
      name: i === 0 ? 'You' : `Bot ${i}`,
      hand: [state.exp.zombie && i % 2 === 1 ? 'zombie' : 'defuse', ...pool.splice(0, 5)],
      dead: false,
      knownTopBomb: false,
      blind: false,
      stash: 0,
      marked: null
    }));

    // Build bombs: N-1 Exploding Kittens (or N-2 + 1 Imploding Kitten if imploding enabled and N>=3)
    const bombs = [];
    if (state.exp.imploding) {
      bombs.push('imploding_down');
      for (let i = 0; i < Math.max(1, state.playerCount - 2); i++) bombs.push('bomb');
    } else {
      for (let i = 0; i < state.playerCount - 1; i++) bombs.push('bomb');
    }
    // Extra defuse / zombie defuse in deck
    const extraDefuses = state.exp.zombie ? ['zombie', 'defuse'] : ['defuse'];
    state.deck = shuffle([...pool, ...bombs, ...extraDefuses]);
    state.discard = [];
    state.turn = 0;
    state.dir = 1;
    state.turnsLeft = 1;
    state.peek = null;
    state.barkingOwner = -1;
    state.digCard = null;
    state.phase = 'play';
    const activePacks = PACK_LIST.filter(p => state.exp[p.key]).map(p => p.label);
    const packLabel = activePacks.length === 4 ? 'All 4 Expansions' : (activePacks.length ? activePacks.join(' + ') : 'Base Game');
    state.status = `Your turn (${packLabel})! Play action cards or Draw to end turn.`;
    Sound.deal();
    pushLog(`Exploding Kittens (${state.playerCount}P · ${packLabel}) dealt — ${bombs.length} hazard cards in deck!`);
    renderActiveGame();
    animateDeal(state.playerCount, 2);
  }

  function checkWinner() {
    const surv = alive();
    if (surv.length <= 1) {
      state.phase = 'done';
      const w = surv[0];
      state.status = w ? (w.idx === 0 ? '🏆 You survived and won Exploding Kittens!' : `💥 ${w.name} is the last survivor!`) : 'Everyone exploded!';
      recordResult('explodingkittens', w && w.idx === 0 ? 'win' : 'loss');
      if (w && w.idx === 0) Sound.win(); else Sound.lose();
      renderActiveGame();
      return true;
    }
    return false;
  }

  function endSubTurn(seatIdx, opts = {}) {
    state.peek = null;
    const prevSeat = state.seats[seatIdx];
    if (prevSeat) prevSeat.blind = false;

    if (opts.superSkip) {
      state.turn = nextAlive(seatIdx);
      state.turnsLeft = 1;
    } else if (opts.targetIdx !== undefined && opts.targetIdx >= 0 && !state.seats[opts.targetIdx].dead) {
      state.turn = opts.targetIdx;
      state.turnsLeft = state.turnsLeft > 1 ? state.turnsLeft + 1 : 2;
    } else if (opts.passedAttack) {
      state.turn = nextAlive(seatIdx);
      state.turnsLeft = state.turnsLeft > 1 ? state.turnsLeft + 1 : 2;
    } else if (opts.selfTurns) {
      state.turn = seatIdx;
      state.turnsLeft = Math.max(1, state.turnsLeft - 1) + opts.selfTurns;
    } else if (state.turnsLeft > 1 && prevSeat && !prevSeat.dead) {
      state.turnsLeft--;
      state.turn = seatIdx;
    } else {
      state.turn = nextAlive(seatIdx);
      state.turnsLeft = 1;
    }
    if (checkWinner()) return;
    const cur = state.seats[state.turn];
    state.status = cur.idx === 0
      ? `Your turn${state.turnsLeft > 1 ? ` (${state.turnsLeft} draws owed!)` : ''}${cur.blind ? ' 🙈 BLINDED!' : ''} — play actions or Draw.`
      : `${cur.name} thinking${state.turnsLeft > 1 ? ` (${state.turnsLeft} turns)` : ''}...`;
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBot, 680);
  }

  function tryBotNope(actorIdx, actionName) {
    const nopeable = new Set(['attack', 'target_attack', 'favor', 'catomic', 'curse', 'barking', 'garbage']);
    if (!nopeable.has(actionName)) return false;
    for (const s of alive()) {
      if (s.idx === actorIdx) continue;
      const ni = s.hand.indexOf('nope');
      if (ni >= 0 && Math.random() < 0.45) {
        s.hand.splice(ni, 1); state.discard.push('nope');
        animateCardFlight(s.idx, '🚫', true);
        pushLog(`🚫 ${s.name} played NOPE on ${state.seats[actorIdx].name}'s ${CARDS[actionName].name}!`);
        Sound.click();
        return true;
      }
    }
    return false;
  }

  function stealFrom(thief, target, random = true) {
    if (!target) return;
    if (target.stash > 0) {
      target.stash--;
      const bonusPool = ['skip', 'shuffle', 'taco', 'future'];
      const got = bonusPool[Math.floor(Math.random() * bonusPool.length)];
      thief.hand.push(got);
      pushLog(`🏰 ${thief.name} stole from ${target.name}'s Tower of Power stash (${target.stash} left)!`);
      return;
    }
    if (!target.hand.length) return;
    let idx = random ? Math.floor(Math.random() * target.hand.length) : target.hand.findIndex(c => c !== 'defuse' && c !== 'zombie' && c !== 'streaking');
    if (idx < 0) idx = 0;
    const stolen = target.hand.splice(idx, 1)[0];
    if (target.marked === stolen) target.marked = null;
    // Check if thief stole a hidden bomb!
    if (stolen === 'bomb') {
      pushLog(`💣 ${thief.name} stole ${target.name}'s hidden Exploding Kitten!`);
      resolveBombDraw(thief.idx, 'bomb', false);
      return;
    }
    thief.hand.push(stolen);
    // If target lost their Streaking Kitten while still holding a Bomb, target explodes!
    if (stolen === 'streaking' && target.hand.includes('bomb')) {
      const bi = target.hand.indexOf('bomb');
      target.hand.splice(bi, 1);
      pushLog(`😱 ${target.name} lost their Streaking Kitten while holding a Bomb!`);
      resolveBombDraw(target.idx, 'bomb', false);
    }
  }

  function reviveDeadPlayer(reviverIdx) {
    const dead = deadSeats();
    if (!dead.length) return;
    // Prioritize reviving You if dead, else first dead bot
    const target = dead.find(d => d.idx === 0) || dead[0];
    target.dead = false;
    target.blind = false;
    target.knownTopBomb = false;
    if (target.hand.length < 2) target.hand.push('skip', 'shuffle');
    pushLog(`🧟 ${state.seats[reviverIdx].name}'s Zombie Kitten REVIVED ${target.name} back into the game!`);
  }

  function resolveBombDraw(seatIdx, card, endsTurn = true) {
    const s = state.seats[seatIdx];
    // Imploding Kitten face-down: flip face-up & re-insert!
    if (card === 'imploding_down') {
      Sound.click();
      if (seatIdx === 0) {
        state.phase = 'reinsert';
        state.reinsertCard = 'imploding_up';
        state.reinsertSource = 'imploding';
        state.status = '🌀 You drew Imploding Kitten (face-down)! It flips FACE-UP — choose where to re-insert it:';
        pushLog('🌀 You flipped the Imploding Kitten FACE-UP!');
        renderActiveGame();
        return true;
      }
      const pos = Math.max(0, state.deck.length - (Math.random() < 0.7 ? 0 : 1));
      state.deck.splice(pos, 0, 'imploding_up');
      pushLog(`🌀 ${s.name} flipped the Imploding Kitten FACE-UP and placed it back in the deck!`);
      if (endsTurn) endSubTurn(seatIdx);
      return true;
    }

    // Imploding Kitten face-up: CANNOT be Defused!
    if (card === 'imploding_up') {
      s.dead = true;
      if (!state.exp.zombie) s.hand = [];
      triggerTableShake(); Sound.lose();
      pushLog(`☄️ ${s.name} drew the FACE-UP Imploding Kitten — CANNOT BE DEFUSED! ${s.name} IMPLODED!`);
      state.status = `☄️ ${s.name} IMPLODED!`;
      if (endsTurn) endSubTurn(seatIdx);
      else { checkWinner(); renderActiveGame(); }
      return true;
    }

    // Streaking Kitten passive protection (can hold 1 Exploding Kitten safely)
    if (card === 'bomb' && s.hand.includes('streaking') && !s.hand.includes('bomb')) {
      s.hand.push('bomb');
      Sound.card();
      pushLog(seatIdx === 0 ? '🏃 Streaking Kitten let you secretly keep the Exploding Kitten in hand!' : `${s.name} drew safely (${state.deck.length} cards left).`);
      if (endsTurn) endSubTurn(seatIdx);
      return true;
    }

    // Defuse or Zombie Kitten check
    const zi = s.hand.indexOf('zombie');
    const di = s.hand.indexOf('defuse');
    const useZombie = zi >= 0 && (di < 0 || deadSeats().length > 0);
    const saveIdx = useZombie ? zi : di;
    if (saveIdx >= 0) {
      const saveCard = s.hand.splice(saveIdx, 1)[0];
      state.discard.push(saveCard);
      Sound.win();
      if (saveCard === 'zombie') reviveDeadPlayer(seatIdx);
      if (seatIdx === 0) {
        state.phase = 'reinsert';
        state.reinsertCard = 'bomb';
        state.reinsertSource = saveCard;
        state.status = `${saveCard === 'zombie' ? '🧟 Zombie Kitten saved you' : '🔧 Defused'}! Choose where to hide the Exploding Kitten:`;
        pushLog(`${saveCard === 'zombie' ? '🧟' : '🔧'} You defused an Exploding Kitten!`);
        renderActiveGame();
        return true;
      }
      const pos = Math.max(0, state.deck.length - (Math.random() < 0.65 ? 0 : 1));
      state.deck.splice(pos, 0, 'bomb');
      pushLog(`${saveCard === 'zombie' ? '🧟' : '🔧'} ${s.name} defused an Exploding Kitten and hid it back in the deck!`);
      if (endsTurn) endSubTurn(seatIdx);
      return true;
    }

    // BOOM! Eliminated
    s.dead = true;
    if (!state.exp.zombie) s.hand = [];
    else s.hand = s.hand.filter(c => c !== 'bomb');
    triggerTableShake(); Sound.lose();
    pushLog(`💥 ${s.name} drew an Exploding Kitten with no Defuse and EXPLODED!`);
    state.status = `💥 ${s.name} EXPLODED and is out!`;
    if (endsTurn) endSubTurn(seatIdx);
    else { checkWinner(); renderActiveGame(); }
    return true;
  }

  function executeActionCard(seatIdx, type, cloned = false) {
    const s = state.seats[seatIdx];
    const rivals = alive().filter(o => o.idx !== seatIdx);
    const richestRival = rivals.filter(o => o.hand.length > 0).sort((a, b) => b.hand.length - a.hand.length)[0];

    if (type === 'skip') {
      pushLog(`${s.name} played ${cloned ? 'Clone → ' : ''}Skip!`);
      endSubTurn(seatIdx);
    } else if (type === 'super_skip') {
      pushLog(`⏩ ${s.name} played Super Skip — canceled ALL ${state.turnsLeft} owed turns!`);
      endSubTurn(seatIdx, { superSkip: true });
    } else if (type === 'reverse') {
      state.dir *= -1;
      pushLog(`🔄 ${s.name} reversed turn order (${state.dir === 1 ? 'Clockwise' : 'Counter-Clockwise'}) & ended turn!`);
      endSubTurn(seatIdx);
    } else if (type === 'draw_bottom') {
      pushLog(`⬇️ ${s.name} drew from the BOTTOM of the deck!`);
      drawCard(seatIdx, true);
    } else if (type === 'attack') {
      pushLog(`⚡ ${s.name} played Attack! Next player takes 2 turns.`);
      endSubTurn(seatIdx, { passedAttack: true });
    } else if (type === 'target_attack') {
      if (seatIdx === 0 && rivals.length > 1) {
        state.phase = 'target';
        state.status = '🎯 Targeted Attack! Choose which rival must take 2 turns:';
        renderActiveGame();
        return;
      }
      const tgt = richestRival || rivals[0];
      if (tgt) {
        pushLog(`🎯 ${s.name} targeted ${tgt.name} with Attack (2×)!`);
        endSubTurn(seatIdx, { targetIdx: tgt.idx });
      } else endSubTurn(seatIdx, { passedAttack: true });
    } else if (type === 'personal_attack') {
      pushLog(`🔥 ${s.name} played Personal Attack — must take 3 turns in a row!`);
      endSubTurn(seatIdx, { selfTurns: 3 });
    } else if (type === 'shuffle') {
      state.deck = shuffle(state.deck);
      state.seats.forEach(x => { x.knownTopBomb = false; });
      state.peek = null;
      pushLog(`🔀 ${s.name} shuffled the draw pile.`);
      state.status = `${s.name} shuffled the deck.`;
      renderActiveGame();
    } else if (type === 'swap_tb') {
      if (state.deck.length >= 2) {
        const tmp = state.deck[0];
        state.deck[0] = state.deck[state.deck.length - 1];
        state.deck[state.deck.length - 1] = tmp;
      }
      state.seats.forEach(x => { x.knownTopBomb = false; });
      state.peek = null;
      pushLog(`↕️ ${s.name} swapped the top and bottom cards of the deck!`);
      state.status = `${s.name} swapped top & bottom cards.`;
      renderActiveGame();
    } else if (type === 'future' || type === 'future5') {
      const k = type === 'future5' ? 5 : 3;
      const topK = state.deck.slice(-k).reverse();
      pushLog(`${type === 'future5' ? '🔭' : '🔮'} ${s.name} peeked at the top ${topK.length} cards.`);
      if (seatIdx === 0) {
        state.peek = topK;
        state.status = `Top ${topK.length} (1st → ${topK.length}th): ${topK.map(c => `${CARDS[c].icon} ${CARDS[c].name}`).join(' · ')}`;
      } else {
        s.knownTopBomb = topK.length > 0 && isLethal(topK[0]);
      }
      renderActiveGame();
    } else if (type === 'alter3' || type === 'alter_now' || type === 'share_future') {
      const k = Math.min(3, state.deck.length);
      if (k === 0) { renderActiveGame(); return; }
      const topK = state.deck.slice(-k).reverse();
      if (seatIdx === 0) {
        state.peek = topK;
        state.alterCount = k;
        state.alterShare = type === 'share_future';
        state.phase = 'alter';
        state.status = `✨ ${CARDS[type].name} — choose how to reorder the top ${k} cards:`;
        renderActiveGame();
        return;
      }
      // Bot puts safe cards on top and bombs deepest among the top k
      const safe = topK.filter(c => !isLethal(c));
      const lethal = topK.filter(c => isLethal(c));
      const orderedTopFirst = [...safe, ...lethal]; // index 0 = top of deck
      state.deck.splice(state.deck.length - k, k, ...orderedTopFirst.slice().reverse());
      s.knownTopBomb = isLethal(orderedTopFirst[0]);
      if (type === 'share_future') {
        const nxt = state.seats[nextAlive(seatIdx)];
        if (nxt && nxt.idx === 0) state.peek = orderedTopFirst;
        else if (nxt) nxt.knownTopBomb = isLethal(orderedTopFirst[0]);
      }
      pushLog(`✨ ${s.name} used ${CARDS[type].name} to rearrange the top ${k} cards.`);
      renderActiveGame();
    } else if (type === 'favor') {
      if (richestRival) {
        stealFrom(s, richestRival, false);
        pushLog(`🎁 ${s.name} took a Favor card from ${richestRival.name}!`);
      }
      renderActiveGame();
    } else if (type === 'garbage') {
      for (const p of alive()) {
        if (!p.hand.length) continue;
        const dropIdx = p.hand.findIndex(c => !PASSIVE_ONLY.has(c));
        const card = p.hand.splice(dropIdx >= 0 ? dropIdx : 0, 1)[0];
        state.deck.push(card);
      }
      state.deck = shuffle(state.deck);
      state.seats.forEach(x => { x.knownTopBomb = false; });
      state.peek = null;
      pushLog(`🗑️ ${s.name} played Garbage Collection — everyone returned 1 card & shuffled the deck!`);
      renderActiveGame();
    } else if (type === 'catomic') {
      const bombs = state.deck.filter(c => c === 'bomb');
      const rest = shuffle(state.deck.filter(c => c !== 'bomb'));
      state.deck = [...rest, ...bombs];
      state.seats.forEach(x => { x.knownTopBomb = bombs.length > 0; });
      pushLog(`☢️ ${s.name} dropped a CATOMIC BOMB! All ${bombs.length} Exploding Kittens are now on TOP!`);
      endSubTurn(seatIdx);
    } else if (type === 'mark') {
      if (richestRival && richestRival.hand.length) {
        const pick = richestRival.hand[Math.floor(Math.random() * richestRival.hand.length)];
        richestRival.marked = pick;
        pushLog(`👁️ ${s.name} marked ${richestRival.name}'s ${CARDS[pick].icon} ${CARDS[pick].name}!`);
      }
      renderActiveGame();
    } else if (type === 'curse') {
      const tgt = richestRival || rivals[0];
      if (tgt) {
        tgt.blind = true;
        pushLog(`🙈 ${s.name} cursed ${tgt.name} with Curse of the Cat Butt (blind next turn)!`);
      }
      renderActiveGame();
    } else if (type === 'barking') {
      const holder = rivals.find(o => o.hand.includes('barking'));
      if (holder) {
        const bi = holder.hand.indexOf('barking');
        holder.hand.splice(bi, 1);
        state.discard.push('barking');
        pushLog(`🐶 ${s.name} played Barking Kitten — matched ${holder.name}'s Barking Kitten! ${holder.name} must Defuse!`);
        resolveBombDraw(holder.idx, 'bomb', false);
      } else if (state.barkingOwner >= 0 && state.barkingOwner !== seatIdx && !state.seats[state.barkingOwner].dead) {
        const victim = state.seats[state.barkingOwner];
        state.barkingOwner = -1;
        pushLog(`🐶 ${s.name} answered ${victim.name}'s Barking Kitten! ${victim.name} must Defuse!`);
        resolveBombDraw(victim.idx, 'bomb', false);
      } else {
        state.barkingOwner = seatIdx;
        pushLog(`🐶 ${s.name} placed a Barking Kitten face-up, hunting for its twin!`);
      }
      renderActiveGame();
    } else if (type === 'bury') {
      const c = state.deck.pop();
      if (!c) { endSubTurn(seatIdx); return; }
      if (seatIdx === 0) {
        state.phase = 'reinsert';
        state.reinsertCard = c;
        state.reinsertSource = 'bury';
        state.status = `🕳️ Bury: you drew ${CARDS[c].icon} ${CARDS[c].name} safely — choose where to re-insert it:`;
        pushLog(`🕳️ You buried a card back into the deck.`);
        renderActiveGame();
        return;
      }
      const pos = isLethal(c) ? state.deck.length : 0;
      state.deck.splice(pos, 0, c);
      pushLog(`🕳️ ${s.name} used Bury to peek the top card and hide it back in the deck.`);
      endSubTurn(seatIdx);
    } else if (type === 'potluck') {
      for (const p of alive()) {
        if (!p.hand.length) continue;
        const idx = p.hand.findIndex(c => !PASSIVE_ONLY.has(c));
        const c = p.hand.splice(idx >= 0 ? idx : 0, 1)[0];
        state.deck.push(c);
      }
      state.seats.forEach(x => { x.knownTopBomb = false; });
      pushLog(`🍲 ${s.name} called a Potluck — every player placed 1 card on top of the deck!`);
      renderActiveGame();
    } else if (type === 'tower') {
      s.stash += 6;
      pushLog(`🏰 ${s.name} equipped the Tower of Power (+6 anti-steal stash)!`);
      renderActiveGame();
    } else if (type === 'feed_dead') {
      const dead = deadSeats();
      for (const p of alive()) {
        if (!p.hand.length) continue;
        const idx = p.hand.findIndex(c => !PASSIVE_ONLY.has(c));
        const c = p.hand.splice(idx >= 0 ? idx : 0, 1)[0];
        if (dead.length) dead[0].hand.push(c);
        else state.deck.unshift(c);
      }
      pushLog(`🧠 ${s.name} played Feed the Dead!`);
      renderActiveGame();
    } else if (type === 'grave_robber') {
      const lootIdx = [...state.discard].reverse().findIndex(c => !PASSIVE_ONLY.has(c) && c !== 'grave_robber' && c !== 'clone');
      if (lootIdx >= 0) {
        const realIdx = state.discard.length - 1 - lootIdx;
        const loot = state.discard.splice(realIdx, 1)[0];
        s.hand.push(loot);
        pushLog(`⚰️ ${s.name} robbed ${CARDS[loot].icon} ${CARDS[loot].name} from the discard pile!`);
      } else {
        pushLog(`⚰️ ${s.name} played Grave Robber (nothing to loot).`);
      }
      renderActiveGame();
    } else if (type === 'dig_deeper') {
      const top = state.deck.pop();
      if (!top) { endSubTurn(seatIdx); return; }
      if (seatIdx === 0) {
        state.digCard = top;
        state.phase = 'dig';
        state.status = `⛏️ Dig Deeper: top card is ${CARDS[top].icon} ${CARDS[top].name}. Keep it or draw the 2nd card?`;
        renderActiveGame();
        return;
      }
      if (isLethal(top) && state.deck.length > 0) {
        const second = state.deck.pop();
        state.deck.push(top); // put lethal back on top!
        pushLog(`⛏️ ${s.name} dug deeper, skipped the top card, and drew the 2nd card!`);
        if (isLethal(second) || second === 'imploding_down') { resolveBombDraw(seatIdx, second, true); return; }
        s.hand.push(second);
        endSubTurn(seatIdx);
      } else {
        pushLog(`⛏️ ${s.name} used Dig Deeper and kept the top card.`);
        if (isLethal(top) || top === 'imploding_down') { resolveBombDraw(seatIdx, top, true); return; }
        s.hand.push(top);
        endSubTurn(seatIdx);
      }
    } else if (type === 'clone') {
      const prev = [...state.discard].slice(0, -1).reverse().find(c => !PASSIVE_ONLY.has(c) && !CAT_TYPES.has(c) && c !== 'clone');
      if (prev) {
        pushLog(`🧬 ${s.name} cloned ${CARDS[prev].icon} ${CARDS[prev].name}!`);
        executeActionCard(seatIdx, prev, true);
      } else {
        pushLog(`🧬 ${s.name} played Clone (no prior action card to copy).`);
        renderActiveGame();
      }
    }
  }

  function playCard(seatIdx, handIdx) {
    if (state.phase !== 'play' || state.turn !== seatIdx) return;
    const s = state.seats[seatIdx];
    const type = s.hand[handIdx];
    if (!type || PASSIVE_ONLY.has(type)) return;

    // Cat pair check (includes Feral Cat wild!)
    if (CAT_TYPES.has(type)) {
      const otherIdx = canPairCat(s.hand, handIdx);
      if (otherIdx < 0) {
        if (seatIdx === 0) { state.status = `Need 2 matching Cats (or a 🐾 Feral Cat) to steal a random card!`; renderActiveGame(); }
        return;
      }
      const otherType = s.hand[otherIdx];
      const hi = Math.max(handIdx, otherIdx), lo = Math.min(handIdx, otherIdx);
      s.hand.splice(hi, 1); s.hand.splice(lo, 1);
      state.discard.push(type, otherType);
      const targets = alive().filter(o => o.idx !== seatIdx && (o.hand.length > 0 || o.stash > 0));
      if (targets.length) {
        const tgt = targets.sort((a, b) => b.hand.length - a.hand.length)[0];
        stealFrom(s, tgt, true);
        pushLog(`${s.name} played ${CARDS[type].icon}+${CARDS[otherType].icon} pair and stole from ${tgt.name}!`);
      }
      Sound.card(); animateCardFlight(seatIdx, CARDS[type].icon, false);
      renderActiveGame(); return;
    }

    s.hand.splice(handIdx, 1);
    if (s.marked === type) s.marked = null;
    state.discard.push(type);
    Sound.card(); animateCardFlight(seatIdx, CARDS[type].icon, type === 'attack' || type === 'target_attack' || type === 'catomic');

    if (tryBotNope(seatIdx, type)) {
      state.status = `🚫 ${CARDS[type].name} was NOPED!`;
      renderActiveGame(); return;
    }

    executeActionCard(seatIdx, type, false);
  }

  function drawCard(seatIdx, fromBottom = false) {
    if (state.phase !== 'play' || state.turn !== seatIdx) return;
    const s = state.seats[seatIdx];
    const card = fromBottom ? state.deck.shift() : state.deck.pop();
    state.peek = null;
    s.knownTopBomb = false;
    animateCardFlight(seatIdx, '', false, true);

    if (!card) {
      pushLog(`Deck is empty — ${s.name} ends turn safely.`);
      endSubTurn(seatIdx);
      return;
    }

    if (card === 'bomb' || card === 'imploding_down' || card === 'imploding_up') {
      resolveBombDraw(seatIdx, card, true);
      return;
    }

    s.hand.push(card);
    Sound.card();
    pushLog(`${s.name} drew ${fromBottom ? 'from bottom ' : ''}safely (${state.deck.length} cards left).`);
    endSubTurn(seatIdx);
  }

  function reinsertCard(posKey) {
    if (state.phase !== 'reinsert') return;
    const len = state.deck.length;
    let idx = len;
    if (posKey === 'top') idx = len;
    else if (posKey === 'second') idx = Math.max(0, len - 1);
    else if (posKey === 'third') idx = Math.max(0, len - 2);
    else if (posKey === 'mid') idx = Math.floor(len / 2);
    else if (posKey === 'bottom') idx = 0;
    state.deck.splice(idx, 0, state.reinsertCard);
    state.phase = 'play';
    pushLog(`${CARDS[state.reinsertCard].icon} You secretly re-inserted ${CARDS[state.reinsertCard].name} (${posKey}).`);
    endSubTurn(0);
  }

  function resolveAlter(mode) {
    if (state.phase !== 'alter') return;
    const k = Math.min(state.alterCount, state.deck.length);
    let topK = state.deck.slice(-k).reverse(); // index 0 = top
    if (mode === 'safe') {
      topK = [...topK.filter(c => !isLethal(c)), ...topK.filter(c => isLethal(c))];
    } else if (mode === 'reverse') {
      topK = topK.slice().reverse();
    }
    state.deck.splice(state.deck.length - k, k, ...topK.slice().reverse());
    state.peek = topK;
    if (state.alterShare) {
      const nxt = state.seats[nextAlive(0)];
      if (nxt) nxt.knownTopBomb = isLethal(topK[0]);
    }
    state.phase = 'play';
    pushLog(`✨ You reordered the top ${k} cards (${mode}).`);
    state.status = `Top ${k} now: ${topK.map(c => `${CARDS[c].icon} ${CARDS[c].name}`).join(' → ')}`;
    renderActiveGame();
  }

  function resolveDig(choice) {
    if (state.phase !== 'dig') return;
    const top = state.digCard;
    state.digCard = null;
    state.phase = 'play';
    if (choice === 'keep' || !state.deck.length) {
      if (top === 'bomb' || top === 'imploding_down' || top === 'imploding_up') {
        resolveBombDraw(0, top, true);
        return;
      }
      state.seats[0].hand.push(top);
      Sound.card();
      pushLog(`⛏️ You kept ${CARDS[top].icon} ${CARDS[top].name} from Dig Deeper.`);
      endSubTurn(0);
    } else {
      const second = state.deck.pop();
      state.deck.push(top); // put 1st back on top
      pushLog(`⛏️ You left ${CARDS[top].name} on top and drew the 2nd card!`);
      if (second === 'bomb' || second === 'imploding_down' || second === 'imploding_up') {
        resolveBombDraw(0, second, true);
        return;
      }
      if (second) state.seats[0].hand.push(second);
      Sound.card();
      endSubTurn(0);
    }
  }

  function resolveTarget(targetIdx) {
    if (state.phase !== 'target') return;
    state.phase = 'play';
    const tgt = state.seats[targetIdx];
    if (tgt && !tgt.dead) {
      pushLog(`🎯 You targeted ${tgt.name} with Attack (2×)!`);
      endSubTurn(0, { targetIdx: tgt.idx });
    } else {
      endSubTurn(0, { passedAttack: true });
    }
  }

  function botChooseAction(seatIdx) {
    const s = state.seats[seatIdx];
    const pBomb = bombProb(seatIdx);
    const implodingTop = topCard() === 'imploding_up';
    const danger = implodingTop || s.knownTopBomb || pBomb >= 0.24 || (seatIdx === 0 && state.peek && isLethal(state.peek[0]));

    if (state.turnsLeft > 1) {
      const ss = s.hand.indexOf('super_skip');
      if (ss >= 0) return { type: 'play', idx: ss };
    }
    if (danger) {
      const escapeOrder = implodingTop
        ? ['target_attack', 'attack', 'reverse', 'draw_bottom', 'skip', 'super_skip', 'swap_tb', 'bury', 'dig_deeper', 'shuffle']
        : ['catomic', 'target_attack', 'attack', 'reverse', 'skip', 'super_skip', 'bury', 'dig_deeper', 'draw_bottom', 'alter3', 'alter_now', 'shuffle'];
      for (const act of escapeOrder) {
        const i = s.hand.indexOf(act);
        if (i >= 0) return { type: 'play', idx: i };
      }
    }
    // Equip Tower of Power or play Barking/Curse/Mark/Favor/Grave Robber opportunistically
    for (const util of ['tower', 'barking', 'curse', 'mark', 'grave_robber', 'favor']) {
      const ui = s.hand.indexOf(util);
      if (ui >= 0) return { type: 'play', idx: ui };
    }
    if (pBomb >= 0.14 && !s.knownTopBomb && !(seatIdx === 0 && state.peek)) {
      for (const peekAct of ['future5', 'alter3', 'alter_now', 'future', 'share_future']) {
        const fi = s.hand.indexOf(peekAct);
        if (fi >= 0) return { type: 'play', idx: fi };
      }
    }
    // Play any cat pair (including Feral wild)
    for (let i = 0; i < s.hand.length; i++) {
      if (canPairCat(s.hand, i) >= 0) return { type: 'play', idx: i };
    }
    return { type: 'draw' };
  }

  function runBot() {
    if (state.phase !== 'play' || state.turn === 0) return;
    const dec = botChooseAction(state.turn);
    if (dec.type === 'play') {
      playCard(state.turn, dec.idx);
      if (state.phase === 'play' && state.turn !== 0) state.timer = setTimeout(runBot, 640);
    } else {
      drawCard(state.turn, false);
    }
  }

  function updateBrain() {
    const p = (bombProb(0) * 100).toFixed(1);
    const bombs = state.deck.filter(c => c === 'bomb').length;
    const imp = state.deck.filter(c => c === 'imploding_down' || c === 'imploding_up').length;
    const me = state.seats[0];
    const streakSafe = me && me.hand.includes('streaking') && !me.hand.includes('bomb');
    setBrainMetrics(`
      <div class="grid grid-cols-2 gap-2">
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold ${Number(p) >= 25 ? 'text-rose-400' : 'text-emerald-300'}">${p}%${streakSafe ? ' 🏃' : ''}</div><div class="text-[10px] text-slate-400">Lethal Draw Risk</div></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-amber-300">${bombs}💣 ${imp ? `+ ${imp}🌀` : ''} / ${state.deck.length}</div><div class="text-[10px] text-slate-400">Hazards · ${state.dir === 1 ? '↻ CW' : '↺ CCW'}</div></div>
      </div>
    `);
  }

  function getHint() {
    if (state.phase === 'reinsert') return { html: `Put <strong>${CARDS[state.reinsertCard].name}</strong> on <strong>Top (1st)</strong> to trap the next player!` };
    if (state.phase === 'alter') return { html: 'Click <strong>Safe First</strong> to push any Bombs/Imploding Kittens down.' };
    if (state.phase === 'dig') return { html: isLethal(state.digCard) ? 'Top card is lethal — click <strong>Draw 2nd Card</strong>!' : 'Top card is safe — click <strong>Keep Top Card</strong>.' };
    if (state.phase === 'target') return { html: 'Target the rival with the most cards.' };
    if (state.phase !== 'play') return { html: 'Click <strong>New Game</strong>.' };
    if (state.turn !== 0) return { html: 'Wait for bots.' };
    const dec = botChooseAction(0);
    if (dec.type === 'play') return { html: `Play <strong>${CARDS[state.seats[0].hand[dec.idx]].name}</strong> (lethal risk ${(bombProb(0) * 100).toFixed(1)}%).`, cardIdx: dec.idx };
    return { html: `Lethal draw risk is ${(bombProb(0) * 100).toFixed(1)}% — <strong>Draw Card</strong> and save your action cards.` };
  }

  function botPlayTurn() {
    if (state.phase === 'idle' || state.phase === 'done') { newGame(); return; }
    if (state.phase === 'reinsert') { reinsertCard('top'); return; }
    if (state.phase === 'alter') { resolveAlter('safe'); return; }
    if (state.phase === 'dig') { resolveDig(isLethal(state.digCard) ? 'second' : 'keep'); return; }
    if (state.phase === 'target') {
      const r = alive().find(o => o.idx !== 0);
      resolveTarget(r ? r.idx : 1);
      return;
    }
    if (state.turn !== 0) return;
    const dec = botChooseAction(0);
    if (dec.type === 'play') playCard(0, dec.idx);
    else drawCard(0, false);
  }

  function onAction(act, idx) {
    if (act === 'ek-new') newGame();
    else if (act === 'ek-seats') newGame(idx);
    else if (act === 'ek-play') playCard(0, idx);
    else if (act === 'ek-draw') drawCard(0, false);
    else if (act.startsWith('ek-ins-')) reinsertCard(act.replace('ek-ins-', ''));
    else if (act.startsWith('ek-alt-')) resolveAlter(act.replace('ek-alt-', ''));
    else if (act.startsWith('ek-dig-')) resolveDig(act.replace('ek-dig-', ''));
    else if (act === 'ek-target') resolveTarget(Number(idx));
    else if (act.startsWith('ek-exp-')) {
      const k = act.replace('ek-exp-', '');
      if (k === 'all') PACK_LIST.forEach(p => { state.exp[p.key] = true; });
      else if (k === 'base') PACK_LIST.forEach(p => { state.exp[p.key] = false; });
      else if (k in state.exp) state.exp[k] = !state.exp[k];
      newGame();
    }
  }

  function render() {
    const me = state.seats[0] || { hand: [], dead: false, blind: false, stash: 0 };
    const bots = state.seats.slice(1);
    const pills = [2, 3, 4, 5].map(n => `<button data-action="ek-seats" data-idx="${n}" class="px-2 py-1 rounded text-[11px] font-bold ${state.playerCount === n ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}">${n}P</button>`).join('');
    const expPills = PACK_LIST.map(p => `<button data-action="ek-exp-${p.key}" class="px-2 py-0.5 rounded text-[10px] font-bold border ${state.exp[p.key] ? 'bg-fuchsia-600/80 border-fuchsia-400 text-white' : 'bg-slate-900 border-slate-700 text-slate-400'}">${p.icon} ${p.label}</button>`).join('');
    const bombs = state.deck.filter(c => c === 'bomb').length;
    const impUpTop = topCard() === 'imploding_up';
    const impCount = state.deck.filter(c => c === 'imploding_down' || c === 'imploding_up').length;
    const aliveRivals = alive().filter(o => o.idx !== 0);

    return `
      <div class="flex flex-col gap-3 h-full justify-between">
        <div class="flex flex-col gap-1.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="text-sm font-medium text-emerald-100">${state.status}</div>
            <div class="flex items-center gap-1.5">${pills}<button data-action="ek-new" class="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold">New Game</button></div>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Packs:</span>
            ${expPills}
            <button data-action="ek-exp-all" class="px-1.5 py-0.5 rounded text-[10px] bg-slate-800 text-emerald-300 font-bold">All</button>
            <button data-action="ek-exp-base" class="px-1.5 py-0.5 rounded text-[10px] bg-slate-800 text-slate-300 font-bold">Base</button>
          </div>
        </div>

        ${renderOvalTable({
          seats: bots.map(b => {
            const tags = [];
            if (b.dead) tags.push('<span class="px-1 rounded bg-rose-600 text-white text-[9px] font-black">💥 OUT</span>');
            if (b.blind && !b.dead) tags.push('<span class="px-1 rounded bg-stone-600 text-white text-[9px] font-bold">🙈</span>');
            if (b.stash > 0 && !b.dead) tags.push(`<span class="px-1 rounded bg-amber-500 text-slate-950 text-[9px] font-bold">🏰${b.stash}</span>`);
            if (state.barkingOwner === b.idx && !b.dead) tags.push('<span class="px-1 rounded bg-yellow-400 text-slate-950 text-[9px] font-bold">🐶</span>');
            const subTxt = b.dead
              ? `<span class="text-rose-400">${state.exp.zombie ? `Dead (${b.hand.length}c)` : 'Exploded'}</span>`
              : `${b.hand.length} cards${b.marked ? ` · 👁️${CARDS[b.marked].icon}` : ''}`;
            return {
              seatIdx: b.idx, name: b.name, badge: tags.join(' '), sub: subTxt,
              active: !b.dead && state.phase === 'play' && state.turn === b.idx, dim: b.dead
            };
          }),
          centerHtml: `
            <div class="flex flex-col items-center gap-2">
              <div class="px-3 py-0.5 rounded-full bg-slate-950/80 border border-rose-500/40 text-xs">
                💣 <strong>${bombs}</strong>${impCount ? ` · 🌀 <strong>${impCount}</strong>` : ''} · Deck <strong>${state.deck.length}</strong> (${(bombProb(0) * 100).toFixed(0)}%) · ${state.dir === 1 ? '↻' : '↺'}
              </div>
              ${impUpTop ? '<div class="px-2.5 py-0.5 rounded-full bg-fuchsia-600 text-white text-[10px] font-black animate-pulse">☄️ FACE-UP IMPLODING KITTEN ON TOP!</div>' : ''}
              <div class="flex items-center gap-3">
                <button data-action="${state.phase === 'play' && state.turn === 0 ? 'ek-draw' : ''}" class="w-16 h-24 rounded-xl bg-gradient-to-br ${impUpTop ? 'from-fuchsia-600 to-rose-950 border-fuchsia-300' : 'from-rose-700 to-slate-950 border-amber-400'} border-2 flex flex-col items-center justify-center shadow-xl ${state.phase === 'play' && state.turn === 0 ? 'hover:scale-105 cursor-pointer transition' : ''}">
                  <span class="text-2xl">${impUpTop ? '☄️' : '🐱'}</span><span class="text-[9px] font-black text-amber-300 mt-1">${impUpTop ? 'IMPLODE!' : 'DRAW'}</span>
                </button>
                ${state.discard.length ? renderEKCard(state.discard[state.discard.length - 1], { small: true }) : ''}
              </div>
            </div>
          `
        })}

        <div class="flex flex-col items-center gap-2">
          ${me.stash > 0 ? `<div class="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-[11px] text-amber-200 font-bold">🏰 Tower of Power Stash Active (${me.stash} cards)</div>` : ''}
          ${state.peek ? `<div class="px-3 py-1.5 rounded-xl bg-fuchsia-950/80 border border-fuchsia-400/50 text-xs text-fuchsia-200 font-semibold">🔮 Top Cards: ${state.peek.map(c => `${CARDS[c].icon} ${CARDS[c].name}`).join(' → ')}</div>` : ''}

          ${state.phase === 'reinsert' ? `
            <div class="flex flex-wrap justify-center gap-2">
              <button data-action="ek-ins-top" class="px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold">${CARDS[state.reinsertCard].icon} Top (1st)</button>
              <button data-action="ek-ins-second" class="px-3.5 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold">2nd from Top</button>
              <button data-action="ek-ins-third" class="px-3.5 py-2 rounded-xl bg-amber-700 text-white text-xs font-bold">3rd from Top</button>
              <button data-action="ek-ins-mid" class="px-3.5 py-2 rounded-xl bg-slate-700 text-white text-xs font-bold">Middle</button>
              <button data-action="ek-ins-bottom" class="px-3.5 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold">Bottom</button>
            </div>
          ` : state.phase === 'alter' ? `
            <div class="flex flex-wrap justify-center gap-2">
              <button data-action="ek-alt-safe" class="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">✨ Safe First (Push Bombs Deep)</button>
              <button data-action="ek-alt-reverse" class="px-3.5 py-2 rounded-xl bg-purple-600 text-white text-xs font-bold">🔄 Reverse Top ${state.alterCount}</button>
              <button data-action="ek-alt-keep" class="px-3.5 py-2 rounded-xl bg-slate-700 text-white text-xs font-bold">Keep Current Order</button>
            </div>
          ` : state.phase === 'dig' ? `
            <div class="flex flex-wrap justify-center gap-2 items-center">
              ${renderEKCard(state.digCard, { small: true })}
              <button data-action="ek-dig-keep" class="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">Keep Top Card</button>
              <button data-action="ek-dig-second" class="px-3.5 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold">⛏️ Skip & Draw 2nd Card</button>
            </div>
          ` : state.phase === 'target' ? `
            <div class="flex flex-wrap justify-center gap-2">
              ${aliveRivals.map(r => `<button data-action="ek-target" data-idx="${r.idx}" class="px-3.5 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold">🎯 Attack ${r.name} (${r.hand.length}c)</button>`).join('')}
            </div>
          ` : `
            <div class="flex flex-wrap justify-center gap-1.5 min-h-[118px] items-center">
              ${me.dead ? `<div class="px-4 py-2 rounded-xl bg-rose-950/70 border border-rose-500/50 text-rose-200 text-xs font-bold">💥 You exploded!${state.exp.zombie ? ' Waiting to see if a 🧟 Zombie Kitten revives you...' : ' Remaining bots battle on...'}</div>`
                : me.hand.map((t, i) => renderEKCard(t, {
                    blind: me.blind,
                    playable: state.phase === 'play' && state.turn === 0 && !PASSIVE_ONLY.has(t),
                    action: state.phase === 'play' && state.turn === 0 ? 'ek-play' : '',
                    idx: i
                  })).join('')}
            </div>
            <div class="flex gap-2">
              ${state.phase === 'idle' || state.phase === 'done' ? `<button data-action="ek-new" class="px-6 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold">Deal New Game</button>`
                : state.turn === 0 && !me.dead ? `<button data-action="ek-draw" class="px-6 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-bold">Draw Card & End Turn (${(bombProb(0) * 100).toFixed(0)}% 💣)</button>`
                : '<span class="text-xs text-slate-400 italic">Bots playing...</span>'}
            </div>
          `}
        </div>
      </div>
    `;
  }

  return { render, onAction, updateBrain, getHint, botPlayTurn };
})();
