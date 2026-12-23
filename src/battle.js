/* Turn-based typing battles. */
'use strict';
const KIND = {
  quick:  { dmg: 1,   tag: 'Quick: short spell' },
  strong: { dmg: 2,   tag: 'Strong: longer spell' },
  mega:   { dmg: 3.6, tag: 'Mega: longest spell' },
};
const maxHp = m => 100 + m.lv * 8;
const xpNeed = lv => 20 + lv * 5;
const newMon = (sp, lv) => ({ sp, lv, xp: 0 });
const monName = m => SPECIES[m.sp].name;

let B = null; // what the canvas draws during a battle

function addXp(m, amount) {
  const events = [];
  m.xp += amount;
  while (m.xp >= xpNeed(m.lv)) { m.xp -= xpNeed(m.lv); m.lv++; events.push({ type: 'level', lv: m.lv }); }
  const ev = EVOLVE[m.sp];
  if (ev && m.lv >= ev[1]) { events.push({ type: 'evolve', from: m.sp, to: ev[0] }); m.sp = ev[0]; }
  return events;
}

/*
 cfg: { id, kind: 'wild'|'trainer'|'boss'|'arena', level, theme, foes: [species], foeLv, mult, party (optional), rewards (bool) }
 resolves 'win' | 'lose' | 'run' | 'caught'
*/
async function battle(cfg) {
  const party = cfg.party || G.party;
  const hp = party.map(maxHp);
  let active = Math.min(cfg.party ? 0 : G.active, party.length - 1);
  let potions = 2, turn = 0, result = null;
  const losses = (G?.losses?.[cfg.id]) || 0;
  const mercy = 1 + 0.2 * Math.min(losses, 3);
  const mult = (cfg.mult || 1) * mercy;
  const hitsToFaint = { wild: 5, trainer: 4.5, boss: 5, arena: 4 }[cfg.kind];

  abandonBattleUI();
  Sound.fx('encounter');
  Sound.music(cfg.kind === 'boss' ? 'boss' : 'battle');
  B = { theme: cfg.theme, t: performance.now(), fx: [], shake: 0, foe: null, me: null, intro: performance.now() };
  Scene.mode = 'battle';

  const hud = el('div', 'hud');
  const foeCard = el('div', 'card foe'), myCard = el('div', 'card me');
  const msg = el('div', 'battle-msg');
  hud.append(foeCard, myCard, msg); UI().appendChild(hud);

  let foe;
  const makeFoe = i => {
    const sp = cfg.foes[i];
    const units = cfg.kind === 'arena' ? (SPECIES[sp].boss ? 14 : 6) : SPECIES[sp].boss ? (sp === 'vexnor' ? 40 : 22) : cfg.kind === 'trainer' ? (cfg.foes.length > 1 ? 8 : 11) : 6;
    return { sp, lv: cfg.foeLv, max: units, hp: units };
  };
  const card = (node, m, cur, max, you) => {
    const S = SPECIES[m.sp], pct = clamp(100 * cur / max, 0, 100);
    node.innerHTML = `<div class="nm"><b>${S.name}</b><span>Lv ${m.lv}</span></div>
      <div class="meta"><em style="background:${EL_COLOR[S.el]}">${EL_NAME[S.el]}</em><div class="hp"><i class="${pct < 25 ? 'low' : pct < 55 ? 'mid' : ''}" style="width:${pct}%"></i></div></div>
      ${you ? `<div class="sub"><span>HP ${Math.ceil(cur)}/${max}</span><span class="xp"><i style="width:${100 * m.xp / xpNeed(m.lv)}%"></i></span></div>` : ''}`;
  };
  const paint = () => {
    card(foeCard, foe, foe.hp, foe.max, false);
    card(myCard, party[active], hp[active], maxHp(party[active]), true);
  };
  const tell = async (text, ms = 1100) => { msg.textContent = fill(text); msg.classList.add('on'); await sleep(ms); msg.classList.remove('on'); };

  let foeIndex = 0;
  foe = makeFoe(0);
  B.foe = { sp: foe.sp, t: performance.now() }; B.me = { sp: party[active].sp, t: performance.now() };
  paint();
  await tell(cfg.kind === 'wild' ? `${monName(foe)} jumps out of the grass!` : cfg.opener || `${monName(foe)} is ready to duel!`, 1200);
  await tell(`${monName(party[active])} steps up!`, 800);

  const strikeFoe = async (dmg, element) => {
    await animate(element, 'foe');
    foe.hp = Math.max(0, foe.hp - dmg); paint();
  };
  const foeStrikes = async (text) => {
    await tell(text, 500);
    await animate(SPECIES[foe.sp].el, 'me');
    hp[active] = Math.max(0, hp[active] - Math.ceil(maxHp(party[active]) / hitsToFaint));
    paint(); await sleep(450);
  };

  while (!result) {
    const me = party[active];
    const charging = foe && SPECIES[foe.sp].boss && turn > 0 && turn % 3 === 0;
    let acted = true;
    if (charging) {
      await tell(`${monName(foe)} is charging a huge attack!`, 900);
      const text = phrase(cfg.level, 'shield');
      const r = await typeChallenge({ text, limit: timeLimit(text, cfg.level, mult), label: 'SHIELD SPELL! Block the attack!', tone: 'danger' });
      record(cfg.level, r);
      if (r.success) { Sound.fx('success'); await tell('Blocked! The magic bounces back!', 500); await strikeFoe(1, 'star'); }
      else { Sound.fx('fail'); await foeStrikes(`Too slow! ${monName(foe)} strikes!`); }
    } else {
      const S = SPECIES[me.sp];
      const moves = MOVES[S.el].map(([name, k]) => ({ label: name, sub: KIND[k].tag, value: k, name }));
      const extra = [];
      if (cfg.kind === 'wild') extra.push({ label: 'Befriend', sub: foe.hp <= foe.max / 2 ? 'Catch it!' : 'Weaken it first', value: 'catch', disabled: foe.hp > foe.max / 2 });
      extra.push({ label: 'Heal', sub: `${potions} left`, value: 'heal', disabled: potions <= 0 || hp[active] >= maxHp(me) });
      if (party.length > 1) extra.push({ label: 'Swap', sub: 'Change partner', value: 'swap', disabled: !party.some((m, i) => i !== active && hp[i] > 0) });
      if (cfg.kind === 'wild') extra.push({ label: 'Run', sub: 'Leave', value: 'run' });
      if (cfg.kind === 'arena') extra.push({ label: 'Stop', sub: 'End run', value: 'run' });
      extra.push({ label: 'Pause', sub: 'or Esc', value: 'pause' });
      const choice = await menu([...moves, ...extra], { title: `Choose a spell for ${S.name}`, cls: 'moves', cancel: 'pause' });

      if (choice === 'pause') {
        const p = await menu([{ label: 'Keep battling', value: 'go' }, { label: 'Quit to title', sub: 'This battle starts over next time', value: 'quit' }], { title: 'Paused', cls: 'center', cancel: 'go' });
        if (p === 'quit') { saveGame(); showTitle(); return new Promise(() => {}); }
        acted = false;
      } else if (choice === 'run') result = 'run';
      else if (choice === 'swap') {
        const i = await menu([...party.map((m, i) => ({ label: monName(m), sub: `Lv ${m.lv} · ${EL_NAME[SPECIES[m.sp].el]} · HP ${Math.ceil(hp[i])}`, value: i, disabled: i === active || hp[i] <= 0 })), { label: 'Back', value: -1 }], { title: 'Who goes in?', cls: 'center grid', cancel: -1 });
        if (i >= 0) { active = i; if (!cfg.party) G.active = i; B.me = { sp: party[i].sp, t: performance.now() }; paint(); await tell(`${monName(party[i])} steps up!`, 700); }
        acted = false;
      } else if (choice === 'heal') {
        const text = fill(pick(HEAL_BY_LEVEL[cfg.level]));
        const r = await typeChallenge({ text, limit: timeLimit(text, cfg.level, mult * 1.15), label: 'Healing spell', tone: 'heal' });
        record(cfg.level, r);
        if (r.success) { potions--; Sound.fx('heal'); sparkle('me', '#8ff6a0'); hp[active] = Math.min(maxHp(me), hp[active] + maxHp(me) * 0.45); paint(); await tell(`${monName(me)} feels better!`, 900); }
        else { Sound.fx('fail'); await foeStrikes(`The spell fizzled! ${monName(foe)} attacks!`); }
      } else if (choice === 'catch') {
        const text = fill(pick(BIND_BY_LEVEL[cfg.level]));
        const r = await typeChallenge({ text, limit: timeLimit(text, cfg.level, mult * 1.1), label: `Friendship spell for ${monName(foe)}`, tone: 'heal' });
        record(cfg.level, r, 'strong');
        if (r.success) {
          Sound.fx('catch'); B.foe.caught = performance.now(); await sleep(1100);
          const have = party.find(m => m.sp === foe.sp);
          if (have) { await tell(`You already have a ${monName(foe)}. ${monName(have)} learns from its friend! (+XP)`, 1700); await levelUps(have, addXp(have, 40)); }
          else { party.push(newMon(foe.sp, Math.max(cfg.foeLv, party[0].lv - 2))); await tell(`${monName(foe)} joined your team!`, 1500); }
          result = 'caught';
        } else { Sound.fx('fail'); await foeStrikes(`It broke free! ${monName(foe)} attacks!`); }
      } else {
        const move = moves.find(m => m.value === choice);
        const text = phrase(cfg.level, choice);
        const r = await typeChallenge({ text, limit: timeLimit(text, cfg.level, mult), label: `${move.label}! Type the spell`, tone: S.el });
        record(cfg.level, r, choice);
        if (r.success) {
          let dmg = KIND[choice].dmg, notes = [];
          if (r.errors === 0) { dmg *= 1.25; notes.push('Perfect spelling!'); }
          if (r.ms < r.limit * 0.5) { dmg *= 1.15; notes.push('Super fast!'); }
          if (BEATS[S.el] === SPECIES[foe.sp].el) { dmg *= 1.4; notes.push(`${EL_NAME[S.el]} beats ${EL_NAME[SPECIES[foe.sp].el]}!`); }
          else if (BEATS[SPECIES[foe.sp].el] === S.el) { dmg *= 0.75; notes.push('Not very strong here.'); }
          dmg *= clamp(1 + (me.lv - cfg.foeLv) * 0.035, 0.85, 1.35);
          Sound.fx('success');
          const done = tell(notes.join(' ') || `${S.name} used ${move.label}!`, 900);
          await strikeFoe(dmg, S.el); await done;
        } else { Sound.fx('fail'); await foeStrikes(`Too slow! ${monName(foe)} attacks!`); }
      }
    }
    if (!acted) continue;
    turn++;

    if (!result && foe.hp <= 0) {
      Sound.fx('faint'); B.foe.faint = performance.now(); await sleep(700);
      await tell(`${monName(foe)} is worn out!`, 800);
      if (cfg.rewards !== false) {
        const gain = { wild: 22, trainer: cfg.foes.length > 1 ? 24 : 40, boss: SPECIES[foe.sp].boss ? 120 : 40, arena: 0 }[cfg.kind];
        const me2 = party[active];
        for (let i = 0; i < party.length; i++) if (i !== active) { const ev = addXp(party[i], Math.round(gain * 0.5)); if (ev.some(x => x.type === 'evolve')) await levelUps(party[i], ev, tell); }
        const before = maxHp(me2);
        await tell(`${monName(me2)} gained ${gain} XP!`, 800);
        await levelUps(me2, addXp(me2, gain), tell);
        hp[active] += maxHp(me2) - before; B.me.sp = me2.sp; paint();
      }
      foeIndex++; turn = 0;
      if (foeIndex < cfg.foes.length) { foe = makeFoe(foeIndex); B.foe = { sp: foe.sp, t: performance.now() }; paint(); await tell(`Here comes ${monName(foe)}!`, 900); }
      else result = 'win';
    }
    if (!result && hp[active] <= 0) {
      Sound.fx('faint'); B.me.faint = performance.now(); await sleep(700);
      await tell(`${monName(party[active])} needs a rest!`, 1000);
      const next = party.findIndex((m, i) => hp[i] > 0);
      if (next >= 0) { active = next; B.me = { sp: party[next].sp, t: performance.now() }; paint(); await tell(`${monName(party[next])} steps up!`, 800); }
      else result = 'lose';
    }
  }

  if (G && !cfg.party) {
    G.losses ||= {};
    if (result === 'lose') G.losses[cfg.id] = losses + 1; else delete G.losses[cfg.id];
    saveGame();
  }
  if (result === 'win') { Sound.fx('victory'); await tell('You won the duel!', 1500); }
  hud.remove(); B = null; Scene.mode = 'world';
  return result;
}

