// Grand Card Parlor — Modular ES Entry Point & Game Registry
// To add a new game: create js/games/<id>.js exporting { meta, engine }, import it below, and add it to GAME_MODULES.

import { Sound } from './core/sound.js';
import {
  initUI, setActiveGameId, getActiveGameId,
  resetAllStats, showHint, clearHint,
  renderActiveGame, renderBrainLog, renderStats
} from './core/ui.js';

import * as blackjack from './games/blackjack.js';
import * as holdem from './games/holdem.js';
import * as kuhn from './games/kuhn.js';
import * as gin from './games/gin.js';
import * as hearts from './games/hearts.js';
import * as spades from './games/spades.js';
import * as tienlen from './games/tienlen.js';
import * as phom from './games/phom.js';
import * as maubinh from './games/maubinh.js';
import * as euchre from './games/euchre.js';
import * as durak from './games/durak.js';
import * as videopoker from './games/videopoker.js';
import * as baccarat from './games/baccarat.js';
import * as crazy8 from './games/crazy8.js';
import * as klondike from './games/klondike.js';

const GAME_MODULES = [
  blackjack,
  holdem,
  kuhn,
  gin,
  hearts,
  spades,
  tienlen,
  phom,
  maubinh,
  euchre,
  durak,
  videopoker,
  baccarat,
  crazy8,
  klondike
];

const REGISTRY = Object.fromEntries(GAME_MODULES.map(m => [m.meta.id, m]));
let brainVisible = true;

function renderTabs() {
  const nav = document.getElementById('game-tabs');
  if (!nav) return;
  const activeId = getActiveGameId();
  nav.innerHTML = GAME_MODULES.map(({ meta }) => {
    const active = meta.id === activeId;
    return `
      <button data-tab="${meta.id}" class="px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition flex items-center gap-1.5 border ${
        active
          ? 'bg-amber-500 text-slate-950 border-amber-400 shadow'
          : 'bg-slate-900/80 hover:bg-slate-800 text-slate-300 border-slate-800'
      }">
        <span>${meta.icon}</span><span>${meta.name}</span>
      </button>
    `;
  }).join('');
}

function renderGameView() {
  const mod = REGISTRY[getActiveGameId()];
  if (!mod) return;
  const { meta, engine } = mod;

  document.getElementById('active-game-title').textContent = `${meta.icon} ${meta.name}`;
  document.getElementById('active-bot-badge').textContent = meta.badge;
  document.getElementById('active-game-sub').textContent = meta.sub;
  document.getElementById('brain-algo-name').textContent = meta.algo;

  const arena = document.getElementById('game-arena');
  if (arena) arena.innerHTML = engine.render();

  engine.updateBrain();
  renderStats();
  renderBrainLog();
}

function switchGame(id) {
  if (!REGISTRY[id]) return;
  setActiveGameId(id);
  clearHint();
  Sound.click();
  renderTabs();
  renderGameView();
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
  // Game tabs
  document.getElementById('game-tabs').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tab]');
    if (btn) switchGame(btn.dataset.tab);
  });

  // Delegated clicks inside felt arena
  document.getElementById('game-arena').addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const act = el.dataset.action;
    const rawIdx = el.dataset.idx;
    const idx = rawIdx !== undefined && rawIdx !== '' ? Number(rawIdx) : undefined;
    const mod = REGISTRY[getActiveGameId()];
    if (mod) mod.engine.onAction(act, idx);
  });

  // Optimal Hint
  document.getElementById('btn-hint').addEventListener('click', () => {
    const mod = REGISTRY[getActiveGameId()];
    if (!mod) return;
    Sound.click();
    const h = mod.engine.getHint();
    if (h && h.html) showHint(h.html, h.cardIdx ?? null);
  });

  // Bot Play Turn
  document.getElementById('btn-autoplay').addEventListener('click', () => {
    const mod = REGISTRY[getActiveGameId()];
    if (!mod) return;
    Sound.click();
    mod.engine.botPlayTurn();
  });

  // Close Hint
  document.getElementById('btn-close-hint').addEventListener('click', () => {
    clearHint();
    renderActiveGame();
  });

  // Toggle Bot Brain column
  document.getElementById('btn-toggle-brain').addEventListener('click', () => {
    brainVisible = !brainVisible;
    const brainCol = document.getElementById('brain-col');
    const tableCol = document.getElementById('table-col');
    brainCol.classList.toggle('hidden', !brainVisible);
    tableCol.classList.toggle('lg:col-span-8', brainVisible);
    tableCol.classList.toggle('lg:col-span-12', !brainVisible);
    Sound.click();
  });

  // Toggle Sound
  document.getElementById('btn-toggle-sound').addEventListener('click', (e) => {
    const muted = Sound.toggle();
    e.currentTarget.textContent = muted ? '🔇' : '🔊';
  });

  // Rules Modal
  document.getElementById('btn-rules').addEventListener('click', openRulesModal);
  document.getElementById('btn-close-modal').addEventListener('click', () => {
    document.getElementById('rules-modal').classList.add('hidden');
  });
  document.getElementById('rules-modal').addEventListener('click', (e) => {
    if (e.target.id === 'rules-modal') e.currentTarget.classList.add('hidden');
  });

  // Reset Stats
  document.getElementById('btn-reset-stats').addEventListener('click', resetAllStats);
}

// Boot
initUI({
  gameIds: GAME_MODULES.map(m => m.meta.id),
  onRender: renderGameView
});
bindEvents();
renderTabs();
renderGameView();
