// Exploding Kittens — Base + All 8 Toggleable Expansion Packs
// (Imploding, Streaking, Barking, Zombie, Timebomb/VN-Mobile, Good vs. Evil, Rage Mode, Aggro & Creepy)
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
  badge: '8 Expansion Packs',
  sub: '2P–5P • Base + Imploding, Streaking, Barking, Zombie, Timebomb, Good/Evil, Rage & Aggro/Creepy',
  algo: 'Exact Bomb-Risk, Timebomb Countdown, Face-Up Imploding & Peek-Memory EV Solver',
  rules: 'Play as many action cards as you want, then Draw 1 card to end your turn. Toggle any combination of all 8 expansion packs in the bar: Imploding (face-up undefusable Imploding Kitten, Reverse, Draw Bottom, Feral Cat, Alter Future, Targeted Attack), Streaking (hold 1 Bomb safely, Super Skip, Future 5×, Swap Top/Bottom, Garbage Collection, Catomic Bomb, Mark, Cat Butt Curse), Barking (Barking pair trap, Bury, Tower of Power stash, Share Future, Potluck, Personal Attack), Zombie (Zombie Defuse + Revive dead players, Dig Deeper, Grave Robber, Feed the Dead, Clone), Timebomb & Mobile (3-turn Timebomb + Defuse Timebomb, Annoy, Search top 5, Discard 2, Slap), Good vs. Evil (Armageddon Godcat/Devilcat bluff, Godcat wild, Raising Heck), Rage Mode (Rage Cat steal token, Super Nope, Betrayal), and Aggro & Creepy (Buried Treasure, Flip Four, Draw From Anywhere, Choose Your Fate).'
};

