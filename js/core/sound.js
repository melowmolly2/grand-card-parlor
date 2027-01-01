// Web Audio API synthesized sound effects (zero external assets)
let ctx = null;
let muted = false;

function ensure() {
  if (muted) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function tone(freq, dur, type = 'sine', gainVal = 0.08, delay = 0) {
  const c = ensure();
  if (!c) return;
  const now = c.currentTime + delay;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(gainVal, now + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(g);
  g.connect(c.destination);
  osc.start(now);
  osc.stop(now + dur + 0.02);
}

export const Sound = {
  isMuted: () => muted,
  toggle: () => { muted = !muted; return muted; },
  card: () => { tone(520, 0.055, 'triangle', 0.07); tone(260, 0.04, 'sine', 0.04, 0.02); },
  deal: () => { tone(440, 0.04, 'triangle', 0.055, 0); tone(510, 0.04, 'triangle', 0.055, 0.045); tone(580, 0.045, 'triangle', 0.06, 0.09); },
  chip: () => { tone(1280, 0.06, 'sine', 0.06); tone(1680, 0.05, 'sine', 0.04, 0.025); },
  win: () => { tone(523.25, 0.14, 'triangle', 0.09, 0); tone(659.25, 0.14, 'triangle', 0.09, 0.1); tone(783.99, 0.24, 'triangle', 0.1, 0.2); },
  lose: () => { tone(311, 0.16, 'sawtooth', 0.05, 0); tone(246, 0.22, 'sawtooth', 0.05, 0.12); },
  click: () => { tone(740, 0.035, 'sine', 0.045); }
};
