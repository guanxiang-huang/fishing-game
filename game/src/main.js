// Copperfin Reach — game logic and input.
// One day on the reach: dawn to night in three minutes. Aim the cast
// at cruising shadows, read the nibble, strike on the dive, then
// fight the tension bar — hold to reel, ease off through a surge.
// Every catch is weighed, valued and written into the ledger; coins
// buy tackle that makes the next cast kinder. Weather turns twice a
// day and each species keeps its own hours, so the journal fills
// only if you fish the whole day.

import { PHASES, WEATHERS, SPECIES, SHELF, HERON_LINES } from './data.js';
import { draw, W, H, SURFACE } from './render.js';
import { ensureAudio, setMuted, setAmbience, sfx, muted } from './audio.js';

const DAY_SECONDS = 180;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
let rngState = (parseInt(params.get('seed') || '7', 10) >>> 0) || 7;
function rand() {
  rngState = (rngState * 1664525 + 1013904223) >>> 0;
  return rngState / 4294967296;
}
const randRange = (a, b) => a + rand() * (b - a);
const pick = (arr) => arr[Math.floor(rand() * arr.length) % arr.length];

const g = {
  t: 0,
  mode: 'title', // title | aim | cast | wait | bite | fight | caught | dayend
  overlay: null, // null | ledger | shop
  paused: false,
  dayT: 0,
  phaseIdx: 0,
  phaseT: 0,
  weather: 'clear',
  weatherLabel: 'Clear',
  weatherTimer: 40,
  aimX: 760,
  power: 0,
  charging: false,
  castAnim: null,
  bobber: null,
  lure: { x: 760, y: SURFACE + 40 },
  waitTimer: 0,
  nibbleAt: 0,
  biteWindow: 0,
  hooked: null,
  reeling: false,
  shadows: [],
  ripples: [],
  particles: [],
  catches: [],
  journal: {}, // species id -> {count, bestKg}
  journalCount: 0,
  coins: 40,
  shelf: { rod: 0, line: 0, bait: 0, lantern: 0 },
  escaped: 0,
  snapped: 0,
  caughtCard: null,
  prompt: '',
  toast: '',
  toastT: 0,
  heronLine: HERON_LINES[0],
  heronTimer: 9,
  muted: false,
  keys: {},
  mouse: { x: W / 2, y: H / 2, down: false },
  birdTimer: 6,
};

function announce(text) { if (statusEl) statusEl.textContent = text; }
function toast(text) { g.toast = text; g.toastT = 2.6; announce(text); }

// ---------- day, phases, weather ----------

function phaseAt(dayT) {
  const idx = Math.min(PHASES.length - 1, Math.floor(dayT * PHASES.length));
  return { idx, t: dayT * PHASES.length - idx };
}

function setWeather(id) {
  g.weather = id;
  g.weatherLabel = WEATHERS.find((w) => w.id === id).label;
  setAmbience(id, PHASES[g.phaseIdx].id);
}

// ---------- fish population ----------

function speciesWeight(sp) {
  const phase = PHASES[g.phaseIdx].id;
  let w = [100, 55, 26, 11, 4][sp.rarity];
  if (sp.hours.includes(phase)) w *= 2.6; else w *= 0.12;
  if (sp.weather === g.weather) w *= 2.2;
  else if (sp.weather !== 'any') w *= 0.55;
  w *= 1 + g.shelf.bait * 0.22 * sp.rarity; // honeyed bait tempts the rare
  if (phase === 'night' && sp.zone === 0) w *= 1 + g.shelf.lantern * 0.8;
  return w;
}

function rollSpecies(zone) {
  const pool = SPECIES.filter((sp) => zone === null || Math.abs(sp.zone - zone) <= 1);
  let total = 0;
  const weights = pool.map((sp) => {
    let w = speciesWeight(sp);
    if (zone !== null && sp.zone !== zone) w *= 0.3;
    total += w;
    return w;
  });
  let roll = rand() * total;
  for (let i = 0; i < pool.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return pool[i];
  }
  return pool[0];
}