export const engine = (() => {
  const CARDS = {
    // Base Game
    bomb:           { name: 'Exploding Kitten', icon: '💣', pack: 'base',         bg: 'from-rose-600 to-red-900 border-rose-400 text-white', desc: 'Explode unless Defused!' },
    defuse:         { name: 'Defuse',           icon: '🔧', pack: 'base',         bg: 'from-emerald-500 to-teal-800 border-emerald-300 text-white', desc: 'Save & re-insert Bomb' },
    attack:         { name: 'Attack (2×)',      icon: '⚡', pack: 'base',         bg: 'from-amber-500 to-orange-700 border-amber-300 text-slate-950', desc: 'End turn, next takes 2' },
    skip:           { name: 'Skip',             icon: '⏭️', pack: 'base',         bg: 'from-sky-500 to-blue-700 border-sky-300 text-white', desc: 'End turn without draw' },
    future:         { name: 'See Future 3×',    icon: '🔮', pack: 'base',         bg: 'from-fuchsia-500 to-purple-800 border-fuchsia-300 text-white', desc: 'Peek top 3 deck cards' },
    shuffle:        { name: 'Shuffle',          icon: '🔀', pack: 'base',         bg: 'from-indigo-500 to-slate-800 border-indigo-300 text-white', desc: 'Shuffle the draw pile' },
    favor:          { name: 'Favor',            icon: '🎁', pack: 'base',         bg: 'from-pink-500 to-rose-700 border-pink-300 text-white', desc: 'Steal a card from rival' },
    nope:           { name: 'Nope',             icon: '🚫', pack: 'base',         bg: 'from-red-700 to-slate-900 border-red-400 text-white', desc: 'Cancel an action card' },
    taco:           { name: 'Taco Cat',         icon: '🌮', pack: 'base',         bg: 'from-yellow-300 to-amber-500 border-yellow-200 text-slate-950', desc: 'Pair = Steal random' },
    melon:          { name: 'Cattermelon',      icon: '🍉', pack: 'base',         bg: 'from-lime-400 to-emerald-600 border-lime-200 text-slate-950', desc: 'Pair = Steal random' },
    beard:          { name: 'Beard Cat',        icon: '🧔', pack: 'base',         bg: 'from-orange-300 to-amber-600 border-orange-200 text-slate-950', desc: 'Pair = Steal random' },

    // 1. Imploding Kittens
    imploding_down: { name: 'Imploding (Down)', icon: '🌀', pack: 'imploding',    bg: 'from-violet-600 to-purple-950 border-violet-300 text-white', desc: 'Flips face-up into deck' },
    imploding_up:   { name: 'Imploding (UP!)',  icon: '☄️', pack: 'imploding',    bg: 'from-fuchsia-600 to-rose-950 border-fuchsia-300 text-white', desc: 'Cannot be Defused!' },
    reverse:        { name: 'Reverse',          icon: '🔄', pack: 'imploding',    bg: 'from-cyan-500 to-blue-800 border-cyan-300 text-white', desc: 'Flip direction & skip' },
    draw_bottom:    { name: 'Draw Bottom',      icon: '⬇️', pack: 'imploding',    bg: 'from-teal-500 to-emerald-800 border-teal-300 text-white', desc: 'Draw bottom card' },
    feral:          { name: 'Feral Cat',        icon: '🐾', pack: 'imploding',    bg: 'from-amber-400 to-yellow-600 border-amber-200 text-slate-950', desc: 'Wild Cat for pairs' },
    alter3:         { name: 'Alter Future 3×',  icon: '✨', pack: 'imploding',    bg: 'from-purple-500 to-indigo-800 border-purple-300 text-white', desc: 'Peek & reorder top 3' },
    target_attack:  { name: 'Targeted Attack',  icon: '🎯', pack: 'imploding',    bg: 'from-orange-500 to-red-700 border-orange-300 text-white', desc: 'Pick rival to take 2×' },

    // 2. Streaking Kittens
    streaking:      { name: 'Streaking Cat',    icon: '🏃', pack: 'streaking',    bg: 'from-pink-400 to-fuchsia-700 border-pink-200 text-white', desc: 'Hold 1 Bomb safely!' },
    super_skip:     { name: 'Super Skip',       icon: '⏩', pack: 'streaking',    bg: 'from-blue-500 to-indigo-800 border-blue-300 text-white', desc: 'End ALL owed turns' },
    future5:        { name: 'See Future 5×',    icon: '🔭', pack: 'streaking',    bg: 'from-violet-500 to-fuchsia-800 border-violet-300 text-white', desc: 'Peek top 5 deck cards' },
    swap_tb:        { name: 'Swap Top/Bot',     icon: '↕️', pack: 'streaking',    bg: 'from-slate-500 to-slate-800 border-slate-300 text-white', desc: 'Swap top & bottom' },
    garbage:        { name: 'Garbage Coll.',    icon: '🗑️', pack: 'streaking',    bg: 'from-lime-600 to-emerald-900 border-lime-300 text-white', desc: 'All put 1 card in deck' },
    catomic:        { name: 'Catomic Bomb',     icon: '☢️', pack: 'streaking',    bg: 'from-yellow-500 to-red-800 border-yellow-300 text-slate-950', desc: 'Put ALL Bombs on top!' },
    mark:           { name: 'Mark',             icon: '👁️', pack: 'streaking',    bg: 'from-amber-600 to-stone-800 border-amber-300 text-white', desc: 'Reveal a rival card' },
    curse:          { name: 'Cat Butt Curse',   icon: '🙈', pack: 'streaking',    bg: 'from-stone-600 to-neutral-900 border-stone-400 text-white', desc: 'Blind rival next turn' },

    // 3. Barking Kittens
    barking:        { name: 'Barking Kitten',   icon: '🐶', pack: 'barking',      bg: 'from-amber-500 to-yellow-800 border-amber-300 text-slate-950', desc: 'Match = rival explodes' },
    alter_now:      { name: 'Alter Future NOW', icon: '⚡', pack: 'barking',      bg: 'from-fuchsia-600 to-violet-900 border-fuchsia-300 text-white', desc: 'Reorder top 3 cards' },
    bury:           { name: 'Bury',             icon: '🕳️', pack: 'barking',      bg: 'from-amber-700 to-stone-900 border-amber-400 text-white', desc: 'Draw top & hide in deck' },
    personal_attack:{ name: 'Personal Attack',  icon: '🔥', pack: 'barking',      bg: 'from-red-500 to-orange-800 border-red-300 text-white', desc: 'Take 3 turns yourself' },
    share_future:   { name: 'Share Future',     icon: '🤝', pack: 'barking',      bg: 'from-purple-600 to-pink-800 border-purple-300 text-white', desc: 'Reorder & show next' },
    potluck:        { name: 'Potluck',          icon: '🍲', pack: 'barking',      bg: 'from-emerald-600 to-green-900 border-emerald-300 text-white', desc: 'Each puts 1 card on top' },
    tower:          { name: 'Tower of Power',   icon: '🏰', pack: 'barking',      bg: 'from-yellow-400 to-amber-700 border-yellow-200 text-slate-950', desc: '6-card anti-steal stash' },

    // 4. Zombie Kittens
    zombie:         { name: 'Zombie Kitten',    icon: '🧟', pack: 'zombie',       bg: 'from-lime-500 to-green-900 border-lime-300 text-slate-950', desc: 'Defuse + Revive dead!' },
    feed_dead:      { name: 'Feed the Dead',    icon: '🧠', pack: 'zombie',       bg: 'from-emerald-700 to-slate-900 border-emerald-400 text-white', desc: 'Give 1 card to dead' },
    grave_robber:   { name: 'Grave Robber',     icon: '⚰️', pack: 'zombie',       bg: 'from-slate-600 to-zinc-900 border-slate-400 text-white', desc: 'Loot discard / dead' },
    dig_deeper:     { name: 'Dig Deeper',       icon: '⛏️', pack: 'zombie',       bg: 'from-cyan-600 to-teal-900 border-cyan-300 text-white', desc: 'Peek top: keep or 2nd' },
    clone:          { name: 'Clone',            icon: '🧬', pack: 'zombie',       bg: 'from-indigo-500 to-fuchsia-800 border-indigo-300 text-white', desc: 'Copy last discard card' },

    // 5. Timebomb & VN/Mobile Pack
    timebomb:       { name: 'Timebomb Kitten',  icon: '⏱️', pack: 'timebomb',     bg: 'from-red-600 to-amber-900 border-amber-300 text-white', desc: 'Explodes in 3 turns!' },
    defuse_tb:      { name: 'Defuse Timebomb',  icon: '🧰', pack: 'timebomb',     bg: 'from-teal-400 to-emerald-800 border-teal-200 text-slate-950', desc: 'Disarm Timebomb/Bomb' },
    annoy:          { name: 'Annoy',            icon: '💢', pack: 'timebomb',     bg: 'from-rose-500 to-pink-900 border-rose-300 text-white', desc: 'Disable 2 rival cards' },
    search:         { name: 'Search',           icon: '🔎', pack: 'timebomb',     bg: 'from-sky-400 to-indigo-800 border-sky-200 text-white', desc: 'Pick 1 of top 5 & shuf' },
    discard2:       { name: 'Discard (2×)',     icon: '🔥', pack: 'timebomb',     bg: 'from-orange-600 to-stone-900 border-orange-300 text-white', desc: 'Burn 2 rival cards' },
    slap:           { name: 'Slap (+1×)',       icon: '👋', pack: 'timebomb',     bg: 'from-yellow-400 to-orange-700 border-yellow-200 text-slate-950', desc: 'End turn, stack +1' },

    // 6. Good vs. Evil
    armageddon:     { name: 'Armageddon',       icon: '⚖️', pack: 'gve',          bg: 'from-amber-400 to-rose-900 border-amber-200 text-white', desc: 'Godcat vs Devilcat duel' },
    godcat:         { name: 'Godcat',           icon: '😇', pack: 'gve',          bg: 'from-yellow-200 to-amber-500 border-white text-slate-950', desc: 'Wild Attack+Peek / Save' },
    raising_heck:   { name: 'Raising Heck',     icon: '😈', pack: 'gve',          bg: 'from-red-700 to-purple-950 border-red-400 text-white', desc: 'Peek top, send to bot' },

    // 7. Rage Mode
    rage_cat:       { name: 'Rage Cat',         icon: '😡', pack: 'rage',         bg: 'from-red-600 to-orange-950 border-red-300 text-white', desc: 'Grab Rage token & steal' },
    super_nope:     { name: 'Super Nope',       icon: '🛑', pack: 'rage',         bg: 'from-rose-800 to-black border-rose-400 text-white', desc: 'Un-nopeable cancel' },
    betrayal:       { name: 'Betrayal',         icon: '🗡️', pack: 'rage',         bg: 'from-slate-700 to-red-950 border-slate-400 text-white', desc: 'All rivals burn 1 card' },

    // 8. Aggro & Creepy
    buried_treasure:{ name: 'Buried Treasure',  icon: '💎', pack: 'aggro_creepy', bg: 'from-emerald-500 to-cyan-900 border-emerald-200 text-white', desc: 'Bury 1 from each at bot' },
    flip_four:      { name: 'Flip Four',        icon: '🃏', pack: 'aggro_creepy', bg: 'from-violet-600 to-slate-900 border-violet-300 text-white', desc: 'Reveal & flip top 4' },
    draw_anywhere:  { name: 'Draw Anywhere',    icon: '🎲', pack: 'aggro_creepy', bg: 'from-teal-500 to-slate-800 border-teal-300 text-white', desc: 'Draw mid-deck safely' },
    choose_fate:    { name: 'Choose Your Fate', icon: '👻', pack: 'aggro_creepy', bg: 'from-purple-700 to-black border-purple-400 text-white', desc: 'Lock rival actions next' }
  };

  const CAT_TYPES = new Set(['taco', 'melon', 'beard', 'feral']);
  const PASSIVE_ONLY = new Set(['bomb', 'defuse', 'zombie', 'nope', 'super_nope', 'streaking', 'timebomb']);
  const PACK_LIST = [
    { key: 'imploding',    label: 'Imploding',    icon: '🌀' },
    { key: 'streaking',    label: 'Streaking',    icon: '🏃' },
    { key: 'barking',      label: 'Barking',      icon: '🐶' },
    { key: 'zombie',       label: 'Zombie',       icon: '🧟' },
    { key: 'timebomb',     label: 'Timebomb',     icon: '⏱️' },
    { key: 'gve',          label: 'Good/Evil',    icon: '😇' },
    { key: 'rage',         label: 'Rage',         icon: '😡' },
    { key: 'aggro_creepy', label: 'Aggro/Creepy', icon: '👻' }
  ];

  function renderEKCard(type, opts = {}) {
    const info = CARDS[type] || CARDS.skip;
    const sz = opts.small ? 'w-14 h-20 text-[9px]' : 'w-20 h-28 sm:w-24 sm:h-32 text-[10px]';
    const blinded = opts.blind;
    const disabled = opts.annoyed;
    const bg = blinded ? 'from-stone-700 to-stone-950 border-stone-500 text-stone-300'
      : disabled ? 'from-rose-950 to-slate-950 border-rose-700/60 text-rose-300/60' : info.bg;
    return `<button ${opts.action && !disabled ? `data-action="${opts.action}" data-idx="${opts.idx}"` : ''} class="${sz} rounded-xl bg-gradient-to-b ${bg} border-2 p-1.5 flex flex-col items-center justify-between shadow-lg ${opts.playable && !disabled ? 'hover:-translate-y-2 cursor-pointer transition' : 'opacity-80'}">
      <div class="font-black leading-tight text-center truncate w-full">${blinded ? '???' : info.name}</div>
      <div class="${opts.small ? 'text-xl' : 'text-3xl'} leading-none">${blinded ? '🙈' : (disabled ? '💢' : info.icon)}</div>
      <div class="text-[8px] leading-tight text-center opacity-90">${opts.small ? '' : (blinded ? 'Blinded!' : (disabled ? 'Annoyed!' : info.desc))}</div>
    </button>`;
  }

  let state = {
    playerCount: 4,
    exp: { imploding: true, streaking: true, barking: true, zombie: true, timebomb: true, gve: true, rage: true, aggro_creepy: true },
    seats: [],
    deck: [],
    discard: [],
    turn: 0,
    dir: 1,
    turnsLeft: 1,
    phase: 'idle', // idle | play | reinsert | alter | dig | target | search | armageddon | done
    reinsertCard: 'bomb',
    reinsertSource: 'defuse',
    alterCount: 3,
    alterShare: false,
    digCard: null,
    searchCards: [],
    armaGodSlot: 0,
    armaRivalIdx: 1,
    targetAction: null,
    targetLabel: '',
    targetPool: [],
    targetMeta: '',
    pendingNope: null,
    barkingOwner: -1,
    rageOwner: -1,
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
    return card === 'bomb' || card === 'imploding_up' || card === 'timebomb';
  }

  function topCard() {
    return state.deck.length ? state.deck[state.deck.length - 1] : null;
  }

  function bombProb(seatIdx = 0) {
    if (!state.deck.length) return 0;
    if (topCard() === 'imploding_up') return 1;
    const s = state.seats[seatIdx];
    const hasStreakingSlot = s && s.hand.includes('streaking') && !s.hand.includes('bomb');
    const lethalCount = state.deck.filter(c =>
      c === 'imploding_up' || c === 'timebomb' || (c === 'bomb' && !hasStreakingSlot)
    ).length;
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

  function isCardPlayable(seat, handIdx) {
    const t = seat.hand[handIdx];
    if (!t) return false;
    if (seat.locked) return false;
    if (seat.annoyed > 0 && handIdx < seat.annoyed) return false;
    if (t === 'defuse_tb') return seat.timebomb > 0;
    if (PASSIVE_ONLY.has(t)) return false;
    return true;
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
    if (state.exp.timebomb) {
      base.push('defuse_tb', 'defuse_tb', 'defuse_tb', 'annoy', 'annoy', 'search', 'search', 'discard2', 'slap', 'slap');
    }
    if (state.exp.gve) {
      base.push('armageddon', 'armageddon', 'raising_heck', 'raising_heck');
    }
    if (state.exp.rage) {
      base.push('rage_cat', 'rage_cat', 'super_nope', 'betrayal', 'betrayal');
    }
    if (state.exp.aggro_creepy) {
      base.push('buried_treasure', 'flip_four', 'flip_four', 'draw_anywhere', 'draw_anywhere', 'choose_fate');
    }

    let pool = shuffle(base);
    state.seats = Array.from({ length: state.playerCount }, (_, i) => ({
      idx: i,
      name: i === 0 ? 'You' : `Bot ${i}`,
      hand: [state.exp.zombie && i % 2 === 1 ? 'zombie' : 'defuse', ...pool.splice(0, 5)],
      dead: false,
      knownTopBomb: false,
      blind: false,
      locked: false,
      annoyed: 0,
      timebomb: 0,
      stash: 0,
      marked: null
    }));

    const bombs = [];
    if (state.exp.imploding) {
      bombs.push('imploding_down');
      for (let i = 0; i < Math.max(1, state.playerCount - 2); i++) bombs.push('bomb');
    } else {
      for (let i = 0; i < state.playerCount - 1; i++) bombs.push('bomb');
    }
    if (state.exp.timebomb) {
      bombs.push('timebomb', 'timebomb');
    }

    const extraDefuses = state.exp.zombie ? ['zombie', 'defuse'] : ['defuse'];
    state.deck = shuffle([...pool, ...bombs, ...extraDefuses]);
    state.discard = [];
    state.turn = 0;
    state.dir = 1;
    state.turnsLeft = 1;
    state.peek = null;
    state.barkingOwner = -1;
    state.rageOwner = -1;
    state.pendingNope = null;
    state.digCard = null;
    state.searchCards = [];
    state.phase = 'play';
    const activePacks = PACK_LIST.filter(p => state.exp[p.key]).map(p => p.label);
    const packLabel = activePacks.length === PACK_LIST.length ? 'All 8 Packs' : (activePacks.length ? `${activePacks.length} Packs` : 'Base Game');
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

  function tickTimebomb(seat) {
    if (!seat || seat.dead || seat.timebomb <= 0) return;
    seat.timebomb--;
    if (seat.timebomb === 0) {
      const tbIdx = seat.hand.indexOf('defuse_tb');
      if (tbIdx >= 0) {
        seat.hand.splice(tbIdx, 1);
        state.discard.push('defuse_tb');
        Sound.win();
        pushLog(`🧰 ${seat.name} played Defuse Timebomb at the last second — Timebomb destroyed!`);
      } else {
        seat.dead = true;
        if (!state.exp.zombie) seat.hand = [];
        triggerTableShake(); Sound.lose();
        pushLog(`⏱️💥 ${seat.name}'s Timebomb hit 0 with no Defuse Timebomb and EXPLODED!`);
      }
    } else {
      pushLog(`⏱️ ${seat.name}'s Timebomb ticks down (${seat.timebomb} turn${seat.timebomb > 1 ? 's' : ''} left)!`);
    }
  }

  function endSubTurn(seatIdx, opts = {}) {
    state.peek = null;
    const prevSeat = state.seats[seatIdx];
    if (prevSeat) {
      prevSeat.blind = false;
      prevSeat.locked = false;
      prevSeat.annoyed = 0;
      if (!opts.skipTick) tickTimebomb(prevSeat);
    }

    if (opts.superSkip) {
      state.turn = nextAlive(seatIdx);
      state.turnsLeft = 1;
    } else if (opts.targetIdx !== undefined && opts.targetIdx >= 0 && !state.seats[opts.targetIdx].dead) {
      state.turn = opts.targetIdx;
      state.turnsLeft = state.turnsLeft > 1 ? state.turnsLeft + 1 : 2;
    } else if (opts.passedAttack) {
      state.turn = nextAlive(seatIdx);
      state.turnsLeft = state.turnsLeft > 1 ? state.turnsLeft + 1 : 2;
    } else if (opts.slap) {
      state.turn = nextAlive(seatIdx);
      state.turnsLeft = state.turnsLeft + 1;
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
    const warnTags = [];
    if (state.turnsLeft > 1) warnTags.push(`${state.turnsLeft} draws owed!`);
    if (cur.blind) warnTags.push('🙈 BLINDED');
    if (cur.locked) warnTags.push('🔒 LOCKED (must Draw)');
    if (cur.timebomb > 0) warnTags.push(`⏱️ Timebomb: ${cur.timebomb}`);
    state.status = cur.idx === 0
      ? `Your turn${warnTags.length ? ` (${warnTags.join(' · ')})` : ''} — play actions or Draw.`
      : `${cur.name} thinking${state.turnsLeft > 1 ? ` (${state.turnsLeft} turns)` : ''}...`;
    renderActiveGame();
    if (state.turn !== 0) state.timer = setTimeout(runBot, 660);
  }

  function tryBotNope(actorIdx, actionName) {
    const nopeable = new Set(['attack', 'target_attack', 'favor', 'catomic', 'curse', 'barking', 'garbage', 'annoy', 'discard2', 'betrayal', 'armageddon', 'choose_fate', 'slap']);
    if (!nopeable.has(actionName)) return false;
    for (const s of alive()) {
      if (s.idx === actorIdx) continue;
      const sn = s.hand.indexOf('super_nope');
      const ni = sn >= 0 ? sn : s.hand.indexOf('nope');
      if (ni >= 0 && Math.random() < 0.42) {
        const used = s.hand.splice(ni, 1)[0];
        state.discard.push(used);
        animateCardFlight(s.idx, CARDS[used].icon, true);
        pushLog(`${CARDS[used].icon} ${s.name} played ${CARDS[used].name} on ${state.seats[actorIdx].name}'s ${CARDS[actionName].name}!`);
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
    let idx = random ? Math.floor(Math.random() * target.hand.length) : target.hand.findIndex(c => !PASSIVE_ONLY.has(c) && c !== 'godcat');
    if (idx < 0) idx = 0;
    const stolen = target.hand.splice(idx, 1)[0];
    if (target.marked === stolen) target.marked = null;
    if (stolen === 'bomb') {
      pushLog(`💣 ${thief.name} stole ${target.name}'s hidden Exploding Kitten!`);
      resolveBombDraw(thief.idx, 'bomb', false);
      return;
    }
    thief.hand.push(stolen);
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
    const target = dead.find(d => d.idx === 0) || dead[0];
    target.dead = false;
    target.blind = false;
    target.locked = false;
    target.annoyed = 0;
    target.timebomb = 0;
    target.knownTopBomb = false;
    if (target.hand.length < 2) target.hand.push('skip', 'shuffle');
    pushLog(`🧟 ${state.seats[reviverIdx].name}'s Zombie Kitten REVIVED ${target.name} back into the game!`);
  }

  function resolveBombDraw(seatIdx, card, endsTurn = true) {
    const s = state.seats[seatIdx];

    // Timebomb Kitten: sits in front of player for 3 turns!
    if (card === 'timebomb') {
      s.timebomb = 3;
      Sound.click();
      pushLog(`⏱️ ${s.name} drew a TIMEBOMB KITTEN! It explodes in 3 turns unless disarmed with Defuse Timebomb!`);
      if (endsTurn) endSubTurn(seatIdx, { skipTick: true });
      else renderActiveGame();
      return true;
    }

    // Imploding Kitten face-down: flip face-up & re-insert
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

    // Streaking Kitten passive protection
    if (card === 'bomb' && s.hand.includes('streaking') && !s.hand.includes('bomb')) {
      s.hand.push('bomb');
      Sound.card();
      pushLog(seatIdx === 0 ? '🏃 Streaking Kitten let you secretly keep the Exploding Kitten in hand!' : `${s.name} drew safely (${state.deck.length} cards left).`);
      if (endsTurn) endSubTurn(seatIdx);
      return true;
    }

    // Save check: Zombie > Defuse > Defuse Timebomb > Godcat (respecting annoyed disabled slots)
    const findUsable = (cName) => s.hand.findIndex((c, idx) => c === cName && !(s.annoyed > 0 && idx < s.annoyed));
    const zi = findUsable('zombie');
    const di = findUsable('defuse');
    const ti = findUsable('defuse_tb');
    const gi = findUsable('godcat');
    let saveIdx = -1;
    if (zi >= 0 && (di < 0 || deadSeats().length > 0)) saveIdx = zi;
    else if (di >= 0) saveIdx = di;
    else if (ti >= 0) saveIdx = ti;
    else if (gi >= 0) saveIdx = gi;

    if (saveIdx >= 0) {
      const saveCard = s.hand.splice(saveIdx, 1)[0];
      state.discard.push(saveCard);
      Sound.win();
      if (saveCard === 'zombie') reviveDeadPlayer(seatIdx);
      if (seatIdx === 0) {
        state.phase = 'reinsert';
        state.reinsertCard = 'bomb';
        state.reinsertSource = saveCard;
        state.status = `${CARDS[saveCard].icon} ${CARDS[saveCard].name} saved you! Choose where to hide the Exploding Kitten:`;
        pushLog(`${CARDS[saveCard].icon} You defused an Exploding Kitten with ${CARDS[saveCard].name}!`);
        renderActiveGame();
        return true;
      }
      const pos = Math.max(0, state.deck.length - (Math.random() < 0.65 ? 0 : 1));
      state.deck.splice(pos, 0, 'bomb');
      pushLog(`${CARDS[saveCard].icon} ${s.name} saved themselves with ${CARDS[saveCard].name} and hid the bomb!`);
      if (endsTurn) endSubTurn(seatIdx);
      return true;
    }

    // BOOM! Eliminated
    s.dead = true;
    s.timebomb = 0;
    if (!state.exp.zombie) s.hand = [];
    else s.hand = s.hand.filter(c => c !== 'bomb');
    triggerTableShake(); Sound.lose();
    pushLog(`💥 ${s.name} drew an Exploding Kitten with no usable Defuse and EXPLODED!`);
    state.status = `💥 ${s.name} EXPLODED and is out!`;
    if (endsTurn) endSubTurn(seatIdx);
    else { checkWinner(); renderActiveGame(); }
    return true;
  }

  function executeActionCard(seatIdx, type, cloned = false) {
    const s = state.seats[seatIdx];
    const rivals = alive().filter(o => o.idx !== seatIdx);
    const richestRival = rivals.filter(o => o.hand.length > 0).sort((a, b) => b.hand.length - a.hand.length)[0];

    if (type === 'defuse_tb') {
      if (s.timebomb > 0) {
        s.timebomb = 0;
        Sound.win();
        pushLog(`🧰 ${s.name} disarmed and destroyed their Timebomb Kitten!`);
        state.status = `🧰 ${s.name} disarmed their Timebomb!`;
      }
      renderActiveGame();
    } else if (type === 'skip') {
      pushLog(`${s.name} played ${cloned ? 'Clone → ' : ''}Skip!`);
      endSubTurn(seatIdx);
    } else if (type === 'super_skip') {
      pushLog(`⏩ ${s.name} played Super Skip — canceled ALL ${state.turnsLeft} owed turns!`);
      endSubTurn(seatIdx, { superSkip: true });
    } else if (type === 'slap') {
      pushLog(`👋 ${s.name} SLAPPED the next player (+1 stacked turn)!`);
      endSubTurn(seatIdx, { slap: true });
    } else if (type === 'reverse') {
      state.dir *= -1;
      pushLog(`🔄 ${s.name} reversed turn order (${state.dir === 1 ? 'Clockwise' : 'Counter-Clockwise'}) & ended turn!`);
      endSubTurn(seatIdx);
    } else if (type === 'draw_bottom') {
      pushLog(`⬇️ ${s.name} drew from the BOTTOM of the deck!`);
      drawCard(seatIdx, 'bottom');
    } else if (type === 'draw_anywhere') {
      pushLog(`🎲 ${s.name} drew from the MIDDLE of the deck!`);
      drawCard(seatIdx, 'middle');
    } else if (type === 'attack') {
      pushLog(`⚡ ${s.name} played Attack! Next player takes 2 turns.`);
      endSubTurn(seatIdx, { passedAttack: true });
    } else if (type === 'target_attack') {
      if (seatIdx === 0 && rivals.length > 1) {
        askTarget('target_attack', '🎯 Attack', '🎯 Targeted Attack! Choose which rival must take 2 turns:', rivals);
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
      const safe = topK.filter(c => !isLethal(c));
      const lethal = topK.filter(c => isLethal(c));
      const orderedTopFirst = [...safe, ...lethal];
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
      const cands = rivals.filter(o => o.hand.length > 0 || o.stash > 0);
      if (seatIdx === 0 && cands.length > 1) {
        askTarget('favor', '🎁 Favor', '🎁 Favor! Choose which rival must give you a card:', cands);
        return;
      }
      const tgt = cands.sort((a, b) => b.hand.length - a.hand.length)[0];
      if (tgt) {
        stealFrom(s, tgt, false);
        pushLog(`🎁 ${s.name} took a Favor card from ${tgt.name}!`);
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
      pushLog(`🗑️ ${s.name} played Garbage Collection — everyone returned 1 card & shuffled!`);
      renderActiveGame();
    } else if (type === 'catomic') {
      const bombs = state.deck.filter(c => c === 'bomb' || c === 'timebomb');
      const rest = shuffle(state.deck.filter(c => c !== 'bomb' && c !== 'timebomb'));
      state.deck = [...rest, ...bombs];
      state.seats.forEach(x => { x.knownTopBomb = bombs.length > 0; });
      pushLog(`☢️ ${s.name} dropped a CATOMIC BOMB! All ${bombs.length} Bombs are now on TOP!`);
      endSubTurn(seatIdx);
    } else if (type === 'mark') {
      const cands = rivals.filter(o => o.hand.length > 0);
      if (seatIdx === 0 && cands.length > 1) {
        askTarget('mark', '👁️ Mark', '👁️ Mark! Choose which rival to reveal a card from:', cands);
        return;
      }
      const tgt = cands.sort((a, b) => b.hand.length - a.hand.length)[0];
      if (tgt && tgt.hand.length) {
        const pick = tgt.hand[Math.floor(Math.random() * tgt.hand.length)];
        tgt.marked = pick;
        pushLog(`👁️ ${s.name} marked ${tgt.name}'s ${CARDS[pick].icon} ${CARDS[pick].name}!`);
      }
      renderActiveGame();
    } else if (type === 'curse') {
      if (seatIdx === 0 && rivals.length > 1) {
        askTarget('curse', '🙈 Blind', '🙈 Curse of the Cat Butt! Choose which rival to blind next turn:', rivals);
        return;
      }
      const tgt = richestRival || rivals[0];
      if (tgt) {
        tgt.blind = true;
        pushLog(`🙈 ${s.name} cursed ${tgt.name} with Curse of the Cat Butt (blind next turn)!`);
      }
      renderActiveGame();
    } else if (type === 'annoy') {
      const cands = rivals.filter(o => o.hand.length > 0);
      if (seatIdx === 0 && cands.length > 1) {
        askTarget('annoy', '💢 Annoy', '💢 Annoy! Choose which rival gets 2 cards disabled until they draw:', cands);
        return;
      }
      const tgt = cands.sort((a, b) => b.hand.length - a.hand.length)[0] || rivals[0];
      if (tgt) {
        tgt.annoyed = Math.min(tgt.hand.length, tgt.annoyed + 2);
        pushLog(`💢 ${s.name} played ANNOY on ${tgt.name} — 2 cards disabled until they draw!`);
      }
      renderActiveGame();
    } else if (type === 'search') {
      const k = Math.min(5, state.deck.length);
      if (k === 0) { renderActiveGame(); return; }
      const topK = state.deck.splice(state.deck.length - k, k).reverse();
      if (seatIdx === 0) {
        state.searchCards = topK;
        state.phase = 'search';
        state.status = '🔎 Search: pick 1 card from the top 5 to keep (rest are shuffled back):';
        renderActiveGame();
        return;
      }
      // Bot picks best non-lethal card
      let pickIdx = topK.findIndex(c => c === 'defuse_tb' || c === 'defuse' || c === 'zombie' || c === 'godcat' || c === 'super_skip' || c === 'attack');
      if (pickIdx < 0) pickIdx = topK.findIndex(c => !isLethal(c));
      if (pickIdx >= 0) {
        const picked = topK.splice(pickIdx, 1)[0];
        s.hand.push(picked);
      }
      state.deck = shuffle([...state.deck, ...topK]);
      state.seats.forEach(x => { x.knownTopBomb = false; });
      pushLog(`🔎 ${s.name} searched the top ${k} cards, kept 1, and shuffled the rest!`);
      renderActiveGame();
    } else if (type === 'discard2') {
      const cands = rivals.filter(o => o.hand.length > 0);
      if (seatIdx === 0 && cands.length > 1) {
        askTarget('discard2', '🔥 Burn 2', '🔥 Discard (2×)! Choose which rival must burn 2 random cards:', cands);
        return;
      }
      const tgt = cands.sort((a, b) => b.hand.length - a.hand.length)[0] || rivals[0];
      if (tgt && tgt.hand.length) {
        let burned = 0;
        for (let b = 0; b < 2 && tgt.hand.length > 0; b++) {
          const idx = Math.floor(Math.random() * tgt.hand.length);
          const c = tgt.hand.splice(idx, 1)[0];
          state.discard.push(c);
          burned++;
        }
        pushLog(`🔥 ${s.name} forced ${tgt.name} to discard ${burned} random card(s)!`);
      }
      renderActiveGame();
    } else if (type === 'armageddon') {
      if (seatIdx === 0 && rivals.length > 1) {
        askTarget('armageddon', '⚖️ Duel', '⚖️ Armageddon! Choose which rival to duel for 😇 Godcat vs 😈 Devilcat:', rivals);
        return;
      }
      const tgt = richestRival || rivals[0];
      if (!tgt) { renderActiveGame(); return; }
      if (seatIdx === 0) {
        state.armaGodSlot = Math.random() < 0.5 ? 0 : 1;
        state.armaRivalIdx = tgt.idx;
        state.phase = 'armageddon';
        state.status = `⚖️ ARMAGEDDON vs ${tgt.name}! Pick Card A or Card B — one is 😇 Godcat, the other is 😈 Devilcat!`;
        renderActiveGame();
        return;
      }
      // Bot vs rival Armageddon
      const botWins = Math.random() < 0.5;
      if (botWins) {
        s.hand.push('godcat');
        pushLog(`⚖️ ${s.name} won Armageddon against ${tgt.name} (got 😇 Godcat; ${tgt.name} got 😈 Devilcat)!`);
        resolveBombDraw(tgt.idx, 'bomb', false);
      } else {
        tgt.hand.push('godcat');
        pushLog(`⚖️ ${tgt.name} won Armageddon against ${s.name} (got 😇 Godcat; ${s.name} got 😈 Devilcat)!`);
        resolveBombDraw(s.idx, 'bomb', false);
      }
      renderActiveGame();
    } else if (type === 'godcat') {
      const top3 = state.deck.slice(-3).reverse();
      if (seatIdx === 0) state.peek = top3;
      else s.knownTopBomb = top3.length > 0 && isLethal(top3[0]);
      pushLog(`😇 ${s.name} unleashed GODCAT — peeked top 3 & launched Attack (2×)!`);
      endSubTurn(seatIdx, { passedAttack: true });
    } else if (type === 'raising_heck') {
      if (state.deck.length >= 2) {
        const top = state.deck.pop();
        if (isLethal(top) || Math.random() < 0.5) {
          state.deck.unshift(top);
          pushLog(`😈 ${s.name} played Raising Heck and sent the top card to the bottom!`);
        } else {
          state.deck.push(top);
          pushLog(`😈 ${s.name} played Raising Heck and left the top card on top.`);
        }
      }
      renderActiveGame();
    } else if (type === 'rage_cat') {
      if (state.rageOwner >= 0 && state.rageOwner !== seatIdx && !state.seats[state.rageOwner].dead) {
        const prev = state.seats[state.rageOwner];
        if (prev.hand.length) {
          const burned = prev.hand.splice(Math.floor(Math.random() * prev.hand.length), 1)[0];
          state.discard.push(burned);
        }
        pushLog(`😡 ${s.name} snatched the RAGE CAT from ${prev.name} and burned 1 of their cards!`);
      }
      state.rageOwner = seatIdx;
      const cands = rivals.filter(o => o.hand.length > 0 || o.stash > 0);
      if (seatIdx === 0 && cands.length > 1) {
        askTarget('rage_cat', '😡 Steal', '😡 Rage Cat! Choose which rival to steal a random card from:', cands);
        return;
      }
      const tgt = cands.sort((a, b) => b.hand.length - a.hand.length)[0];
      if (tgt) {
        stealFrom(s, tgt, true);
        pushLog(`😡 ${s.name} wielded the Rage Cat and stole a card from ${tgt.name}!`);
      }
      renderActiveGame();
    } else if (type === 'betrayal') {
      for (const r of rivals) {
        if (r.hand.length) {
          const idx = r.hand.findIndex(c => !PASSIVE_ONLY.has(c));
          const c = r.hand.splice(idx >= 0 ? idx : 0, 1)[0];
          state.discard.push(c);
        }
      }
      pushLog(`🗡️ ${s.name} played BETRAYAL — every rival discarded 1 card!`);
      renderActiveGame();
    } else if (type === 'buried_treasure') {
      const pile = [];
      for (const p of alive()) {
        if (!p.hand.length) continue;
        const idx = p.hand.findIndex(c => !PASSIVE_ONLY.has(c));
        pile.push(p.hand.splice(idx >= 0 ? idx : 0, 1)[0]);
      }
      state.deck.unshift(...shuffle(pile));
      pushLog(`💎 ${s.name} played Buried Treasure — 1 card from each player buried at the bottom!`);
      renderActiveGame();
    } else if (type === 'flip_four') {
      const k = Math.min(4, state.deck.length);
      if (k > 0) {
        const seg = state.deck.slice(-k);
        // Flip imploding_down <-> imploding_up and reverse the bundle!
        const flipped = seg.reverse().map(c => c === 'imploding_down' ? 'imploding_up' : (c === 'imploding_up' ? 'imploding_down' : c));
        state.deck.splice(state.deck.length - k, k, ...flipped);
        const topView = flipped.slice().reverse();
        state.peek = topView;
        state.seats.forEach(x => { x.knownTopBomb = isLethal(topView[0]); });
        pushLog(`🃏 ${s.name} played FLIP FOUR — top ${k} cards flipped face-up: ${topView.map(c => CARDS[c].icon).join(' ')}!`);
      }
      renderActiveGame();
    } else if (type === 'choose_fate') {
      const nxt = state.seats[nextAlive(seatIdx)];
      if (nxt) nxt.locked = true;
      pushLog(`👻 ${s.name} played Choose Your Fate — ${nxt ? nxt.name : 'next player'} cannot play cards next turn!`);
      endSubTurn(seatIdx);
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
        state.deck.push(top);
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
      const prev = [...state.discard].slice(0, -1).reverse().find(c => !PASSIVE_ONLY.has(c) && !CAT_TYPES.has(c) && c !== 'clone' && c !== 'defuse_tb');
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
    if (!isCardPlayable(s, handIdx)) return;
    const type = s.hand[handIdx];

    if (CAT_TYPES.has(type)) {
      const otherIdx = canPairCat(s.hand, handIdx);
      if (otherIdx < 0 || (s.annoyed > 0 && otherIdx < s.annoyed)) {
        if (seatIdx === 0) { state.status = `Need 2 matching Cats (or a 🐾 Feral Cat) to steal a random card!`; renderActiveGame(); }
        return;
      }
      const otherType = s.hand[otherIdx];
      const hi = Math.max(handIdx, otherIdx), lo = Math.min(handIdx, otherIdx);
      s.hand.splice(hi, 1); s.hand.splice(lo, 1);
      state.discard.push(type, otherType);
      const targets = alive().filter(o => o.idx !== seatIdx && (o.hand.length > 0 || o.stash > 0));
      Sound.card(); animateCardFlight(seatIdx, CARDS[type].icon, false);
      if (seatIdx === 0 && targets.length > 1) {
        askTarget('cat_pair', `${CARDS[type].icon} Steal`, `${CARDS[type].icon}+${CARDS[otherType].icon} Cat Pair! Choose which rival to steal a random card from:`, targets, `${CARDS[type].icon}+${CARDS[otherType].icon}`);
        return;
      }
      if (seatIdx !== 0 && humanUsableNope().any) {
        state.pendingNope = { actorIdx: seatIdx, type, isCatPair: true, otherType };
        state.phase = 'nope_window';
        state.status = `🚫 ${s.name} played ${CARDS[type].icon}+${CARDS[otherType].icon} Cat Pair to steal a card! Nope it or Allow?`;
        renderActiveGame();
        return;
      }
      if (targets.length) {
        const tgt = targets.sort((a, b) => b.hand.length - a.hand.length)[0];
        stealFrom(s, tgt, true);
        pushLog(`${s.name} played ${CARDS[type].icon}+${CARDS[otherType].icon} pair and stole from ${tgt.name}!`);
      }
      renderActiveGame(); return;
    }

    s.hand.splice(handIdx, 1);
    if (s.marked === type) s.marked = null;
    state.discard.push(type);
    Sound.card(); animateCardFlight(seatIdx, CARDS[type].icon, type === 'attack' || type === 'target_attack' || type === 'catomic' || type === 'armageddon');

    if (seatIdx !== 0 && type !== 'defuse_tb' && humanUsableNope().any) {
      state.pendingNope = { actorIdx: seatIdx, type, isCatPair: false };
      state.phase = 'nope_window';
      state.status = `🚫 ${s.name} played ${CARDS[type].icon} ${CARDS[type].name}! Play Nope or Allow?`;
      renderActiveGame();
      return;
    }

    if (tryBotNope(seatIdx, type)) {
      state.status = `🚫 ${CARDS[type].name} was NOPED!`;
      renderActiveGame(); return;
    }

    executeActionCard(seatIdx, type, false);
  }

  function humanUsableNope() {
    const me = state.seats[0];
    if (!me || me.dead) return { nopeIdx: -1, superIdx: -1, any: false };
    const nopeIdx = me.hand.findIndex((c, i) => c === 'nope' && !(me.annoyed > 0 && i < me.annoyed));
    const superIdx = me.hand.findIndex((c, i) => c === 'super_nope' && !(me.annoyed > 0 && i < me.annoyed));
    return { nopeIdx, superIdx, any: nopeIdx >= 0 || superIdx >= 0 };
  }

  function resolveNopeWindow(choice) {
    if (state.phase !== 'nope_window' || !state.pendingNope) return;
    const { actorIdx, type, isCatPair, otherType } = state.pendingNope;
    state.pendingNope = null;
    state.phase = 'play';
    const actor = state.seats[actorIdx];
    const me = state.seats[0];
    const { nopeIdx, superIdx } = humanUsableNope();

    if ((choice === 'nope' && nopeIdx >= 0) || (choice === 'super_nope' && superIdx >= 0)) {
      const useSuper = choice === 'super_nope' && superIdx >= 0;
      const idx = useSuper ? superIdx : nopeIdx;
      const used = me.hand.splice(idx, 1)[0];
      state.discard.push(used);
      Sound.click();
      animateCardFlight(0, CARDS[used].icon, true);

      // Can a bot counter-Nope ("Yup!")? Not against Super Nope!
      if (!useSuper) {
        for (const b of alive()) {
          if (b.idx === 0) continue;
          const bsn = b.hand.indexOf('super_nope');
          const bni = bsn >= 0 ? bsn : b.hand.indexOf('nope');
          if (bni >= 0 && Math.random() < 0.30) {
            const counter = b.hand.splice(bni, 1)[0];
            state.discard.push(counter);
            animateCardFlight(b.idx, CARDS[counter].icon, true);
            pushLog(`🚫→✅ ${b.name} played ${CARDS[counter].name} on your Nope (YUP!) — ${actor.name}'s ${CARDS[type].name} goes through!`);
            if (isCatPair) {
              const targets = alive().filter(o => o.idx !== actorIdx && (o.hand.length > 0 || o.stash > 0));
              if (targets.length) {
                const tgt = targets.sort((a, b2) => b2.hand.length - a.hand.length)[0];
                stealFrom(actor, tgt, true);
                pushLog(`${actor.name} played ${CARDS[type].icon}+${CARDS[otherType].icon} pair and stole from ${tgt.name}!`);
              }
              renderActiveGame();
            } else {
              executeActionCard(actorIdx, type, false);
            }
            if (state.phase === 'play' && state.turn !== 0) state.timer = setTimeout(runBot, 620);
            return;
          }
        }
      }

      pushLog(`${CARDS[used].icon} You ${useSuper ? 'SUPER NOPED' : 'NOPED'} ${actor.name}'s ${isCatPair ? 'Cat Pair' : CARDS[type].name}!`);
      state.status = `${CARDS[used].icon} Canceled ${actor.name}'s ${isCatPair ? 'Cat Pair' : CARDS[type].name}!`;
      renderActiveGame();
      if (state.phase === 'play' && state.turn !== 0) state.timer = setTimeout(runBot, 620);
      return;
    }

    // Allowed! Resolve the bot's action normally
    if (isCatPair) {
      const targets = alive().filter(o => o.idx !== actorIdx && (o.hand.length > 0 || o.stash > 0));
      if (targets.length) {
        const tgt = targets.sort((a, b) => b.hand.length - a.hand.length)[0];
        stealFrom(actor, tgt, true);
        pushLog(`${actor.name} played ${CARDS[type].icon}+${CARDS[otherType].icon} pair and stole from ${tgt.name}!`);
      }
      renderActiveGame();
    } else {
      executeActionCard(actorIdx, type, false);
    }
    if (state.phase === 'play' && state.turn !== 0) state.timer = setTimeout(runBot, 620);
  }

  function drawCard(seatIdx, where = 'top') {
    if (state.phase !== 'play' || state.turn !== seatIdx) return;
    const s = state.seats[seatIdx];
    let card = null;
    if (state.deck.length > 0) {
      if (where === 'bottom') card = state.deck.shift();
      else if (where === 'middle') card = state.deck.splice(Math.floor(state.deck.length / 2), 1)[0];
      else card = state.deck.pop();
    }
    state.peek = null;
    s.knownTopBomb = false;
    animateCardFlight(seatIdx, '', false, true);

    if (!card) {
      pushLog(`Deck is empty — ${s.name} ends turn safely.`);
      endSubTurn(seatIdx);
      return;
    }

    if (card === 'bomb' || card === 'imploding_down' || card === 'imploding_up' || card === 'timebomb') {
      resolveBombDraw(seatIdx, card, true);
      return;
    }

    s.hand.push(card);
    Sound.card();
    pushLog(`${s.name} drew ${where !== 'top' ? `from ${where} ` : ''}safely (${state.deck.length} cards left).`);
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
    let topK = state.deck.slice(-k).reverse();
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
      if (isLethal(top) || top === 'imploding_down') { resolveBombDraw(0, top, true); return; }
      state.seats[0].hand.push(top);
      Sound.card();
      pushLog(`⛏️ You kept ${CARDS[top].icon} ${CARDS[top].name} from Dig Deeper.`);
      endSubTurn(0);
    } else {
      const second = state.deck.pop();
      state.deck.push(top);
      pushLog(`⛏️ You left ${CARDS[top].name} on top and drew the 2nd card!`);
      if (isLethal(second) || second === 'imploding_down') { resolveBombDraw(0, second, true); return; }
      if (second) state.seats[0].hand.push(second);
      Sound.card();
      endSubTurn(0);
    }
  }

  function resolveSearch(pickIdx) {
    if (state.phase !== 'search') return;
    const cards = state.searchCards.slice();
    state.searchCards = [];
    state.phase = 'play';
    const i = Math.max(0, Math.min(cards.length - 1, Number(pickIdx) || 0));
    const picked = cards.splice(i, 1)[0];
    state.deck = shuffle([...state.deck, ...cards]);
    state.seats.forEach(x => { x.knownTopBomb = false; });
    if (picked) {
      if (isLethal(picked) || picked === 'imploding_down') {
        resolveBombDraw(0, picked, false);
      } else {
        state.seats[0].hand.push(picked);
        Sound.card();
        pushLog(`🔎 You kept ${CARDS[picked].icon} ${CARDS[picked].name} from Search and shuffled the deck!`);
        state.status = `🔎 Kept ${CARDS[picked].name}! Continue your turn or Draw.`;
      }
    }
    renderActiveGame();
  }

  function resolveArmageddon(slot) {
    if (state.phase !== 'armageddon') return;
    const rival = state.seats[state.armaRivalIdx];
    const won = Number(slot) === state.armaGodSlot;
    state.phase = 'play';
    if (won) {
      state.seats[0].hand.push('godcat');
      Sound.win();
      pushLog(`⚖️ You picked 😇 GODCAT! ${rival ? rival.name : 'Rival'} got 😈 Devilcat!`);
      state.status = '😇 You won Armageddon and claimed GODCAT!';
      if (rival && !rival.dead) resolveBombDraw(rival.idx, 'bomb', false);
    } else {
      if (rival && !rival.dead) rival.hand.push('godcat');
      pushLog(`⚖️ Oh no! You picked 😈 Devilcat — ${rival ? rival.name : 'Rival'} got 😇 Godcat!`);
      resolveBombDraw(0, 'bomb', false);
    }
    renderActiveGame();
  }

  function askTarget(actionKey, label, statusText, candidates, meta = '') {
    state.phase = 'target';
    state.targetAction = actionKey;
    state.targetLabel = label;
    state.targetPool = candidates.map(c => c.idx);
    state.targetMeta = meta;
    state.status = statusText;
    renderActiveGame();
  }

  function resolveTarget(targetIdx) {
    if (state.phase !== 'target') return;
    const action = state.targetAction || 'target_attack';
    const meta = state.targetMeta || '';
    state.targetAction = null;
    state.targetLabel = '';
    state.targetPool = [];
    state.targetMeta = '';
    state.phase = 'play';
    const me = state.seats[0];
    const tgt = state.seats[targetIdx];
    if (!tgt || tgt.dead) { renderActiveGame(); return; }

    if (action === 'target_attack') {
      pushLog(`🎯 You targeted ${tgt.name} with Attack (2×)!`);
      endSubTurn(0, { targetIdx: tgt.idx });
    } else if (action === 'favor') {
      stealFrom(me, tgt, false);
      pushLog(`🎁 You took a Favor card from ${tgt.name}!`);
      state.status = `🎁 Took a Favor card from ${tgt.name}! Continue your turn or Draw.`;
      renderActiveGame();
    } else if (action === 'mark') {
      if (tgt.hand.length) {
        const pick = tgt.hand[Math.floor(Math.random() * tgt.hand.length)];
        tgt.marked = pick;
        pushLog(`👁️ You marked ${tgt.name}'s ${CARDS[pick].icon} ${CARDS[pick].name}!`);
        state.status = `👁️ Marked ${tgt.name}'s ${CARDS[pick].icon} ${CARDS[pick].name}!`;
      }
      renderActiveGame();
    } else if (action === 'curse') {
      tgt.blind = true;
      pushLog(`🙈 You cursed ${tgt.name} with Curse of the Cat Butt (blind next turn)!`);
      state.status = `🙈 ${tgt.name} is blinded for their next turn!`;
      renderActiveGame();
    } else if (action === 'annoy') {
      tgt.annoyed = Math.min(tgt.hand.length, tgt.annoyed + 2);
      pushLog(`💢 You played ANNOY on ${tgt.name} — 2 cards disabled until they draw!`);
      state.status = `💢 Disabled 2 cards in ${tgt.name}'s hand!`;
      renderActiveGame();
    } else if (action === 'discard2') {
      let burned = 0;
      for (let b = 0; b < 2 && tgt.hand.length > 0; b++) {
        const idx = Math.floor(Math.random() * tgt.hand.length);
        const c = tgt.hand.splice(idx, 1)[0];
        state.discard.push(c);
        burned++;
      }
      pushLog(`🔥 You forced ${tgt.name} to discard ${burned} random card(s)!`);
      state.status = `🔥 ${tgt.name} burned ${burned} card(s)!`;
      renderActiveGame();
    } else if (action === 'armageddon') {
      state.armaGodSlot = Math.random() < 0.5 ? 0 : 1;
      state.armaRivalIdx = tgt.idx;
      state.phase = 'armageddon';
      state.status = `⚖️ ARMAGEDDON vs ${tgt.name}! Pick Card A or Card B — one is 😇 Godcat, the other is 😈 Devilcat!`;
      renderActiveGame();
    } else if (action === 'rage_cat') {
      stealFrom(me, tgt, true);
      pushLog(`😡 You wielded the Rage Cat and stole a card from ${tgt.name}!`);
      state.status = `😡 Stole a card from ${tgt.name} with Rage Cat!`;
      renderActiveGame();
    } else if (action === 'cat_pair') {
      stealFrom(me, tgt, true);
      pushLog(`You played ${meta} pair and stole a random card from ${tgt.name}!`);
      state.status = `Stole a random card from ${tgt.name}!`;
      renderActiveGame();
    }
  }

  function botChooseAction(seatIdx) {
    const s = state.seats[seatIdx];
    if (s.locked) return { type: 'draw', where: 'middle' };

    // Always disarm active Timebomb if holding Defuse Timebomb!
    if (s.timebomb > 0) {
      const tbIdx = s.hand.findIndex((c, i) => c === 'defuse_tb' && isCardPlayable(s, i));
      if (tbIdx >= 0) return { type: 'play', idx: tbIdx };
    }

    const pBomb = bombProb(seatIdx);
    const implodingTop = topCard() === 'imploding_up';
    const danger = implodingTop || s.knownTopBomb || pBomb >= 0.24 || (seatIdx === 0 && state.peek && isLethal(state.peek[0]));

    if (state.turnsLeft > 1) {
      const ss = s.hand.findIndex((c, i) => c === 'super_skip' && isCardPlayable(s, i));
      if (ss >= 0) return { type: 'play', idx: ss };
    }
    if (danger) {
      const escapeOrder = implodingTop
        ? ['target_attack', 'attack', 'slap', 'reverse', 'draw_bottom', 'draw_anywhere', 'choose_fate', 'skip', 'super_skip', 'swap_tb', 'bury', 'dig_deeper', 'flip_four', 'shuffle']
        : ['catomic', 'target_attack', 'attack', 'slap', 'reverse', 'choose_fate', 'skip', 'super_skip', 'bury', 'dig_deeper', 'draw_bottom', 'draw_anywhere', 'alter3', 'alter_now', 'flip_four', 'shuffle'];
      for (const act of escapeOrder) {
        const i = s.hand.findIndex((c, idx) => c === act && isCardPlayable(s, idx));
        if (i >= 0) return { type: 'play', idx: i };
      }
    }
    for (const util of ['search', 'tower', 'rage_cat', 'annoy', 'discard2', 'betrayal', 'barking', 'curse', 'mark', 'grave_robber', 'favor', 'armageddon', 'buried_treasure']) {
      const ui = s.hand.findIndex((c, idx) => c === util && isCardPlayable(s, idx));
      if (ui >= 0) return { type: 'play', idx: ui };
    }
    if (pBomb >= 0.14 && !s.knownTopBomb && !(seatIdx === 0 && state.peek)) {
      for (const peekAct of ['future5', 'alter3', 'alter_now', 'future', 'share_future', 'flip_four']) {
        const fi = s.hand.findIndex((c, idx) => c === peekAct && isCardPlayable(s, idx));
        if (fi >= 0) return { type: 'play', idx: fi };
      }
    }
    for (let i = 0; i < s.hand.length; i++) {
      if (isCardPlayable(s, i) && canPairCat(s.hand, i) >= 0) {
        const o = canPairCat(s.hand, i);
        if (isCardPlayable(s, o)) return { type: 'play', idx: i };
      }
    }
    return { type: 'draw', where: 'top' };
  }

  function runBot() {
    if (state.phase !== 'play' || state.turn === 0) return;
    const dec = botChooseAction(state.turn);
    if (dec.type === 'play') {
      playCard(state.turn, dec.idx);
      if (state.phase === 'play' && state.turn !== 0) state.timer = setTimeout(runBot, 620);
    } else {
      drawCard(state.turn, dec.where || 'top');
    }
  }

  function updateBrain() {
    const p = (bombProb(0) * 100).toFixed(1);
    const bombs = state.deck.filter(c => c === 'bomb').length;
    const tb = state.deck.filter(c => c === 'timebomb').length;
    const imp = state.deck.filter(c => c === 'imploding_down' || c === 'imploding_up').length;
    const me = state.seats[0];
    const streakSafe = me && me.hand.includes('streaking') && !me.hand.includes('bomb');
    setBrainMetrics(`
      <div class="grid grid-cols-2 gap-2">
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold ${Number(p) >= 25 ? 'text-rose-400' : 'text-emerald-300'}">${p}%${streakSafe ? ' 🏃' : ''}</div><div class="text-[10px] text-slate-400">Lethal Draw Risk</div></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-center"><div class="text-sm font-bold text-amber-300">${bombs}💣${tb ? ` ${tb}⏱️` : ''}${imp ? ` ${imp}🌀` : ''} / ${state.deck.length}</div><div class="text-[10px] text-slate-400">Hazards · ${state.dir === 1 ? '↻ CW' : '↺ CCW'}</div></div>
      </div>
    `);
  }

  function getHint() {
    if (state.phase === 'reinsert') return { html: `Put <strong>${CARDS[state.reinsertCard].name}</strong> on <strong>Top (1st)</strong> to trap the next player!` };
    if (state.phase === 'alter') return { html: 'Click <strong>Safe First</strong> to push Bombs & Timebombs deep.' };
    if (state.phase === 'dig') return { html: isLethal(state.digCard) ? 'Top card is lethal — click <strong>Draw 2nd Card</strong>!' : 'Top card is safe — click <strong>Keep Top Card</strong>.' };
    if (state.phase === 'search') return { html: 'Pick the strongest non-bomb utility or Defuse card from the top 5!' };
    if (state.phase === 'armageddon') return { html: '50/50 bluff duel — pick either Card A or Card B to try to claim <strong>Godcat</strong>!' };
    if (state.phase === 'target') return { html: 'Target the rival with the most cards.' };
    if (state.phase === 'nope_window') {
      const p = state.pendingNope;
      const highThreat = p && ['attack', 'target_attack', 'slap', 'catomic', 'annoy', 'curse', 'discard2', 'betrayal', 'armageddon', 'choose_fate'].includes(p.type);
      return { html: highThreat ? `High-threat card (<strong>${CARDS[p.type].name}</strong>) — click <strong>Nope</strong> to cancel it!` : `Low-threat card — save your Nope and click <strong>Allow</strong>.` };
    }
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
    if (state.phase === 'search') {
      const i = state.searchCards.findIndex(c => !isLethal(c));
      resolveSearch(i >= 0 ? i : 0);
      return;
    }
    if (state.phase === 'armageddon') { resolveArmageddon(0); return; }
    if (state.phase === 'target') {
      const pool = state.targetPool.length ? state.targetPool : alive().filter(o => o.idx !== 0).map(o => o.idx);
      resolveTarget(pool[0] ?? 1);
      return;
    }
    if (state.phase === 'nope_window') {
      const p = state.pendingNope;
      const highThreat = p && ['attack', 'target_attack', 'slap', 'catomic', 'annoy', 'curse', 'discard2', 'betrayal', 'armageddon', 'choose_fate'].includes(p.type);
      const { nopeIdx, superIdx } = humanUsableNope();
      if (highThreat && superIdx >= 0) resolveNopeWindow('super_nope');
      else if (highThreat && nopeIdx >= 0) resolveNopeWindow('nope');
      else resolveNopeWindow('allow');
      return;
    }
    if (state.turn !== 0) return;
    const dec = botChooseAction(0);
    if (dec.type === 'play') playCard(0, dec.idx);
    else drawCard(0, dec.where || 'top');
  }

  function onAction(act, idx) {
    if (act === 'ek-new') newGame();
    else if (act === 'ek-seats') newGame(idx);
    else if (act === 'ek-play') playCard(0, idx);
    else if (act === 'ek-draw') drawCard(0, state.seats[0]?.locked ? 'middle' : 'top');
    else if (act.startsWith('ek-ins-')) reinsertCard(act.replace('ek-ins-', ''));
    else if (act.startsWith('ek-alt-')) resolveAlter(act.replace('ek-alt-', ''));
    else if (act.startsWith('ek-dig-')) resolveDig(act.replace('ek-dig-', ''));
    else if (act === 'ek-search') resolveSearch(idx);
    else if (act === 'ek-arma') resolveArmageddon(idx);
    else if (act === 'ek-target') resolveTarget(Number(idx));
    else if (act === 'ek-nope') resolveNopeWindow('nope');
    else if (act === 'ek-super-nope') resolveNopeWindow('super_nope');
    else if (act === 'ek-allow') resolveNopeWindow('allow');
    else if (act.startsWith('ek-exp-')) {
      const k = act.replace('ek-exp-', '');
      if (k === 'all') PACK_LIST.forEach(p => { state.exp[p.key] = true; });
      else if (k === 'base') PACK_LIST.forEach(p => { state.exp[p.key] = false; });
      else if (k in state.exp) state.exp[k] = !state.exp[k];
      newGame();
    }
  }

  function render() {
    const me = state.seats[0] || { hand: [], dead: false, blind: false, locked: false, annoyed: 0, timebomb: 0, stash: 0 };
    const bots = state.seats.slice(1);
    const pills = [2, 3, 4, 5].map(n => `<button data-action="ek-seats" data-idx="${n}" class="px-2 py-1 rounded text-[11px] font-bold ${state.playerCount === n ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}">${n}P</button>`).join('');
    const expPills = PACK_LIST.map(p => `<button data-action="ek-exp-${p.key}" class="px-2 py-0.5 rounded text-[10px] font-bold border ${state.exp[p.key] ? 'bg-fuchsia-600/80 border-fuchsia-400 text-white' : 'bg-slate-900 border-slate-700 text-slate-400'}">${p.icon} ${p.label}</button>`).join('');
    const bombs = state.deck.filter(c => c === 'bomb').length;
    const tbCount = state.deck.filter(c => c === 'timebomb').length;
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
          <div class="flex flex-wrap items-center gap-1">
            <span class="text-[10px] uppercase tracking-wider text-slate-400 font-bold mr-0.5">Packs:</span>
            ${expPills}
            <button data-action="ek-exp-all" class="px-1.5 py-0.5 rounded text-[10px] bg-slate-800 text-emerald-300 font-bold">All</button>
            <button data-action="ek-exp-base" class="px-1.5 py-0.5 rounded text-[10px] bg-slate-800 text-slate-300 font-bold">Base</button>
          </div>
        </div>

        ${renderOvalTable({
          seats: bots.map(b => {
            const tags = [];
            if (b.dead) tags.push('<span class="px-1 rounded bg-rose-600 text-white text-[9px] font-black">💥 OUT</span>');
            if (b.timebomb > 0 && !b.dead) tags.push(`<span class="px-1 rounded bg-amber-500 text-slate-950 text-[9px] font-black">⏱️${b.timebomb}</span>`);
            if (b.blind && !b.dead) tags.push('<span class="px-1 rounded bg-stone-600 text-white text-[9px] font-bold">🙈</span>');
            if (b.locked && !b.dead) tags.push('<span class="px-1 rounded bg-purple-600 text-white text-[9px] font-bold">🔒</span>');
            if (b.annoyed > 0 && !b.dead) tags.push('<span class="px-1 rounded bg-rose-500 text-white text-[9px] font-bold">💢</span>');
            if (b.stash > 0 && !b.dead) tags.push(`<span class="px-1 rounded bg-amber-400 text-slate-950 text-[9px] font-bold">🏰${b.stash}</span>`);
            if (state.barkingOwner === b.idx && !b.dead) tags.push('<span class="px-1 rounded bg-yellow-400 text-slate-950 text-[9px] font-bold">🐶</span>');
            if (state.rageOwner === b.idx && !b.dead) tags.push('<span class="px-1 rounded bg-red-600 text-white text-[9px] font-bold">😡</span>');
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
                💣 <strong>${bombs}</strong>${tbCount ? ` · ⏱️ <strong>${tbCount}</strong>` : ''}${impCount ? ` · 🌀 <strong>${impCount}</strong>` : ''} · Deck <strong>${state.deck.length}</strong> (${(bombProb(0) * 100).toFixed(0)}%) · ${state.dir === 1 ? '↻' : '↺'}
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
          <div class="flex flex-wrap justify-center gap-1.5">
            ${me.timebomb > 0 && !me.dead ? `<div class="px-2.5 py-0.5 rounded-full bg-red-600/90 border border-amber-300 text-[11px] text-white font-black animate-pulse">⏱️ TIMEBOMB ACTIVE: ${me.timebomb} turn${me.timebomb > 1 ? 's' : ''} left!</div>` : ''}
            ${me.stash > 0 ? `<div class="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-[11px] text-amber-200 font-bold">🏰 Stash (${me.stash})</div>` : ''}
            ${state.rageOwner === 0 && !me.dead ? `<div class="px-2.5 py-0.5 rounded-full bg-red-600/30 border border-red-400 text-[11px] text-red-200 font-bold">😡 Holding Rage Cat</div>` : ''}
            ${me.locked && !me.dead ? `<div class="px-2.5 py-0.5 rounded-full bg-purple-700/80 text-[11px] text-white font-bold">🔒 Locked — must Draw!</div>` : ''}
            ${me.annoyed > 0 && !me.dead ? `<div class="px-2.5 py-0.5 rounded-full bg-rose-700/80 text-[11px] text-white font-bold">💢 ${me.annoyed} card(s) Annoyed</div>` : ''}
          </div>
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
          ` : state.phase === 'search' ? `
            <div class="flex flex-wrap justify-center gap-1.5 items-center">
              ${state.searchCards.map((c, i) => renderEKCard(c, { playable: true, action: 'ek-search', idx: i })).join('')}
            </div>
          ` : state.phase === 'armageddon' ? `
            <div class="flex flex-wrap justify-center gap-3">
              <button data-action="ek-arma" data-idx="0" class="px-5 py-3 rounded-xl bg-gradient-to-br from-amber-500 to-rose-700 border-2 border-amber-200 text-white text-sm font-black shadow-lg">🃏 Pick Card A</button>
              <button data-action="ek-arma" data-idx="1" class="px-5 py-3 rounded-xl bg-gradient-to-br from-purple-600 to-rose-800 border-2 border-amber-200 text-white text-sm font-black shadow-lg">🃏 Pick Card B</button>
            </div>
          ` : state.phase === 'nope_window' && state.pendingNope ? `
            <div class="flex flex-wrap justify-center gap-2 items-center">
              ${renderEKCard(state.pendingNope.type, { small: true })}
              ${humanUsableNope().nopeIdx >= 0 ? `<button data-action="ek-nope" class="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black shadow-lg">🚫 Play NOPE!</button>` : ''}
              ${humanUsableNope().superIdx >= 0 ? `<button data-action="ek-super-nope" class="px-4 py-2.5 rounded-xl bg-red-800 hover:bg-red-700 border border-rose-400 text-white text-xs font-black shadow-lg">🛑 Play SUPER NOPE!</button>` : ''}
              <button data-action="ek-allow" class="px-4 py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-slate-100 text-xs font-bold">Allow</button>
            </div>
          ` : state.phase === 'target' ? `
            <div class="flex flex-wrap justify-center gap-2">
              ${(state.targetPool.length ? state.targetPool.map(i => state.seats[i]).filter(r => r && !r.dead) : aliveRivals).map(r => `<button data-action="ek-target" data-idx="${r.idx}" class="px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold shadow">${state.targetLabel || '🎯 Target'} ${r.name} (${r.hand.length}c${r.stash > 0 ? ` · 🏰${r.stash}` : ''})</button>`).join('')}
            </div>
          ` : `
            <div class="flex flex-wrap justify-center gap-1.5 min-h-[118px] items-center">
              ${me.dead ? `<div class="px-4 py-2 rounded-xl bg-rose-950/70 border border-rose-500/50 text-rose-200 text-xs font-bold">💥 You exploded!${state.exp.zombie ? ' Waiting to see if a 🧟 Zombie Kitten revives you...' : ' Remaining bots battle on...'}</div>`
                : me.hand.map((t, i) => renderEKCard(t, {
                    blind: me.blind,
                    annoyed: me.annoyed > 0 && i < me.annoyed,
                    playable: state.phase === 'play' && state.turn === 0 && isCardPlayable(me, i),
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
