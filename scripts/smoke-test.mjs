// Zero-dependency headless smoke test for all 60 Grand Card Parlor games + UI features
// Run: node scripts/smoke-test.mjs

class MockEl {
  constructor(id = '') {
    this.id = id; this.innerHTML = ''; this.textContent = ''; this.value = '';
    this.dataset = {}; this.style = { setProperty() {} }; this.offsetWidth = 100;
    this._listeners = {};
    this.classList = {
      _s: new Set(),
      add(...xs) { xs.forEach(x => this._s.add(x)); },
      remove(...xs) { xs.forEach(x => this._s.delete(x)); },
      toggle(x, f) { if (f === undefined) { this._s.has(x) ? this._s.delete(x) : this._s.add(x); } else { f ? this._s.add(x) : this._s.delete(x); } },
      contains(x) { return this._s.has(x); }
    };
  }
  addEventListener(ev, fn) { (this._listeners[ev] ||= []).push(fn); }
  dispatch(ev, eObj = {}) { (this._listeners[ev] || []).forEach(fn => fn(eObj)); }
  focus() {}
  querySelector() { return null; }
  querySelectorAll() { return []; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
  animate() { return { finished: Promise.resolve(), cancel() {} }; }
  remove() {}
  appendChild() {}
  closest() { return null; }
}

globalThis.Element = MockEl;
const els = {};
const getEl = id => (els[id] ||= new MockEl(id));
globalThis.document = {
  getElementById: getEl,
  querySelector: () => new MockEl(),
  querySelectorAll: () => [],
  createElement: () => new MockEl(),
  body: new MockEl('body'),
  activeElement: null
};
const store = {};
globalThis.localStorage = {
  getItem: k => store[k] ?? null,
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: k => { delete store[k]; }
};
const winListeners = {};
globalThis.window = {
  matchMedia: () => ({ matches: false }),
  AudioContext: null, webkitAudioContext: null,
  innerWidth: 1280, innerHeight: 800,
  addEventListener(ev, fn) { (winListeners[ev] ||= []).push(fn); },
  removeEventListener() {}
};
globalThis.requestAnimationFrame = fn => fn();
globalThis.performance = { now: () => Date.now() };

let nextTid = 1;
const timers = new Map();
globalThis.setTimeout = (fn) => { const id = nextTid++; timers.set(id, fn); return id; };
globalThis.clearTimeout = (id) => { timers.delete(id); };
globalThis.setInterval = () => 999999;
globalThis.clearInterval = () => {};

function flushTimers(limit = 30) {
  let n = 0;
  while (timers.size && n < limit) {
    const [id, fn] = timers.entries().next().value;
    timers.delete(id);
    fn();
    n++;
  }
}

const app = await import('../js/app.js');
const { GAME_MANIFEST, loadGameModule, switchGame } = app;

if (GAME_MANIFEST.length !== 60) {
  throw new Error(`Expected 60 games in GAME_MANIFEST, found ${GAME_MANIFEST.length}`);
}

const tabCount = (getEl('game-tabs').innerHTML.match(/data-tab="/g) || []).length;
if (tabCount !== 60) throw new Error(`Expected 60 rendered game tabs, got ${tabCount}`);
console.log(`✅ Lazy-loaded app.js initialized: ${tabCount} game tabs rendered`);

// Verify Quick Search
getEl('game-search').dispatch('input', { target: { value: 'wizard' } });
const filtered = (getEl('game-tabs').innerHTML.match(/data-tab="/g) || []).length;
if (filtered !== 1) throw new Error(`Search 'wizard' expected 1 tab, got ${filtered}`);
getEl('game-search').dispatch('input', { target: { value: '' } });

// Verify Command Palette (Ctrl+K)
(winListeners.keydown || []).forEach(fn => fn({ ctrlKey: true, key: 'k', preventDefault() {} }));
if (!getEl('palette-list').innerHTML.includes('data-palette-id=')) {
  throw new Error('Command palette did not populate game list on Ctrl+K');
}
(winListeners.keydown || []).forEach(fn => fn({ key: 'Escape', preventDefault() {} }));

// Verify Difficulty selector persistence
getEl('bot-difficulty').dispatch('change', { target: { value: 'club' } });
if (store.gcp_diff !== 'club') throw new Error('Bot difficulty did not persist to localStorage');
getEl('bot-difficulty').dispatch('change', { target: { value: 'max' } });

// Verify Favorites persistence
getEl('game-tabs').dispatch('click', {
  stopPropagation() {},
  target: { closest: sel => sel === '[data-fav]' ? { dataset: { fav: 'tichu' } } : null }
});
if (!store.gcp_favs || !store.gcp_favs.includes('tichu')) throw new Error('Favorites did not persist');
console.log('✅ Quick Search, Ctrl+K Palette, Difficulty Tiers & Pin Favorites verified');

// Verify switchGame lazy-loads cleanly
await switchGame('tichu');
if (getEl('active-game-title').textContent.indexOf('Tichu') === -1) {
  throw new Error('switchGame("tichu") did not update active game title');
}

// Stress test ALL 60 games!
let passed = 0;
for (const entry of GAME_MANIFEST) {
  timers.clear();
  const mod = await loadGameModule(entry.id);
  if (!mod || !mod.meta || !mod.engine) throw new Error(`Invalid module export for ${entry.id}`);
  if (mod.meta.id !== entry.id) throw new Error(`Manifest id mismatch: ${entry.id} vs ${mod.meta.id}`);

  for (let step = 0; step < 25; step++) {
    mod.engine.botPlayTurn();
    flushTimers(20);
    const html = mod.engine.render();
    mod.engine.updateBrain();
    const hint = mod.engine.getHint();
    const bm = getEl('brain-metrics').innerHTML;
    for (const [label, str] of [['render', html], ['brain', bm], ['hint', hint?.html || '']]) {
      if (typeof str !== 'string') throw new Error(`${entry.id} ${label} returned non-string`);
      if (str.includes('undefined') || str.includes('NaN')) {
        throw new Error(`${entry.id} step ${step} ${label} contained undefined/NaN: ${str.slice(0, 180)}`);
      }
    }
  }
  passed++;
}

console.log(`✅ All ${passed}/60 games passed 25-cycle headless bot stress test (0 errors, 0 undefined, 0 NaN)!`);
