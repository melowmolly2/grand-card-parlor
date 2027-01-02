// Grand Card Parlor — Modular ES Entry Point & 60-Game Registry
// To add a new game: create js/games/<id>.js exporting { meta, engine }, import it below, and add it to GAME_ENTRIES.

import { Sound } from './core/sound.js';
import {
  initUI, setActiveGameId, getActiveGameId,
  resetAllStats, showHint, clearHint,
  renderActiveGame, renderBrainLog, renderStats
} from './core/ui.js';

import * as blackjack from './games/blackjack.js';
import * as holdem from './games/holdem.js';
import * as omaha from './games/omaha.js';
import * as kuhn from './games/kuhn.js';
import * as videopoker from './games/videopoker.js';
import * as threecard from './games/threecard.js';
import * as baccarat from './games/baccarat.js';
import * as shortdeck from './games/shortdeck.js';
import * as fivecarddraw from './games/fivecarddraw.js';
import * as sevenstud from './games/sevenstud.js';
import * as paigow from './games/paigow.js';
import * as caribbean from './games/caribbean.js';
import * as tienlen from './games/tienlen.js';
import * as tienlenmb from './games/tienlenmb.js';
import * as phom from './games/phom.js';
import * as maubinh from './games/maubinh.js';
import * as samloc from './games/samloc.js';
import * as xidach from './games/xidach.js';
import * as bigtwo from './games/bigtwo.js';
import * as lieng from './games/lieng.js';
import * as bacay from './games/bacay.js';
import * as doudizhu from './games/doudizhu.js';
import * as koikoi from './games/koikoi.js';
import * as hearts from './games/hearts.js';
import * as spades from './games/spades.js';
import * as euchre from './games/euchre.js';
import * as bridge from './games/bridge.js';
import * as ohhell from './games/ohhell.js';
import * as cribbage from './games/cribbage.js';
import * as belote from './games/belote.js';
import * as skat from './games/skat.js';
import * as pinochle from './games/pinochle.js';
import * as gin from './games/gin.js';
import * as durak from './games/durak.js';
import * as crazy8 from './games/crazy8.js';
import * as uno from './games/uno.js';
import * as president from './games/president.js';
import * as cheat from './games/cheat.js';
import * as rummy500 from './games/rummy500.js';
import * as canasta from './games/canasta.js';
import * as klondike from './games/klondike.js';
import * as freecell from './games/freecell.js';
import * as spider from './games/spider.js';
import * as tripeaks from './games/tripeaks.js';
import * as pyramid from './games/pyramid.js';
import * as yukon from './games/yukon.js';
import * as explodingkittens from './games/explodingkittens.js';
import * as loveletter from './games/loveletter.js';
import * as coup from './games/coup.js';
import * as sushigo from './games/sushigo.js';
import * as take6 from './games/take6.js';
import * as nothanks from './games/nothanks.js';
import * as skull from './games/skull.js';
import * as cockroach from './games/cockroach.js';
import * as scout from './games/scout.js';
import * as lama from './games/lama.js';
import * as unstableunicorns from './games/unstableunicorns.js';
import * as tichu from './games/tichu.js';
import * as hanabi from './games/hanabi.js';
import * as wizard from './games/wizard.js';

