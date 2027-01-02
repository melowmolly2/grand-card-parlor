// Grand Card Parlor — Lazy-Loading ES Entry Point & 60-Game Registry
// Games are dynamically imported on demand so initial load fetches only ~5 modules instead of 65+.

import { Sound } from './core/sound.js';
import {
  initUI, setActiveGameId, getActiveGameId,
  resetAllStats, showHint, clearHint,
  renderActiveGame, renderBrainLog, renderStats,
  setBotDifficulty, recordMoveAudit, renderMoveAudit,
  getLastRoundEndAt, clearLastRoundEndAt
} from './core/ui.js';

const APP_VER = '20270115';
const SPECTATE_RESULT_PAUSE_MS = 2600;

export const GAME_MANIFEST = [
  // Casino & Poker
  { id: 'blackjack', name: 'Blackjack', icon: '🃏', cat: 'casino' },
  { id: 'holdem', name: 'Texas Hold’em', icon: '♠️', cat: 'casino' },
  { id: 'shortdeck', name: 'Short Deck (6+)', icon: '⚡', cat: 'casino' },
  { id: 'omaha', name: 'Omaha Hold’em (PLO)', icon: '💎', cat: 'casino' },
  { id: 'fivecarddraw', name: '5-Card Draw', icon: '🃏', cat: 'casino' },
  { id: 'sevenstud', name: '7-Card Stud', icon: '🎩', cat: 'casino' },
  { id: 'paigow', name: 'Pai Gow Poker', icon: '🐉', cat: 'casino' },
  { id: 'caribbean', name: 'Caribbean Stud', icon: '🏝️', cat: 'casino' },
  { id: 'kuhn', name: 'Kuhn Poker', icon: '⚖️', cat: 'casino' },
  { id: 'videopoker', name: 'Video Poker', icon: '🎰', cat: 'casino' },
  { id: 'threecard', name: 'Three Card Poker', icon: '🎰', cat: 'casino' },
  { id: 'baccarat', name: 'Baccarat', icon: '💎', cat: 'casino' },
  // Vietnamese & Asian
  { id: 'tienlen', name: 'Tiến Lên', icon: '🐉', cat: 'asian' },
  { id: 'tienlenmb', name: 'Tiến Lên Miền Bắc', icon: '🐉', cat: 'asian' },
  { id: 'phom', name: 'Phỏm (Tá Lả)', icon: '🎴', cat: 'asian' },
  { id: 'maubinh', name: 'Mậu Binh (Chinese Poker)', icon: '🐉', cat: 'asian' },
  { id: 'samloc', name: 'Sâm Lốc', icon: '🌪️', cat: 'asian' },
  { id: 'xidach', name: 'Xì Dách', icon: '🧧', cat: 'asian' },
  { id: 'bigtwo', name: 'Big Two (Đại Lão Nhị)', icon: '🀄', cat: 'asian' },
  { id: 'lieng', name: 'Liêng (3-Card)', icon: '🔥', cat: 'asian' },
  { id: 'bacay', name: 'Ba Cây (Bài Cào)', icon: '🧧', cat: 'asian' },
  { id: 'doudizhu', name: 'Đấu Địa Chủ', icon: '👑', cat: 'asian' },
  { id: 'koikoi', name: 'Koi-Koi (Hanafuda)', icon: '🌸', cat: 'asian' },
  { id: 'tichu', name: 'Tichu', icon: '🐉', cat: 'asian' },
  // Trick-Taking & Strategy
  { id: 'hearts', name: 'Hearts', icon: '♥️', cat: 'trick' },
  { id: 'spades', name: 'Spades', icon: '♠️', cat: 'trick' },
  { id: 'euchre', name: 'Euchre', icon: '⚜️', cat: 'trick' },
  { id: 'bridge', name: 'Minibridge', icon: '🌉', cat: 'trick' },
  { id: 'ohhell', name: 'Oh Hell', icon: '🎯', cat: 'trick' },
  { id: 'cribbage', name: 'Cribbage', icon: '📌', cat: 'trick' },
  { id: 'belote', name: 'Belote / Coinche', icon: '⚜️', cat: 'trick' },
  { id: 'skat', name: 'Skat', icon: '🦅', cat: 'trick' },
  { id: 'pinochle', name: 'Pinochle', icon: '🎺', cat: 'trick' },
  { id: 'wizard', name: 'Wizard', icon: '🧙', cat: 'trick' },
  // Shedding, Rummy & Bluffing
  { id: 'gin', name: 'Gin Rummy', icon: '🍸', cat: 'shedding' },
  { id: 'durak', name: 'Durak (Podkidnoy)', icon: '🛡️', cat: 'shedding' },
  { id: 'crazy8', name: 'Crazy Eights', icon: '8️⃣', cat: 'shedding' },
  { id: 'uno', name: 'UNO', icon: '🌈', cat: 'shedding' },
  { id: 'president', name: 'President (Daifugō)', icon: '👑', cat: 'shedding' },
  { id: 'cheat', name: 'Cheat / BS (Nói Dối)', icon: '🤥', cat: 'shedding' },
  { id: 'rummy500', name: 'Rummy 500', icon: '📚', cat: 'shedding' },
  { id: 'canasta', name: 'Canasta', icon: '🧺', cat: 'shedding' },
  // Solitaire
  { id: 'klondike', name: 'Klondike Solitaire', icon: '🏔️', cat: 'solitaire' },
  { id: 'freecell', name: 'FreeCell', icon: '🧩', cat: 'solitaire' },
  { id: 'spider', name: 'Spider Solitaire', icon: '🕷️', cat: 'solitaire' },
  { id: 'tripeaks', name: 'TriPeaks Solitaire', icon: '⛰️', cat: 'solitaire' },
  { id: 'pyramid', name: 'Pyramid Solitaire', icon: '🔺', cat: 'solitaire' },
  { id: 'yukon', name: 'Yukon Solitaire', icon: '🏔️', cat: 'solitaire' },
  // Party & Modern
  { id: 'explodingkittens', name: 'Exploding Kittens', icon: '💣', cat: 'party' },
  { id: 'loveletter', name: 'Love Letter', icon: '💌', cat: 'party' },
  { id: 'coup', name: 'Coup', icon: '🗡️', cat: 'party' },
  { id: 'sushigo', name: 'Sushi Go!', icon: '🍣', cat: 'party' },
  { id: 'take6', name: '6 Nimmt! (Take 6!)', icon: '🐂', cat: 'party' },
  { id: 'nothanks', name: 'No Thanks!', icon: '🙅', cat: 'party' },
  { id: 'skull', name: 'Skull', icon: '💀', cat: 'party' },
  { id: 'cockroach', name: 'Cockroach Poker', icon: '🪳', cat: 'party' },
  { id: 'scout', name: 'SCOUT', icon: '🎪', cat: 'party' },
  { id: 'lama', name: 'L.A.M.A.', icon: '🦙', cat: 'party' },
  { id: 'unstableunicorns', name: 'Unstable Unicorns', icon: '🦄', cat: 'party' },
  { id: 'hanabi', name: 'Hanabi', icon: '🎆', cat: 'party' }
];

