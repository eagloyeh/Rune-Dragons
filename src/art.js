/* Original pixel art, drawn in code. */
'use strict';

function mix(hex, to, f) {
  const a = parseInt(hex.slice(1), 16), b = parseInt(to.slice(1), 16);
  const c = s => Math.round(((a >> s) & 255) * (1 - f) + ((b >> s) & 255) * f);
  return '#' + ((1 << 24) | (c(16) << 16) | (c(8) << 8) | c(0)).toString(16).slice(1);
}
const darker = (c, f = 0.28) => mix(c, '#1b1036', f);
const lighter = (c, f = 0.3) => mix(c, '#fff8e0', f);

class Pix {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Array(w * h).fill(null); this.flat = new Set(); this.ox = 0; this.oy = 0; this.s = 1; }
  X(x) { return 32 + (x - 32) * this.s + this.ox; }
  Y(y) { return 60 - (60 - y) * this.s + this.oy; }
  raw(x, y, c, flat) {
    x = Math.floor(x); y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.d[y * this.w + x] = c;
    if (flat) this.flat.add(y * this.w + x); else this.flat.delete(y * this.w + x);
  }
  ell(cx, cy, rx, ry, c, flat) {
    cx = this.X(cx); cy = this.Y(cy); rx *= this.s; ry *= this.s;
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
      for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
        const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.raw(x, y, c, flat);
      }
  }
  dot(x, y, c) { this.raw(this.X(x), this.Y(y), c, true); }
  poly(pts, c, flat) {
    const p = pts.map(([x, y]) => [this.X(x), this.Y(y)]);
    const ys = p.map(q => q[1]), xs = p.map(q => q[0]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++)
      for (let x = Math.floor(Math.min(...xs)); x <= Math.max(...xs); x++) {
        let inside = false; const px = x + 0.5, py = y + 0.5;
        for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
          const [xi, yi] = p[i], [xj, yj] = p[j];
          if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) inside = !inside;
        }
        if (inside) this.raw(x, y, c, flat);
      }
  }
  line(pts, c, w0 = 2, w1 = w0) {
    const n = pts.length - 1;
    for (let i = 0; i < n; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
      const steps = Math.ceil(Math.hypot(bx - ax, by - ay) * 2) + 1;
      for (let k = 0; k <= steps; k++) {
        const t = k / steps, w = w0 + (w1 - w0) * ((i + t) / n);
        this.ell(ax + (bx - ax) * t, ay + (by - ay) * t, w / 2 + 0.2, w / 2 + 0.2, c);
      }
    }
  }
  eye(x, y, r = 3.4, iris = '#22163a', white = '#ffffff') {
    this.ell(x, y, r, r * 1.15, white, true);
    this.ell(x - r * 0.25, y + r * 0.1, r * 0.62, r * 0.8, iris, true);
    this.dot(x - r * 0.55, y - r * 0.4, '#ffffff');
  }
  canvas(outline = '#1d1330') {
    const { w, h, d } = this, out = d.slice();
    const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? null : d[y * w + x];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, c = d[i];
      if (c) {
        if (this.flat.has(i)) continue;
        if (!at(x, y + 2) || !at(x + 2, y)) out[i] = darker(c);
        else if (!at(x, y - 2) || !at(x - 2, y)) out[i] = lighter(c);
      } else if (outline && (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1))) out[i] = outline;
    }
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d');
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (out[y * w + x]) { g.fillStyle = out[y * w + x]; g.fillRect(x, y, 1, 1); }
    return cv;
  }
}