function abandonBattleUI() { document.querySelectorAll('.hud,.worldhud').forEach(n => n.remove()); }

async function levelUps(m, events) {
  for (const ev of events) {
    if (ev.type === 'level') { Sound.fx('level'); await popup(`${monName(m)} grew to level ${ev.lv}!`, 1100); }
    else await evolveScene(ev.from, ev.to);
  }
}
async function popup(text, ms) { const p = el('div', 'popup', text); UI().appendChild(p); await sleep(ms); p.remove(); }
async function evolveScene(from, to) {
  const box = el('div', 'evolve', `<p>${SPECIES[from].name}'s rune is shining!</p><canvas width="64" height="64"></canvas>`);
  UI().appendChild(box);
  const g = box.querySelector('canvas').getContext('2d');
  Sound.fx('evolve');
  const a = creatureSprite(from, true), b = creatureSprite(to, true), e = epoch;
  for (let i = 0; i < 22 && e === epoch; i++) {
    g.clearRect(0, 0, 64, 64); g.drawImage(i % 2 && i > 4 ? b : a, 0, 0);
    if (i > 4 && i < 18) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(0, 0, 64, 64); g.globalCompositeOperation = 'source-over'; }
    await sleep(Math.max(60, 180 - i * 7));
  }
  g.clearRect(0, 0, 64, 64); g.drawImage(b, 0, 0);
  box.querySelector('p').textContent = `${SPECIES[from].name} grew into ${SPECIES[to].name}!`;
  Sound.fx('victory'); await sleep(1900); box.remove();
}

