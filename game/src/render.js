// Copperfin Reach — all art is drawn with canvas paths at runtime.
// The scene is a river cross-section: sky, far shore and dock above
// the waterline; the living river below it, so the player can watch
// fish shadows circle the lure. Palette: copper, verdigris, slate.

import { PHASES, SPECIES, RARITY_NAMES, RARITY_COLORS, SHELF } from './data.js';

export const W = 1280;
export const H = 480;
export const SURFACE = 292; // waterline y
export const DOCK_Y = 324; // dock deck y
export const ANGLER_X = 292;

const SERIF = 'Georgia, "Times New Roman", serif';
const SANS = '"Segoe UI", system-ui, sans-serif';

// Deterministic scatter so a frozen screenshot never shimmers.
function scatter(seed, n) {
  const out = [];
  let s = seed >>> 0;
  for (let i = 0; i < n; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    out.push(s / 4294967296);
  }
  return out;
}
const STARS = scatter(41, 220);
const PINES = scatter(97, 90);
const WEEDS = scatter(133, 70);
const ROCKS = scatter(171, 40);
const FIREFLIES = scatter(211, 60);

function lerp(a, b, t) { return a + (b - a) * t; }
function hexRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}
function mix(c1, c2, t) {
  const a = hexRgb(c1), b = hexRgb(c2);
  return `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], t))).join(',')})`;
}

// Sky colours blend between the current phase and the next.
function skyColors(g) {
  const cur = PHASES[g.phaseIdx];
  const nxt = PHASES[Math.min(PHASES.length - 1, g.phaseIdx + 1)];
  const t = Math.max(0, (g.phaseT - 0.72) / 0.28);
  return {
    top: mix(cur.sky[0], nxt.sky[0], t),
    mid: mix(cur.sky[1], nxt.sky[1], t),
    low: mix(cur.sky[2], nxt.sky[2], t),
    sun: lerp(cur.sun, nxt.sun, t),
    night: g.phaseIdx === 4 ? 1 : g.phaseIdx === 3 ? t * 0.7 : 0,
  };
}

export function draw(ctx, g) {
  const sky = skyColors(g);
  drawSky(ctx, g, sky);
  drawFarShore(ctx, g, sky);
  drawWater(ctx, g, sky);
  drawUnderwater(ctx, g, sky);
  drawDock(ctx, g, sky);
  drawAnglerAndLine(ctx, g, sky);
  drawWeather(ctx, g, sky);
  drawHud(ctx, g);
  if (g.mode === 'title') drawTitle(ctx, g);
  if (g.mode === 'caught' && g.caughtCard) drawCaughtCard(ctx, g);
  if (g.overlay) drawOverlay(ctx, g);
  if (g.mode === 'dayend') drawDayEnd(ctx, g);
  if (g.toast && g.toastT > 0) drawToast(ctx, g);
}