/* ---------- dragons: each family has its own body shape ---------- */
function drawDragon(p, o) {
  p.s = [0.76, 0.9, 1.02][o.stage];
  ({ fire: emberWyvern, water: coilSerpent, leaf: leafGlider, star: coilSerpent }[o.el])(p, o);
}
function emberWyvern(p, o) {
  const { body, belly, wing, horn, accent, stage: st } = o, k = [0.72, 0.9, 1.08][st];
  const L = (x, y) => [26 + (x - 26) * k, 34 + (y - 34) * k], R = (x, y) => [40 + (x - 40) * k, 34 + (y - 34) * k];
  p.poly([L(26, 34), L(12, 10), L(1, 14), L(6, 22), L(1, 26), L(10, 30), L(8, 38), L(24, 44)], darker(wing, 0.2));
  p.poly([R(38, 34), R(52, 8), R(63, 12), R(58, 22), R(63, 28), R(55, 30), R(56, 40), R(40, 45)], wing);
  p.line([R(39, 35), R(52, 10), R(61, 12)], accent, 2, 1);
  p.line([[38, 50], [50, 58], [58, 54]], body, 7, 2.5);
  p.poly([[55, 50], [64, 49], [60, 58]], accent, true);
  p.line([[29, 52], [26, 60]], body, 5); p.line([[40, 52], [43, 60]], body, 5);
  for (const x of [23, 27, 42, 46]) p.dot(x, 61, horn);
  p.ell(34, 45, 10, 12, body);
  p.ell(31, 47, 5, 8, belly);
  p.line([[33, 38], [24, 26]], body, 9, 7);
  p.ell(22, 22, 10, 8, body);
  p.poly([[14, 19], [1, 27], [15, 29]], body);
  p.line([[3, 27], [16, 27]], darker(body, 0.6), 1);
  p.poly([[24, 16], [40, 8 - st * 2], [29, 23]], horn);
  for (let i = 0; i <= st + 1; i++) p.poly([[31 + i * 4, 28 + i * 5], [39 + i * 4, 24 + i * 5], [35 + i * 4, 33 + i * 5]], accent, true);
  p.eye(20, 20, 3.6, '#22163a', '#ffe14d');
}
function coilSerpent(p, o) {
  const { body, belly, wing, horn, accent, stage: st } = o;
  if (o.boss) {
    p.poly([[38, 28], [54, 2], [64, 8], [58, 16], [64, 22], [54, 26], [56, 36], [42, 36]], wing);
    p.poly([[24, 34], [2, 24], [6, 36], [1, 42], [14, 42], [24, 46]], wing);
  }
  p.line([[46, 52], [58, 48], [57, 38]], body, 7, 3);
  p.poly([[57, 40], [50, 27], [57, 32], [63, 26], [62, 38]], accent);
  p.ell(34, 53, 21, 8, body); p.ell(34, 55, 16, 4, belly);
  p.ell(38, 46, 14, 7, body);
  p.line([[36, 46], [44, 38], [36, 30], [28, 26]], body, 12, 9);
  p.line([[33, 45], [40, 38], [33, 31]], belly, 4, 3);
  if (st > 0) for (const [x, y] of [[45, 31], [50, 40]]) p.poly([[x - 4, y + 3], [x + 6, y - 7], [x + 2, y + 7]], wing);
  if (st === 2) p.poly([[40, 22], [52, 16], [44, 29]], wing);
  p.poly([[30, 18], [44, 6], [40, 15], [48, 18], [34, 27]], accent);
  p.ell(24, 23, 11, 9.5, body);
  p.ell(14, 26, 8, 5.5, body);
  p.line([[7, 29], [19, 29]], darker(body, 0.6), 1);
  p.dot(8, 24, '#22163a');
  p.poly([[20, 15], [19, 4 - st], [26, 14]], horn);
  if (st > 0) p.poly([[27, 14], [33, 2], [32, 17]], horn);
  if (o.boss) { p.eye(22, 20, 4, '#ff2d55', '#ffe14d'); p.line([[16, 14], [27, 18]], darker(body, 0.5), 2); }
  else p.eye(22, 21, 3.8);
  p.line([[10, 30], [4, 38], [7, 43]], accent, 1.2);
}
function leafGlider(p, o) {
  const { body, belly, wing, horn, accent, stage: st } = o, k = [0.68, 0.88, 1.08][st];
  const leaf = (tx, ty, col, wide) => {
    const bx = 36, by = 34, x = bx + (tx - bx) * k, y = by + (ty - by) * k;
    const len = Math.hypot(x - bx, y - by), nx = -(y - by) / len * wide * k, ny = (x - bx) / len * wide * k;
    p.poly([[bx, by], [bx + (x - bx) * 0.55 + nx, by + (y - by) * 0.55 + ny], [x, y], [bx + (x - bx) * 0.55 - nx, by + (y - by) * 0.55 - ny]], col);
    p.line([[bx, by], [x, y]], darker(col), 1);
  };
  leaf(62, 6, wing, 10); leaf(63, 40, accent, 7); leaf(14, 4, darker(wing, 0.15), 8);
  p.line([[34, 36], [40, 46], [34, 52], [42, 56], [54, 50]], body, 10, 3);
  p.ell(55, 49, 4, 4, '#ff9ac2'); p.ell(55, 49, 1.8, 1.8, '#ffe14d', true);
  p.line([[34, 38], [38, 46]], belly, 4, 3);
  p.line([[34, 36], [26, 28]], body, 10, 9);
  p.line([[31, 38], [25, 42]], body, 3.5); p.line([[38, 48], [31, 52]], body, 3.5);
  p.ell(23, 24, 10.5, 9.5, body);
  p.ell(14, 28, 7, 5.5, belly);
  p.dot(9, 26, '#22163a'); p.line([[9, 31], [18, 31]], darker(body, 0.6), 1);
  p.line([[24, 16], [22, 7], [17, 3]], horn, 2.5, 1.5); p.line([[22, 8], [27, 3]], horn, 1.8);
  if (st > 0) p.line([[29, 17], [36, 10], [36, 3]], horn, 2.5, 1.5);
  p.eye(21, 22, 3.8);
  if (st === 2) for (const [x, y] of [[29, 30], [33, 35]]) p.ell(x, y, 3, 2, '#ff9ac2');
}

