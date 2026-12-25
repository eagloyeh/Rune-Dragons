/* Spell effects, drawn as pixels on the battle canvas. Each one is a drawing of time t (0 to 1), so nothing has to be stored between frames. */

const POS = { foe: [246, 74], me: [74, 74] }, GROUND = 106; // the typing panel hides everything below
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const FIRE = ['#fff3b0', '#ffd23f', '#ff8a1f', '#e0401f', '#8a2230'], WATER = ['#ffffff', '#c4f0ff', '#6cc4f5', '#2f86d6', '#1d4f9c'];
const LEAF = ['#eaffb0', '#b4e05a', '#62b848', '#2f7d3a', '#7a5230'], STAR = ['#ffffff', '#fff0a0', '#ffd23f', '#d6a8ff', '#8f5fe0'], DARK = ['#ffd0e0', '#ff4f8a', '#b0306a', '#5a2a82', '#2a1640'];
const RUNES = { fire: FIRE, water: WATER, leaf: LEAF, star: STAR };

const px = (g, c, x, y, w = 2, h = w) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };
const between = (a, b, k) => a + (b - a) * k;
const chance = (s, i) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5; return v - Math.floor(v); }; // the same "random" number every frame
const disc = (g, c, x, y, r) => { for (let j = -r; j <= r; j += 2) { const w = Math.round(Math.sqrt(r * r - j * j)); px(g, c, x - w, y + j, w * 2, 2); } };
const ring = (g, c, x, y, rx, ry = rx, s = 2, from = 0, to = Math.PI * 2) => { const n = Math.max(6, Math.round((rx + ry) * (to - from) / 5)); for (let i = 0; i < n; i++) { const a = between(from, to, i / n); px(g, c, x + Math.cos(a) * rx, y + Math.sin(a) * ry, s); } };
const line = (g, c, x0, y0, x1, y1, s = 2) => { const n = Math.max(1, Math.hypot(x1 - x0, y1 - y0) / s | 0); for (let i = 0; i <= n; i++) px(g, c, between(x0, x1, i / n), between(y0, y1, i / n), s); };
const twinkle = (g, x, y, r, c = STAR) => { if (r < 1) return px(g, c[2], x, y, 1); px(g, c[2], x - r, y, r * 2 + 1, 1); px(g, c[2], x, y - r, 1, r * 2 + 1); const m = r / 2 | 0; px(g, c[1], x - m, y - 1, m * 2 + 1, 3); px(g, c[1], x - 1, y - m, 3, m * 2 + 1); px(g, c[0], x, y, 1); };
const leafAt = (g, x, y, a, s, i = 0) => { for (let j = -s - 1; j <= s + 1; j++) px(g, '#1d4a26', x + Math.cos(a) * j - 1, y + Math.sin(a) * j - 1, Math.max(3, Math.round((s - Math.abs(j)) * 0.7) + 2)); for (let j = -s; j <= s; j++) px(g, j ? LEAF[1 + i % 3] : LEAF[0], x + Math.cos(a) * j, y + Math.sin(a) * j, Math.max(1, Math.round((s - Math.abs(j)) * 0.7))); };
// things thrown up from (x, y) that fall down again
const spray = (g, c, x, y, u, n, seed, wide = 34, high = 46, s = 2) => { for (let i = 0; i < n; i++) { const v = chance(seed, i), yy = y - high * (0.5 + v) * u * 2 + high * 2.6 * u * u; if (u < 1 && yy < GROUND + 4) px(g, c[i % 3], x + (chance(seed, i + 50) - 0.5) * 2 * wide * u * 1.4, yy, s + (i % 2)); } };
const flames = (g, x, u, wide, high, seed, now) => {
  for (let i = -wide; i <= wide; i++) {
    const h = (high * (1 - Math.abs(i) / (wide + 1.5)) + 8 * Math.sin(now / 60 + i * 2 + chance(seed, i) * 6)) * Math.sin(Math.PI * Math.min(1, u * 1.05));
    for (let y = 0, k = 0; y < h; y += 4, k = y / h) px(g, FIRE[k < 0.3 ? 0 : k < 0.55 ? 1 : k < 0.8 ? 2 : 3], x + i * 5 + Math.sin(now / 90 + y / 6 + i) * 2 * k, GROUND - y, k < 0.6 ? 5 : 3, 4);
  }
};