/* ---------- effects ---------- */
const POS = { foe: [246, 74], me: [74, 74] };
function sparkle(who, color) {
  const [x, y] = POS[who];
  for (let i = 0; i < 26; i++) B.fx.push({ x: x + Math.random() * 40 - 20, y: y + Math.random() * 40 - 10, vx: 0, vy: -20 - Math.random() * 30, life: 0.9, t: 0, c: color, s: 2 });
}
async function animate(element, target) {
  if (!B) return;
  const from = target === 'foe' ? POS.me : POS.foe, to = POS[target];
  const c = { fire: ['#ff5a1f', '#ffab2e', '#ffe14d'], water: ['#3fa0e8', '#8fd8ff', '#fff'], leaf: ['#3f9140', '#8ed05a', '#d9f27a'], star: ['#c58bff', '#ffe980', '#fff'] }[element];
  Sound.fx(element);
  const dur = 0.45;
  for (let i = 0; i < 34; i++) {
    const jx = Math.random() * 18 - 9, jy = Math.random() * 18 - 9;
    B.fx.push({ x: from[0] + jx, y: from[1] + jy, vx: (to[0] - from[0]) / dur, vy: (to[1] - from[1]) / dur, life: dur, t: -i * 0.008, c: c[i % 3], s: 2 + (i % 3), wave: element === 'water' || element === 'leaf' });
  }
  await sleep(650);
  Sound.fx('hit');
  B[target === 'foe' ? 'foe' : 'me'].hurt = performance.now(); B.shake = performance.now();
  for (let i = 0; i < 24; i++) { const a = Math.random() * 7; B.fx.push({ x: to[0], y: to[1], vx: Math.cos(a) * 70, vy: Math.sin(a) * 70, life: 0.4, t: 0, c: c[i % 3], s: 3 }); }
  await sleep(350);
}

