/* Overworld: map building, walking, encounters. */
'use strict';
const MW = 40, MH = 26;
const PATHS = [
  [[4, 20], [14, 20], [14, 7], [26, 7], [26, 19], [35, 19], [35, 6]],
  [[4, 5], [13, 5], [13, 18], [24, 18], [24, 6], [35, 6], [35, 20]],
  [[4, 13], [11, 13], [11, 5], [23, 5], [23, 20], [33, 20], [33, 9]],
  [[5, 21], [5, 6], [17, 6], [17, 19], [29, 19], [29, 6], [36, 6]],
  [[4, 22], [15, 22], [15, 14], [6, 14], [6, 5], [28, 5], [28, 19], [36, 19]],
  [[19, 23], [6, 23], [6, 14], [30, 14], [30, 5], [19, 5]],
];
// alcoves of tall grass: [index along the path, side]
const ALCOVES = [[0.17, 1], [0.38, -1], [0.62, 1], [0.84, -1]];

function buildMap(ci) {
  const way = PATHS[ci], path = [];
  for (let i = 0; i < way.length - 1; i++) {
    let [x, y] = way[i]; const [bx, by] = way[i + 1];
    const dx = Math.sign(bx - x), dy = Math.sign(by - y);
    while (x !== bx || y !== by) { path.push([x, y, dx, dy]); x += dx; y += dy; }
  }
  path.push([...way[way.length - 1], 0, -1]);
  const grid = Array.from({ length: MH }, () => Array(MW).fill('wall'));
  const set = (x, y, k) => { if (x > 0 && y > 0 && x < MW - 1 && y < MH - 1) grid[y][x] = k; };
  const R = rng(1000 + ci * 37);
  for (const [x, y] of path) for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (grid[y + j]?.[x + i] === 'wall') set(x + i, y + j, 'ground');
  for (const [x, y] of path) for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) set(x + i, y + j, 'path');
  const at = f => path[clamp(Math.round(f * (path.length - 1)), 0, path.length - 1)];
  for (const [f, side] of ALCOVES) {
    const [x, y, dx, dy] = at(f);
    let px = -dy * side, py = dx * side;
    if (x + px * 6 < 2 || x + px * 6 > MW - 3 || y + py * 6 < 2 || y + py * 6 > MH - 3) { px = -px; py = -py; }
    const cx = x + px * 4, cy = y + py * 4;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (grid[cy + j]?.[cx + i] !== 'path') set(cx + i, cy + j, 'grass');
  }
  for (let y = 1; y < MH - 1; y++) for (let x = 1; x < MW - 1; x++) {
    if (grid[y][x] === 'ground' && R() < 0.1) grid[y][x] = 'flower';
    if (grid[y][x] === 'wall' && R() < 0.09 && ci !== 3 && ci !== 5) {
      // ponds only in solid scenery, never next to walkable ground
      const solid = [-1, 0, 1].every(j => [-1, 0, 1].every(i => ['wall', 'water'].includes(grid[y + j]?.[x + i])));
      if (solid) grid[y][x] = 'water';
    }
  }
  // distance along the path for every walkable tile
  const prog = grid.map((row, y) => row.map((k, x) => {
    if (k === 'wall' || k === 'water') return -1;
    let best = 0, bd = 1e9;
    path.forEach(([px, py], i) => { const d = (px - x) ** 2 + (py - y) ** 2; if (d < bd) { bd = d; best = i; } });
    return best;
  }));
  const ch = CHAPTERS[ci], n = ch.trainers.length;
  const trainers = ch.trainers.map((t, i) => {
    const idx = Math.round(((i + 1) / (n + 1) + 0.02) * (path.length - 1));
    const [x, y, dx, dy] = path[idx];
    let tx = x + (dy ? -1 : 0), ty = y + (dx ? -1 : 0);
    if (grid[ty][tx] === 'wall') { tx = x; ty = y; }
    return { i, idx, x: tx, y: ty, name: t[0], look: t[1], team: t[2], line: t[3] };
  });
  const [ex, ey] = path[path.length - 1];
  const [sx, sy] = path[0];
  return { ci, grid, prog, path, trainers, boss: { x: ex, y: ey, idx: path.length - 3 }, start: { x: sx, y: sy }, mira: { x: sx + 1, y: sy - 1 } };
}

const Scene = { mode: 'title', map: null, px: 0, py: 0, fx: 0, fy: 0, dir: 'down', moving: false, mt: 0, busy: false, steps: 0, grassCool: 0, portal: false };