/* Each draws with: k = flight 0..1, u = impact 0..1 (0 while flying), a = [from x, y], b = [to x, y], d = direction, s = seed. */
const SPELL_FX = {
  fire: {
    // sparks that hop along like crickets
    quick(g, { k, u, a, b, s }) {
      if (!u) for (let i = 0; i < 5; i++) for (let q = 0; q < 4; q++) {
        const p = clamp(k * 1.35 - i * 0.08 - q * 0.025, 0, 1); if (p <= 0) continue;
        px(g, FIRE[q], between(a[0], b[0], p), between(a[1], b[1], p) + 12 - Math.abs(Math.sin(p * Math.PI * (2.5 + i % 2))) * 26, 5 - q);
      } else for (let i = 0; i < 9; i++) { const v = i * 0.7 + s; px(g, FIRE[1 + (i + (u * 4 | 0)) % 3], b[0] + Math.cos(v) * 22 * u, b[1] + 8 + Math.sin(v) * 12 * u - 14 * u, 5 * (1 - u) + 1 | 0); }
    },
    // two flames twisting round each other, then a blaze
    strong(g, { k, u, a, b, s, now }) {
      if (!u) for (let q = 30; q >= 0; q--) {
        const p = k * 1.1 - q * 0.014; if (p <= 0) continue;
        const v = p * 19 + (q % 2) * Math.PI, r = 5 + 13 * p;
        px(g, FIRE[Math.min(3, q / 8 | 0)], between(a[0], b[0], Math.min(1, p)) + Math.cos(v) * 5, between(a[1], b[1], p) + Math.sin(v) * r, 6 - (q / 7 | 0));
      } else flames(g, b[0], u, 4, 48, s, now);
    },
    // a comet out of the sky
    mega(g, { k, u, b, d, s, now }) {
      if (!u) {
        const p = k * k, x = between(b[0] - d * 190, b[0], p), y = between(-40, b[1] + 6, p);
        for (let q = 26; q > 0; q--) { const w = 9 * (1 - q / 28) + 1 | 0; disc(g, FIRE[q < 6 ? 1 : q < 13 ? 2 : q < 20 ? 3 : 4], x - d * q * 5 + (chance(s, q + (now / 50 | 0)) - 0.5) * 6, y - q * 3.2, w); }
        disc(g, FIRE[2], x, y, 12); disc(g, FIRE[1], x + d, y + 1, 9); disc(g, FIRE[0], x + d * 2, y + 2, 5);
      } else {
        flames(g, b[0], u, 7, 66, s, now);
        ring(g, FIRE[1], b[0], GROUND - 6, 14 + 62 * u, 4 + 9 * u, 3); ring(g, FIRE[3], b[0], GROUND - 6, 6 + 50 * u, 2 + 7 * u, 3);
        spray(g, FIRE, b[0], GROUND - 8, u, 16, s, 48, 62, 3);
      }
    },
  },
  water: {
    // bubbles that wobble over and pop
    quick(g, { k, u, a, b, s, now }) {
      for (let i = 0; i < 7; i++) {
        const p = clamp(k * 1.3 - i * 0.05, 0, 1), r = 5 + i % 3 * 2, ex = b[0] + (chance(s, i) - 0.5) * 30, ey = b[1] + (chance(s, i + 9) - 0.5) * 36;
        const x = between(a[0], ex, p), y = between(a[1], ey, p) + Math.sin(p * 9 + i) * 11 * (1 - p), pop = u * 1.6 - i * 0.1;
        if (p <= 0) continue;
        if (pop <= 0) { g.globalAlpha = 0.45; disc(g, WATER[1], x, y, r); g.globalAlpha = 1; ring(g, WATER[3], x, y, r, r + Math.sin(now / 80 + i), 2); px(g, WATER[0], x - r / 2, y - r / 2, 2); }
        else if (pop < 0.7) for (let q = 0; q < 6; q++) px(g, WATER[q % 2 ? 1 : 2], x + Math.cos(q * 1.05) * (r + pop * 14), y + Math.sin(q * 1.05) * (r + pop * 14), 2);
      }
    },
    // a wall of water rolling over the ground
    strong(g, { k, u, a, b, d, s }) {
      const front = between(a[0] + d * 6, b[0] + d * 24, k), tall = 50 * Math.min(1, k * 2.2) * (1 - u);
      for (let i = 0; i < 26 && tall > 1; i++) {
        const h = tall * Math.pow(Math.cos(Math.PI * i / 54), 0.9), x = front - d * i * 3;
        px(g, WATER[4], x, GROUND - h * 0.35, 3, h * 0.35 | 0); px(g, WATER[3], x, GROUND - h * 0.75, 3, h * 0.42 | 0); px(g, WATER[2], x, GROUND - h, 3, h * 0.28 | 0); px(g, WATER[i % 3 ? 0 : 1], x, GROUND - h - 2, 3, 3 + (i % 3));
      }
      if (tall > 12) for (let q = 0; q < 8; q++) px(g, WATER[q % 2], front + d * (1 + Math.sin(q / 2.4) * 9), GROUND - tall - 1 + q * 2.4, 5 - (q / 3 | 0)); // the curling crest
      if (u) { spray(g, WATER, b[0], GROUND - 20, u, 22, s, 44, 50); ring(g, WATER[1], b[0], GROUND - 1, 20 + 34 * u, 4, 2); }
    },
    // a roar of sound rings, then a geyser under the foe
    mega(g, { k, u, a, b, d, s, now }) {
      if (!u) for (let i = 0; i < 6; i++) {
        const p = k * 1.6 - i * 0.12; if (p <= 0 || p > 1.05) continue;
        const r = 8 + 30 * p, m = d > 0 ? 0 : Math.PI; for (let q = 0; q < 3; q++) ring(g, WATER[1 + q], between(a[0], b[0], p) - d * (r * 0.5 + q * 3), between(a[1], b[1], p), r * 0.6, r, 3, m - 1.1, m + 1.1);
      } else {
        const h = 96 * Math.min(1, u * 4) * (u > 0.7 ? (1 - u) / 0.3 : 1);
        for (let y = 0; y < h; y += 3) { const w = 13 + Math.sin(now / 45 + y / 7) * 3 + (y > h - 16 ? 9 : 0), x = b[0] + Math.sin(now / 70 + y / 14) * 2; px(g, WATER[3], x - w, GROUND - y, w * 2 | 0, 3); px(g, WATER[2], x - w * 0.7, GROUND - y, w * 1.4 | 0, 3); px(g, WATER[(y / 3 + (now / 40 | 0)) % 4 ? 1 : 0], x - w * 0.3, GROUND - y, w * 0.6 | 0, 3); }
        for (let i = 0; i < 9; i++) disc(g, WATER[i % 3 ? 0 : 1], b[0] + (i - 4) * 6, GROUND - h - Math.sin(now / 70 + i) * 3, 5);
        spray(g, WATER, b[0], 34, u, 24, s, 60, 26, 3); ring(g, WATER[1], b[0], GROUND - 1, 18 + 40 * u, 5, 3);
      }
    },
  },
  leaf: {
    // three spinning leaves on three curves, and three cuts
    quick(g, { k, u, a, b, now }) {
      if (!u) for (let i = 0; i < 3; i++) { const p = clamp(k * 1.2 - i * 0.09, 0, 1); if (p > 0) leafAt(g, between(a[0], b[0], p), between(a[1], b[1], p) + Math.sin(p * Math.PI) * [-44, 4, 26][i], now / 45 + i, 9, i); }
      else for (let i = 0; i < 3; i++) { const p = clamp(u * 3 - i * 0.5, 0, 1), y = b[1] - 16 + i * 14; if (p && u < 0.85) { line(g, LEAF[1], b[0] - 18, y + 9, b[0] - 18 + 36 * p, y + 9 - 18 * p, 3); line(g, LEAF[0], b[0] - 16, y + 9, b[0] - 16 + 32 * p, y + 9 - 16 * p, 1); } }
    },
    // a thorny vine creeps over the ground and winds round the foe
    strong(g, { k, u, a, b, d }) {
      const len = Math.abs(b[0] - a[0]);
      for (let i = 0; i < len * k * (1 - Math.max(0, u - 0.6) * 2.5); i += 3) { const x = a[0] + d * i, y = 98 + Math.sin(i / 9) * 5; px(g, LEAF[3], x, y + 2, 4); px(g, LEAF[2], x, y, 4, 2); if (i % 18 === 0) { px(g, LEAF[4], x, y - 3, 3); px(g, LEAF[0], x + 1, y - 6, 1, 3); } if (i % 18 === 9) leafAt(g, x, y - 4, -d * 0.8, 3, 1); }
      if (u) for (let v = 0; v < 2; v++) for (let i = 0; i < 74 * Math.min(1, u * 2.2); i += 2) {
        const w = i / 8 + v * Math.PI, x = b[0] + Math.sin(w) * (27 - i / 7), y = GROUND - i, back = Math.cos(w) < 0; if (u > 0.8 && i % 4) continue;
        px(g, back ? LEAF[3] : LEAF[2], x, y, back ? 3 : 5, 3); if (!back && i % 12 === 0) { px(g, LEAF[4], x - 3, y - 2, 3); px(g, LEAF[0], x - 4, y - 3, 1); } if (!back && i % 20 === 10) disc(g, '#ff9ac0', x + 3, y, 3);
      }
    },
    // a whirlwind full of leaves
    mega(g, { k, u, a, b, s, now }) {
      const x = between(a[0], b[0], k * k * (3 - 2 * k)), grow = Math.min(1, k * 3) * (u > 0.7 ? (1 - u) / 0.3 : 1);
      for (let j = 0; j < 19; j++) {
        const y = GROUND - j * 5 * grow, r = (5 + j * 1.9) * grow, cx = x + Math.sin(now / 110 + j * 0.45) * 5, w = now / 60 + j * 0.9;
        g.globalAlpha = 0.3; px(g, LEAF[0], cx - r, y - 2, r * 2 | 0, 5); g.globalAlpha = 1;
        for (let q = 0; q < 4; q++) { ring(g, ['#1d4a26', LEAF[3], LEAF[1], LEAF[0]][q], cx, y, r, 2 + r / 7, 3, w + q * 1.57, w + q * 1.57 + 1.1); }
      }
      for (let i = 0; i < 16; i++) { const v = now / 130 + i * 2.4, h = chance(s, i), r = (10 + h * 34) * grow * (1 + u * 0.9); leafAt(g, x + Math.cos(v) * r, GROUND - 8 - h * 84 * grow, now / 70 + i, 4 + i % 3, i); }
    },
  },
  star: {
    // a dotted line of twinkles lighting up one by one
    quick(g, { k, u, a, b }) {
      if (!u) for (let i = 0; i < 9; i++) { const p = k * 1.25 - i * 0.12; if (p > 0 && p < 0.42) twinkle(g, between(a[0], b[0], (i + 0.5) / 9), between(a[1], b[1], i / 9) + Math.sin(i * 1.5) * 15, Math.sin(p / 0.42 * Math.PI) * 9 | 0); }
      else { twinkle(g, b[0], b[1], Math.sin(Math.PI * u) * 22 | 0); for (let i = 0; i < 6; i++) twinkle(g, b[0] + Math.cos(i * 1.05) * 26 * u, b[1] + Math.sin(i * 1.05) * 24 * u, (1 - u) * 6 | 0); }
    },
    // shooting stars rain down one after another
    strong(g, { t, b, d, s }) {
      for (let i = 0; i < 12; i++) {
        const p = (t - i * 0.055) / 0.36; if (p <= 0) continue;
        const ex = b[0] + (chance(s, i) - 0.5) * 62, ey = b[1] + 24 - chance(s, i + 20) * 44;
        if (p < 1) { const x = ex - d * 90 * (1 - p), y = between(-14, ey, p); for (let q = 9; q > 0; q--) px(g, STAR[q < 4 ? 2 : q < 7 ? 3 : 4], x - d * q * 4, y - q * 4 * (ey + 14) / 90, q < 5 ? 3 : 2); disc(g, STAR[1], x, y, 4); twinkle(g, x, y, 7); }
        else if (p < 1.5) twinkle(g, ex, ey, 11 * (1.5 - p) * 2 | 0);
      }
    },
    // a crescent moon rises and pours light on the foe
    mega(g, { k, u, b, s, now }) {
      const x = b[0], y = between(70, 26, Math.min(1, k * 1.4)), r = 17, end = u > 0.8 ? (1 - u) / 0.2 : 1;
      if (u) for (let j = y + 14; j < GROUND; j += 3) { const w = (14 + (j - y) * 0.34) * Math.min(1, u * 5) * end; g.globalAlpha = 0.5; px(g, STAR[1], x - w, j, w * 2 | 0, 3); g.globalAlpha = 0.65; px(g, STAR[0], x - w * 0.45, j, w * 0.9 | 0, 2); g.globalAlpha = 1; }
      ring(g, STAR[3], x, y, (r + 6 + Math.sin(now / 120) * 2) * end, undefined, 2);
      for (let j = -r; j <= r; j += 2) { const w = Math.sqrt(r * r - j * j), cut = Math.sqrt(Math.max(0, 196 - j * j)), right = Math.abs(j) < 14 ? Math.min(w, 9 - cut) : w; px(g, STAR[1], x - w, y + j, Math.max(1, (right + w) * end) | 0, 2); px(g, STAR[0], x - w, y + j, 3, 2); }
      for (let i = 0; i < 10; i++) { const v = now / 260 + i * 0.63, w = u ? 34 : 60 * (1 - k) + 26, h = chance(s, i); twinkle(g, x + Math.cos(v) * w, (u ? 40 + ((h * 66 + now / 14) % 66) : y + Math.sin(v) * w * 0.6), (2 + i % 4) * end | 0, i % 2 ? STAR : [STAR[0], STAR[3], STAR[4]]); }
      if (u) ring(g, STAR[2], x, GROUND - 2, (20 + 26 * u) * end, 5, 3);
    },
  },
};
/* Effects that are not attacks. They play at one spot, b. */
const OTHER_FX = {
  // a dome of hexagons that ripples where it is struck
  shield(g, { t, b, d }) {
    const open = Math.min(1, t * 5), r = 37 * open, c = ['#ffffff', '#9fe8ff', '#4fb4ff'], fade = t > 0.75 ? (1 - t) * 4 : 1;
    g.globalAlpha = 0.22 * fade; disc(g, c[1], b[0], b[1], r | 0); g.globalAlpha = fade;
    for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const x = i * 13 + (j & 1) * 6, y = j * 11; if (Math.hypot(x, y) > r - 7) continue; const wave = Math.abs(Math.hypot(x + d * 34, y) / 74 - t * 1.6) < 0.13; ring(g, c[wave ? 0 : 2], b[0] + x, b[1] + y, wave ? 6 : 5, undefined, wave ? 2 : 1); }
    ring(g, c[1], b[0], b[1], r, r, 3); ring(g, c[0], b[0], b[1], r - 3, r - 3, 1); g.globalAlpha = 1;
  },
  // hearts and plus signs drifting up inside a turning ring
  heal(g, { t, b, s }) {
    const c = ['#ffffff', '#b8ffc4', '#5fe07a', '#2f9e5b'];
    for (let i = 0; i < 3; i++) { const p = t * 1.5 - i * 0.18; if (p > 0 && p < 1) ring(g, c[1 + i % 2], b[0], GROUND - 6 - p * 70, 30 - p * 8, 7, 2); }
    for (let i = 0; i < 10; i++) { const p = t * 1.7 - chance(s, i) * 0.7, x = b[0] + (chance(s, i + 7) - 0.5) * 58, y = b[1] + 28 - p * 56; if (p <= 0 || p >= 1) continue; if (i % 3) { px(g, c[i % 2 ? 2 : 0], x - 3, y, 8, 2); px(g, c[i % 2 ? 2 : 0], x, y - 3, 2, 8); } else { px(g, '#ff8fb8', x - 4, y, 9, 3); px(g, '#ff8fb8', x - 4, y - 2, 4, 2); px(g, '#ff8fb8', x + 1, y - 2, 4, 2); px(g, '#ff8fb8', x - 2, y + 3, 5, 2); px(g, '#ff8fb8', x, y + 5, 1, 2); } }
  },
  // power streaming in and growing into an orb overhead
  charge(g, { t, b, c, s, now }) {
    const y = b[1] - 40, r = 3 + 11 * Math.min(1, t * 1.3), fade = t > 0.88 ? (1 - t) / 0.12 : 1;
    for (let i = 0; i < 26; i++) { const p = (t * 3 + chance(s, i)) % 1, v = chance(s, i + 30) * 6.3 + p * 2, w = 58 * (1 - p); px(g, c[1 + i % 3], b[0] + Math.cos(v) * w, y + 14 + Math.sin(v) * w * 0.8 - 14 * p, p > 0.6 ? 2 : 3); }
    disc(g, c[3], b[0], y, r * fade + Math.sin(now / 70) | 0); disc(g, c[2], b[0], y, r * 0.7 * fade | 0); disc(g, c[0], b[0], y, r * 0.35 * fade | 0);
    ring(g, c[1], b[0], GROUND - 2, 34 + Math.sin(now / 90) * 4, 6, 2);
  },
  // a boss's own blow: three great claw marks, cracks in the ground and flying stones
  boss(g, { k, u, a, b, d, s }) {
    if (!u) { for (let i = 0; i < 18; i++) { const v = i * 0.35 + k * 5, w = 46 * (1 - k); px(g, DARK[1 + i % 3], a[0] + Math.cos(v) * w, a[1] + Math.sin(v) * w, 4); } disc(g, DARK[3], a[0] + d * 26 * k, a[1], 14 * k | 0); disc(g, DARK[1], a[0] + d * 26 * k, a[1], 7 * k | 0); return; }
    for (let i = 0; i < 3; i++) { const p = clamp(u * 5 - i * 0.5, 0, 1), x = b[0] - d * (36 - i * 20), w = u > 0.55 ? (1 - u) / 0.45 : 1; for (let q = 0; q < 30 * p; q++) { const thick = Math.sin(Math.PI * q / 30) * 8 * w | 0; if (!thick) continue; px(g, DARK[2], x + d * q * 1.5 - thick / 2, b[1] - 38 + q * 2.4, thick + 2, 3); px(g, q % 5 ? DARK[1] : DARK[0], x + d * q * 1.5 - thick / 4, b[1] - 38 + q * 2.4, Math.max(1, thick / 2 | 0), 3); } }
    for (let i = 0; i < 5; i++) { const w = 52 * Math.min(1, u * 3), v = (i - 2) / 2; line(g, DARK[4], b[0], GROUND - 4, b[0] + v * w * 0.5, GROUND - 7 + (i % 2) * 5, 2); line(g, DARK[4], b[0] + v * w * 0.5, GROUND - 7 + (i % 2) * 5, b[0] + v * w, GROUND - 3 + (i % 2) * 3, 2); }
    spray(g, ['#8a7a90', '#5d5068', '#b0a0b8'], b[0], GROUND - 4, u, 16, s, 52, 48, 3);
  },
};
const SPELL_TIME = { quick: [850, 0.56], strong: [1200, 0.56], mega: [1700, 0.55], boss: [1300, 0.4] }; // how long, and when it strikes