/* ---------- other creatures ---------- */
const DRAW = {
  lantling(p) {
    p.line([[25, 14], [32, 5], [39, 14]], '#7a5a2e', 2.5);
    p.poly([[18, 22], [32, 12], [46, 22]], '#b07a34');
    p.ell(32, 38, 15, 17, '#ffe9a0', true); p.ell(32, 38, 11, 13, '#fff4c8', true);
    p.poly([[32, 23], [37, 31], [34, 34], [30, 34], [27, 30]], '#ff8a1f', true);
    for (const x of [18, 45]) p.line([[x, 23], [x, 52]], '#8a5f2a', 3);
    p.poly([[17, 52], [47, 52], [43, 59], [21, 59]], '#b07a34');
    p.eye(26, 41); p.eye(38, 41); p.line([[29, 48], [32, 50], [35, 48]], '#7a4a2a', 1);
  },
  acornel(p) {
    p.ell(26, 59, 5, 3, '#6b4423'); p.ell(39, 59, 5, 3, '#6b4423');
    p.poly([[16, 30], [48, 30], [46, 44], [40, 54], [32, 59], [24, 54], [18, 44]], '#c98a42');
    p.ell(32, 28, 20, 11, '#7a5230');
    for (let x = 18; x <= 46; x += 7) for (const y of [23, 29, 35]) p.line([[x + (y % 2) * 2, y], [x + 3 + (y % 2) * 2, y + 2]], '#4f3420', 1);
    p.line([[32, 18], [35, 9]], '#4f3420', 3); p.ell(43, 9, 8, 4, '#6db34b'); p.line([[37, 9], [49, 8]], '#3f8f3a', 1);
    p.eye(26, 43); p.eye(38, 43); p.line([[29, 49], [32, 51], [35, 49]], '#5a3214', 1);
    p.line([[17, 40], [10, 46]], '#6b4423', 3); p.line([[47, 40], [54, 34]], '#6b4423', 3);
  },
  hootlet(p) {
    p.ell(32, 41, 17, 18, '#7286ad'); p.ell(32, 48, 10, 10, '#e9eefc');
    for (const [x, y] of [[28, 46], [36, 46], [32, 51]]) p.line([[x - 2, y], [x, y + 2], [x + 2, y]], '#9aa8cc', 1);
    p.ell(16, 43, 5, 12, '#54678f'); p.ell(48, 43, 5, 12, '#54678f');
    p.ell(25, 34, 8, 8, '#f4f0ff', true); p.ell(39, 34, 8, 8, '#f4f0ff', true);
    p.eye(25, 34, 4.6, '#2a1a58', '#ffd23f'); p.eye(39, 34, 4.6, '#2a1a58', '#ffd23f');
    p.poly([[29, 39], [35, 39], [32, 45]], '#ffab2e');
    p.poly([[18, 24], [46, 24], [38, 17], [40, 3], [33, 8], [26, 17]], '#5b36a0');
    p.ell(32, 24, 19, 3, '#442668'); p.ell(33, 17, 2.5, 2.5, '#ffe14d', true);
    p.line([[26, 58], [26, 62]], '#ffab2e', 3); p.line([[38, 58], [38, 62]], '#ffab2e', 3);
  },
  pagewing(p) {
    for (const [dy, c] of [[0, '#fff6dc'], [6, '#e9dcb6'], [12, '#d5c495']]) {
      p.poly([[22, 30 + dy], [2, 14 + dy], [6, 30 + dy], [20, 38 + dy]], c);
      p.poly([[42, 30 + dy], [62, 14 + dy], [58, 30 + dy], [44, 38 + dy]], c);
    }
    p.poly([[18, 16], [46, 16], [46, 56], [18, 56]], '#8a2f4f');
    p.poly([[46, 18], [50, 21], [50, 54], [46, 56]], '#fff6dc');
    p.line([[22, 17], [22, 55]], '#ffd23f', 1.5);
    p.poly([[34, 18], [37, 24], [43, 24], [38, 28], [40, 33], [34, 30], [28, 33], [30, 28], [25, 24], [31, 24]], '#ffd23f', true);
    p.eye(28, 42, 4); p.eye(39, 42, 4); p.ell(34, 50, 3, 2, '#3a0f20', true);
    p.line([[38, 56], [40, 63]], '#e0405a', 2.5);
  },
  pebblit(p) {
    p.ell(23, 59, 7, 4, '#6f6c86'); p.ell(43, 59, 7, 4, '#6f6c86');
    p.poly([[14, 56], [14, 34], [26, 22], [42, 22], [51, 36], [50, 55], [38, 59], [24, 59]], '#a5a2b8');
    p.poly([[26, 22], [42, 22], [36, 33], [20, 32]], '#c4c2d4');
    p.poly([[30, 23], [34, 2], [40, 23]], '#6fe3e1'); p.poly([[21, 28], [17, 12], [29, 23]], '#b58bff'); p.poly([[39, 24], [49, 11], [47, 31]], '#b58bff');
    p.eye(25, 41, 4.5); p.eye(40, 41, 4.5);
    p.line([[28, 50], [32, 52], [37, 50]], '#4b4860', 1.5);
  },
  duskit(p) {
    p.ell(32, 36, 22, 22, '#ffe27a');
    p.ell(46, 28, 18, 18, '#000001');
    for (let i = 0; i < p.d.length; i++) if (p.d[i] === '#000001') p.d[i] = null;
    p.poly([[10, 26], [34, 16], [50, 4], [46, 16], [34, 18], [30, 24]], '#3b3a86');
    p.line([[14, 25], [34, 17]], '#fff6dc', 3); p.ell(52, 6, 4, 4, '#fff6dc');
    p.eye(17, 36, 3.8, '#2a1a48'); p.eye(29, 40, 3.8, '#2a1a48');
    p.line([[18, 47], [22, 50], [27, 49]], '#8a5a12', 1.5);
    for (const [x, y] of [[52, 34], [46, 46], [57, 52]]) p.poly([[x, y - 4], [x + 1, y - 1], [x + 4, y], [x + 1, y + 1], [x, y + 4], [x - 1, y + 1], [x - 4, y], [x - 1, y - 1]], '#c9b8ff', true);
  },
  gearbug(p, o) {
    const shell = o.shell || '#c99436', dk = '#6b4a22';
    for (const [x, x2] of [[20, 10], [30, 24], [42, 52]]) { p.line([[x, 48], [x2, 54], [x2 - 2, 61]], dk, 3); }
    p.ell(48, 24, 11, 11, '#9aa0ae');
    for (let a = 0; a < 8; a++) { const t = a * Math.PI / 4; p.ell(48 + Math.cos(t) * 12, 24 + Math.sin(t) * 12, 3, 3, '#9aa0ae'); }
    p.ell(48, 24, 4, 4, '#4a4e5e', true);
    p.ell(37, 40, 20, 16, shell);
    p.line([[30, 27], [47, 53]], dk, 1.5);
    for (const [x, y] of [[36, 33], [48, 40], [34, 49]]) p.ell(x, y, 2, 2, '#ffe59a', true);
    p.ell(17, 42, 11, 10, '#8b6a3a');
    p.line([[14, 33], [8, 20], [3, 21]], dk, 2); p.line([[22, 33], [24, 19], [30, 16]], dk, 2);
    p.eye(12, 40, 3.8, '#103c4a', '#8ff6ff'); p.eye(22, 41, 3.8, '#103c4a', '#8ff6ff');
    p.line([[10, 49], [18, 50]], dk, 1.5);
    if (o.crown) p.poly([[25, 27], [23, 10], [30, 18], [35, 6], [39, 19], [46, 14], [42, 28]], '#ffd23f');
  },
  inkpot(p) {
    p.line([[18, 50], [8, 54], [6, 46]], '#2f2a78', 5, 2); p.line([[46, 50], [56, 54], [59, 45]], '#2f2a78', 5, 2);
    p.poly([[16, 30], [48, 30], [52, 56], [46, 61], [18, 61], [12, 56]], '#9fd0e8');
    p.poly([[18, 36], [46, 36], [49, 55], [44, 58], [20, 58], [15, 55]], '#3d3596');
    p.poly([[24, 20], [40, 20], [40, 30], [24, 30]], '#bfe4f4');
    p.ell(32, 19, 11, 4, '#b07a34');
    p.line([[34, 17], [52, 2]], '#fff6dc', 2); p.poly([[40, 13], [56, 1], [60, 6], [46, 14]], '#e9eefc');
    p.eye(25, 44, 4.5); p.eye(40, 44, 4.5); p.ell(32, 53, 3.5, 2, '#140f3a', true);
    p.line([[18, 33], [17, 45]], '#ffffff', 1.5);
  },
  sparkite(p) {
    p.line([[32, 46], [42, 52], [34, 57], [46, 61], [56, 56]], '#5a4a6a', 1.2);
    for (const [x, y, c] of [[42, 52, '#ff5a7a'], [34, 57, '#4ad0c0'], [50, 59, '#ffd23f']]) { p.poly([[x - 5, y - 3], [x, y], [x - 5, y + 3]], c); p.poly([[x + 5, y - 3], [x, y], [x + 5, y + 3]], c); }
    p.poly([[32, 2], [32, 24], [10, 24]], '#ff5a7a'); p.poly([[32, 2], [54, 24], [32, 24]], '#ffd23f');
    p.poly([[10, 24], [32, 24], [32, 48]], '#4ad0c0'); p.poly([[32, 24], [54, 24], [32, 48]], '#7a6ae0');
    p.line([[32, 4], [32, 46]], '#6b4423', 1); p.line([[13, 24], [51, 24]], '#6b4423', 1);
    p.eye(25, 22, 4.2); p.eye(39, 22, 4.2); p.line([[28, 30], [32, 33], [36, 30]], '#3a1a30', 1.5);
  },
  rimeshell(p) {
    p.ell(30, 56, 24, 6, '#cbb8e8');
    p.line([[18, 54], [13, 38]], '#cbb8e8', 13, 11);
    p.ell(13, 34, 10, 9, '#cbb8e8');
    p.line([[9, 27], [5, 15]], '#cbb8e8', 2.5); p.line([[17, 27], [21, 15]], '#cbb8e8', 2.5);
    p.eye(5, 13, 3.6, '#164a8a'); p.eye(21, 13, 3.6, '#164a8a');
    p.ell(39, 38, 18, 18, '#7fd0f4');
    p.ell(41, 38, 12, 12, '#b8ecff'); p.ell(43, 39, 7, 7, '#7fd0f4'); p.ell(44, 40, 3, 3, '#e9fbff', true);
    for (const [a, b, c] of [[[30, 25], [31, 9], [39, 21]], [[42, 21], [52, 8], [52, 25]], [[53, 30], [63, 30], [56, 40]]]) p.poly([a, b, c], '#e9fbff');
    p.line([[8, 39], [12, 41], [16, 39]], '#4a3a6a', 1.2);
  },
  bramblehorn(p) {
    for (const x of [22, 30, 42, 50]) p.line([[x, 46], [x - 1, 60]], '#6e4b2e', 4.5);
    p.ell(38, 42, 17, 11, '#8a6238'); p.ell(52, 36, 5, 5, '#5da34a');
    p.line([[28, 40], [22, 26]], '#8a6238', 10, 8);
    for (const [x, y] of [[34, 34], [42, 31], [48, 35]]) p.ell(x, y, 6, 4, '#4f9d45');
    p.ell(19, 25, 9, 8, '#a2764a'); p.ell(12, 29, 7, 4.5, '#c9a46a'); p.ell(6, 28, 2, 2, '#1d1330', true);
    p.line([[20, 18], [14, 8], [6, 7]], '#5a3d24', 3, 1.5); p.line([[15, 10], [17, 2]], '#5a3d24', 2, 1);
    p.line([[24, 18], [33, 8], [44, 7]], '#5a3d24', 3, 1.5); p.line([[33, 9], [31, 1]], '#5a3d24', 2, 1);
    for (const [x, y] of [[6, 6], [17, 2], [31, 1], [45, 6], [38, 9]]) p.ell(x, y + 1, 3.5, 2.5, '#8ed05a');
    p.eye(19, 23, 3.2, '#4a1010', '#ffe980'); p.line([[14, 18], [23, 21]], '#5a3d24', 1.5);
  },
  gloomstump(p) {
    p.line([[16, 56], [6, 61]], '#5a4058', 6, 3); p.line([[48, 56], [58, 61]], '#5a4058', 6, 3);
    p.poly([[14, 60], [18, 24], [24, 28], [28, 18], [35, 27], [41, 16], [46, 28], [49, 24], [52, 60]], '#7a5672');
    p.line([[19, 36], [6, 26], [3, 14]], '#5a4058', 5, 2); p.line([[47, 36], [58, 26], [60, 12]], '#5a4058', 5, 2);
    for (const [x, y] of [[4, 12], [10, 24], [60, 10], [53, 25], [28, 17], [41, 15]]) p.ell(x, y, 4, 3, '#4fb08a');
    for (const x of [24, 33, 42]) p.line([[x, 50], [x - 1, 60]], '#5a4058', 1.5);
    p.ell(25, 39, 6, 5, '#2a1430', true); p.ell(41, 39, 6, 5, '#2a1430', true);
    p.ell(25, 40, 2.8, 2.8, '#c8ff6a', true); p.ell(41, 40, 2.8, 2.8, '#c8ff6a', true);
    p.poly([[23, 49], [29, 47], [33, 51], [37, 47], [43, 49], [39, 54], [27, 54]], '#2a1430', true);
  },
  shardback(p) {
    for (const x of [16, 28, 44, 54]) p.ell(x, 55, 6, 6, '#5b7a6a');
    for (const [a, b, c, col] of [[[24, 30], [26, 4], [34, 26], '#7ef0ee'], [[32, 26], [43, 2], [46, 28], '#b58bff'], [[44, 30], [60, 12], [54, 36], '#7ef0ee']]) p.poly([a, b, c], col);
    p.ell(38, 42, 22, 16, '#6c6a8c');
    p.poly([[30, 32], [40, 28], [46, 38], [36, 44]], '#8d8bb0');
    p.ell(38, 52, 22, 5, '#b9a878');
    p.ell(14, 40, 11, 10, '#7fa58c');
    p.eye(11, 37, 3.8, '#2a0f45', '#ffe980'); p.line([[5, 31], [17, 34]], '#44604f', 2);
    p.line([[5, 46], [12, 45], [18, 47]], '#33483c', 1.5);
  },
  titan(p) { DRAW.gearbug(p, { shell: '#8e5bb5', crown: true }); },
  stormcrag(p) {
    p.poly([[30, 44], [42, 44], [34, 53], [42, 53], [26, 64], [31, 55], [24, 55]], '#ffe14d', true);
    for (const [x, y, r] of [[18, 30, 13], [34, 21, 17], [48, 31, 13], [30, 36, 16], [42, 37, 13]]) p.ell(x, y, r, r * 0.85, '#66709e');
    p.ell(32, 18, 12, 8, '#8a93bd');
    p.ell(8, 48, 7, 7, '#8d8aa0'); p.ell(56, 48, 7, 7, '#8d8aa0');
    p.eye(25, 30, 4.4, '#4a1010', '#ffe14d'); p.eye(41, 30, 4.4, '#4a1010', '#ffe14d');
    p.line([[18, 22], [30, 27]], '#232f55', 2.5); p.line([[48, 22], [36, 27]], '#232f55', 2.5);
    p.line([[27, 41], [33, 38], [39, 41]], '#232f55', 2);
  },
};

