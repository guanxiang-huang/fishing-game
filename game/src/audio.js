// Copperfin Reach — every sound is synthesised with WebAudio.
// No audio files, no network. The context is created lazily on the
// first user gesture so browsers never block it, and everything
// routes through one master gain the mute key can silence.

let ctx = null;
let master = null;
let ambient = null;
export let muted = false;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.55;
  master.connect(ctx.destination);
  startAmbience();
  return ctx;
}

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.55;
  return muted;
}

// A looping bed of filtered noise: river wash, with a slow swell.
function startAmbience() {
  const len = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = last * 0.96 + white * 0.04; // brown-ish
    data[i] = last * 3.2;
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 480;
  const gain = ctx.createGain();
  gain.gain.value = 0.16;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.09;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 0.05;
  lfo.connect(lfoGain).connect(gain.gain);
  src.connect(filter).connect(gain).connect(master);
  src.start();
  lfo.start();
  ambient = { filter, gain };
}

// Rain brightens the wash; night quietens it.
export function setAmbience(weather, phase) {
  if (!ambient) return;
  const t = ctx.currentTime;
  ambient.filter.frequency.linearRampToValueAtTime(weather === 'rain' ? 1400 : 480, t + 1.2);
  ambient.gain.gain.linearRampToValueAtTime(phase === 'night' ? 0.1 : 0.16, t + 1.2);
}

function tone(freq, dur, { type = 'sine', gain = 0.2, slideTo = null, delay = 0 } = {}) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseBurst(dur, { freq = 900, gain = 0.18, q = 0.8, delay = 0, slideTo = null } = {}) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(freq, t0);
  if (slideTo) filter.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  filter.Q.value = q;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(filter).connect(g).connect(master);
  src.start(t0);
}

export const sfx = {
  cast() { noiseBurst(0.32, { freq: 500, slideTo: 1800, gain: 0.14, q: 1.6 }); },
  plop() { tone(320, 0.16, { slideTo: 90, gain: 0.22 }); noiseBurst(0.12, { freq: 700, gain: 0.1 }); },
  nibble() { tone(880, 0.07, { type: 'triangle', gain: 0.08 }); },
  bite() { tone(1175, 0.14, { type: 'triangle', gain: 0.22 }); tone(1568, 0.2, { type: 'triangle', gain: 0.18, delay: 0.09 }); noiseBurst(0.2, { freq: 1100, gain: 0.12 }); },
  hook() { tone(520, 0.12, { type: 'square', gain: 0.06, slideTo: 780 }); },
  reelClick() { noiseBurst(0.03, { freq: 2400, gain: 0.05, q: 4 }); },
  surge() { tone(196, 0.3, { type: 'sawtooth', gain: 0.05, slideTo: 147 }); },
  snap() { noiseBurst(0.08, { freq: 3200, gain: 0.25, q: 2 }); tone(1400, 0.25, { slideTo: 300, gain: 0.1 }); },
  splash(big = false) { noiseBurst(big ? 0.55 : 0.3, { freq: 800, slideTo: 300, gain: big ? 0.3 : 0.16, q: 0.6 }); },
  coin() { tone(1568, 0.09, { type: 'square', gain: 0.05 }); tone(2093, 0.16, { type: 'square', gain: 0.05, delay: 0.07 }); },
  caught(rarity = 0) {
    const base = [523, 587, 659, 784, 880][Math.min(4, rarity)];
    [0, 4, 7, 12].forEach((semi, i) =>
      tone(base * Math.pow(2, semi / 12), 0.34, { type: 'triangle', gain: 0.16, delay: i * 0.1 }));
    if (rarity >= 3) tone(base * 2, 0.6, { type: 'triangle', gain: 0.12, delay: 0.42 });
  },
  escaped() { tone(392, 0.35, { type: 'triangle', gain: 0.12, slideTo: 262 }); },
  buy() { sfx.coin(); tone(1047, 0.2, { type: 'triangle', gain: 0.12, delay: 0.05 }); },
  denied() { tone(220, 0.18, { type: 'square', gain: 0.06 }); },
  dayEnd() { [392, 330, 262, 392].forEach((f, i) => tone(f, 0.5, { type: 'triangle', gain: 0.13, delay: i * 0.22 })); },
  bird() { const f = 2200 + Math.random() * 900; tone(f, 0.12, { gain: 0.035, slideTo: f * 1.3 }); tone(f * 1.1, 0.1, { gain: 0.03, delay: 0.16, slideTo: f * 0.9 }); },
};