const GAME_ENTRIES = [
  // Casino & Poker
  { mod: blackjack, cat: 'casino' },
  { mod: holdem, cat: 'casino' },
  { mod: shortdeck, cat: 'casino' },
  { mod: omaha, cat: 'casino' },
  { mod: fivecarddraw, cat: 'casino' },
  { mod: sevenstud, cat: 'casino' },
  { mod: paigow, cat: 'casino' },
  { mod: caribbean, cat: 'casino' },
  { mod: kuhn, cat: 'casino' },
  { mod: videopoker, cat: 'casino' },
  { mod: threecard, cat: 'casino' },
  { mod: baccarat, cat: 'casino' },
  // Vietnamese & Asian
  { mod: tienlen, cat: 'asian' },
  { mod: tienlenmb, cat: 'asian' },
  { mod: phom, cat: 'asian' },
  { mod: maubinh, cat: 'asian' },
  { mod: samloc, cat: 'asian' },
  { mod: xidach, cat: 'asian' },
  { mod: bigtwo, cat: 'asian' },
  { mod: lieng, cat: 'asian' },
  { mod: bacay, cat: 'asian' },
  { mod: doudizhu, cat: 'asian' },
  { mod: koikoi, cat: 'asian' },
  { mod: tichu, cat: 'asian' },
  // Trick-Taking & Strategy
  { mod: hearts, cat: 'trick' },
  { mod: spades, cat: 'trick' },
  { mod: euchre, cat: 'trick' },
  { mod: bridge, cat: 'trick' },
  { mod: ohhell, cat: 'trick' },
  { mod: cribbage, cat: 'trick' },
  { mod: belote, cat: 'trick' },
  { mod: skat, cat: 'trick' },
  { mod: pinochle, cat: 'trick' },
  { mod: wizard, cat: 'trick' },
  // Shedding, Rummy & Bluffing
  { mod: gin, cat: 'shedding' },
  { mod: durak, cat: 'shedding' },
  { mod: crazy8, cat: 'shedding' },
  { mod: uno, cat: 'shedding' },
  { mod: president, cat: 'shedding' },
  { mod: cheat, cat: 'shedding' },
  { mod: rummy500, cat: 'shedding' },
  { mod: canasta, cat: 'shedding' },
  // Solitaire
  { mod: klondike, cat: 'solitaire' },
  { mod: freecell, cat: 'solitaire' },
  { mod: spider, cat: 'solitaire' },
  { mod: tripeaks, cat: 'solitaire' },
  { mod: pyramid, cat: 'solitaire' },
  { mod: yukon, cat: 'solitaire' },
  // Party & Modern
  { mod: explodingkittens, cat: 'party' },
  { mod: loveletter, cat: 'party' },
  { mod: coup, cat: 'party' },
  { mod: sushigo, cat: 'party' },
  { mod: take6, cat: 'party' },
  { mod: nothanks, cat: 'party' },
  { mod: skull, cat: 'party' },
  { mod: cockroach, cat: 'party' },
  { mod: scout, cat: 'party' },
  { mod: lama, cat: 'party' },
  { mod: unstableunicorns, cat: 'party' },
  { mod: hanabi, cat: 'party' }
];

const CATEGORIES = [
  { id: 'all', label: 'All (60)' },
  { id: 'favs', label: '★ Favorites' },
  { id: 'party', label: 'Party & Modern' },
  { id: 'casino', label: 'Casino & Poker' },
  { id: 'asian', label: 'Vietnamese & Asian' },
  { id: 'trick', label: 'Trick-Taking' },
  { id: 'shedding', label: 'Shedding & Rummy' },
  { id: 'solitaire', label: 'Solitaire' }
];

const REGISTRY = Object.fromEntries(GAME_ENTRIES.map(e => [e.mod.meta.id, e.mod]));
let activeCategory = 'all';
let searchQuery = '';
let favorites = new Set();
try {
  const saved = JSON.parse(localStorage.getItem('gcp_favs') || '[]');
  if (Array.isArray(saved)) favorites = new Set(saved);
} catch {}
let brainVisible = true;
let spectateTimer = null;

function saveFavorites() {
  try { localStorage.setItem('gcp_favs', JSON.stringify([...favorites])); } catch {}
}

function toggleFavorite(id) {
  if (favorites.has(id)) favorites.delete(id);
  else favorites.add(id);
  saveFavorites();
  Sound.click();
  renderCategories();
  renderTabs();
}

function stopSpectate() {
  if (spectateTimer) {
    clearInterval(spectateTimer);
    spectateTimer = null;
  }
  const btn = document.getElementById('btn-spectate');
  if (btn) {
    btn.innerHTML = '<span>👁</span><span>Watch Bots</span>';
    btn.classList.remove('bg-rose-600', 'hover:bg-rose-500');
    btn.classList.add('bg-indigo-600/80', 'hover:bg-indigo-500');
  }
}

function startSpectate() {
  stopSpectate();
  const speedEl = document.getElementById('spectate-speed');
  const ms = speedEl ? Number(speedEl.value) || 380 : 380;
  const btn = document.getElementById('btn-spectate');
  if (btn) {
    btn.innerHTML = '<span>⏹</span><span>Stop Bots</span>';
    btn.classList.remove('bg-indigo-600/80', 'hover:bg-indigo-500');
    btn.classList.add('bg-rose-600', 'hover:bg-rose-500');
  }
  const step = () => {
    const mod = REGISTRY[getActiveGameId()];
    if (mod) mod.engine.botPlayTurn();
  };
  step();
  spectateTimer = setInterval(step, ms);
}