const spriteCache = {};
function creatureSprite(sp, flip) {
  const key = sp + (flip ? '*' : '');
  if (spriteCache[key]) return spriteCache[key];
  const def = SPECIES[sp], p = new Pix(64, 64);
  if (def.dragon) drawDragon(p, def.dragon); else DRAW[def.art || sp](p, {});
  let cv = p.canvas();
  if (flip) {
    const f = document.createElement('canvas'); f.width = f.height = 64;
    const g = f.getContext('2d'); g.translate(64, 0); g.scale(-1, 1); g.drawImage(cv, 0, 0); cv = f;
  }
  return (spriteCache[key] = cv);
}

/* ---------- people (16x20) ---------- */
const LOOKS = {
  hero: { hair: '#6b3b1f', skin: '#f2c094', top: '#1f9e9a', trim: '#ff8c2e', legs: '#34406b', hat: null },
  mira: { hair: '#f1f1f8', skin: '#e8b48c', top: '#7b4cc4', trim: '#ffd23f', legs: '#4a2f7a', hat: '#5b36a0' },
  red: { hair: '#2a1a12', skin: '#c98a5e', top: '#c8463d', trim: '#ffe08a', legs: '#4a2a2a', hat: '#a02f2f' },
  blue: { hair: '#e0a93a', skin: '#f2c8a0', top: '#3f6fd1', trim: '#dff', legs: '#24345f', hat: null },
  green: { hair: '#8a3b12', skin: '#a86b45', top: '#4f9d45', trim: '#f4f0b0', legs: '#2f4a2a', hat: '#3c7a35' },
  pink: { hair: '#1d1726', skin: '#f2c094', top: '#d9619e', trim: '#fff', legs: '#5a2a48', hat: null },
  gray: { hair: '#c9c9d4', skin: '#d99f77', top: '#667089', trim: '#8ff6ff', legs: '#333a4d', hat: '#4b546e' },
};
const personCache = {};
function personSprite(look, dir, frame) {
  const key = look + dir + frame;
  if (personCache[key]) return personCache[key];
  const L = LOOKS[look], p = new Pix(16, 20); p.s = 1; p.ox = 0; p.oy = 0;
  const g = { fill(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) p.raw(x + i, y + j, c, true); } };
  const side = dir === 'left' || dir === 'right';
  const a = frame === 1 ? 1 : 0, b = frame === 3 ? 1 : 0;
  g.fill(5, 16, 2, 3 - a, L.legs); g.fill(9, 16, 2, 3 - b, L.legs);
  g.fill(4, 10, 8, 6, L.top); g.fill(3, 11, 1, 4, L.top); g.fill(12, 11, 1, 4, L.top);
  g.fill(3, 15, 1, 1, L.skin); g.fill(12, 15, 1, 1, L.skin);
  g.fill(4, 10, 8, 1, L.trim); if (dir === 'down') g.fill(7, 11, 2, 3, L.trim);
  if (dir === 'up') g.fill(5, 11, 6, 4, darker(L.top, 0.18));
  g.fill(4, 3, 8, 7, L.skin); g.fill(3, 4, 10, 5, L.skin);
  if (dir === 'up') { g.fill(3, 2, 10, 7, L.hair); }
  else {
    g.fill(3, 2, 10, 3, L.hair); g.fill(3, 4, 1, 3, L.hair); g.fill(12, 4, 1, 3, L.hair);
    if (dir === 'down') { g.fill(5, 6, 1, 2, '#1d1330'); g.fill(10, 6, 1, 2, '#1d1330'); }
    else { g.fill(5, 6, 1, 2, '#1d1330'); g.fill(9, 3, 4, 5, L.hair); }
  }
  if (L.hat) { g.fill(2, 3, 12, 2, L.hat); g.fill(4, 1, 8, 2, L.hat); g.fill(6, 0, 4, 1, L.hat); g.fill(4, 3, 8, 1, L.trim); }
  let cv = p.canvas();
  if (dir === 'right') {
    const f = document.createElement('canvas'); f.width = 16; f.height = 20;
    const c = f.getContext('2d'); c.translate(16, 0); c.scale(-1, 1); c.drawImage(cv, 0, 0); cv = f;
  }
  return (personCache[key] = cv);
}