const CATEGORIES = [
  { id: 'all', label: `All (${GAME_MANIFEST.length})` },
  { id: 'favs', label: '★ Favorites' },
  { id: 'party', label: 'Party & Modern' },
  { id: 'casino', label: 'Casino & Poker' },
  { id: 'asian', label: 'Vietnamese & Asian' },
  { id: 'trick', label: 'Trick-Taking' },
  { id: 'shedding', label: 'Shedding & Rummy' },
  { id: 'solitaire', label: 'Solitaire' }
];

const MANIFEST_MAP = Object.fromEntries(GAME_MANIFEST.map(g => [g.id, g]));
const LOADED_MODULES = new Map();

let activeCategory = 'all';
let searchQuery = '';
let favorites = new Set();
try {
  const saved = JSON.parse(localStorage.getItem('gcp_favs') || '[]');
  if (Array.isArray(saved)) favorites = new Set(saved);
} catch {}

let brainVisible = true;
let spectateTimer = null;
let loadSeq = 0;
let paletteOpen = false;
let paletteIdx = 0;
let paletteItems = [];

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
  if (paletteOpen) renderPaletteList();
}

export async function loadGameModule(id) {
  if (!MANIFEST_MAP[id]) return null;
  if (LOADED_MODULES.has(id)) return LOADED_MODULES.get(id);
  const mod = await import(`./games/${id}.js?v=${APP_VER}`);
  LOADED_MODULES.set(id, mod);
  return mod;
}