function renderCategories() {
  const bar = document.getElementById('cat-tabs');
  if (!bar) return;
  bar.innerHTML = CATEGORIES.map(c => {
    const lbl = c.id === 'favs' ? `★ Favorites${favorites.size ? ` (${favorites.size})` : ''}` : c.label;
    return `
      <button data-cat="${c.id}" class="px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap transition ${
        activeCategory === c.id
          ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/50'
          : 'text-slate-400 hover:text-slate-200 border border-transparent'
      }">${lbl}</button>
    `;
  }).join('');
}

function renderTabs() {
  const nav = document.getElementById('game-tabs');
  if (!nav) return;
  const activeId = getActiveGameId();
  const q = searchQuery.trim().toLowerCase();
  let visible = GAME_ENTRIES;
  if (q) {
    visible = GAME_ENTRIES.filter(({ mod: { meta }, cat }) =>
      meta.name.toLowerCase().includes(q) || meta.id.toLowerCase().includes(q) || cat.toLowerCase().includes(q)
    );
  } else if (activeCategory === 'favs') {
    visible = GAME_ENTRIES.filter(({ mod: { meta } }) => favorites.has(meta.id));
  } else if (activeCategory !== 'all') {
    visible = GAME_ENTRIES.filter(e => e.cat === activeCategory);
  }

  if (!visible.length) {
    nav.innerHTML = `<span class="text-xs text-slate-400 italic py-1">${activeCategory === 'favs' && !q ? 'Click ☆ on any game tab to pin your favorites here!' : 'No games match your search.'}</span>`;
    return;
  }

  nav.innerHTML = visible.map(({ mod: { meta } }) => {
    const active = meta.id === activeId;
    const isFav = favorites.has(meta.id);
    return `
      <button data-tab="${meta.id}" class="px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition flex items-center gap-1.5 border ${
        active
          ? 'bg-amber-500 text-slate-950 border-amber-400 shadow'
          : 'bg-slate-900/80 hover:bg-slate-800 text-slate-300 border-slate-800'
      }">
        <span>${meta.icon}</span><span>${meta.name}</span>
        <span data-fav="${meta.id}" title="${isFav ? 'Unpin favorite' : 'Pin favorite'}" class="ml-0.5 text-[11px] leading-none ${isFav ? (active ? 'text-slate-950' : 'text-amber-400') : (active ? 'text-slate-950/50 hover:text-slate-950' : 'text-slate-600 hover:text-amber-300')}">${isFav ? '★' : '☆'}</span>
      </button>
    `;
  }).join('');
}

function renderGameView(animateSwitch = false) {
  const mod = REGISTRY[getActiveGameId()];
  if (!mod) return;
  const { meta, engine } = mod;

  document.getElementById('active-game-title').textContent = `${meta.icon} ${meta.name}`;
  document.getElementById('active-bot-badge').textContent = meta.badge;
  document.getElementById('active-game-sub').textContent = meta.sub;
  document.getElementById('brain-algo-name').textContent = meta.algo;

  const arena = document.getElementById('game-arena');
  if (arena) {
    arena.innerHTML = engine.render();
    if (animateSwitch) {
      arena.classList.remove('arena-switch');
      void arena.offsetWidth;
      arena.classList.add('arena-switch');
    }
  }

  engine.updateBrain();
  renderStats();
  renderBrainLog();
}

function switchGame(id) {
  if (!REGISTRY[id]) return;
  stopSpectate();
  setActiveGameId(id);
  clearHint();
  Sound.click();
  renderTabs();
  renderGameView(true);
}