/* ---------- tiles ---------- */
function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }

const THEMES = {
  meadow: { ground: '#7cc456', ground2: '#6db34b', path: '#e2c98c', grass: '#3f8f3a', wall: 'tree', leaf: '#2f7d43', trunk: '#7a4f2c', water: '#4aa8e0', flower: ['#ffd23f', '#ff7aa8', '#ffffff'], sky: ['#9fd8ff', '#c9ecff', '#e9f8ff'], hill: '#77b96a' },
  forest: { ground: '#4f9155', ground2: '#45834c', path: '#b9a06a', grass: '#2a6b38', wall: 'tree', leaf: '#1f5a46', trunk: '#4f3524', water: '#3a7fb5', flower: ['#d49bff', '#8ff6c8', '#fff'], sky: ['#5f8f9e', '#88b3b0', '#b8d8c4'], hill: '#33684d' },
  cave: { ground: '#6a5f7c', ground2: '#5f5571', path: '#9a8fae', grass: '#46b8b8', wall: 'rock', leaf: '#4a4060', trunk: '#332a46', water: '#2f6fa8', flower: ['#7ef0ee', '#b58bff', '#ff9ad5'], sky: ['#1d1638', '#2c2350', '#40336a'], hill: '#4a3c6e' },
  town: { ground: '#b8a48a', ground2: '#ad9980', path: '#d8cdb8', grass: '#8a9a4a', wall: 'house', leaf: '#b4553f', trunk: '#e8d9b8', water: '#4a9ac0', flower: ['#ffd23f', '#9aa0ae', '#ff8a5c'], sky: ['#f4b26a', '#f7cd8e', '#fbe6bc'], hill: '#a8745a' },
  peaks: { ground: '#dfe8f5', ground2: '#d0dced', path: '#aab8d0', grass: '#7f9fc4', wall: 'peak', leaf: '#6c7a9c', trunk: '#4c5877', water: '#6ab4e0', flower: ['#8fd8ff', '#c9b8ff', '#ffffff'], sky: ['#3f4a78', '#66709e', '#9aa4c8'], hill: '#5a6590' },
  tower: { ground: '#46365f', ground2: '#3e3056', path: '#8a3f6a', grass: '#7a5ab8', wall: 'brick', leaf: '#2b2142', trunk: '#1d1630', water: '#5a2f8a', flower: ['#ffb84d', '#ff6a8a', '#b58bff'], sky: ['#12091f', '#231238', '#3b1d55'], hill: '#1f1233' },
};

