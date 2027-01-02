// Shared UI state bus: stats, decision log, hints, toast, win/loss animations, and re-render hook
import { Sound } from './sound.js';

let renderCallback = () => {};
let activeGameId = 'blackjack';
let hintCardIdx = null;
let brainLogs = [];
let stats = {};
let allGameIds = [];
let botDifficulty = 'max'; // 'casual' | 'club' | 'max'
let moveAudit = {}; // { [gameId]: { optimal, total, lastMatch, lastNote } }
let lastRoundEndAt = 0;

export function getLastRoundEndAt() { return lastRoundEndAt; }
export function clearLastRoundEndAt() { lastRoundEndAt = 0; }

export function initUI({ gameIds, onRender }) {
  allGameIds = gameIds;
  renderCallback = onRender;
  stats = loadStats();
  try {
    const savedDiff = localStorage.getItem('gcp_diff');
    if (savedDiff === 'casual' || savedDiff === 'club' || savedDiff === 'max') botDifficulty = savedDiff;
  } catch (_) {}
  syncDifficultyUI();
}

export function getBotDifficulty() { return botDifficulty; }
export function botNoiseChance() {
  return botDifficulty === 'casual' ? 0.30 : botDifficulty === 'club' ? 0.12 : 0;
}
export function setBotDifficulty(level) {
  if (level !== 'casual' && level !== 'club' && level !== 'max') return;
  botDifficulty = level;
  try { localStorage.setItem('gcp_diff', level); } catch (_) {}
  syncDifficultyUI();
  showToast(`Bot difficulty set to ${level === 'max' ? 'EV Max' : level === 'club' ? 'Club' : 'Casual'}`);
}
function syncDifficultyUI() {
  const sel = document.getElementById('bot-difficulty');
  if (sel) sel.value = botDifficulty;
  const badge = document.getElementById('brain-diff-badge');
  if (badge) {
    badge.textContent = botDifficulty === 'max' ? 'EV Max' : botDifficulty === 'club' ? 'Club' : 'Casual';
    badge.className = `text-[10px] uppercase tracking-wider px-2 py-0.5 rounded font-semibold border ${
      botDifficulty === 'max'
        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
        : botDifficulty === 'club'
          ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
          : 'bg-sky-500/15 text-sky-300 border-sky-500/30'
    }`;
  }
}

export function recordMoveAudit(gameId, matched, note = '') {
  if (!moveAudit[gameId]) moveAudit[gameId] = { optimal: 0, total: 0, lastMatch: null, lastNote: '' };
  const a = moveAudit[gameId];
  a.total++;
  if (matched) a.optimal++;
  a.lastMatch = matched;
  a.lastNote = note;
  renderMoveAudit();
}