function spawnShadow() {
  const sp = rollSpecies(null);
  const dir = rand() < 0.5 ? 1 : -1;
  const zoneY = [SURFACE + 34, SURFACE + 86, SURFACE + 138][sp.zone];
  return {
    species: sp,
    x: randRange(430, 1210),
    y: zoneY + randRange(-13, 13),
    dir,
    speed: randRange(14, 34) * (1 + sp.rarity * 0.12),
    size: Math.min(66, 30 + sp.kg[1] * 3 + randRange(0, 10)),
    seed: rand() * 20,
    interested: false,
    riseTimer: randRange(4, 14),
  };
}

function keepShadows(dt) {
  while (g.shadows.length < 9) g.shadows.push(spawnShadow());
  for (const f of g.shadows) {
    f.riseTimer -= dt;
    if (f.riseTimer <= 0) {
      f.riseTimer = randRange(5, 16);
      if (f.species.zone === 0) addRipple(f.x);
    }
    if (f.interested && g.bobber) {
      // Circle the lure, nosing closer.
      const dx = g.lure.x - f.x, dy = g.lure.y - f.y;
      const dist = Math.hypot(dx, dy) || 1;
      const want = 44 + Math.sin(g.t * 1.6 + f.seed) * 16;
      const step = (dist > want ? 46 : -20) * dt;
      f.x += (dx / dist) * step;
      f.y += (dy / dist) * step * 0.7;
      f.dir = dx >= 0 ? 1 : -1;
    } else {
      f.x += f.dir * f.speed * dt;
      f.y += Math.sin(g.t * 0.8 + f.seed) * 4 * dt;
      if (f.x < 400) f.dir = 1;
      if (f.x > 1230) f.dir = -1;
    }
    f.y = Math.max(SURFACE + 16, Math.min(H - 34, f.y));
  }
}

// ---------- effects ----------

function addRipple(x) {
  g.ripples.push({ x, age: 0, life: 1.6 });
  if (g.ripples.length > 26) g.ripples.shift();
}

function splash(x, y, n, color = 'rgba(235,248,252,0.95)', spread = 90) {
  for (let i = 0; i < n; i++) {
    g.particles.push({
      x, y,
      vx: randRange(-spread, spread),
      vy: randRange(-190, -40),
      r: randRange(1.4, 3.6),
      age: 0, life: randRange(0.4, 0.85),
      color,
    });
  }
}