const chapterState = () => (G.done[G.chapter] ||= { trainers: [], boss: false });
const walkable = (x, y) => {
  const m = Scene.map, k = m.grid[y]?.[x];
  if (!k || k === 'wall' || k === 'water') return false;
  if (m.trainers.some(t => t.x === x && t.y === y)) return false;
  if (x === m.boss.x && y === m.boss.y && !chapterState().boss) return false;
  if (x === m.mira.x && y === m.mira.y) return false;
  return true;
};

function enterChapter(ci, pos) {
  G.chapter = ci;
  Scene.map = buildMap(ci);
  const s = pos || Scene.map.start;
  Scene.px = Scene.fx = s.x; Scene.py = Scene.fy = s.y;
  Scene.moving = false; Scene.busy = false; Scene.dir = 'down'; Scene.mode = 'world'; Scene.grassCool = 3;
  Sound.music('field', [0, -3, -5, 2, -2, -7][ci]);
}

function worldHud() {
  document.querySelector('.worldhud')?.remove();
  if (!Scene.map) return;
  const ch = CHAPTERS[G.chapter], st = chapterState();
  const goal = st.boss ? 'Walk into the glowing portal' : st.trainers.length < ch.trainers.length ? `Duel the spellers: ${st.trainers.length}/${ch.trainers.length}` : `Face ${SPECIES[ch.boss].name}!`;
  const h = el('div', 'worldhud', `<div class="place"><b>${ch.name}</b><span>${goal}</span></div>
    <button type="button" tabindex="-1">Menu (Esc)</button><div class="tip">Arrows or WASD to walk · Enter to talk</div>`);
  h.querySelector('button').onclick = () => { if (!Scene.busy) worldMenu(); };
  UI().appendChild(h);
}

function startWalking() {
  worldHud();
  const off = pushKeys(e => {
    if (Scene.busy) return;
    if (e.key === 'Escape' || e.key.toLowerCase() === 'm') worldMenu();
    else if (e.key === 'Enter' || e.key === ' ') interact();
    else { // one step even for a very short tap
      const d = DIRS.find(([codes]) => codes.includes(e.code)); if (d && !Scene.moving) tryStep(d);
    }
  });
  Scene.offKeys = off;
}
const DIRS = [[['ArrowUp', 'KeyW'], 'up', 0, -1], [['ArrowDown', 'KeyS'], 'down', 0, 1], [['ArrowLeft', 'KeyA'], 'left', -1, 0], [['ArrowRight', 'KeyD'], 'right', 1, 0]];
function tryStep([, dir, dx, dy]) {
  Scene.dir = dir;
  if (walkable(Scene.px + dx, Scene.py + dy)) {
    Scene.fx = Scene.px; Scene.fy = Scene.py; Scene.px += dx; Scene.py += dy; Scene.moving = true; Scene.mt = 0;
  }
}

async function worldMenu() {
  if (Scene.busy) return;
  await busy(async () => {
    const c = await menu([
      { label: 'Keep exploring', value: 'go' },
      { label: 'My dragons', sub: `${G.party.length} on your team`, value: 'team' },
      { label: 'Sound', sub: Opts.music ? 'Music is on' : 'Music is off', value: 'music' },
      { label: 'Quit to title', sub: 'Your progress is saved', value: 'quit' },
    ], { title: `${G.seals.length} of 5 seals`, cls: 'center', cancel: 'go' });
    if (c === 'team') {
      const i = await menu([...G.party.slice(0, 8).map((m, i) => ({ label: `${monName(m)}${i === G.active ? ' ★' : ''}`, sub: `Lv ${m.lv} · ${EL_NAME[SPECIES[m.sp].el]}${EVOLVE[m.sp] ? ` · grows at ${EVOLVE[m.sp][1]}` : ''}`, value: i })), { label: 'Back', value: -1 }],
        { title: 'Pick who goes first (★)', cls: 'center grid', cancel: -1 });
      if (i >= 0) { G.active = i; saveGame(); }
    }
    if (c === 'music') { Opts.music = !Opts.music; Sound.set('music', Opts.music); saveOpts(); }
    if (c === 'quit') { saveGame(); showTitle(); }
  });
}

async function interact() {
  const d = DIRS.find(x => x[1] === Scene.dir), x = Scene.px + d[2], y = Scene.py + d[3], m = Scene.map, st = chapterState();
  const near = o => (o.x === x && o.y === y) || Math.abs(o.x - Scene.px) + Math.abs(o.y - Scene.py) === 1;
  if (near(m.mira)) { await busy(async () => { await talk(CHAPTERS[G.chapter].intro); }); return; }
  const t = m.trainers.find(near);
  if (t) {
    if (st.trainers.includes(t.i)) await busy(() => say(t.name, 'What a duel! Keep practising, speller.'));
    else await busy(() => duelTrainer(t));
    return;
  }
  if (!st.boss && near(m.boss)) await busy(() => meetBoss());
}