function openRulesModal() {
  const mod = REGISTRY[getActiveGameId()];
  if (!mod) return;
  const { meta } = mod;
  document.getElementById('modal-title').textContent = `${meta.icon} ${meta.name} — Rules & Solver`;
  document.getElementById('modal-body').innerHTML = `
    <div class="bg-slate-950/70 border border-emerald-500/30 rounded-xl p-3.5">
      <div class="text-xs font-bold uppercase tracking-wider text-emerald-400 mb-1">Bot Solver Architecture</div>
      <div class="text-sm font-semibold text-white">${meta.algo}</div>
    </div>
    <div>
      <div class="text-xs font-bold uppercase tracking-wider text-amber-300 mb-1">Rules</div>
      <p class="text-slate-300">${meta.rules}</p>
    </div>
    <div class="pt-2 border-t border-slate-800 text-xs text-slate-400">
      Tip: Use <strong>Optimal Hint</strong> to see the bot's top EV move without playing it, or <strong>Bot Play Turn</strong> to let the solver execute your move automatically.
    </div>
  `;
  document.getElementById('rules-modal').classList.remove('hidden');
}

function bindEvents() {
  const catBar = document.getElementById('cat-tabs');
  if (catBar) {
    catBar.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cat]');
      if (!btn) return;
      activeCategory = btn.dataset.cat;
      Sound.click();
      renderCategories();
      renderTabs();
    });
  }

  const searchEl = document.getElementById('game-search');
  if (searchEl) {
    searchEl.addEventListener('input', (e) => {
      searchQuery = e.target.value || '';
      renderTabs();
    });
  }

  document.getElementById('game-tabs').addEventListener('click', (e) => {
    const favBtn = e.target.closest('[data-fav]');
    if (favBtn) {
      e.stopPropagation();
      toggleFavorite(favBtn.dataset.fav);
      return;
    }
    const btn = e.target.closest('[data-tab]');
    if (btn) switchGame(btn.dataset.tab);
  });

  document.getElementById('game-arena').addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const act = el.dataset.action;
    const rawIdx = el.dataset.idx;
    const idx = rawIdx !== undefined && rawIdx !== '' ? Number(rawIdx) : undefined;
    const mod = REGISTRY[getActiveGameId()];
    if (mod) mod.engine.onAction(act, idx);
  });

  document.getElementById('btn-hint').addEventListener('click', () => {
    const mod = REGISTRY[getActiveGameId()];
    if (!mod) return;
    Sound.click();
    const h = mod.engine.getHint();
    if (h && h.html) showHint(h.html, h.cardIdx ?? null);
  });

  document.getElementById('btn-autoplay').addEventListener('click', () => {
    const mod = REGISTRY[getActiveGameId()];
    if (!mod) return;
    Sound.click();
    mod.engine.botPlayTurn();
  });

  const specBtn = document.getElementById('btn-spectate');
  if (specBtn) {
    specBtn.addEventListener('click', () => {
      Sound.click();
      if (spectateTimer) stopSpectate();
      else startSpectate();
    });
  }
  const speedSel = document.getElementById('spectate-speed');
  if (speedSel) {
    speedSel.addEventListener('change', () => {
      if (spectateTimer) startSpectate();
    });
  }

  document.getElementById('btn-close-hint').addEventListener('click', () => {
    clearHint();
    renderActiveGame();
  });

  document.getElementById('btn-toggle-brain').addEventListener('click', () => {
    brainVisible = !brainVisible;
    const brainCol = document.getElementById('brain-col');
    const tableCol = document.getElementById('table-col');
    brainCol.classList.toggle('hidden', !brainVisible);
    tableCol.classList.toggle('lg:col-span-8', brainVisible);
    tableCol.classList.toggle('lg:col-span-12', !brainVisible);
    Sound.click();
  });

  document.getElementById('btn-toggle-sound').addEventListener('click', (e) => {
    const muted = Sound.toggle();
    e.currentTarget.textContent = muted ? '🔇' : '🔊';
  });

  document.getElementById('btn-rules').addEventListener('click', openRulesModal);
  document.getElementById('btn-close-modal').addEventListener('click', () => {
    document.getElementById('rules-modal').classList.add('hidden');
  });
  document.getElementById('rules-modal').addEventListener('click', (e) => {
    if (e.target.id === 'rules-modal') e.currentTarget.classList.add('hidden');
  });

  document.getElementById('btn-reset-stats').addEventListener('click', resetAllStats);
}

initUI({
  gameIds: GAME_ENTRIES.map(e => e.mod.meta.id),
  onRender: () => renderGameView(false)
});
bindEvents();
renderCategories();
renderTabs();
renderGameView(true);