function drawBattle(g, now, dt) {
  if (!B) return;
  const shake = now - B.shake < 220 ? Math.round(Math.sin(now / 18) * 3) : 0;
  g.save(); g.translate(shake, 0);
  g.drawImage(battleBg(B.theme), 0, 0);
  const slide = clamp(1 - (now - B.intro) / 500, 0, 1);
  for (const [who, sx, sy, flip, dir] of [['foe', 214, 42, false, 1], ['me', 42, 42, true, -1]]) {
    const s = B[who]; if (!s) continue;
    const img = creatureSprite(s.sp, flip);
    let x = sx + slide * 200 * dir, y = sy + Math.round(Math.sin(now / 420 + (who === 'me' ? 2 : 0)) * 1.6);
    const big = SPECIES[s.sp].boss && who === 'foe';
    const size = big ? 76 : 64; if (big) { x -= 6; y -= 11; }
    if (s.hurt && now - s.hurt < 420 && Math.floor(now / 60) % 2) continue;
    if (s.caught) {
      const k = clamp((now - s.caught) / 900, 0, 1);
      g.strokeStyle = '#ffe980'; g.lineWidth = 2;
      for (let r = 0; r < 3; r++) { g.beginPath(); g.ellipse(sx + 32, sy + 34, 40 * (1 - k) + r * 5, 40 * (1 - k) + r * 5, now / 200 + r, 0, 5); g.stroke(); }
      const sz = Math.max(0, size * (1 - k));
      g.drawImage(img, sx + 32 - sz / 2, sy + 34 - sz / 2, sz, sz); continue;
    }
    if (s.faint) {
      const k = clamp((now - s.faint) / 500, 0, 1); if (k >= 1) continue;
      g.globalAlpha = 1 - k; g.drawImage(img, x, y + k * 30, size, size * (1 - k * 0.5)); g.globalAlpha = 1; continue;
    }
    g.drawImage(img, Math.round(x), y, size, size);
  }
  B.fx = B.fx.filter(p => {
    p.t += dt; if (p.t < 0) return true; if (p.t > p.life) return false;
    const x = p.x + p.vx * p.t, y = p.y + p.vy * p.t + (p.wave ? Math.sin(p.t * 30 + p.x) * 6 : 0);
    g.fillStyle = p.c; g.fillRect(Math.round(x), Math.round(y), p.s, p.s); return true;
  });
  g.restore();
}