const tileCache = {};
function tile(theme, kind, v = 0) {
  const key = theme + kind + v;
  if (tileCache[key]) return tileCache[key];
  const T = THEMES[theme], c = document.createElement('canvas'); c.width = c.height = 16;
  const g = c.getContext('2d'), r = rng(kind.length * 977 + v * 131 + theme.length * 7 + kind.charCodeAt(0));
  const R = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  const speck = (col, n) => { for (let i = 0; i < n; i++) R(r() * 15 | 0, r() * 15 | 0, 1 + (r() * 2 | 0), 1, col); };
  R(0, 0, 16, 16, T.ground); speck(T.ground2, 14);
  if (kind === 'path') { R(0, 0, 16, 16, T.path); speck(darker(T.path, 0.12), 10); speck(lighter(T.path, 0.25), 5); }
  if (kind === 'grass') {
    for (let y = 2; y < 16; y += 5) for (let x = (y % 2) * 2; x < 16; x += 5) {
      R(x + 1, y, 1, 4, T.grass); R(x, y + 2, 1, 2, T.grass); R(x + 2, y + 1, 1, 3, lighter(T.grass, 0.2)); R(x, y + 4, 4, 1, darker(T.grass));
    }
  }
  if (kind === 'flower') { const col = T.flower[v % T.flower.length]; for (const [x, y] of [[3, 4], [10, 10]]) { R(x, y - 1, 2, 4, col); R(x - 1, y, 4, 2, col); R(x, y, 2, 2, '#ffb01f'); } }
  if (kind === 'water') {
    R(0, 0, 16, 16, T.water); const o = v * 4;
    for (let y = 3; y < 16; y += 6) for (let x = 0; x < 16; x += 8) R((x + o + y) % 16, y, 4, 1, lighter(T.water, 0.35));
  }
  if (kind === 'wall') {
    if (T.wall === 'tree') {
      R(6, 11, 4, 5, T.trunk);
      for (const [y, w] of [[1, 4], [3, 8], [5, 12], [8, 14], [11, 10]]) R(8 - w / 2, y, w, 3, T.leaf);
      R(5, 4, 3, 2, lighter(T.leaf, 0.22)); R(3, 8, 3, 2, lighter(T.leaf, 0.15)); R(9, 10, 4, 2, darker(T.leaf));
    } else if (T.wall === 'rock' || T.wall === 'peak') {
      const col = T.wall === 'peak' ? T.leaf : lighter(T.leaf, 0.08);
      R(2, 6, 12, 10, col); R(4, 3, 8, 4, col); R(6, 1, 4, 3, col); R(4, 4, 3, 5, lighter(col, 0.2)); R(10, 8, 4, 8, darker(col));
      if (T.wall === 'peak') { R(6, 1, 4, 3, '#fff'); R(4, 3, 8, 2, '#fff'); R(5, 5, 2, 2, '#fff'); }
      else if (v % 3 === 0) { R(7, 6, 2, 5, '#7ef0ee'); R(6, 8, 4, 2, '#b8fffd'); }
    } else if (T.wall === 'house') {
      const roof = [T.leaf, '#4f7aa8', '#5f8a55'][v % 3]; R(0, 0, 16, 16, T.trunk); R(0, 0, 16, 7, roof); for (let x = 0; x < 16; x += 4) R(x, 1, 1, 6, darker(T.leaf)); R(0, 6, 16, 1, darker(T.leaf, 0.5));
      if (v % 2) { R(5, 9, 6, 5, '#5a3d24'); R(6, 10, 4, 3, '#ffe08a'); } else { R(5, 9, 6, 7, '#7a4f2c'); R(9, 12, 1, 1, '#ffd23f'); }
    } else {
      R(0, 0, 16, 16, T.leaf); for (let y = 0; y < 16; y += 4) { R(0, y, 16, 1, T.trunk); R((y % 8) ? 4 : 12, y, 1, 4, T.trunk); }
      if (v % 4 === 0) { R(7, 6, 2, 5, '#e8d9b8'); R(7, 3, 2, 3, '#ffb84d'); R(7, 4, 2, 1, '#fff3a0'); }
    }
  }
  return (tileCache[key] = c);
}