function stepEffects(dt) {
  for (const r of g.ripples) r.age += dt;
  g.ripples = g.ripples.filter((r) => r.age < r.life);
  for (const p of g.particles) {
    p.age += dt;
    p.vy += 520 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  g.particles = g.particles.filter((p) => p.age < p.life);
  if (g.toastT > 0) g.toastT -= dt;
}

// ---------- the fishing loop ----------

function startDay() {
  g.dayT = 0;
  g.phaseIdx = 0;
  g.phaseT = 0;
  g.catches = [];
  g.journal = {};
  g.journalCount = 0;
  g.coins = 40;
  g.shelf = { rod: 0, line: 0, bait: 0, lantern: 0 };
  g.escaped = 0;
  g.snapped = 0;
  g.hooked = null;
  g.bobber = null;
  g.overlay = null;
  g.paused = false;
  setWeather(pick(['clear', 'breeze', 'mist']));
  g.weatherTimer = randRange(34, 52);
  g.shadows = [];
  for (let i = 0; i < 9; i++) g.shadows.push(spawnShadow());
  g.mode = 'aim';
  toast('Dawn on Copperfin Reach — first cast!');
}

function beginCharge() {
  if (g.mode !== 'aim' || g.overlay) return;
  g.charging = true;
  g.power = 0;
}

function releaseCast() {
  if (!g.charging) return;
  g.charging = false;
  const reach = 0.45 + g.power * 0.75 + g.shelf.rod * 0.05;
  const targetX = Math.max(440, Math.min(1210, 400 + (g.aimX - 400) * reach + randRange(-14, 14)));
  const depth = [46, 96, 142][g.power < 0.42 ? 0 : g.power < 0.78 ? 1 : 2];
  g.castAnim = {
    x: 400, y: 190, t: 0, dur: 0.62,
    fromX: 400, fromY: 190, toX: targetX, lureDepth: depth,
    power: g.power,
  };
  g.mode = 'cast';
  sfx.cast();
  g.power = 0;
}

function landCast() {
  const c = g.castAnim;
  g.bobber = { x: c.toX };
  g.lure = { x: c.toX, y: SURFACE + c.lureDepth };
  g.castAnim = null;
  g.mode = 'wait';
  const zone = c.lureDepth < 70 ? 0 : c.lureDepth < 120 ? 1 : 2;
  g.lureZone = zone;
  // Bite timing: bait and a well-placed cast (near shadows) hurry it.
  const near = g.shadows.filter((f) => Math.abs(f.x - c.toX) < 150).length;
  const base = randRange(2.6, 6.4) - g.shelf.bait * 0.55 - near * 0.5;
  g.waitTimer = Math.max(1.1, base);
  g.nibbleAt = g.waitTimer * randRange(0.35, 0.6);
  // Two shadows come to investigate.
  const sorted = [...g.shadows].sort((a, b) => Math.abs(a.x - c.toX) - Math.abs(b.x - c.toX));
  sorted.slice(0, 2).forEach((f) => { f.interested = true; });
  splash(c.toX, SURFACE + 2, 14);
  addRipple(c.toX);
  sfx.plop();
  announce('Cast landed. Waiting for a bite.');
}

function startBite() {
  g.mode = 'bite';
  g.biteWindow = 0.85 + g.shelf.bait * 0.08;
  splash(g.bobber.x, SURFACE + 2, 20);
  addRipple(g.bobber.x);
  sfx.bite();
  announce('A bite! Strike now!');
}

function strike() {
  if (g.mode === 'bite') {
    const sp = rollSpecies(g.lureZone);
    const kg = sp.kg[0] + Math.pow(rand(), 1.6) * (sp.kg[1] - sp.kg[0]);
    const startDist = Math.max(9, (g.bobber.x - 360) / 26);
    g.hooked = {
      species: sp,
      kg,
      x: g.bobber.x,
      y: g.lure.y,
      dir: -1,
      size: 52 + kg * 7.5,
      dist: startDist,
      startDist,
      tension: 0.32,
      dangerAt: 0.82 + g.shelf.line * 0.045,
      surge: 0,
      surgeTimer: randRange(1.6, 3.2),
      stamina: 1,
      leapTimer: randRange(1.2, 2.6),
    };
    g.mode = 'fight';
    sfx.hook();
    splash(g.bobber.x, SURFACE + 2, 26);
    toast(`Hooked — ${sp.name}!`);
  } else if (g.mode === 'wait') {
    // Struck at a nibble: scare the fish off.
    toast('Too soon — you struck at a nibble.');
    sfx.escaped();
    endCast();
  }
}

function endCast() {
  g.bobber = null;
  g.hooked = null;
  for (const f of g.shadows) f.interested = false;
  g.mode = g.dayT >= 1 ? 'dayend' : 'aim';
}

function landFish() {
  const f = g.hooked;
  const value = Math.max(2, Math.round(f.kg * f.species.coins));
  const cm = Math.round(14 + Math.pow(f.kg, 0.42) * 26);
  const isNew = !g.journal[f.species.id];
  if (isNew) {
    g.journal[f.species.id] = { count: 0, bestKg: 0 };
    g.journalCount += 1;
  }
  const rec = g.journal[f.species.id];
  rec.count += 1;
  rec.bestKg = Math.max(rec.bestKg, f.kg);
  const caught = { species: f.species, kg: f.kg, cm, value, isNew };
  g.catches.push(caught);
  g.coins += value;
  g.caughtCard = caught;
  g.mode = 'caught';
  g.hooked = null;
  g.bobber = null;
  for (const s of g.shadows) s.interested = false;
  splash(372, SURFACE - 6, 34);
  addRipple(372);
  sfx.splash(true);
  sfx.caught(f.species.rarity);
  setTimeout(() => sfx.coin(), 260);
  announce(`Caught ${f.species.name}, ${f.kg.toFixed(2)} kilograms, worth ${value} coins.`);
}

function loseFish(reason) {
  if (reason === 'snap') {
    g.snapped += 1;
    sfx.snap();
    toast('The line snapped! Ease off in the red.');
  } else {
    g.escaped += 1;
    sfx.escaped();
    toast('It shook the hook and slipped away.');
  }
  if (g.hooked) splash(g.hooked.x, SURFACE + 2, 22);
  endCast();
}

function stepFight(dt) {
  const f = g.hooked;
  if (!f) return;
  f.surgeTimer -= dt;
  if (f.surgeTimer <= 0 && f.surge <= 0) {
    f.surge = randRange(0.7, 1.25);
    f.surgeTimer = randRange(2.2, 4.2) / (0.7 + f.species.fight * 0.4);
    sfx.surge();
    splash(f.x, SURFACE + 2, 16);
  }
  if (f.surge > 0) f.surge -= dt;

  const reelPower = 3.1 + g.shelf.rod * 0.55;
  if (g.reeling) {
    f.dist -= reelPower * dt * (f.surge > 0 ? 0.25 : 1);
    f.tension += dt * (0.34 + f.species.fight * 0.3 + (f.surge > 0 ? 0.85 : 0));
    if (Math.random() < dt * 9) sfx.reelClick();
  } else {
    f.tension -= dt * 0.55;
    f.dist += dt * (f.surge > 0 ? 2.6 * f.species.fight : 0.55);
  }
  f.tension = Math.max(0.04, f.tension);
  f.stamina -= dt * 0.045 * (g.reeling ? 1.5 : 0.6);
  if (f.stamina <= 0) { f.tension = Math.min(f.tension, 0.5); }

  // The fish runs side to side and sometimes leaps.
  f.leapTimer -= dt;
  const targetX = 372 + f.dist * 26;
  f.x += (targetX - f.x) * Math.min(1, dt * 2.4) + Math.sin(g.t * 2.2) * 26 * dt;
  f.dir = f.surge > 0 ? 1 : -1;
  const baseY = SURFACE + 44 + f.species.zone * 36;
  if (f.leapTimer <= 0) {
    f.leapTimer = randRange(1.6, 3.4);
    f.leapT = 0.62;
    sfx.splash(false);
    splash(f.x, SURFACE + 2, 18);
  }
  if (f.leapT > 0) {
    f.leapT -= dt;
    const k = 1 - Math.max(0, f.leapT) / 0.62;
    f.y = SURFACE + 8 - Math.sin(k * Math.PI) * 74;
  } else {
    f.y += (baseY + Math.sin(g.t * 3.1) * 9 - f.y) * Math.min(1, dt * 3);
  }

  if (f.tension >= 1) { loseFish('snap'); return; }
  if (f.dist <= 0.4) { landFish(); return; }
  if (f.dist > f.startDist + 16) { loseFish('escape'); }
}

// ---------- shop ----------

function buy(index) {
  const item = SHELF[index];
  if (!item) return;
  const level = g.shelf[item.id];
  if (level >= 3) { toast(`${item.name} is already the best on the dock.`); sfx.denied(); return; }
  const price = item.prices[level];
  if (g.coins < price) { toast(`Not enough coins for ${item.name} (${price}).`); sfx.denied(); return; }
  g.coins -= price;
  g.shelf[item.id] += 1;
  sfx.buy();
  toast(`${item.name} upgraded to level ${level + 1}.`);
}

// ---------- update ----------

function promptFor() {
  if (g.overlay === 'ledger') return 'The ledger — L or Esc to close';
  if (g.overlay === 'shop') return 'Tackle shop — 1–4 to buy, B or Esc to close';
  switch (g.mode) {
    case 'aim': return g.charging ? 'Release to cast — green is the sweet spot' : 'Aim with mouse / A,D — hold SPACE or mouse to charge';
    case 'cast': return '…';
    case 'wait': return 'Watch the bobber… strike only when it dives';
    case 'bite': return 'STRIKE! SPACE or click!';
    case 'fight': return g.hooked && g.hooked.surge > 0 ? 'Surge! Let go of the reel!' : 'Hold SPACE / mouse to reel — mind the red zone';
    case 'caught': return 'SPACE or click to cast again · L ledger · B shop';
    default: return '';
  }
}

function update(dt) {
  g.t += dt;
  stepEffects(dt);
  keepShadows(dt);
  g.heronTimer -= dt;
  if (g.heronTimer <= 0) {
    g.heronTimer = randRange(8, 15);
    g.heronLine = pick(HERON_LINES);
  }
  if (g.mode === 'title' || g.mode === 'dayend' || g.paused) { g.prompt = promptFor(); return; }

  // The day runs dawn to night; overlays pause the clock, not the river.
  if (!g.overlay) {
    g.dayT += dt / DAY_SECONDS;
    const { idx, t } = phaseAt(Math.min(1, g.dayT));
    if (idx !== g.phaseIdx) {
      g.phaseIdx = idx;
      toast(`${PHASES[idx].label} settles over the reach.`);
      setAmbience(g.weather, PHASES[idx].id);
      // Fresh fish for the new hour.
      g.shadows = g.shadows.map(() => spawnShadow());
    }
    g.phaseT = t;
    g.weatherTimer -= dt;
    if (g.weatherTimer <= 0) {
      g.weatherTimer = randRange(36, 58);
      const next = pick(WEATHERS.map((w) => w.id).filter((id) => id !== g.weather));
      setWeather(next);
      toast(`Weather turns: ${g.weatherLabel.toLowerCase()}.`);
    }
    g.birdTimer -= dt;
    if (g.birdTimer <= 0) {
      g.birdTimer = randRange(5, 13);
      if (g.phaseIdx <= 1) sfx.bird();
    }
    if (g.dayT >= 1 && g.mode !== 'fight') {
      g.mode = 'dayend';
      sfx.dayEnd();
      announce('The day is over. Press R for a new day.');
    }
  }

  if (g.mode === 'aim') {
    if (g.keys.ArrowLeft || g.keys.KeyA) g.aimX -= 430 * dt;
    if (g.keys.ArrowRight || g.keys.KeyD) g.aimX += 430 * dt;
    g.aimX = Math.max(450, Math.min(1200, g.aimX));
    if (g.charging) {
      g.power += dt * 0.85;
      if (g.power >= 1) { g.power = 1; releaseCast(); }
    }
  } else if (g.mode === 'cast' && g.castAnim) {
    const c = g.castAnim;
    c.t += dt / c.dur;
    const k = Math.min(1, c.t);
    c.x = c.fromX + (c.toX - c.fromX) * k;
    c.y = c.fromY + (SURFACE - c.fromY) * k - Math.sin(k * Math.PI) * (90 + c.power * 70);
    if (k >= 1) landCast();
  } else if (g.mode === 'wait') {
    g.waitTimer -= dt;
    if (g.nibbleAt > 0 && g.waitTimer <= g.nibbleAt) {
      g.nibbleAt = -1;
      addRipple(g.bobber.x);
      sfx.nibble();
    }
    // The lure drifts a little with the current.
    g.lure.x += Math.sin(g.t * 0.7) * 5 * dt + (g.weather === 'breeze' ? 7 * dt : 0);
    if (g.waitTimer <= 0) startBite();
  } else if (g.mode === 'bite') {
    g.biteWindow -= dt;
    if (g.biteWindow <= 0) {
      toast('It spat the lure out. A breath too slow.');
      g.escaped += 1;
      sfx.escaped();
      endCast();
    }
  } else if (g.mode === 'fight') {
    stepFight(dt);
  }
  g.prompt = promptFor();
}

// ---------- input ----------

function pressAction() {
  ensureAudio();
  if (g.mode === 'title') { startDay(); return; }
  if (g.mode === 'dayend') { startDay(); return; }
  if (g.overlay) return;
  if (g.mode === 'aim') beginCharge();
  else if (g.mode === 'wait' || g.mode === 'bite') strike();
  else if (g.mode === 'fight') g.reeling = true;
  else if (g.mode === 'caught') { g.caughtCard = null; g.mode = g.dayT >= 1 ? 'dayend' : 'aim'; }
}

function releaseAction() {
  if (g.mode === 'aim' && g.charging) releaseCast();
  g.reeling = false;
}

window.addEventListener('keydown', (e) => {
  if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  g.keys[e.code] = true;
  ensureAudio();
  if (e.code === 'Space') pressAction();
  else if (e.code === 'KeyM') { g.muted = setMuted(!muted); toast(g.muted ? 'Sound off.' : 'Sound on.'); }
  else if (e.code === 'KeyP' && g.mode !== 'title') g.paused = !g.paused;
  else if (e.code === 'KeyR' && (g.mode === 'dayend' || g.mode === 'aim')) startDay();
  else if (e.code === 'KeyL' && g.mode !== 'title') g.overlay = g.overlay === 'ledger' ? null : 'ledger';
  else if (e.code === 'KeyB' && g.mode !== 'title') g.overlay = g.overlay === 'shop' ? null : 'shop';
  else if (e.code === 'Escape') g.overlay = null;
  else if (g.overlay === 'shop' && ['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(e.code)) {
    buy(Number(e.code.slice(-1)) - 1);
  }
});
window.addEventListener('keyup', (e) => {
  g.keys[e.code] = false;
  if (e.code === 'Space') releaseAction();
});

function canvasPos(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) * (W / rect.width),
    y: (e.clientY - rect.top) * (H / rect.height),
  };
}
canvas.addEventListener('pointermove', (e) => {
  const p = canvasPos(e);
  g.mouse.x = p.x; g.mouse.y = p.y;
  if (g.mode === 'aim' && !g.charging) g.aimX = Math.max(450, Math.min(1200, p.x));
});
canvas.addEventListener('pointerdown', (e) => {
  const p = canvasPos(e);
  g.mouse.down = true;
  if (g.overlay === 'shop') {
    // Shop rows: click to buy (geometry mirrors render.js).
    const x = 290, y = 74, w = 700;
    SHELF.forEach((item, i) => {
      const cy = y + 86 + i * 62;
      if (p.x > x + 24 && p.x < x + w - 24 && p.y > cy && p.y < cy + 54) buy(i);
    });
    return;
  }
  if (g.overlay) { g.overlay = null; return; }
  pressAction();
});
window.addEventListener('pointerup', () => {
  g.mouse.down = false;
  releaseAction();
});

