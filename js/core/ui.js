// Shared UI state bus: stats, decision log, hints, toast, win/loss animations, and re-render hook
import { Sound } from './sound.js';

let renderCallback = () => {};
let activeGameId = 'blackjack';
let hintCardIdx = null;
let brainLogs = [];
let stats = {};
let allGameIds = [];

export function initUI({ gameIds, onRender }) {
  allGameIds = gameIds;
  renderCallback = onRender;
  stats = loadStats();
}

export function setActiveGameId(id) { activeGameId = id; }
export function getActiveGameId() { return activeGameId; }
export function getHintCardIdx() { return hintCardIdx; }

function defaultStats() {
  const s = {};
  for (const id of allGameIds) s[id] = { w: 0, l: 0, t: 0 };
  return s;
}

function loadStats() {
  try {
    const raw = localStorage.getItem('grand_card_parlor_stats_v2');
    if (raw) return Object.assign(defaultStats(), JSON.parse(raw));
  } catch (_) {}
  return defaultStats();
}

function saveStats() {
  try { localStorage.setItem('grand_card_parlor_stats_v2', JSON.stringify(stats)); } catch (_) {}
}

export function resetAllStats() {
  stats = defaultStats();
  saveStats();
  renderStats();
  showToast('Session scoreboard reset.');
}

export function triggerWinConfetti() {
  if (typeof document === 'undefined' || !document.body) return;
  const arena = document.getElementById('game-arena');
  if (arena) {
    arena.classList.remove('table-win-glow');
    void arena.offsetWidth;
    arena.classList.add('table-win-glow');
  }
  const colors = ['#facc15', '#34d399', '#38bdf8', '#f472b6', '#fb923c', '#a78bfa'];
  const cx = window.innerWidth ? window.innerWidth * 0.42 : 480;
  const cy = window.innerHeight ? window.innerHeight * 0.35 : 260;
  for (let i = 0; i < 24; i++) {
    const el = document.createElement('div');
    el.className = 'confetti-piece';
    const angle = (Math.PI * 2 * i) / 24 + (Math.random() - 0.5) * 0.35;
    const dist = 70 + Math.random() * 140;
    el.style.left = `${cx}px`;
    el.style.top = `${cy}px`;
    el.style.background = colors[i % colors.length];
    el.style.setProperty('--dx', `${(Math.cos(angle) * dist).toFixed(0)}px`);
    el.style.setProperty('--dy', `${(Math.sin(angle) * dist + 60).toFixed(0)}px`);
    el.style.setProperty('--rot', `${(Math.random() * 520 - 260).toFixed(0)}deg`);
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1000);
  }
}

export function triggerTableShake() {
  if (typeof document === 'undefined') return;
  const arena = document.getElementById('game-arena');
  if (!arena) return;
  arena.classList.remove('table-shake');
  void arena.offsetWidth;
  arena.classList.add('table-shake');
}

export function recordResult(gameId, res) {
  if (!stats[gameId]) stats[gameId] = { w: 0, l: 0, t: 0 };
  if (res === 'win') { stats[gameId].w++; Sound.win(); triggerWinConfetti(); }
  else if (res === 'loss') { stats[gameId].l++; Sound.lose(); triggerTableShake(); }
  else { stats[gameId].t++; }
  saveStats();
  renderStats();
}

export function pushLog(msg) {
  const ts = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  brainLogs.unshift(`[${ts}] ${msg}`);
  if (brainLogs.length > 40) brainLogs.pop();
  renderBrainLog();
}

export function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden', 'toast-pop');
  void el.offsetWidth;
  el.classList.add('toast-pop');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add('hidden'), 2400);
}

export function showHint(html, cardIdx = null) {
  hintCardIdx = cardIdx;
  const textEl = document.getElementById('hint-text');
  const banEl = document.getElementById('hint-banner');
  if (textEl) textEl.innerHTML = html;
  if (banEl) banEl.classList.remove('hidden');
  renderActiveGame();
}