function drawSky(ctx, g, sky) {
  const grad = ctx.createLinearGradient(0, 0, 0, SURFACE);
  grad.addColorStop(0, sky.top);
  grad.addColorStop(0.62, sky.mid);
  grad.addColorStop(1, sky.low);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, SURFACE + 2);

  if (sky.night > 0.05) {
    ctx.save();
    for (let i = 0; i < STARS.length; i += 2) {
      const x = STARS[i] * W, y = STARS[i + 1] * 210;
      const tw = 0.45 + 0.55 * Math.abs(Math.sin(g.t * 0.7 + i));
      ctx.globalAlpha = sky.night * tw * (1 - y / 260);
      ctx.fillStyle = '#f4f0dc';
      ctx.fillRect(x, y, 1.8, 1.8);
    }
    ctx.restore();
    // Moon with a soft halo, upper right.
    const mx = 1090, my = 74;
    const halo = ctx.createRadialGradient(mx, my, 8, mx, my, 90);
    halo.addColorStop(0, `rgba(240,238,210,${0.35 * sky.night})`);
    halo.addColorStop(1, 'rgba(240,238,210,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(mx - 95, my - 95, 190, 190);
    ctx.globalAlpha = sky.night;
    ctx.fillStyle = '#f2ecd4';
    ctx.beginPath(); ctx.arc(mx, my, 24, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = sky.top;
    ctx.beginPath(); ctx.arc(mx + 11, my - 6, 20, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Sun travelling its arc; below the horizon at night.
  if (sky.sun < 1.02) {
    const sx = lerp(180, 1120, sky.sun);
    const sy = SURFACE - 26 - Math.sin(Math.min(1, sky.sun) * Math.PI) * 185;
    const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, 150);
    glow.addColorStop(0, 'rgba(255,214,140,0.75)');
    glow.addColorStop(0.25, 'rgba(255,180,100,0.28)');
    glow.addColorStop(1, 'rgba(255,180,100,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - 155, sy - 155, 310, 310);
    ctx.fillStyle = '#ffd98c';
    ctx.beginPath(); ctx.arc(sx, sy, 21, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath(); ctx.arc(sx, sy, 15, 0, Math.PI * 2); ctx.fill();
    g._sunX = sx; // for the water glitter path
  } else g._sunX = 1090;

  // Clouds drift with the weather's wind.
  const wind = g.weather === 'breeze' ? 14 : g.weather === 'rain' ? 8 : 4;
  ctx.save();
  for (let i = 0; i < 7; i++) {
    const cx = ((i * 230 + g.t * wind * (0.6 + i * 0.09)) % (W + 320)) - 160;
    const cy = 34 + (i % 3) * 34 + Math.sin(i * 7) * 8;
    const dark = g.weather === 'rain';
    ctx.fillStyle = dark ? 'rgba(52,60,78,0.75)' : `rgba(255,250,240,${0.42 - sky.night * 0.26})`;
    cloud(ctx, cx, cy, 34 + (i % 3) * 11);
  }
  ctx.restore();

  // Birds at dawn and dusk.
  if (g.phaseIdx === 0 || g.phaseIdx === 3) {
    ctx.strokeStyle = 'rgba(30,34,52,0.8)';
    ctx.lineWidth = 1.8;
    for (let i = 0; i < 5; i++) {
      const bx = ((g.t * 22 + i * 170) % (W + 120)) - 60;
      const by = 66 + i * 17 + Math.sin(g.t * 2 + i * 2) * 5;
      const flap = Math.sin(g.t * 9 + i * 1.7) * 4;
      ctx.beginPath();
      ctx.moveTo(bx - 9, by + flap);
      ctx.quadraticCurveTo(bx - 3, by - 3, bx, by);
      ctx.quadraticCurveTo(bx + 3, by - 3, bx + 9, by + flap);
      ctx.stroke();
    }
  }
}

function cloud(ctx, x, y, r) {
  // A cluster of overlapping puffs, flat-bottomed like real cumulus.
  ctx.beginPath();
  const puffs = [[-1.05, 0.1, 0.52], [-0.55, -0.16, 0.68], [0, -0.3, 0.82], [0.58, -0.14, 0.66], [1.05, 0.12, 0.5]];
  for (const [dx, dy, rr] of puffs) {
    ctx.moveTo(x + dx * r + rr * r, y + dy * r);
    ctx.arc(x + dx * r, y + dy * r, rr * r, 0, Math.PI * 2);
  }
  ctx.fill();
}

function ridge(ctx, baseY, amp, seedOff, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, SURFACE);
  for (let x = 0; x <= W; x += 16) {
    const y = baseY
      - Math.abs(Math.sin(x * 0.004 + seedOff)) * amp
      - Math.sin(x * 0.013 + seedOff * 2.7) * amp * 0.28;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, SURFACE);
  ctx.closePath();
  ctx.fill();
}

function drawFarShore(ctx, g, sky) {
  const dusk = sky.night;
  ridge(ctx, 252, 118, 1.3, mix('#5d7d8c', '#1c2a44', dusk));
  ridge(ctx, 278, 74, 4.1, mix('#3f6355', '#14263a', dusk));
  // Pine silhouettes along the near ridge.
  ctx.fillStyle = mix('#2c4f42', '#0d1d2c', dusk);
  for (let i = 0; i < PINES.length; i += 3) {
    const x = PINES[i] * W;
    const base = 282 - Math.abs(Math.sin(x * 0.004 + 4.1)) * 46 - PINES[i + 1] * 16;
    const hgt = 22 + PINES[i + 2] * 30;
    pine(ctx, x, base, hgt);
  }
  // A far lighthouse blinking at dusk and night.
  const lx = 1188, ly = 196;
  ctx.fillStyle = mix('#e8e0cc', '#8d94a8', dusk);
  ctx.beginPath();
  ctx.moveTo(lx - 7, ly + 58); ctx.lineTo(lx - 4, ly); ctx.lineTo(lx + 4, ly); ctx.lineTo(lx + 7, ly + 58);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c65d4a';
  ctx.fillRect(lx - 5.5, ly + 16, 11, 9);
  ctx.fillRect(lx - 6.5, ly + 38, 13, 9);
  ctx.fillStyle = '#2c3444';
  ctx.fillRect(lx - 6, ly - 8, 12, 9);
  if (dusk > 0.15) {
    const blink = (Math.sin(g.t * 1.6) > 0.55) ? 1 : 0.12;
    const beam = ctx.createRadialGradient(lx, ly - 4, 2, lx, ly - 4, 120);
    beam.addColorStop(0, `rgba(255,226,150,${0.55 * blink * dusk})`);
    beam.addColorStop(1, 'rgba(255,226,150,0)');
    ctx.fillStyle = beam;
    ctx.fillRect(lx - 125, ly - 125, 250, 250);
    ctx.fillStyle = `rgba(255,238,180,${blink})`;
    ctx.beginPath(); ctx.arc(lx, ly - 4, 3.4, 0, Math.PI * 2); ctx.fill();
  }
}

function pine(ctx, x, base, hgt) {
  ctx.beginPath();
  ctx.moveTo(x, base - hgt);
  ctx.lineTo(x - hgt * 0.24, base - hgt * 0.34);
  ctx.lineTo(x - hgt * 0.1, base - hgt * 0.34);
  ctx.lineTo(x - hgt * 0.3, base);
  ctx.lineTo(x + hgt * 0.3, base);
  ctx.lineTo(x + hgt * 0.1, base - hgt * 0.34);
  ctx.lineTo(x + hgt * 0.24, base - hgt * 0.34);
  ctx.closePath();
  ctx.fill();
}

function drawWater(ctx, g, sky) {
  const grad = ctx.createLinearGradient(0, SURFACE, 0, H);
  const deep = g.phaseIdx === 4 ? '#0a2438' : '#14506b';
  grad.addColorStop(0, mix('#3d8aa8', '#1d3a5e', sky.night));
  grad.addColorStop(0.35, mix('#256d8c', '#122e4a', sky.night));
  grad.addColorStop(1, deep);
  ctx.fillStyle = grad;
  ctx.fillRect(0, SURFACE, W, H - SURFACE);

  // Sun / moon glitter path.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 46; i++) {
    const y = SURFACE + 4 + i * 4.1;
    const spread = 16 + i * 2.6;
    const x = g._sunX + Math.sin(g.t * 1.7 + i * 2.39) * spread;
    const len = 12 + ((i * 37) % 26);
    ctx.globalAlpha = Math.max(0, 0.34 - i * 0.006) * (g.weather === 'rain' ? 0.35 : 1);
    ctx.fillStyle = sky.night > 0.5 ? '#cfd8ee' : '#ffd98c';
    ctx.fillRect(x - len / 2, y, len, 2);
  }
  ctx.restore();

  // Surface wavelets.
  ctx.strokeStyle = 'rgba(235,248,250,0.5)';
  ctx.lineWidth = 1.6;
  for (let row = 0; row < 3; row++) {
    ctx.beginPath();
    for (let x = 0; x <= W; x += 14) {
      const y = SURFACE + 2 + row * 7 + Math.sin(x * 0.045 + g.t * (2.1 + row * 0.5)) * 1.7;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.globalAlpha = 0.55 - row * 0.16;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Ripples where fish rise or the lure landed.
  for (const r of g.ripples) {
    ctx.strokeStyle = `rgba(240,250,252,${Math.max(0, 0.65 * (1 - r.age / r.life))})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(r.x, SURFACE + 3, 6 + r.age * 34, 2.4 + r.age * 8, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawUnderwater(ctx, g, sky) {
  // Light shafts by day.
  if (sky.night < 0.6) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 5; i++) {
      const x = 420 + i * 190 + Math.sin(g.t * 0.24 + i) * 26;
      const grad = ctx.createLinearGradient(x, SURFACE, x + 90, H);
      grad.addColorStop(0, `rgba(190,230,240,${0.13 * (1 - sky.night)})`);
      grad.addColorStop(1, 'rgba(190,230,240,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(x, SURFACE); ctx.lineTo(x + 54, SURFACE);
      ctx.lineTo(x + 150, H); ctx.lineTo(x + 60, H);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  // River bed, rocks and weed.
  ctx.fillStyle = mix('#8a7a5c', '#2c3644', sky.night * 0.8);
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 32) {
    ctx.lineTo(x, H - 16 - Math.sin(x * 0.008 + 2) * 9 - Math.sin(x * 0.03) * 3);
  }
  ctx.lineTo(W, H);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = mix('#5d6a72', '#232e3a', sky.night * 0.8);
  for (let i = 0; i < ROCKS.length; i += 2) {
    const x = 340 + ROCKS[i] * 920;
    const y = H - 18 - ROCKS[i + 1] * 12;
    ctx.beginPath();
    ctx.ellipse(x, y, 16 + ROCKS[i + 1] * 26, 8 + ROCKS[i] * 7, 0, Math.PI, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = mix('#2e7a5e', '#173a30', sky.night * 0.7);
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (let i = 0; i < WEEDS.length; i += 2) {
    const x = 360 + WEEDS[i] * 900;
    const hgt = 34 + WEEDS[i + 1] * 58;
    const sway = Math.sin(g.t * 1.1 + i) * 7;
    ctx.beginPath();
    ctx.moveTo(x, H - 14);
    ctx.quadraticCurveTo(x + sway * 0.4, H - 14 - hgt * 0.6, x + sway, H - 14 - hgt);
    ctx.stroke();
  }
  ctx.lineCap = 'butt';

  // Cruising fish shadows — the player reads these to aim.
  for (const f of g.shadows) {
    ctx.save();
    ctx.globalAlpha = f.interested ? 0.95 : 0.5;
    drawFish(ctx, f.x, f.y, f.size, f.species, f.dir, Math.sin(g.t * 6 + f.seed) * 0.16, !f.interested);
    ctx.restore();
  }

  // Bubbles from the bed.
  ctx.strokeStyle = 'rgba(220,242,248,0.55)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 16; i++) {
    const bx = 400 + ((i * 173) % 820);
    const by = H - 24 - ((g.t * (14 + i * 2) + i * 61) % 150);
    ctx.beginPath();
    ctx.arc(bx + Math.sin(g.t * 3 + i) * 3, by, 1.6 + (i % 3), 0, Math.PI * 2);
    ctx.stroke();
  }

  // Splash particles (above and below the line).
  for (const p of g.particles) {
    ctx.fillStyle = p.color;
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// One fish, painted from its species colours. `shadow` silhouettes it.
export function drawFish(ctx, x, y, size, sp, dir, wiggle, shadow = false) {
  const body = shadow ? '#2a4a5e' : sp.body;
  const belly = shadow ? '#3a6076' : sp.belly;
  const fin = shadow ? '#1d3a4c' : sp.fin;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir, 1);
  ctx.rotate(wiggle * 0.35);
  const L = size, Hh = size * 0.42;
  // Tail, wagging.
  ctx.fillStyle = fin;
  ctx.beginPath();
  ctx.moveTo(-L * 0.42, 0);
  ctx.lineTo(-L * 0.72, -Hh * 0.72 + wiggle * L * 0.3);
  ctx.lineTo(-L * 0.62, wiggle * L * 0.18);
  ctx.lineTo(-L * 0.72, Hh * 0.72 + wiggle * L * 0.3);
  ctx.closePath(); ctx.fill();
  // Body.
  const grad = ctx.createLinearGradient(0, -Hh, 0, Hh);
  grad.addColorStop(0, body);
  grad.addColorStop(0.62, body);
  grad.addColorStop(1, belly);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(L * 0.52, 0);
  ctx.quadraticCurveTo(L * 0.28, -Hh, -L * 0.18, -Hh * 0.82);
  ctx.quadraticCurveTo(-L * 0.48, -Hh * 0.4, -L * 0.46, 0);
  ctx.quadraticCurveTo(-L * 0.48, Hh * 0.4, -L * 0.18, Hh * 0.82);
  ctx.quadraticCurveTo(L * 0.28, Hh, L * 0.52, 0);
  ctx.fill();
  // Dorsal fin.
  ctx.fillStyle = fin;
  ctx.beginPath();
  ctx.moveTo(L * 0.08, -Hh * 0.86);
  ctx.quadraticCurveTo(-L * 0.12, -Hh * 1.34, -L * 0.3, -Hh * 0.78);
  ctx.closePath(); ctx.fill();
  if (!shadow) {
    // Gill curve, pectoral fin, eye, scale glints.
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = Math.max(1.2, size * 0.03);
    ctx.beginPath();
    ctx.arc(L * 0.2, 0, Hh * 0.72, -1.1, 1.1);
    ctx.stroke();
    ctx.fillStyle = fin;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.ellipse(L * 0.05, Hh * 0.42, L * 0.14, Hh * 0.3, 0.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#14202a';
    ctx.beginPath(); ctx.arc(L * 0.36, -Hh * 0.22, Math.max(1.8, size * 0.055), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(L * 0.38, -Hh * 0.3, Math.max(0.8, size * 0.022), 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(-L * 0.05 - i * L * 0.13, -Hh * 0.1, Hh * 0.42, -0.9, 0.9);
      ctx.stroke();
    }
    if (sp.rarity >= 3) { // epic and legendary fish shimmer
      ctx.fillStyle = 'rgba(255,224,150,0.8)';
      for (let i = 0; i < 4; i++) {
        const sx = Math.sin(i * 12.9) * L * 0.3;
        const sy = Math.cos(i * 7.7) * Hh * 0.5;
        ctx.beginPath(); ctx.arc(sx, sy, 1.8, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  ctx.restore();
}

function drawDock(ctx, g, sky) {
  // Posts down into the water.
  ctx.fillStyle = mix('#5c4630', '#2a2c38', sky.night * 0.75);
  for (const px of [52, 150, 248, 332]) ctx.fillRect(px, DOCK_Y, 13, H - DOCK_Y - 8);
  // Deck planks.
  for (let x = 28; x < 372; x += 34) {
    ctx.fillStyle = mix(x % 68 === 28 ? '#8a6a48' : '#7d6040', '#34313e', sky.night * 0.72);
    ctx.fillRect(x, DOCK_Y - 9, 31, 11);
  }
  ctx.fillStyle = mix('#6b5136', '#2b2836', sky.night * 0.72);
  ctx.fillRect(24, DOCK_Y + 2, 356, 7);
  // Rope rail on the back posts.
  ctx.strokeStyle = mix('#c9b18a', '#6a6a7a', sky.night * 0.7);
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(40, DOCK_Y - 62);
  ctx.quadraticCurveTo(140, DOCK_Y - 44, 238, DOCK_Y - 62);
  ctx.stroke();
  ctx.fillStyle = mix('#5c4630', '#2a2c38', sky.night * 0.75);
  ctx.fillRect(36, DOCK_Y - 66, 8, 58);
  ctx.fillRect(234, DOCK_Y - 66, 8, 58);

  // Tackle crate, bucket of the day's catch, coiled rope.
  ctx.fillStyle = mix('#a9743f', '#4a3d33', sky.night * 0.7);
  ctx.fillRect(58, DOCK_Y - 40, 52, 32);
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.lineWidth = 2;
  ctx.strokeRect(58, DOCK_Y - 40, 52, 32);
  ctx.beginPath(); ctx.moveTo(58, DOCK_Y - 24); ctx.lineTo(110, DOCK_Y - 24); ctx.stroke();
  ctx.fillStyle = mix('#7d8a94', '#3d4552', sky.night * 0.7);
  ctx.beginPath();
  ctx.moveTo(128, DOCK_Y - 34); ctx.lineTo(166, DOCK_Y - 34);
  ctx.lineTo(161, DOCK_Y - 8); ctx.lineTo(133, DOCK_Y - 8);
  ctx.closePath(); ctx.fill();
  if (g.catches.length > 0) { // a tail sticking out of the bucket
    const last = g.catches[g.catches.length - 1].species;
    ctx.save();
    ctx.translate(147, DOCK_Y - 36);
    ctx.rotate(-0.5 + Math.sin(g.t * 5) * 0.12);
    ctx.fillStyle = last.fin;
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(-13, -15); ctx.lineTo(-4, -4); ctx.lineTo(6, -16);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.strokeStyle = mix('#c9b18a', '#6a6a7a', sky.night * 0.7);
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(200, DOCK_Y - 12 - i * 3, 17 - i * 3.4, 5.4 - i, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // The lantern post — brighter as the lantern upgrade grows.
  const lx = 352, ly = DOCK_Y - 96;
  ctx.fillStyle = mix('#4c3a28', '#23242f', sky.night * 0.75);
  ctx.fillRect(lx - 3, ly, 7, 96);
  ctx.fillRect(lx - 3, ly, 26, 6);
  const lampLevel = g.shelf.lantern;
  const lit = sky.night > 0.1 || lampLevel > 0;
  if (lit) {
    const strength = 0.25 + sky.night * 0.55 + lampLevel * 0.1;
    const glow = ctx.createRadialGradient(lx + 20, ly + 18, 3, lx + 20, ly + 18, 120 + lampLevel * 40);
    glow.addColorStop(0, `rgba(255,196,96,${strength})`);
    glow.addColorStop(1, 'rgba(255,196,96,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(lx - 160, ly - 140, 360, 320);
  }
  ctx.fillStyle = '#2c2c34';
  ctx.fillRect(lx + 11, ly + 6, 18, 24);
  ctx.fillStyle = lit ? '#ffcf7d' : '#9aa4ae';
  const flicker = lit ? Math.sin(g.t * 11) * 0.06 + Math.sin(g.t * 23) * 0.04 : 0;
  ctx.globalAlpha = 0.92 + flicker;
  ctx.fillRect(lx + 14, ly + 10, 12, 16);
  ctx.globalAlpha = 1;

  drawHeron(ctx, g, sky);
}

function drawHeron(ctx, g, sky) {
  // The dock's resident critic, standing on the far post.
  const x = 96, y = DOCK_Y - 66;
  const bob = Math.sin(g.t * 0.9) * 1.6;
  ctx.strokeStyle = mix('#3a3f4a', '#141824', sky.night * 0.7);
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(x, y); ctx.lineTo(x - 2, y + 26);
  ctx.moveTo(x + 7, y); ctx.lineTo(x + 9, y + 26);
  ctx.stroke();
  ctx.fillStyle = mix('#8fa3b5', '#3d4c63', sky.night * 0.7);
  ctx.beginPath();
  ctx.ellipse(x + 2, y - 8 + bob * 0.3, 24, 12.5, -0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = mix('#6e8499', '#2f3e55', sky.night * 0.7);
  ctx.beginPath();
  ctx.ellipse(x - 4, y - 10 + bob * 0.3, 17, 8.5, -0.3, 0, Math.PI * 2);
  ctx.fill();
  // S-neck and dagger beak, aimed at the water.
  ctx.strokeStyle = mix('#8fa3b5', '#3d4c63', sky.night * 0.7);
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + 18, y - 12 + bob * 0.3);
  ctx.quadraticCurveTo(x + 30, y - 26 + bob, x + 24, y - 38 + bob);
  ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.fillStyle = mix('#aebfcd', '#4c5e78', sky.night * 0.7);
  ctx.beginPath(); ctx.arc(x + 25, y - 40 + bob, 6.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d9a03c';
  ctx.beginPath();
  ctx.moveTo(x + 30, y - 42 + bob);
  ctx.lineTo(x + 52, y - 36 + bob);
  ctx.lineTo(x + 30, y - 36 + bob);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#10151d';
  ctx.beginPath(); ctx.arc(x + 27, y - 42 + bob, 1.7, 0, Math.PI * 2); ctx.fill();
}

// Rod tip position depends on what the angler is doing.
export function rodTip(g) {
  const handX = ANGLER_X + 26, handY = DOCK_Y - 74;
  if (g.mode === 'aim' || g.mode === 'title') {
    const lift = g.charging ? g.power * 0.5 : 0.12 + Math.sin(g.t * 1.3) * 0.02;
    const ang = -0.72 - lift;
    return { x: handX + Math.cos(ang) * 128, y: handY + Math.sin(ang) * 128, handX, handY };
  }
  if (g.mode === 'fight' && g.hooked) {
    const bend = 0.25 + g.hooked.tension * 0.55;
    const ang = -0.95 + bend * 0.5;
    return { x: handX + Math.cos(ang) * 122, y: handY + Math.sin(ang) * 122 + bend * 26, handX, handY };
  }
  const ang = -0.62;
  return { x: handX + Math.cos(ang) * 126, y: handY + Math.sin(ang) * 126, handX, handY };
}

function drawAnglerAndLine(ctx, g, sky) {
  const tip = rodTip(g);
  const x = ANGLER_X, feet = DOCK_Y - 8;
  const lean = g.mode === 'fight' ? -6 - (g.hooked ? g.hooked.tension * 7 : 0)
    : g.charging ? -g.power * 7 : Math.sin(g.t * 1.1) * 1.2;

  // Legs and boots.
  ctx.strokeStyle = mix('#37455a', '#1a2030', sky.night * 0.7);
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 4, feet - 44); ctx.lineTo(x - 9, feet - 2);
  ctx.moveTo(x + 7, feet - 44); ctx.lineTo(x + 13, feet - 2);
  ctx.stroke();
  ctx.fillStyle = '#2c2118';
  ctx.fillRect(x - 16, feet - 5, 16, 6);
  ctx.fillRect(x + 8, feet - 5, 16, 6);
  // Coat.
  ctx.fillStyle = mix('#b8622f', '#5e3a30', sky.night * 0.65);
  ctx.beginPath();
  ctx.moveTo(x - 13 + lean * 0.4, feet - 40);
  ctx.quadraticCurveTo(x - 16 + lean, feet - 84, x - 4 + lean, feet - 96);
  ctx.lineTo(x + 15 + lean, feet - 94);
  ctx.quadraticCurveTo(x + 19 + lean * 0.5, feet - 66, x + 14 + lean * 0.4, feet - 40);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = mix('#8f4a22', '#46302a', sky.night * 0.65);
  ctx.fillRect(x - 13 + lean * 0.4, feet - 52, 28, 5);
  // Head, cap, scarf.
  const hx = x + 5 + lean, hy = feet - 108;
  ctx.fillStyle = '#e8b48c';
  ctx.beginPath(); ctx.arc(hx, hy, 11.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = mix('#2e6e6a', '#1d3a44', sky.night * 0.65);
  ctx.beginPath(); ctx.arc(hx, hy - 3, 12, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  ctx.fillRect(hx + 4, hy - 7, 17, 4.4);
  ctx.fillStyle = mix('#d9a03c', '#7a5c2c', sky.night * 0.65);
  ctx.beginPath();
  ctx.ellipse(hx - 2, hy + 11, 10, 4.6, 0.15, 0, Math.PI * 2);
  ctx.fill();
  const scarfWave = Math.sin(g.t * 3.2) * 4;
  ctx.beginPath();
  ctx.moveTo(hx - 9, hy + 12);
  ctx.quadraticCurveTo(hx - 26, hy + 16 + scarfWave, hx - 34, hy + 26 + scarfWave);
  ctx.lineTo(hx - 24, hy + 30 + scarfWave);
  ctx.quadraticCurveTo(hx - 14, hy + 22, hx - 6, hy + 16);
  ctx.closePath(); ctx.fill();
  // Arms to the rod handle.
  ctx.strokeStyle = mix('#a85728', '#54342c', sky.night * 0.65);
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(x + 10 + lean, feet - 88);
  ctx.quadraticCurveTo(x + 24, feet - 80, tip.handX, tip.handY + 4);
  ctx.stroke();
  ctx.fillStyle = '#e8b48c';
  ctx.beginPath(); ctx.arc(tip.handX, tip.handY + 4, 5, 0, Math.PI * 2); ctx.fill();
  ctx.lineCap = 'butt';

  // Rod, bent under load.
  const bendCtrl = {
    x: (tip.handX + tip.x) / 2 + 8,
    y: (tip.handY + tip.y) / 2 - (g.mode === 'fight' && g.hooked ? g.hooked.tension * 30 : 4),
  };
  ctx.strokeStyle = '#4a3421';
  ctx.lineWidth = 4.4;
  ctx.beginPath();
  ctx.moveTo(tip.handX - 14, tip.handY + 12);
  ctx.quadraticCurveTo(bendCtrl.x, bendCtrl.y, tip.x, tip.y);
  ctx.stroke();
  ctx.strokeStyle = '#7a5a38';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(tip.handX - 14, tip.handY + 12);
  ctx.quadraticCurveTo(bendCtrl.x, bendCtrl.y, tip.x, tip.y);
  ctx.stroke();
  // Reel.
  ctx.fillStyle = '#39424e';
  ctx.beginPath(); ctx.arc(tip.handX + 2, tip.handY + 14, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c9a24a';
  ctx.beginPath(); ctx.arc(tip.handX + 2, tip.handY + 14, 3, 0, Math.PI * 2); ctx.fill();

  drawLine(ctx, g, tip);
}

function drawLine(ctx, g, tip) {
  ctx.strokeStyle = 'rgba(245,248,240,0.85)';
  ctx.lineWidth = 1.4;
  if (g.mode === 'cast' && g.castAnim) {
    const c = g.castAnim;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo((tip.x + c.x) / 2, Math.min(tip.y, c.y) - 40, c.x, c.y);
    ctx.stroke();
    drawBobber(ctx, c.x, c.y);
    return;
  }
  if ((g.mode === 'wait' || g.mode === 'bite') && g.bobber) {
    const bob = Math.sin(g.t * 2.6) * 2.2 + (g.mode === 'bite' ? Math.sin(g.t * 26) * 3 : 0);
    const bx = g.bobber.x, by = SURFACE + 2 + bob;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo((tip.x + bx) / 2, Math.max(tip.y, by) + 26, bx, by);
    ctx.stroke();
    // Leader down to the lure.
    ctx.strokeStyle = 'rgba(245,248,240,0.45)';
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(bx + Math.sin(g.t * 1.8) * 6, (by + g.lure.y) / 2, g.lure.x, g.lure.y);
    ctx.stroke();
    drawBobber(ctx, bx, by);
    // The lure: a little copper spoon, glinting.
    ctx.save();
    ctx.translate(g.lure.x, g.lure.y);
    ctx.rotate(Math.sin(g.t * 4) * 0.5);
    ctx.fillStyle = '#e0a83c';
    ctx.beginPath(); ctx.ellipse(0, 0, 7, 3.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff0c0';
    ctx.beginPath(); ctx.ellipse(-2, -1, 2.6, 1.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    if (g.mode === 'bite') {
      const pulse = 1 + Math.sin(g.t * 14) * 0.14;
      ctx.save();
      ctx.translate(bx, by - 46);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = '#e8452c';
      ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold 26px ${SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', 0, 1);
      ctx.restore();
    }
    return;
  }
  if (g.mode === 'fight' && g.hooked) {
    const f = g.hooked;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    const sag = 30 - f.tension * 26;
    ctx.quadraticCurveTo((tip.x + f.x) / 2, Math.max(tip.y, f.y) + sag, f.x, f.y);
    ctx.stroke();
    const leap = f.y < SURFACE;
    drawFish(ctx, f.x, f.y, f.size, f.species, f.dir, Math.sin(g.t * 13) * 0.3);
    if (leap) { // spray where it broke the surface
      ctx.fillStyle = 'rgba(240,250,252,0.8)';
      for (let i = 0; i < 9; i++) {
        const px = f.x + Math.sin(i * 4.1 + g.t * 9) * 26;
        const py = SURFACE - Math.abs(Math.sin(i * 2.7)) * 22;
        ctx.beginPath(); ctx.arc(px, py, 2.2, 0, Math.PI * 2); ctx.fill();
      }
    }
    drawFightMeter(ctx, g);
    return;
  }
  if (g.mode === 'aim') {
    // Dotted arc preview to the aim point on the water.
    ctx.save();
    ctx.strokeStyle = 'rgba(255,240,200,0.75)';
    ctx.setLineDash([3, 7]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo((tip.x + g.aimX) / 2, Math.min(tip.y, SURFACE) - 90 - g.power * 60, g.aimX, SURFACE + 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = '#ffd98c';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(g.aimX, SURFACE + 3, 17 + Math.sin(g.t * 4) * 3, 5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    if (g.charging) drawPowerBar(ctx, g);
  }
}

function drawBobber(ctx, x, y) {
  ctx.fillStyle = '#e8452c';
  ctx.beginPath(); ctx.arc(x, y, 6, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f6f2e6';
  ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.stroke();
}

function drawPowerBar(ctx, g) {
  const x = ANGLER_X - 52, y = DOCK_Y - 168, w = 150, h = 15;
  panel(ctx, x - 8, y - 26, w + 16, 52, 0.72);
  ctx.fillStyle = '#f2e8d0';
  ctx.font = `bold 12px ${SANS}`;
  ctx.textAlign = 'left';
  ctx.fillText('CAST POWER', x, y - 10);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, x, y, w, h, 7); ctx.fill();
  const sweet = g.power > 0.55 && g.power < 0.88;
  ctx.fillStyle = sweet ? '#7fc97f' : g.power >= 0.88 ? '#e8452c' : '#e0a83c';
  roundRect(ctx, x, y, Math.max(8, w * g.power), h, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.fillRect(x + w * 0.55, y - 2, 2, h + 4);
  ctx.fillRect(x + w * 0.88, y - 2, 2, h + 4);
}

function drawFightMeter(ctx, g) {
  const f = g.hooked;
  const x = 430, y = 110, w = 560;
  panel(ctx, x - 16, y - 38, w + 32, 92, 0.78);
  ctx.textAlign = 'left';
  ctx.fillStyle = RARITY_COLORS[f.species.rarity];
  ctx.font = `bold 17px ${SERIF}`;
  ctx.fillText(`${f.species.name}  ·  ${f.kg.toFixed(1)} kg`, x, y - 14);
  ctx.fillStyle = '#d8e2e8';
  ctx.font = `12.5px ${SANS}`;
  const hint = f.surge > 0 ? 'IT SURGES — ease off!' : g.reeling ? 'Reeling…' : 'Hold SPACE / mouse to reel';
  ctx.fillStyle = f.surge > 0 ? '#ff9a7a' : '#d8e2e8';
  ctx.fillText(hint, x + 300, y - 14);
  // Tension bar with the danger zone.
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(ctx, x, y, w, 17, 8); ctx.fill();
  ctx.fillStyle = 'rgba(232,69,44,0.4)';
  roundRect(ctx, x + w * f.dangerAt, y, w * (1 - f.dangerAt), 17, 8); ctx.fill();
  const tcol = f.tension > f.dangerAt ? '#e8452c' : f.tension > 0.55 ? '#e0a83c' : '#57b8a2';
  ctx.fillStyle = tcol;
  roundRect(ctx, x, y, Math.max(9, w * Math.min(1, f.tension)), 17, 8); ctx.fill();
  ctx.fillStyle = '#f2e8d0';
  ctx.font = `bold 11px ${SANS}`;
  ctx.fillText('LINE TENSION', x + 8, y + 13);
  // Distance bar: fish to dock.
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(ctx, x, y + 26, w, 11, 6); ctx.fill();
  ctx.fillStyle = '#5aa9e6';
  roundRect(ctx, x, y + 26, Math.max(7, w * (1 - f.dist / f.startDist)), 11, 6); ctx.fill();
  ctx.fillStyle = '#eaf2f6';
  ctx.font = `11px ${SANS}`;
  ctx.fillText(`distance ${Math.max(0, f.dist).toFixed(0)} m`, x + 8, y + 35);
}

function drawWeather(ctx, g, sky) {
  if (g.weather === 'rain') {
    ctx.strokeStyle = 'rgba(190,215,235,0.5)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (let i = 0; i < 130; i++) {
      const x = ((i * 97 + g.t * 130) % (W + 60)) - 30;
      const y = ((i * 61 + g.t * 620) % (SURFACE + 30));
      ctx.moveTo(x, y);
      ctx.lineTo(x - 4, y + 15);
    }
    ctx.stroke();
    // Rain rings on the surface.
    ctx.strokeStyle = 'rgba(235,248,250,0.4)';
    for (let i = 0; i < 22; i++) {
      const x = (i * 149 + Math.floor(g.t * 3) * 71) % W;
      const r = 3 + ((g.t * 16 + i * 5) % 9);
      ctx.beginPath();
      ctx.ellipse(x, SURFACE + 4 + (i % 4) * 5, r, r * 0.3, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  if (g.weather === 'mist') {
    for (let band = 0; band < 4; band++) {
      const y = 196 + band * 30;
      const grad = ctx.createLinearGradient(0, y - 18, 0, y + 18);
      grad.addColorStop(0, 'rgba(226,234,238,0)');
      grad.addColorStop(0.5, `rgba(226,234,238,${0.3 - band * 0.04})`);
      grad.addColorStop(1, 'rgba(226,234,238,0)');
      ctx.fillStyle = grad;
      const drift = Math.sin(g.t * 0.14 + band * 2) * 40;
      ctx.fillRect(drift - 60, y - 18, W + 120, 36);
    }
  }
  if (sky.night > 0.4) { // fireflies over the dock reeds
    for (let i = 0; i < FIREFLIES.length; i += 2) {
      const x = 30 + FIREFLIES[i] * 430 + Math.sin(g.t * 0.7 + i) * 16;
      const y = 238 + FIREFLIES[i + 1] * 70 + Math.cos(g.t * 0.9 + i * 1.3) * 9;
      const glow = Math.max(0, Math.sin(g.t * 1.8 + i * 2.4));
      ctx.fillStyle = `rgba(255,226,130,${glow * sky.night * 0.9})`;
      ctx.beginPath(); ctx.arc(x, y, 2.1, 0, Math.PI * 2); ctx.fill();
    }
  }
}

export function panel(ctx, x, y, w, h, alpha = 0.86) {
  ctx.save();
  ctx.fillStyle = `rgba(16,28,38,${alpha})`;
  ctx.strokeStyle = 'rgba(217,160,60,0.55)';
  ctx.lineWidth = 1.6;
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawHud(ctx, g) {
  if (g.mode === 'title') return;
  panel(ctx, 14, 12, 1252, 40, 0.66);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f2e8d0';
  ctx.font = `bold 16px ${SERIF}`;
  ctx.fillText('Copperfin Reach', 30, 33);
  ctx.font = `13.5px ${SANS}`;
  const phase = PHASES[g.phaseIdx];
  ctx.fillStyle = '#cfe0e8';
  ctx.fillText(`${phase.label} · ${g.weatherLabel}`, 196, 33);
  // Day progress: dawn to night.
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, 356, 26, 190, 9, 5); ctx.fill();
  const grad = ctx.createLinearGradient(356, 0, 546, 0);
  grad.addColorStop(0, '#f2a65a');
  grad.addColorStop(0.5, '#7db8d9');
  grad.addColorStop(1, '#33506e');
  ctx.fillStyle = grad;
  roundRect(ctx, 356, 26, Math.max(9, 190 * g.dayT), 9, 5); ctx.fill();
  ctx.fillStyle = '#ffd98c';
  ctx.beginPath(); ctx.arc(356 + 190 * g.dayT, 30.5, 6, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = '#f2e8d0';
  ctx.font = `bold 15px ${SANS}`;
  ctx.fillText(`🪙 ${g.coins}`, 584, 33);
  ctx.fillText(`🎣 ${g.catches.length} caught`, 676, 33);
  ctx.fillText(`📖 ${g.journalCount}/${SPECIES.length} species`, 812, 33);
  ctx.fillStyle = '#cfe0e8';
  ctx.font = `12.5px ${SANS}`;
  ctx.fillText(g.muted ? 'M unmute' : 'L ledger · B shop · M mute · P pause', 1006, 33);
  ctx.textBaseline = 'alphabetic';

  // Context prompt, bottom centre.
  const prompt = g.prompt;
  if (prompt && g.mode !== 'dayend' && !g.overlay) {
    ctx.font = `bold 16px ${SANS}`;
    const w = ctx.measureText(prompt).width + 36;
    panel(ctx, (W - w) / 2, H - 44, w, 32, 0.72);
    ctx.fillStyle = '#f6eeda';
    ctx.textAlign = 'center';
    ctx.fillText(prompt, W / 2, H - 22);
  }
  // Heron caption, bottom left.
  if (g.heronLine && g.mode !== 'dayend') {
    ctx.font = `italic 13px ${SERIF}`;
    ctx.fillStyle = 'rgba(240,234,216,0.85)';
    ctx.textAlign = 'left';
    ctx.fillText(g.heronLine, 26, H - 18);
  }
  if (g.paused) {
    panel(ctx, W / 2 - 130, 196, 260, 74, 0.9);
    ctx.fillStyle = '#f2e8d0';
    ctx.font = `bold 26px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.fillText('Paused', W / 2, 230);
    ctx.font = `13px ${SANS}`;
    ctx.fillText('Press P to keep fishing', W / 2, 254);
  }
}

function drawTitle(ctx, g) {
  panel(ctx, 356, 52, 568, 252, 0.8);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f6c873';
  ctx.font = `bold 52px ${SERIF}`;
  ctx.fillText('Copperfin Reach', W / 2, 118);
  ctx.fillStyle = '#e8dcc0';
  ctx.font = `italic 17px ${SERIF}`;
  ctx.fillText('One tide, fourteen fish, and a heron who judges you.', W / 2, 148);
  ctx.fillStyle = '#cfe0e8';
  ctx.font = `14.5px ${SANS}`;
  const lines = [
    'Aim with mouse or A/D · hold SPACE to charge, release to cast',
    'Watch the shadows — strike when the bobber dives (!)',
    'Hold to reel, ease off when the fish surges or the line snaps',
    'Dawn to night: weather turns, rare fish keep their own hours',
    'Sell nothing — every catch is counted in the ledger (L) · shop (B)',
  ];
  lines.forEach((line, i) => ctx.fillText(line, W / 2, 178 + i * 22));
  const pulse = 0.75 + Math.sin(g.t * 3.4) * 0.25;
  ctx.fillStyle = `rgba(255,217,140,${pulse})`;
  ctx.font = `bold 19px ${SANS}`;
  ctx.fillText('Click or press SPACE to start the day', W / 2, 292);
}

function drawCaughtCard(ctx, g) {
  const c = g.caughtCard;
  const x = 742, y = 84, w = 452, h = 208;
  panel(ctx, x, y, w, h, 0.92);
  ctx.textAlign = 'left';
  ctx.fillStyle = RARITY_COLORS[c.species.rarity];
  ctx.font = `bold 13px ${SANS}`;
  ctx.fillText(`${RARITY_NAMES[c.species.rarity].toUpperCase()}${c.isNew ? ' · NEW SPECIES!' : ''}`, x + 24, y + 34);
  ctx.fillStyle = '#f6eeda';
  ctx.font = `bold 30px ${SERIF}`;
  ctx.fillText(c.species.name, x + 24, y + 70);
  drawFish(ctx, x + w / 2, y + 116, Math.min(190, 74 + c.kg * 9), c.species, 1, Math.sin(g.t * 7) * 0.22);
  ctx.font = `15px ${SANS}`;
  ctx.fillStyle = '#cfe0e8';
  ctx.fillText(`${c.kg.toFixed(2)} kg · ${c.cm} cm`, x + 24, y + 172);
  ctx.fillStyle = '#ffd98c';
  ctx.font = `bold 17px ${SANS}`;
  ctx.fillText(`+${c.value} coins`, x + 196, y + 172);
  ctx.fillStyle = '#9fb4bd';
  ctx.font = `italic 13.5px ${SERIF}`;
  ctx.fillText(`“${c.species.note}”`, x + 24, y + 194);
  ctx.fillStyle = '#f2e8d0';
  ctx.font = `bold 13px ${SANS}`;
  ctx.textAlign = 'right';
  ctx.fillText('SPACE / click to cast again', x + w - 20, y + 34);
}

function drawOverlay(ctx, g) {
  ctx.fillStyle = 'rgba(8,16,24,0.45)';
  ctx.fillRect(0, 0, W, H);
  if (g.overlay === 'ledger') drawLedger(ctx, g);
  else drawShop(ctx, g);
}

function drawLedger(ctx, g) {
  const x = 150, y = 66, w = 980, h = 356;
  panel(ctx, x, y, w, h, 0.95);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f6c873';
  ctx.font = `bold 27px ${SERIF}`;
  ctx.fillText('The Day Ledger', x + 28, y + 42);
  ctx.fillStyle = '#cfe0e8';
  ctx.font = `14px ${SANS}`;
  const totalKg = g.catches.reduce((s, c) => s + c.kg, 0);
  const totalValue = g.catches.reduce((s, c) => s + c.value, 0);
  ctx.fillText(
    `${g.catches.length} fish · ${totalKg.toFixed(1)} kg · worth ${totalValue} coins · journal ${g.journalCount}/${SPECIES.length}`,
    x + 250, y + 42);
  ctx.fillStyle = '#9fb4bd';
  ctx.font = `12.5px ${SANS}`;
  ctx.fillText('L / Esc to close', x + w - 130, y + 42);

  // Species journal grid, two columns of seven.
  SPECIES.forEach((sp, i) => {
    const col = Math.floor(i / 7), row = i % 7;
    const cx = x + 28 + col * 492, cy = y + 66 + row * 41;
    const rec = g.journal[sp.id];
    ctx.fillStyle = rec ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.03)';
    roundRect(ctx, cx, cy, 468, 36, 8); ctx.fill();
    if (rec) {
      drawFish(ctx, cx + 46, cy + 18, 40, sp, 1, 0);
      ctx.fillStyle = '#f2e8d0';
      ctx.font = `bold 14.5px ${SANS}`;
      ctx.fillText(sp.name, cx + 86, cy + 16);
      ctx.fillStyle = RARITY_COLORS[sp.rarity];
      ctx.font = `11.5px ${SANS}`;
      ctx.fillText(RARITY_NAMES[sp.rarity], cx + 86, cy + 31);
      ctx.fillStyle = '#cfe0e8';
      ctx.font = `13px ${SANS}`;
      ctx.textAlign = 'right';
      ctx.fillText(`×${rec.count} · best ${rec.bestKg.toFixed(2)} kg`, cx + 452, cy + 23);
      ctx.textAlign = 'left';
    } else {
      ctx.save();
      ctx.globalAlpha = 0.5;
      drawFish(ctx, cx + 46, cy + 18, 40, sp, 1, 0, true);
      ctx.restore();
      ctx.fillStyle = '#7d8f9a';
      ctx.font = `bold 14.5px ${SANS}`;
      ctx.fillText('? ? ?', cx + 86, cy + 16);
      ctx.font = `11.5px ${SANS}`;
      const zoneName = ['surface', 'mid-water', 'the deep'][sp.zone];
      ctx.fillText(`feeds ${sp.hours.join('/')} · ${zoneName}${sp.weather !== 'any' ? ` · loves ${sp.weather}` : ''}`, cx + 86, cy + 31);
    }
  });
}

function drawShop(ctx, g) {
  const x = 290, y = 74, w = 700, h = 340;
  panel(ctx, x, y, w, h, 0.95);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f6c873';
  ctx.font = `bold 27px ${SERIF}`;
  ctx.fillText('Dockside Tackle', x + 28, y + 44);
  ctx.fillStyle = '#ffd98c';
  ctx.font = `bold 17px ${SANS}`;
  ctx.fillText(`🪙 ${g.coins}`, x + w - 130, y + 44);
  ctx.fillStyle = '#9fb4bd';
  ctx.font = `12.5px ${SANS}`;
  ctx.fillText('keys 1–4 or click · B / Esc to close', x + 28, y + 68);

  SHELF.forEach((item, i) => {
    const cy = y + 86 + i * 62;
    const level = g.shelf[item.id];
    const maxed = level >= 3;
    const price = maxed ? null : item.prices[level];
    const afford = !maxed && g.coins >= price;
    ctx.fillStyle = afford ? 'rgba(127,201,127,0.13)' : 'rgba(255,255,255,0.05)';
    roundRect(ctx, x + 24, cy, w - 48, 54, 10); ctx.fill();
    ctx.strokeStyle = afford ? 'rgba(127,201,127,0.5)' : 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1.4;
    roundRect(ctx, x + 24, cy, w - 48, 54, 10); ctx.stroke();
    ctx.fillStyle = '#f2e8d0';
    ctx.font = `bold 17px ${SANS}`;
    ctx.fillText(`${i + 1}. ${item.name}`, x + 44, cy + 24);
    ctx.fillStyle = '#aebfca';
    ctx.font = `13px ${SANS}`;
    ctx.fillText(item.blurb, x + 44, cy + 44);
    // Level pips.
    for (let p = 0; p < 3; p++) {
      ctx.fillStyle = p < level ? '#f2b33d' : 'rgba(255,255,255,0.2)';
      ctx.beginPath(); ctx.arc(x + 380 + p * 22, cy + 27, 7, 0, Math.PI * 2); ctx.fill();
    }
    ctx.textAlign = 'right';
    ctx.font = `bold 16px ${SANS}`;
    ctx.fillStyle = maxed ? '#7fc97f' : afford ? '#ffd98c' : '#8a97a1';
    ctx.fillText(maxed ? 'MAXED' : `${price} coins`, x + w - 48, cy + 33);
    ctx.textAlign = 'left';
  });
}

function drawDayEnd(ctx, g) {
  ctx.fillStyle = 'rgba(8,14,26,0.42)';
  ctx.fillRect(0, 0, W, H);
  const x = 330, y = 62, w = 620, h = 348;
  panel(ctx, x, y, w, h, 0.95);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f6c873';
  ctx.font = `bold 34px ${SERIF}`;
  ctx.fillText('The Tide Goes Out', W / 2, y + 50);
  ctx.fillStyle = '#cfe0e8';
  ctx.font = `15px ${SANS}`;
  ctx.fillText('Night settles on Copperfin Reach. Here is what the day was worth:', W / 2, y + 78);

  const totalKg = g.catches.reduce((s, c) => s + c.kg, 0);
  const totalValue = g.catches.reduce((s, c) => s + c.value, 0);
  const best = g.catches.reduce((b, c) => (!b || c.value > b.value ? c : b), null);
  const rows = [
    ['Fish caught', `${g.catches.length}`],
    ['Total weight', `${totalKg.toFixed(1)} kg`],
    ['Catch value', `${totalValue} coins`],
    ['Coins in pocket', `${g.coins}`],
    ['Journal', `${g.journalCount} / ${SPECIES.length} species`],
    ['Best catch', best ? `${best.species.name} · ${best.kg.toFixed(1)} kg · ${best.value} coins` : '—'],
    ['Escaped / snapped', `${g.escaped} / ${g.snapped}`],
  ];
  ctx.font = `16px ${SANS}`;
  rows.forEach(([label, value], i) => {
    const ry = y + 118 + i * 27;
    ctx.fillStyle = '#9fb4bd';
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 70, ry);
    ctx.fillStyle = '#f2e8d0';
    ctx.textAlign = 'right';
    ctx.fillText(value, x + w - 70, ry);
  });
  // Grade.
  const grade = totalValue >= 900 ? 'S — Legend of the Reach'
    : totalValue >= 550 ? 'A — Master Angler'
    : totalValue >= 320 ? 'B — Steady Hand'
    : totalValue >= 150 ? 'C — Fair Day' : 'D — The heron remains unimpressed';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd98c';
  ctx.font = `bold 20px ${SERIF}`;
  ctx.fillText(grade, W / 2, y + 322);
  const pulse = 0.75 + Math.sin(g.t * 3.4) * 0.25;
  ctx.fillStyle = `rgba(255,217,140,${pulse})`;
  ctx.font = `bold 15px ${SANS}`;
  ctx.fillText('Press R or click for a new day', W / 2, y + 344 - 0);
}

function drawToast(ctx, g) {
  ctx.font = `bold 16px ${SANS}`;
  const w = ctx.measureText(g.toast).width + 40;
  const alpha = Math.min(1, g.toastT / 0.5);
  ctx.save();
  ctx.globalAlpha = alpha;
  panel(ctx, (W - w) / 2, 64, w, 36, 0.88);
  ctx.fillStyle = '#f6eeda';
  ctx.textAlign = 'center';
  ctx.fillText(g.toast, W / 2, 87);
  ctx.restore();
}