/* ---------- battle backdrop ---------- */
const bgCache = {};
function battleBg(theme) {
  if (bgCache[theme]) return bgCache[theme];
  const T = THEMES[theme], c = document.createElement('canvas'); c.width = 320; c.height = 216;
  const g = c.getContext('2d'), r = rng(theme.length * 31 + 5);
  T.sky.forEach((col, i) => { g.fillStyle = col; g.fillRect(0, i * 18, 320, 20); });
  if (theme === 'cave' || theme === 'tower') for (let i = 0; i < 50; i++) { g.fillStyle = T.flower[i % 3]; g.fillRect(r() * 320 | 0, r() * 44 | 0, 1, 1); }
  g.fillStyle = T.hill;
  for (let x = 0; x < 320; x += 2) { const h = 14 + Math.sin(x / 37) * 9 + Math.sin(x / 13) * 4; g.fillRect(x, 58 - h, 2, h); }
  g.fillStyle = T.ground; g.fillRect(0, 56, 320, 160);
  g.fillStyle = T.ground2; for (let i = 0; i < 260; i++) g.fillRect(r() * 320 | 0, 58 + r() * 70 | 0, 3, 1);
  const plat = (x, y, rx, ry) => {
    for (const [dy, col] of [[3, darker(T.path, 0.35)], [0, T.path], [-1, lighter(T.path, 0.18)]]) {
      g.fillStyle = col; const k = dy === -1 ? 0.75 : 1;
      for (let j = -ry; j <= ry; j++) { const w = Math.round(rx * k * Math.sqrt(1 - (j / ry) ** 2)); g.fillRect(x - w, y + j * (dy === -1 ? 0.7 : 1) + dy, w * 2, 1); }
    }
  };
  plat(246, 105, 48, 9); plat(74, 105, 48, 9);
  return (bgCache[theme] = c);
}