export function clearHint() {
  hintCardIdx = null;
  const banEl = document.getElementById('hint-banner');
  if (banEl) banEl.classList.add('hidden');
}

export function renderActiveGame() {
  renderCallback();
}

export function setBrainMetrics(html) {
  const el = document.getElementById('brain-metrics');
  if (el) el.innerHTML = html;
}

export function renderBrainLog() {
  const el = document.getElementById('brain-log');
  if (!el) return;
  if (!brainLogs.length) {
    el.innerHTML = '<div class="text-slate-500 italic">Make a move to inspect EV calculations...</div>';
    return;
  }
  el.innerHTML = brainLogs.map(l => `<div class="bg-slate-950/70 border border-slate-800/80 rounded px-2 py-1 leading-snug">${l}</div>`).join('');
}

export function renderOvalTable({ seats = [], centerHtml = '' }) {
  const LAYOUTS = {
    1: [[50, 4]],
    2: [[20, 12], [80, 12]],
    3: [[4, 52], [50, 4], [96, 52]],
    4: [[5, 58], [26, 7], [74, 7], [95, 58]],
    5: [[4, 60], [17, 13], [50, 3], [83, 13], [96, 60]],
    6: [[4, 64], [12, 18], [37, 4], [63, 4], [88, 18], [96, 64]],
    7: [[4, 68], [9, 24], [29, 5], [50, 2], [71, 5], [91, 24], [96, 68]]
  };
  const coords = LAYOUTS[seats.length] || seats.map((_, i) => {
    const angle = Math.PI + (Math.PI * (i + 1)) / (seats.length + 1);
    return [50 + 46 * Math.cos(angle), 52 + 46 * Math.sin(angle)];
  });

  const seatNodes = seats.map((s, i) => {
    const [x, y] = coords[i] || [50, 5];
    const cls = ['oval-seat'];
    if (s.active) cls.push('oval-seat-active');
    if (s.dim) cls.push('oval-seat-dim');
    return `
      <div class="${cls.join(' ')}" style="--sx:${x}%;--sy:${y}%;">
        <div class="text-[11px] font-bold text-slate-100 flex items-center justify-center gap-1 whitespace-nowrap">
          <span>${s.name}</span>${s.badge || ''}
        </div>
        ${s.sub ? `<div class="text-[10px] text-slate-300 leading-tight mt-0.5">${s.sub}</div>` : ''}
        ${s.extra || ''}
      </div>
    `;
  }).join('');

  return `
    <div class="oval-stage">
      <div class="oval-seats-layer">${seatNodes}</div>
      <div class="oval-felt">
        <div class="oval-center">${centerHtml}</div>
      </div>
    </div>
  `;
}

export function renderStats() {
  const el = document.getElementById('stats-grid');
  if (!el) return;
  const s = stats[activeGameId] || { w: 0, l: 0, t: 0 };
  const total = s.w + s.l + s.t;
  const wr = total ? Math.round((s.w / total) * 100) : 0;
  el.innerHTML = `
    <div class="bg-slate-950/80 border border-slate-800 rounded-xl p-2.5">
      <div class="text-lg font-extrabold text-emerald-400">${s.w}</div>
      <div class="text-[10px] text-slate-400 uppercase font-semibold">Wins</div>
    </div>
    <div class="bg-slate-950/80 border border-slate-800 rounded-xl p-2.5">
      <div class="text-lg font-extrabold text-rose-400">${s.l}</div>
      <div class="text-[10px] text-slate-400 uppercase font-semibold">Losses</div>
    </div>
    <div class="bg-slate-950/80 border border-slate-800 rounded-xl p-2.5">
      <div class="text-lg font-extrabold text-amber-300">${wr}%</div>
      <div class="text-[10px] text-slate-400 uppercase font-semibold">Win Rate</div>
    </div>
  `;
}