export function renderMoveAudit() {
  const el = document.getElementById('brain-audit');
  if (!el) return;
  const a = moveAudit[activeGameId];
  if (!a || !a.total) {
    el.innerHTML = '<div class="text-[11px] text-slate-500 italic">Play moves to track your Solver EV accuracy…</div>';
    return;
  }
  const pct = Math.round((a.optimal / a.total) * 100);
  const verdict = a.lastMatch
    ? `<span class="text-emerald-300 font-semibold">✓ Solver Match</span>`
    : `<span class="text-amber-300 font-semibold">⚡ ${a.lastNote || 'Suboptimal deviation'}</span>`;
  el.innerHTML = `
    <div class="flex items-center justify-between text-[11px]">
      <span class="text-slate-400">Your EV Accuracy: <strong class="${pct >= 80 ? 'text-emerald-300' : pct >= 55 ? 'text-amber-300' : 'text-rose-300'}">${pct}%</strong> (${a.optimal}/${a.total})</span>
      <span>${verdict}</span>
    </div>
  `;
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
  moveAudit = {};
  saveStats();
  renderStats();
  renderMoveAudit();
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
  lastRoundEndAt = Date.now();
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

function getFxLayer() {
  if (typeof document === 'undefined' || !document.body) return null;
  let layer = document.getElementById('fx-layer');
  if (!layer) {
    layer = document.createElement('div');
    layer.id = 'fx-layer';
    document.body.appendChild(layer);
  }
  return layer;
}

function getTableCenter() {
  const center = document.querySelector('.oval-center') || document.querySelector('.oval-felt') || document.getElementById('game-arena');
  if (!center || !center.getBoundingClientRect) return { x: 480, y: 320 };
  const r = center.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

function getSeatPoint(seatIdx) {
  if (seatIdx === 0) {
    const arena = document.getElementById('game-arena');
    if (arena && arena.getBoundingClientRect) {
      const r = arena.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.bottom - 62 };
    }
    return { x: 480, y: 520 };
  }
  const el = document.querySelector(`.oval-seat[data-seat="${seatIdx}"]`);
  if (el && el.getBoundingClientRect) {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  const c = getTableCenter();
  return { x: c.x, y: c.y - 110 };
}

export function animateDeal(seatsOrCount = 4, rounds = 2) {
  const layer = getFxLayer();
  if (!layer || typeof Element === 'undefined' || !Element.prototype.animate) return;
  const seatList = Array.isArray(seatsOrCount)
    ? seatsOrCount
    : Array.from({ length: seatsOrCount }, (_, i) => i);
  requestAnimationFrame(() => {
    const from = getTableCenter();
    const totalRounds = Math.min(rounds, 3);
    let idx = 0;
    for (let r = 0; r < totalRounds; r++) {
      for (const s of seatList) {
        const to = getSeatPoint(s);
        const card = document.createElement('div');
        card.className = 'fx-card fx-card-back';
        layer.appendChild(card);
        const rot = (Math.random() - 0.5) * 32;
        const delay = idx * 42;
        idx++;
        const anim = card.animate([
          { transform: `translate3d(${from.x - 25}px, ${from.y - 36}px, 0) scale(0.55) rotate(${-rot}deg)`, opacity: 0.7 },
          { transform: `translate3d(${(from.x + to.x) / 2 - 25}px, ${(from.y + to.y) / 2 - 44}px, 0) scale(1.0) rotate(${rot * 0.35}deg)`, opacity: 1, offset: 0.55 },
          { transform: `translate3d(${to.x - 25}px, ${to.y - 36}px, 0) scale(0.8) rotate(${rot}deg)`, opacity: 1, offset: 0.85 },
          { transform: `translate3d(${to.x - 25}px, ${to.y - 36}px, 0) scale(0.72) rotate(${rot}deg)`, opacity: 0 }
        ], { duration: 400, delay, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both' });
        anim.onfinish = () => card.remove();
      }
    }
  });
}

export function animateBoardDeal(count = 3) {
  const layer = getFxLayer();
  if (!layer || typeof Element === 'undefined' || !Element.prototype.animate) return;
  requestAnimationFrame(() => {
    const center = getTableCenter();
    const startX = center.x - 150;
    for (let i = 0; i < count; i++) {
      const card = document.createElement('div');
      card.className = 'fx-card fx-card-back';
      layer.appendChild(card);
      const tx = center.x + (i - (count - 1) / 2) * 56;
      const anim = card.animate([
        { transform: `translate3d(${startX - 25}px, ${center.y - 36}px, 0) scale(0.7) rotateY(0deg)`, opacity: 0.9 },
        { transform: `translate3d(${tx - 25}px, ${center.y - 36}px, 0) scale(1.02) rotateY(85deg)`, opacity: 1, offset: 0.72 },
        { transform: `translate3d(${tx - 25}px, ${center.y - 36}px, 0) scale(0.95) rotateY(0deg)`, opacity: 0 }
      ], { duration: 360, delay: i * 65, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both' });
      anim.onfinish = () => card.remove();
    }
  });
}

export function animateCardFold(fromSeat = 0) {
  const layer = getFxLayer();
  if (!layer || typeof Element === 'undefined' || !Element.prototype.animate) return;
  requestAnimationFrame(() => {
    const from = getSeatPoint(fromSeat);
    const center = getTableCenter();
    const midX = from.x + (center.x - from.x) * 0.52;
    const midY = from.y + (center.y - from.y) * 0.52;
    for (let k = 0; k < 2; k++) {
      const card = document.createElement('div');
      card.className = 'fx-card fx-card-back';
      layer.appendChild(card);
      const offset = (k - 0.5) * 14;
      const rot = k === 0 ? -18 : 22;
      const anim = card.animate([
        { transform: `translate3d(${from.x - 25 + offset}px, ${from.y - 36}px, 0) scale(0.8) rotate(0deg)`, opacity: 0.95 },
        { transform: `translate3d(${midX - 25 + offset * 0.5}px, ${midY - 36}px, 0) scale(0.65) rotate(${rot}deg)`, opacity: 0.85, offset: 0.7 },
        { transform: `translate3d(${midX - 25}px, ${midY - 26}px, 0) scale(0.5) rotate(${rot * 1.4}deg)`, opacity: 0 }
      ], { duration: 360, delay: k * 35, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'both' });
      anim.onfinish = () => card.remove();
    }
    const badge = document.createElement('div');
    badge.className = 'fx-float-label fx-float-fold';
    badge.textContent = 'FOLD';
    layer.appendChild(badge);
    const bAnim = badge.animate([
      { transform: `translate3d(${from.x - 22}px, ${from.y - 12}px, 0) scale(0.85)`, opacity: 0 },
      { transform: `translate3d(${from.x - 22}px, ${from.y - 30}px, 0) scale(1)`, opacity: 1, offset: 0.35 },
      { transform: `translate3d(${from.x - 22}px, ${from.y - 46}px, 0) scale(0.95)`, opacity: 0 }
    ], { duration: 560, easing: 'ease-out', fill: 'both' });
    bAnim.onfinish = () => badge.remove();
  });
}

export function animateCardFlight(fromSeat = 0, label = '', isRedCard = false, reverse = false) {
  const layer = getFxLayer();
  if (!layer || typeof Element === 'undefined' || !Element.prototype.animate) return;
  requestAnimationFrame(() => {
    const seatPt = getSeatPoint(fromSeat);
    const centerPt = getTableCenter();
    const from = reverse ? centerPt : seatPt;
    const to = reverse ? seatPt : centerPt;
    const card = document.createElement('div');
    if (label) {
      card.className = 'fx-card fx-card-face';
      card.style.color = isRedCard ? '#dc2626' : '#0f172a';
      card.textContent = label;
    } else {
      card.className = 'fx-card fx-card-back';
    }
    layer.appendChild(card);
    const rot = (Math.random() - 0.5) * 24;
    const anim = card.animate([
      { transform: `translate3d(${from.x - 25}px, ${from.y - 36}px, 0) scale(0.82) rotate(${-rot}deg)`, opacity: 1 },
      { transform: `translate3d(${(from.x + to.x) / 2 - 25}px, ${(from.y + to.y) / 2 - 48}px, 0) scale(1.1) rotate(${rot * 0.25}deg)`, opacity: 1, offset: 0.55 },
      { transform: `translate3d(${to.x - 25}px, ${to.y - 36}px, 0) scale(0.95) rotate(${rot * 0.45}deg)`, opacity: 1, offset: 0.84 },
      { transform: `translate3d(${to.x - 25}px, ${to.y - 36}px, 0) scale(0.9) rotate(${rot * 0.45}deg)`, opacity: 0 }
    ], { duration: 380, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both' });
    anim.onfinish = () => card.remove();
  });
}

export function animateChipBet(fromSeat = 0, amount = 20) {
  const layer = getFxLayer();
  if (!layer || !amount || typeof Element === 'undefined' || !Element.prototype.animate) return;
  requestAnimationFrame(() => {
    const from = getSeatPoint(fromSeat);
    const to = getTableCenter();
    const chipCls = amount >= 500 ? 'fx-chip-gold' : amount >= 100 ? 'fx-chip-black' : amount >= 25 ? 'fx-chip-green' : 'fx-chip-red';
    const count = amount >= 200 ? 4 : amount >= 50 ? 3 : 2;
    for (let i = 0; i < count; i++) {
      const chip = document.createElement('div');
      chip.className = `fx-chip ${chipCls}`;
      chip.textContent = '$';
      layer.appendChild(chip);
      const jx = (Math.random() - 0.5) * 20;
      const jy = (Math.random() - 0.5) * 14;
      const anim = chip.animate([
        { transform: `translate3d(${from.x - 14}px, ${from.y - 14}px, 0) scale(0.75)`, opacity: 1 },
        { transform: `translate3d(${(from.x + to.x) / 2 - 14 + jx}px, ${(from.y + to.y) / 2 - 32}px, 0) scale(1.12)`, opacity: 1, offset: 0.55 },
        { transform: `translate3d(${to.x - 14 + jx}px, ${to.y - 14 + jy}px, 0) scale(0.92)`, opacity: 1, offset: 0.84 },
        { transform: `translate3d(${to.x - 14 + jx}px, ${to.y - 14 + jy}px, 0) scale(0.82)`, opacity: 0 }
      ], { duration: 420, delay: i * 52, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both' });
      anim.onfinish = () => chip.remove();
    }
    const badge = document.createElement('div');
    badge.className = 'fx-float-label';
    badge.textContent = `+$${amount}`;
    layer.appendChild(badge);
    const bAnim = badge.animate([
      { transform: `translate3d(${to.x - 24}px, ${to.y - 14}px, 0) scale(0.85)`, opacity: 0 },
      { transform: `translate3d(${to.x - 24}px, ${to.y - 36}px, 0) scale(1.06)`, opacity: 1, offset: 0.35 },
      { transform: `translate3d(${to.x - 24}px, ${to.y - 56}px, 0) scale(0.95)`, opacity: 0 }
    ], { duration: 720, delay: 110, easing: 'ease-out', fill: 'both' });
    bAnim.onfinish = () => badge.remove();
  });
}

export function animatePotSweep(toSeat = 0, amount = 0) {
  const layer = getFxLayer();
  if (!layer || typeof Element === 'undefined' || !Element.prototype.animate) return;
  requestAnimationFrame(() => {
    const from = getTableCenter();
    const to = getSeatPoint(toSeat);
    for (let i = 0; i < 6; i++) {
      const chip = document.createElement('div');
      chip.className = 'fx-chip fx-chip-gold';
      chip.textContent = '$';
      layer.appendChild(chip);
      const jx = (Math.random() - 0.5) * 28;
      const jy = (Math.random() - 0.5) * 18;
      const anim = chip.animate([
        { transform: `translate3d(${from.x - 14 + jx}px, ${from.y - 14 + jy}px, 0) scale(1.05)`, opacity: 1 },
        { transform: `translate3d(${to.x - 14}px, ${to.y - 14}px, 0) scale(0.9)`, opacity: 1, offset: 0.82 },
        { transform: `translate3d(${to.x - 14}px, ${to.y - 14}px, 0) scale(0.72)`, opacity: 0 }
      ], { duration: 540, delay: i * 48, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both' });
      anim.onfinish = () => chip.remove();
    }
    if (amount > 0) {
      const badge = document.createElement('div');
      badge.className = 'fx-float-label';
      badge.textContent = `WIN +$${amount}`;
      layer.appendChild(badge);
      const bAnim = badge.animate([
        { transform: `translate3d(${to.x - 36}px, ${to.y - 10}px, 0) scale(0.9)`, opacity: 0 },
        { transform: `translate3d(${to.x - 36}px, ${to.y - 34}px, 0) scale(1.12)`, opacity: 1, offset: 0.35 },
        { transform: `translate3d(${to.x - 36}px, ${to.y - 56}px, 0) scale(1)`, opacity: 0 }
      ], { duration: 920, delay: 180, easing: 'ease-out', fill: 'both' });
      bAnim.onfinish = () => badge.remove();
    }
  });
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
      <div class="${cls.join(' ')}" data-seat="${s.seatIdx ?? (i + 1)}" style="--sx:${x}%;--sy:${y}%;">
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