function castFx(draw, ms, hit, from, to, x = {}) {
  if (!B) return;
  B.spells.push({ draw, at: performance.now(), ms, hit, a: from, b: to, d: to[0] >= from[0] ? 1 : -1, s: Math.random() * 9, ...x });
  if (B.spells.length > 8) B.spells.shift(); // a whole raid team casting at once
}
/** Shield, heal or a gathering spell, at 'me' or 'foe'. */
function aura(name, who, ms = 1000, element = 'star') { castFx(OTHER_FX[name], ms, 0, POS[who === 'me' ? 'foe' : 'me'], POS[who], { c: RUNES[element] }); }
/** An attack on target. element 'boss' is a boss's own blow. held: a shield takes most of it. from: where in the team it starts. */
async function animate(element, target, kind = 'quick', { held = false, from = POS[target === 'foe' ? 'me' : 'foe'] } = {}) {
  if (!B) return;
  const b = B, boss = element === 'boss', [ms, hit] = SPELL_TIME[boss ? 'boss' : kind];
  Sound.fx(boss ? 'star' : element);
  castFx(boss ? OTHER_FX.boss : SPELL_FX[element][kind], ms, hit, from, POS[target]);
  if (held) aura('shield', target, ms);
  await sleep(ms * hit);
  Sound.fx('hit');
  if (b[target] && !held) b[target].hurt = performance.now();
  if (!held && kind !== 'quick' || boss) b.shake = performance.now();
  await sleep(ms * (1 - hit));
}
function drawSpells(g, now) {
  B.spells = B.spells.filter(f => now - f.at < f.ms);
  for (const f of B.spells) {
    // with reduced motion each spell is one still picture of itself
    const t = calm.matches ? between(f.hit, 1, 0.35) : clamp((now - f.at) / f.ms, 0, 1);
    f.draw(g, { ...f, t, now: calm.matches ? 0 : now, k: f.hit ? Math.min(1, t / f.hit) : 1, u: Math.max(0, (t - f.hit) / (1 - f.hit)) });
  }
}