function getActiveModule() {
  return LOADED_MODULES.get(getActiveGameId()) || null;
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
  clearLastRoundEndAt();
  const speedEl = document.getElementById('spectate-speed');
  const ms = speedEl ? Number(speedEl.value) || 380 : 380;
  const btn = document.getElementById('btn-spectate');
  if (btn) {
    btn.innerHTML = '<span>⏹</span><span>Stop Bots</span>';
    btn.classList.remove('bg-indigo-600/80', 'hover:bg-indigo-500');
    btn.classList.add('bg-rose-600', 'hover:bg-rose-500');
  }
  const step = () => {
    const mod = getActiveModule();
    if (!mod) return;
    const endAt = getLastRoundEndAt();
    if (endAt > 0) {
      const rem = SPECTATE_RESULT_PAUSE_MS - (Date.now() - endAt);
      if (rem > 0) {
        if (btn) btn.innerHTML = `<span>⏳</span><span>Next (${(rem / 1000).toFixed(1)}s)</span>`;
        return;
      }
      clearLastRoundEndAt();
      if (btn) btn.innerHTML = '<span>⏹</span><span>Stop Bots</span>';
    }
    mod.engine.botPlayTurn();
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
  let visible = GAME_MANIFEST;
  if (q) {
    visible = GAME_MANIFEST.filter(g =>
      g.name.toLowerCase().includes(q) || g.id.toLowerCase().includes(q) || g.cat.toLowerCase().includes(q)
    );
  } else if (activeCategory === 'favs') {
    visible = GAME_MANIFEST.filter(g => favorites.has(g.id));
  } else if (activeCategory !== 'all') {
    visible = GAME_MANIFEST.filter(g => g.cat === activeCategory);
  }

  if (!visible.length) {
    nav.innerHTML = `<span class="text-xs text-slate-400 italic py-1">${activeCategory === 'favs' && !q ? 'Click ☆ on any game tab to pin your favorites here!' : 'No games match your search.'}</span>`;
    return;
  }

  nav.innerHTML = visible.map(g => {
    const active = g.id === activeId;
    const isFav = favorites.has(g.id);
    return `
      <button data-tab="${g.id}" class="px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition flex items-center gap-1.5 border ${
        active
          ? 'bg-amber-500 text-slate-950 border-amber-400 shadow'
          : 'bg-slate-900/80 hover:bg-slate-800 text-slate-300 border-slate-800'
      }">
        <span>${g.icon}</span><span>${g.name}</span>
        <span data-fav="${g.id}" title="${isFav ? 'Unpin favorite' : 'Pin favorite'}" class="ml-0.5 text-[11px] leading-none ${isFav ? (active ? 'text-slate-950' : 'text-amber-400') : (active ? 'text-slate-950/50 hover:text-slate-950' : 'text-slate-600 hover:text-amber-300')}">${isFav ? '★' : '☆'}</span>
      </button>
    `;
  }).join('');
}

function renderGameView(animateSwitch = false) {
  const mod = getActiveModule();
  if (!mod) return;
  const { meta, engine } = mod;

  const titleEl = document.getElementById('active-game-title');
  const badgeEl = document.getElementById('active-bot-badge');
  const subEl = document.getElementById('active-game-sub');
  const algoEl = document.getElementById('brain-algo-name');
  if (titleEl) titleEl.textContent = `${meta.icon} ${meta.name}`;
  if (badgeEl) badgeEl.textContent = meta.badge;
  if (subEl) subEl.textContent = meta.sub;
  if (algoEl) algoEl.textContent = meta.algo;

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
  renderMoveAudit();
  renderStats();
  renderBrainLog();
}

export async function switchGame(id) {
  if (!MANIFEST_MAP[id]) return;
  stopSpectate();
  setActiveGameId(id);
  try { localStorage.setItem('gcp_last_game', id); } catch {}
  clearHint();
  Sound.click();
  renderTabs();

  const seq = ++loadSeq;
  if (!LOADED_MODULES.has(id)) {
    const info = MANIFEST_MAP[id];
    const arena = document.getElementById('game-arena');
    if (arena) {
      arena.innerHTML = `<div class="flex flex-col items-center justify-center h-full min-h-[380px] gap-2 text-emerald-200"><div class="text-3xl animate-pulse">${info.icon}</div><div class="text-xs font-semibold tracking-wide">Loading ${info.name}…</div></div>`;
    }
  }
  await loadGameModule(id);
  if (seq !== loadSeq) return;
  renderGameView(true);
}

// --- Command Palette (Ctrl+K / / Quick Switcher) ---
function openPalette() {
  const modal = document.getElementById('quick-switcher-modal');
  const input = document.getElementById('palette-input');
  if (!modal) return;
  paletteOpen = true;
  paletteIdx = 0;
  modal.classList.remove('hidden');
  if (input) { input.value = ''; input.focus?.(); }
  renderPaletteList();
}

function closePalette() {
  const modal = document.getElementById('quick-switcher-modal');
  if (modal) modal.classList.add('hidden');
  paletteOpen = false;
}

function renderPaletteList() {
  const list = document.getElementById('palette-list');
  const input = document.getElementById('palette-input');
  if (!list) return;
  const q = (input?.value || '').trim().toLowerCase();
  const matches = GAME_MANIFEST.filter(g =>
    !q || g.name.toLowerCase().includes(q) || g.id.toLowerCase().includes(q) || g.cat.toLowerCase().includes(q)
  );
  // Pin favorites to top of palette
  matches.sort((a, b) => (favorites.has(b.id) ? 1 : 0) - (favorites.has(a.id) ? 1 : 0));
  paletteItems = matches;
  if (paletteIdx >= paletteItems.length) paletteIdx = Math.max(0, paletteItems.length - 1);

  if (!paletteItems.length) {
    list.innerHTML = '<div class="px-4 py-6 text-center text-xs text-slate-400">No matching games found.</div>';
    return;
  }

  list.innerHTML = paletteItems.map((g, i) => {
    const sel = i === paletteIdx;
    const isFav = favorites.has(g.id);
    return `
      <button data-palette-id="${g.id}" class="w-full px-3.5 py-2 flex items-center justify-between text-left text-xs rounded-lg transition ${
        sel ? 'bg-amber-500 text-slate-950 font-bold' : 'text-slate-200 hover:bg-slate-800/80'
      }">
        <span class="flex items-center gap-2"><span>${g.icon}</span><span>${g.name}</span></span>
        <span class="flex items-center gap-2 text-[10px] ${sel ? 'text-slate-900' : 'text-slate-400'}">
          <span class="uppercase">${g.cat}</span>
          ${isFav ? '<span class="text-amber-400">★</span>' : ''}
        </span>
      </button>
    `;
  }).join('');
}

// --- Post-Move EV Blunder Auditor ---
function auditPlayerMove(mod, act, idx, btnText) {
  const skipRe = /(new|deal|next|seat|toggle|cancel|pack|mode|speed|start|reset|sort|flip|pass-turn)/i;
  if (!act || skipRe.test(act)) return;
  let hint;
  try { hint = mod.engine.getHint?.(); } catch { return; }
  if (!hint) return;
  const gameId = getActiveGameId();

  if (hint.cardIdx !== null && hint.cardIdx !== undefined && idx !== undefined && !Number.isNaN(idx)) {
    const matched = idx === hint.cardIdx;
    recordMoveAudit(gameId, matched, matched ? 'Solver Match' : `Solver preferred #${hint.cardIdx + 1}`);
    return;
  }
  if (hint.html && btnText) {
    const strongs = [...hint.html.matchAll(/<strong>([^<]+)<\/strong>/gi)].map(m => m[1].trim().toLowerCase());
    if (!strongs.length) return;
    const txt = btnText.trim().toLowerCase();
    const keywords = ['hit', 'stand', 'double', 'split', 'fold', 'call', 'raise', 'check', 'pass', 'play', 'draw', 'take', 'challenge', 'allow', 'block', 'neigh', 'nope', 'steal', 'tax', 'coup', 'income', 'aid', 'discard', 'knock', 'gin'];
    const btnKw = keywords.find(k => txt.includes(k));
    const hintKw = keywords.find(k => strongs.some(s => s.includes(k)));
    if (btnKw && hintKw) {
      const matched = btnKw === hintKw;
      recordMoveAudit(gameId, matched, matched ? 'Solver Match' : `Solver preferred ${hintKw.toUpperCase()}`);
    }
  }
}

function openRulesModal() {
  const mod = getActiveModule();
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
      Tip: Press <kbd class="px-1.5 py-0.5 rounded bg-slate-800 text-slate-200 font-mono">Ctrl+K</kbd> or <kbd class="px-1.5 py-0.5 rounded bg-slate-800 text-slate-200 font-mono">/</kbd> anytime to jump between all 60 games.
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

  const openPalBtn = document.getElementById('btn-open-palette');
  if (openPalBtn) openPalBtn.addEventListener('click', openPalette);

  const palModal = document.getElementById('quick-switcher-modal');
  if (palModal) {
    palModal.addEventListener('click', (e) => {
      if (e.target.id === 'quick-switcher-modal') closePalette();
      const item = e.target.closest?.('[data-palette-id]');
      if (item) {
        closePalette();
        switchGame(item.dataset.paletteId);
      }
    });
  }
  const palInput = document.getElementById('palette-input');
  if (palInput) {
    palInput.addEventListener('input', () => { paletteIdx = 0; renderPaletteList(); });
    palInput.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); paletteIdx = Math.min(paletteItems.length - 1, paletteIdx + 1); renderPaletteList(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); paletteIdx = Math.max(0, paletteIdx - 1); renderPaletteList(); }
      else if (e.key === 'Enter' && paletteItems[paletteIdx]) { e.preventDefault(); const id = paletteItems[paletteIdx].id; closePalette(); switchGame(id); }
      else if (e.key === 'Escape') { e.preventDefault(); closePalette(); }
    });
  }

  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (paletteOpen) closePalette(); else openPalette();
    } else if (e.key === '/' && !paletteOpen && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
      e.preventDefault();
      openPalette();
    } else if (e.key === 'Escape' && paletteOpen) {
      closePalette();
    }
  });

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
    const mod = getActiveModule();
    if (mod) {
      auditPlayerMove(mod, act, idx, el.textContent || '');
      mod.engine.onAction(act, idx);
    }
  });

  const diffSel = document.getElementById('bot-difficulty');
  if (diffSel) {
    diffSel.addEventListener('change', (e) => {
      Sound.click();
      setBotDifficulty(e.target.value);
    });
  }

  document.getElementById('btn-hint').addEventListener('click', () => {
    const mod = getActiveModule();
    if (!mod) return;
    Sound.click();
    const h = mod.engine.getHint();
    if (h && h.html) showHint(h.html, h.cardIdx ?? null);
  });

  document.getElementById('btn-autoplay').addEventListener('click', () => {
    const mod = getActiveModule();
    if (!mod) return;
    clearLastRoundEndAt();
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
  gameIds: GAME_MANIFEST.map(g => g.id),
  onRender: () => renderGameView(false)
});
bindEvents();
renderCategories();

let initialId = 'blackjack';
try {
  const last = localStorage.getItem('gcp_last_game');
  if (last && MANIFEST_MAP[last]) initialId = last;
} catch {}
setActiveGameId(initialId);
renderTabs();
loadGameModule(initialId).then(() => renderGameView(true));