async function busy(fn) {
  Scene.busy = true; held.clear();
  document.querySelector('.worldhud')?.remove();
  await fn();
  if (Scene.mode === 'world') { Scene.busy = false; worldHud(); }
}

async function fight(cfg) {
  const r = await battle(cfg);
  Scene.mode = 'world';
  Sound.music('field', [0, -3, -5, 2, -2, -7][G.chapter]);
  return r;
}

async function duelTrainer(t) {
  await say(t.name, t.line);
  const ch = CHAPTERS[G.chapter];
  const r = await fight({ id: `c${G.chapter}t${t.i}`, kind: 'trainer', level: ch.level, theme: ch.theme, foes: t.team, foeLv: ch.lv + t.i, mult: 1 - 0.035 * t.i, opener: `${t.name} wants to duel!` });
  if (r === 'win') {
    chapterState().trainers.push(t.i); saveGame();
    await say(t.name, chapterState().trainers.length === ch.trainers.length ? `Amazing! ${SPECIES[ch.boss].name} is waiting at the end of the path.` : 'Great spelling! On you go.');
  } else await tryAgain();
}

async function tryAgain() {
  await say('Keeper Mira', 'Every great speller loses a duel sometimes. Your team is rested. Take a breath and try again, {name}. I will give you a little more time.');
  const m = Scene.map;
  Scene.px = Scene.fx = m.start.x; Scene.py = Scene.fy = m.start.y; Scene.moving = false; saveGame();
}

async function meetBoss() {
  const ch = CHAPTERS[G.chapter], st = chapterState();
  if (st.trainers.length < ch.trainers.length) return say(SPECIES[ch.boss].name, `Come back after you have dueled all ${ch.trainers.length} spellers on the path.`);
  await say(SPECIES[ch.boss].name, ch.bossLine);
  if (ch.boss === 'vexnor') return finale();
  const r = await fight({ id: `c${G.chapter}boss`, kind: 'boss', level: ch.level, theme: ch.theme, foes: [ch.boss], foeLv: ch.lv + 5, mult: 0.9, opener: `Guardian ${SPECIES[ch.boss].name} attacks!` });
  if (r !== 'win') return tryAgain();
  st.boss = true; if (!G.seals.includes(ch.seal)) G.seals.push(ch.seal);
  G.unlocked = Math.max(G.unlocked, G.chapter + 1); saveGame();
  Sound.fx('evolve');
  await popup(`<b>★ ${ch.seal} ★</b><br>${G.seals.length} of 5 seals`, 2600);
  await say('Keeper Mira', ch.reward);
  await say('Keeper Mira', 'A portal to the next land has opened. Step into it when you are ready.');
}

async function arrived() {
  const m = Scene.map, st = chapterState(), ch = CHAPTERS[G.chapter];
  G.pos = { x: Scene.px, y: Scene.py };
  if (++Scene.steps % 2 === 0) Sound.fx('step');
  if (st.boss && Math.abs(Scene.px - m.boss.x) + Math.abs(Scene.py - m.boss.y) <= 0) {
    const next = G.chapter + 1;
    if (next < CHAPTERS.length) await busy(async () => { Sound.fx('heal'); await nextChapter(next); });
    return;
  }
  const p = m.prog[Scene.py][Scene.px];
  const t = m.trainers.find(t => !st.trainers.includes(t.i) && p >= t.idx - 1);
  if (t) { await busy(async () => { await popup('!', 500); await duelTrainer(t); }); return; }
  if (!st.boss && p >= m.boss.idx - 1) {
    await busy(async () => {
      await meetBoss();
      // step back so the guardian does not speak again at once
      if (Scene.mode === 'world' && !chapterState().boss && st.trainers.length < ch.trainers.length) { Scene.px = Scene.fx = m.path[m.boss.idx - 4][0]; Scene.py = Scene.fy = m.path[m.boss.idx - 4][1]; }
    });
    return;
  }
  if (m.grid[Scene.py][Scene.px] === 'grass') {
    if (Scene.grassCool > 0) Scene.grassCool--;
    else if (Math.random() < 0.13) {
      Scene.grassCool = 6;
      await busy(async () => {
        const r = await fight({ id: `c${G.chapter}wild`, kind: 'wild', level: ch.level, theme: ch.theme, foes: [pick(ch.wild)], foeLv: ch.lv });
        if (r === 'lose') await tryAgain();
      });
    }
  }
}