// ---------- canvas sizing ----------

function fitCanvas() {
  const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
  canvas.width = W;
  canvas.height = H;
  canvas.style.width = `${Math.floor(W * scale)}px`;
  canvas.style.height = `${Math.floor(H * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

// ---------- screenshot scenes (?shot=…) ----------
// Frozen, seeded states so screenshots are real renders of this code
// and byte-stable between runs.

function stageShot(name) {
  g.t = 12.4;
  g.shadows = [];
  for (let i = 0; i < 9; i++) g.shadows.push(spawnShadow());
  const seedCatches = [
    ['perch', 0.9], ['dace', 0.6], ['trout', 1.7], ['koi', 2.3], ['pike', 2.9], ['bream', 1.4],
  ];
  const fillLedger = () => {
    g.catches = seedCatches.map(([id, kg]) => {
      const sp = SPECIES.find((s) => s.id === id);
      return { species: sp, kg, cm: Math.round(14 + Math.pow(kg, 0.42) * 26), value: Math.round(kg * sp.coins), isNew: false };
    });
    g.journal = {};
    for (const c of g.catches) g.journal[c.species.id] = { count: 1, bestKg: c.kg };
    g.journalCount = g.catches.length;
    g.coins = 186;
    g.shelf = { rod: 1, line: 1, bait: 1, lantern: 0 };
  };
  if (name === 'title') {
    g.mode = 'title';
    g.dayT = 0.06; g.phaseIdx = 0; g.phaseT = 0.3;
    setWeather('clear');
    g.aimX = 820;
  } else if (name === 'cast') {
    fillLedger();
    g.mode = 'wait';
    g.dayT = 0.16; g.phaseIdx = 0; g.phaseT = 0.8;
    setWeather('breeze');
    g.bobber = { x: 846 };
    g.lure = { x: 846, y: SURFACE + 92 };
    g.lureZone = 1;
    g.shadows[0].interested = true;
    g.shadows[0].x = 782; g.shadows[0].y = SURFACE + 88;
    g.shadows[1].interested = true;
    g.shadows[1].x = 916; g.shadows[1].y = SURFACE + 104;
    addRipple(846); addRipple(612); addRipple(1044);
    g.ripples.forEach((r, i) => { r.age = 0.3 + i * 0.35; });
    g.heronLine = 'A ripple. The heron approves.';
  } else if (name === 'fight') {
    fillLedger();
    g.mode = 'fight';
    g.dayT = 0.66; g.phaseIdx = 3; g.phaseT = 0.3;
    setWeather('clear');
    const sp = SPECIES.find((s) => s.id === 'goldfin');
    g.hooked = {
      species: sp, kg: 2.8, x: 806, y: SURFACE - 52, dir: 1,
      size: 52 + 2.8 * 7.5, dist: 16.7, startDist: 26,
      tension: 0.68, dangerAt: 0.865, surge: 0.8, surgeTimer: 3,
      stamina: 0.7, leapTimer: 2, leapT: 0.3,
    };
    g.reeling = false;
    splash(806, SURFACE + 2, 22);
    g.particles.forEach((p) => { p.age = 0.18; p.y -= 14; });
    addRipple(806);
    g.heronLine = 'The heron has seen bigger. Probably.';
  } else if (name === 'ledger') {
    fillLedger();
    g.mode = 'aim';
    g.dayT = 0.84; g.phaseIdx = 4; g.phaseT = 0.2;
    setWeather('mist');
    g.shelf.lantern = 2;
    g.overlay = 'ledger';
    g.aimX = 880;
  }
  g.prompt = promptFor();
}

// ---------- main loop ----------

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot) update(dt);
  draw(ctx, g);
  requestAnimationFrame(frame);
}

if (shot) stageShot(shot);
else {
  for (let i = 0; i < 9; i++) g.shadows.push(spawnShadow());
  g.prompt = promptFor();
}
requestAnimationFrame(frame);

// Small read-only handle for the headless test driver.
window.__copperfin = {
  snapshot: () => ({
    mode: g.mode,
    overlay: g.overlay,
    dayT: g.dayT,
    phase: PHASES[g.phaseIdx].id,
    weather: g.weather,
    coins: g.coins,
    catches: g.catches.length,
    journalCount: g.journalCount,
    charging: g.charging,
    power: g.power,
    aimX: g.aimX,
    hooked: g.hooked ? g.hooked.species.id : null,
    tension: g.hooked ? g.hooked.tension : null,
    dist: g.hooked ? g.hooked.dist : null,
    shadows: g.shadows.length,
    escaped: g.escaped,
    snapped: g.snapped,
    shelf: { ...g.shelf },
  }),
  // Test-only shortcuts so the driver need not wait out a whole day.
  _test: {
    forceBite: () => { if (g.mode === 'wait') startBite(); },
    setDayT: (v) => { g.dayT = v; const p = phaseAt(Math.min(1, v)); g.phaseIdx = p.idx; g.phaseT = p.t; },
    grantCoins: (n) => { g.coins += n; },
  },
};