async function nextChapter(ci) {
  enterChapter(ci); Scene.busy = true; G.pos = null; saveGame();
  await popup(`<b>${CHAPTERS[ci].name}</b><br>Typing level ${ci + 1}: ${LEVELS[ci].name}`, 2400);
  await talk(CHAPTERS[ci].intro);
}

function updateWorld(dt) {
  if (Scene.mode !== 'world' || !Scene.map) return;
  if (Scene.moving) {
    Scene.mt += dt * 6.5;
    if (Scene.mt >= 1) { Scene.moving = false; Scene.fx = Scene.px; Scene.fy = Scene.py; arrived(); }
  }
  if (!Scene.moving && !Scene.busy) {
    const d = DIRS.find(([codes]) => codes.some(c => held.has(c)));
    if (d) tryStep(d);
  }
}

function drawWorld(g, now) {
  const m = Scene.map; if (!m) return;
  const ch = CHAPTERS[m.ci], th = ch.theme, st = chapterState();
  const t = Scene.moving ? clamp(Scene.mt, 0, 1) : 1;
  const hx = (Scene.fx + (Scene.px - Scene.fx) * t) * 16, hy = (Scene.fy + (Scene.py - Scene.fy) * t) * 16;
  const cx = Math.round(clamp(hx - 152, 0, MW * 16 - 320)), cy = Math.round(clamp(hy - 100, 0, MH * 16 - 216));
  const anim = Math.floor(now / 500) % 4;
  for (let y = Math.floor(cy / 16); y <= Math.floor((cy + 216) / 16); y++)
    for (let x = Math.floor(cx / 16); x <= Math.floor((cx + 320) / 16); x++) {
      const k = m.grid[y]?.[x]; if (!k) continue;
      const v = k === 'water' ? anim : (x * 7 + y * 13) % 12;
      g.drawImage(tile(th, k, v), x * 16 - cx, y * 16 - cy);
    }
  const things = [];
  things.push({ y: m.mira.y * 16, draw: () => g.drawImage(personSprite('mira', 'down', 0), m.mira.x * 16 - cx, m.mira.y * 16 - cy - 5) });
  for (const tr of m.trainers) things.push({ y: tr.y * 16, draw: () => {
    g.drawImage(personSprite(tr.look, 'down', 0), tr.x * 16 - cx, tr.y * 16 - cy - 5);
    if (!st.trainers.includes(tr.i)) { g.fillStyle = '#fff'; g.fillRect(tr.x * 16 - cx + 5, tr.y * 16 - cy - 17, 6, 11); g.fillStyle = '#d6303a'; g.fillRect(tr.x * 16 - cx + 7, tr.y * 16 - cy - 15, 2, 5); g.fillRect(tr.x * 16 - cx + 7, tr.y * 16 - cy - 9, 2, 2); }
  } });
  const bx = m.boss.x * 16 - cx, by = m.boss.y * 16 - cy;
  if (st.boss) things.push({ y: -1, draw: () => {
    if (ch.boss === 'vexnor') return;
    for (let i = 4; i >= 0; i--) { g.fillStyle = ['#fff', '#8ff6ff', '#c58bff', '#7a4ad0', '#3b2070'][i]; g.beginPath(); g.ellipse(bx + 8, by + 6, 3 + i * 2.5 + Math.sin(now / 200 + i), 5 + i * 3, 0, 0, 7); g.fill(); }
  } });
  else things.push({ y: m.boss.y * 16, draw: () => g.drawImage(creatureSprite(ch.boss), bx - 16, by - 30 + Math.round(Math.sin(now / 400) * 2), 48, 48) });
  things.push({ y: hy, draw: () => {
    const frame = Scene.moving ? (Scene.steps % 2 ? 1 : 3) : 0;
    g.drawImage(personSprite('hero', Scene.dir, Scene.moving && t > 0.5 ? 0 : frame), Math.round(hx) - cx, Math.round(hy) - cy - 5);
    if (m.grid[Scene.py][Scene.px] === 'grass') g.drawImage(tile(th, 'grass', 0), 0, 9, 16, 7, Math.round(hx) - cx, Math.round(hy) - cy + 9, 16, 7);
  } });
  things.sort((a, b) => a.y - b.y).forEach(o => o.draw());
  if (th === 'peaks' || th === 'tower') for (let i = 0; i < 40; i++) {
    g.fillStyle = th === 'peaks' ? '#fff' : '#ffb84d';
    g.fillRect((i * 83 + now / (th === 'peaks' ? 30 : 90)) % 320, (i * 47 + (th === 'peaks' ? now / 22 : -now / 60) % 216 + 216) % 216, 1, 1);
  }
}
