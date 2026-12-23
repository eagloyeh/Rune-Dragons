/* Title, new game, finale, practice modes, parent corner. */
'use strict';

function showTitle() {
  abandon(); B = null; Scene.mode = 'title'; Scene.map = null; Scene.busy = false;
  Sound.music('title');
  G = store.get(SAVE_KEY) || G;
  titleMenu();
}
async function titleMenu() {
  const head = el('div', 'title', `<h1>Rune Dragons</h1>`);
  UI().appendChild(head);
  const items = [];
  if (G?.started && !G.finished) items.push({ label: 'Continue story', sub: `${CHAPTERS[G.chapter].name} · ${G.seals.length}/5 seals`, value: 'continue' });
  items.push({ label: 'New story', value: 'new' });
  if (G?.started && G.unlocked > 0) items.push({ label: 'Replay a land', value: 'replay' });
  if (G?.finished) items.push({ label: 'New Quest+', sub: 'Story again, faster timers', value: 'plus' });
  items.push({ label: 'Training hall', sub: 'Practise one skill', value: 'train' });
  items.push({ label: 'Dragon arena', sub: 'Endless duels', value: 'arena' });
  items.push({ label: 'Friends', sub: F ? `Leaderboard · ${F.nick}` : 'Leaderboard', value: 'friends' });
  items.push({ label: 'Parent corner', sub: 'Progress and settings', value: 'parent' });
  const c = await menu(items, { cls: 'titlemenu' });
  head.remove();
  if (c === 'continue') return resume();
  if (c === 'new') {
    if (G?.started) {
      const ok = await menu([{ label: 'No, keep my story', value: false }, { label: 'Yes, start over', sub: 'Seals and dragons are reset. Typing progress is kept.', value: true }], { title: 'Start a new story?', cls: 'center', cancel: false });
      if (!ok) return showTitle();
    }
    return newGame();
  }
  if (c === 'plus') { G.cycle = (G.cycle || 0) + 1; G.chapter = 0; G.done = {}; G.seals = []; G.finished = false; G.pos = null; G.losses = {}; saveGame(); return resume(); }
  if (c === 'replay') {
    const n = Math.min(G.unlocked + 1, CHAPTERS.length);
    const i = await menu([...CHAPTERS.slice(0, n).map((ch, i) => ({ label: ch.name, sub: LEVELS[i].name, value: i })), { label: 'Back', value: -1 }], { title: 'Replay a land (your dragons come too)', cls: 'center grid', cancel: -1 });
    if (i < 0) return showTitle();
    G.chapter = i; G.done[i] = { trainers: [], boss: false }; G.pos = null; saveGame(); return resume();
  }
  if (c === 'train') return trainingHall();
  if (c === 'arena') return arena();
  if (c === 'friends') return friendsBoard();
  if (c === 'parent') return parentCorner();
}

function resume() {
  abandon();
  enterChapter(G.chapter, G.pos);
  startWalking();
}

async function newGame() {
  abandon(); Scene.mode = 'title'; Sound.music('title');
  const nameBox = el('div', 'panel center name', `<h2>What is your name, speller?</h2><input id="heroName" maxlength="12" autocomplete="off" spellcheck="false"><p>Press Enter when you are done</p>`);
  UI().appendChild(nameBox);
  const input = nameBox.querySelector('input'); input.value = G?.name || '';
  input.focus(); input.select();
  const name = await new Promise(res => input.addEventListener('keydown', e => { if (e.key === 'Enter' && input.value.trim()) { e.stopPropagation(); Sound.init(); res(input.value.trim()); } }));
  input.blur(); nameBox.remove();
  G = { v: 1, started: false, name, chapter: 0, unlocked: 0, done: {}, seals: [], party: [], active: 0, pace: 1.1, cycle: 0, losses: {}, finished: false, pos: null };
  await talk(STORY_INTRO);
  const eggs = [['cinderpip', 'Red egg', 'warm to touch'], ['bubblefin', 'Blue egg', 'sounds like waves'], ['mossnip', 'Green egg', 'smells like rain']];
  const sp = await menu(eggs.map(([sp, label, sub]) => {
    return { label: `<img src="${creatureSprite(sp, true).toDataURL()}" alt="">${label}`, sub: `${sub}<br>${EL_NAME[SPECIES[sp].el]} dragon`, value: sp };
  }), { title: 'Choose your dragon egg', cls: 'center eggs' });
  G.party = [newMon(sp, 5)];
  Sound.fx('catch');
  await say('', `The egg cracks... It is ${SPECIES[sp].name}, a baby ${EL_NAME[SPECIES[sp].el].toLowerCase()} dragon!`);
  await say('Keeper Mira', `Let's wake its magic. Type three little spells. There is no rush. Just type them as well as you can.`);
  let ms = 0, chars = 0;
  for (let i = 0; i < WARMUP.length; i++) {
    const r = await typeChallenge({ text: WARMUP[i], untimed: true, label: `Warm-up spell ${i + 1} of 3 (take your time)`, tone: 'heal' });
    record(0, r); Sound.fx('success');
    ms += r.typeMs; chars += r.speedChars;
  }
  const spc = chars ? ms / 1000 / chars : 1.1;
  G.pace = Math.round(clamp(spc / 1.0, 0.6, 1.5) * 100) / 100;
  G.started = true; saveGame();
  await say('Keeper Mira', `Wonderful! ${SPECIES[sp].name} heard you. Now, a duel works like this: pick a move, then type the spell before the timer runs out.`);
  await say('Keeper Mira', 'If time runs out, the other creature attacks. A wrong key costs nothing but time: just type the right one. Press Esc any time to pause.');
  abandon(); enterChapter(0); startWalking();
  await busy(async () => { await talk(CHAPTERS[0].intro); });
}

async function finale() {
  const ch = CHAPTERS[5];
  const r = await fight({ id: 'vexnor', foes: ['vexnor'], mult: 0.95, opener: 'Vexnor the Hush Dragon roars!', kind: 'boss', level: 5, theme: ch.theme, foeLv: ch.lv + 4 });
  if (r !== 'win') return tryAgain();
  Scene.mode = 'world'; Sound.music('ending');
  await talk(ENDING);
  for (const [text, label] of [['Vexnor', 'Write his name, so he can learn it'], ['You can stay with us.', 'Invite him home'], ['Friends share words!', 'The last spell']]) {
    await typeChallenge({ text, untimed: true, label, tone: 'heal' });
    Sound.fx('heal');
  }
  await talk([['Vexnor', 'V... e... x... That is ME. You taught me my name.'], ['Vexnor', 'Here. Take back every word. And... could we practise again tomorrow?'], ['Keeper Mira', 'Words are flying home all over Lumora. You did it, {name}. You are a true Rune Master!']]);
  chapterState().boss = true; G.finished = true; G.unlocked = 5;
  if (!G.seals.includes(ch.seal)) G.seals.push(ch.seal);
  saveGame();
  await certificate();
}

async function certificate() {
  Sound.fx('evolve');
  const d = Stats.levels, all = Object.values(d).reduce((a, o) => ({ chars: a.chars + o.chars, typeMs: a.typeMs + o.typeMs, hits: a.hits + o.hits, misses: a.misses + o.misses }), { chars: 0, typeMs: 0, hits: 0, misses: 0 });
  const box = el('div', 'panel center cert', `<h2>Rune Master</h2><p class="big">${esc(G.name)}</p><p>won back every word in Lumora.</p>
    <div class="sprites">${G.party.slice(0, 8).map(m => `<img src="${creatureSprite(m.sp, true).toDataURL()}" alt="${monName(m)}">`).join('')}</div>
    <p>${wpmOf(all)} words per minute · ${accOf(all)}% accuracy · ${today()}</p>
    <p class="small">New Quest+, the arena and the training hall are waiting on the title screen.</p>`);
  UI().appendChild(box);
  await sleep(1500);
  await menu([{ label: 'Back to title', value: 1 }], { cls: 'bottom' });
  showTitle();
}

/* ---------- training hall ---------- */
async function trainingHall() {
  abandon(); Scene.mode = 'title';
  const lv = await menu([...LEVELS.map((l, i) => ({ label: l.name, sub: (G?.best?.[i] != null) ? `Best ${G.best[i]}/10` : l.skill, value: i })), { label: 'Back', value: -1 }], { title: 'Training hall: what will you practise?', cls: 'center grid', cancel: -1 });
  if (lv < 0) return showTitle();
  Sound.music('field', 3);
  let good = 0; const sum = { chars: 0, typeMs: 0, hits: 0, misses: 0 };
  for (let i = 0; i < 10; i++) {
    const kind = i < 4 ? 'quick' : i < 8 ? 'strong' : 'mega';
    const text = phrase(lv, kind);
    const r = await typeChallenge({ text, limit: timeLimit(text, lv, 1.05 - i * 0.025), label: `Spell ${i + 1} of 10 · ★ ${good}`, tone: 'star' });
    record(lv, r, kind);
    sum.chars += r.speedChars; sum.typeMs += r.typeMs; sum.hits += r.hits; sum.misses += r.errors;
    if (r.success) { good++; Sound.fx('success'); await popup(r.errors ? 'Got it!' : 'Perfect!', 450); }
    else { Sound.fx('fail'); await popup('Time ran out', 650); }
  }
  if (G) { G.best ||= {}; G.best[lv] = Math.max(G.best[lv] || 0, good); saveGame(); }
  Sound.fx('victory');
  const again = await menu([{ label: 'Practise again', value: true }, { label: 'Back to title', value: false }], { title: `<span class="stars">${'★'.repeat(good >= 9 ? 3 : good >= 7 ? 2 : good >= 4 ? 1 : 0) || '☆'}</span><br>${good} of 10 spells · ${wpmOf(sum)} words per minute · ${accOf(sum)}% accuracy`, cls: 'center' });
  if (again) return trainingHall();
  showTitle();
}

/* ---------- endless arena ---------- */
async function arena() {
  abandon(); Scene.mode = 'title';
  const top = G?.unlocked ?? 0;
  const start = await menu([...LEVELS.map((l, i) => ({ label: 'Start at ' + l.name, value: i })), { label: 'Back', value: -1 }], { title: `Dragon arena · Best: ${G?.arena || 0} wins`, cls: 'center grid', cancel: -1, sel: Math.min(top, 5) });
  if (start < 0) return showTitle();
  const team = (G?.party?.length ? G.party : [newMon('cinderpip', 8)]).map(m => ({ ...m }));
  const pool = Object.keys(SPECIES).filter(k => !SPECIES[k].dragon && !SPECIES[k].boss);
  let wins = 0;
  for (;;) {
    const level = Math.min(5, start + Math.floor(wins / 3));
    const foe = wins % 5 === 4 ? pick(['bramblehorn', 'gloomstump', 'shardback', 'titan', 'stormcrag']) : pick(pool);
    const r = await battle({ id: 'arena', kind: 'arena', level, theme: CHAPTERS[level].theme, foes: [foe], foeLv: team[0].lv, party: team, rewards: false, mult: Math.max(0.7, 1 - wins * 0.025), opener: `Arena duel ${wins + 1}: ${SPECIES[foe].name}!` });
    Scene.mode = 'title';
    if (r !== 'win') break;
    wins++;
    if (G) { G.arena = Math.max(G.arena || 0, wins); saveGame(); }
  }
  await menu([{ label: 'Back to title', value: 1 }], { title: `You won ${wins} arena duel${wins === 1 ? '' : 's'}!`, cls: 'center' });
  showTitle();
}

/* ---------- parent corner ---------- */
function reportText() {
  const days = Object.keys(Stats.days).sort().slice(-14);
  const lines = [`Typing report for ${G?.name || 'player'} (${today()})`, '', 'Date        Minutes  WPM  Accuracy  Spells in time'];
  for (const k of days) { const d = Stats.days[k]; lines.push(`${k}  ${String(Math.round(d.playSec / 60)).padStart(7)}  ${String(wpmOf(d)).padStart(3)}  ${String(accOf(d) + '%').padStart(8)}  ${d.ok}/${d.ok + d.fail}`); }
  lines.push('', 'By typing level');
  LEVELS.forEach((l, i) => { const o = Stats.levels[i]; if (o) lines.push(`${l.name}: ${wpmOf(o)} WPM, ${accOf(o)}% accuracy, ${o.ok}/${o.ok + o.fail} in time`); });
  const tricky = trickyKeys().map(([k, , p]) => `${k === ' ' ? 'space' : k} (${p}% missed)`);
  lines.push('', 'Keys to practise: ' + (tricky.join(', ') || 'not enough typing yet'));
  return lines.join('\n');
}
function trickyKeys() {
  return Object.entries(Stats.keys).filter(([, v]) => v.hit + v.miss >= 8 && v.miss > 0)
    .map(([k, v]) => [k, v, Math.round(100 * v.miss / (v.hit + v.miss))]).sort((a, b) => b[2] - a[2]).slice(0, 8);
}

async function parentCorner(tab = 'report') {
  abandon(); Scene.mode = 'title';
  const box = el('div', 'panel parent');
  box.innerHTML = `<header><h2>Parent corner</h2><nav>
    <button data-tab="report">Progress</button><button data-tab="settings">Settings</button><button data-tab="backup">Backup</button><button data-close>Close (Esc)</button></nav></header><div class="body"></div>`;
  UI().appendChild(box);
  const body = box.querySelector('.body');
  const close = () => { off(); showTitle(); };
  const off = pushKeys(e => { if (e.key === 'Escape') close(); });
  box.querySelector('[data-close]').onclick = close;
  const copy = async (text, btn) => {
    try { await navigator.clipboard.writeText(text); btn.textContent = 'Copied'; }
    catch (e) { const ta = body.querySelector('textarea'); ta.hidden = false; ta.value = text; ta.select(); btn.textContent = 'Select and copy below'; }
  };
  const draw = t => {
    box.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
    if (t === 'report') {
      const days = Object.keys(Stats.days).sort(), total = days.reduce((a, k) => { const d = Stats.days[k]; for (const f in a) a[f] += d[f] || 0; return a; }, { playSec: 0, typeMs: 0, chars: 0, hits: 0, misses: 0, ok: 0, fail: 0 });
      if (!total.hits) { body.innerHTML = '<p class="empty">No typing yet. Progress shows up here after the first spells.</p>'; return; }
      const recent = days.slice(-10).map(k => [k, Stats.days[k]]).filter(([, d]) => d.hits);
      const top = Math.max(10, ...recent.map(([, d]) => wpmOf(d)));
      body.innerHTML = `<div class="tiles"><div><b>${Math.round(total.playSec / 60)}</b>minutes played</div><div><b>${wpmOf(total)}</b>words per minute</div><div><b>${accOf(total)}%</b>accuracy</div><div><b>${total.ok}/${total.ok + total.fail}</b>spells in time</div></div>
        <div class="cols"><section><h3>Speed by day (WPM)</h3><div class="bars">${recent.map(([k, d]) => `<div title="${k}: ${wpmOf(d)} WPM, ${accOf(d)}% accuracy"><em>${wpmOf(d)}</em><i style="height:${Math.round(92 * wpmOf(d) / top)}px"></i><span>${k.slice(5)}</span></div>`).join('')}</div>
        <h3>Keys to practise</h3><p class="keys">${trickyKeys().map(([k, , p]) => `<kbd>${k === ' ' ? 'space' : esc(k)}</kbd> ${p}%`).join(' &nbsp; ') || 'No problem keys yet.'}</p></section>
        <section><h3>By typing level</h3><table><tr><th>Level</th><th>WPM</th><th>Accuracy</th><th>In time</th></tr>${LEVELS.map((l, i) => { const o = Stats.levels[i]; return o ? `<tr><td>${l.name}</td><td>${wpmOf(o)}</td><td>${accOf(o)}%</td><td>${o.ok}/${o.ok + o.fail}</td></tr>` : ''; }).join('')}</table></section></div>
        <p><button class="copy">Copy report</button> <span class="small">Speed counts from the first key of each spell, so reading time is left out.</span></p><textarea hidden rows="4"></textarea>`;
      body.querySelector('.copy').onclick = e => copy(reportText(), e.target);
    } else if (t === 'settings') {
      const row = (label, key, choices) => `<div class="set"><span>${label}</span><div>${choices.map(([v, n]) => `<button data-k="${key}" data-v="${v}" class="${String(Opts[key]) === String(v) ? 'on' : ''}">${n}</button>`).join('')}</div></div>`;
      body.innerHTML = row('Timer', 'pressure', [['gentle', 'Gentle (more time)'], ['normal', 'Normal'], ['brisk', 'Brisk (less time)']]) +
        row('Finger guide keyboard', 'guide', [[true, 'On'], [false, 'Off']]) + row('Music', 'music', [[true, 'On'], [false, 'Off']]) + row('Sound effects', 'sfx', [[true, 'On'], [false, 'Off']]) +
        `<p class="small">Time limits also adjust to the warm-up typing at the start of the story. If he loses the same duel, the next try gives 20% more time.</p>`;
      body.querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
        const k = b.dataset.k; Opts[k] = b.dataset.v === 'true' ? true : b.dataset.v === 'false' ? false : b.dataset.v;
        saveOpts(); if (k === 'music' || k === 'sfx') Sound.set(k, Opts[k]); Sound.fx('select'); draw('settings');
      });
    } else {
      body.innerHTML = `<p>Progress is saved in this browser only. To move it to another computer, copy the backup code there and load it.</p>
        <p><button class="mk">Copy backup code</button></p>
        <p><textarea rows="5" placeholder="Paste a backup code here"></textarea></p>
        <p><button class="load">Load this code</button> <span class="msg"></span></p>
        <p class="danger-zone"><button class="wipe">Erase all progress</button></p>`;
      body.querySelector('.mk').onclick = e => { const code = btoa(unescape(encodeURIComponent(JSON.stringify({ G, Stats, Opts, F })))); body.querySelector('textarea').value = code; copy(code, e.target); };
      body.querySelector('.load').onclick = () => {
        const msg = body.querySelector('.msg');
        try {
          const d = JSON.parse(decodeURIComponent(escape(atob(body.querySelector('textarea').value.trim()))));
          if (!d.Stats || (d.G && !Array.isArray(d.G.party))) throw new Error('shape');
          G = d.G; Stats = d.Stats; Object.assign(Opts, d.Opts);
          if (d.F?.token && d.F.pending) { F = d.F; saveFriends(); }
          if (G) saveGame(); else store.del(SAVE_KEY); store.set(STATS_KEY, Stats); saveOpts();
          msg.textContent = 'Loaded. Close this window to play.';
        } catch (e) { msg.textContent = 'That code is incomplete. Copy the whole code and try again.'; }
      };
      let armed = false;
      body.querySelector('.wipe').onclick = e => {
        if (!armed) { armed = true; e.target.textContent = 'Click again to erase everything'; return; }
        if (F) { api('leave', { code: F.code, id: F.id, token: F.token }); F = null; saveFriends(); }
        store.del(SAVE_KEY); store.del(STATS_KEY); G = null; Stats = emptyStats(); off(); showTitle();
      };
    }
  };
  box.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => draw(b.dataset.tab));
  draw(tab);
}

/* ---------- title backdrop and main loop ---------- */
function drawTitle(g, now) {
  g.drawImage(battleBg('tower'), 0, 0);
  for (let i = 0; i < 70; i++) { g.fillStyle = i % 5 ? '#8f7ac0' : '#ffe980'; if ((Math.floor(now / 300) + i) % 9) g.fillRect((i * 97) % 320, (i * 53) % 64, 1, 1); }
  [['cinderpip', 14, 130, true], ['bubblefin', 14, 62, true], ['mossnip', 242, 130, false], ['vexnor', 242, 56, false]].forEach(([s, x, y, f], i) => g.drawImage(creatureSprite(s, f), x, y + Math.round(Math.sin(now / 500 + i * 1.7) * 3)));
}

function boot() {
  const canvas = $('#game'), g = canvas.getContext('2d');
  g.imageSmoothingEnabled = false;
  const stage = $('#stage');
  const fit = () => { const k = Math.min(innerWidth / 960, innerHeight / 648); stage.style.transform = `translate(-50%, -50%) scale(${k})`; };
  addEventListener('resize', fit); fit();
  Sound.set('music', Opts.music); Sound.set('sfx', Opts.sfx);
  let last = performance.now();
  const loop = now => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    g.imageSmoothingEnabled = false;
    if (Scene.mode === 'world') { updateWorld(dt); drawWorld(g, now); }
    else if (Scene.mode === 'battle') drawBattle(g, now, dt);
    else drawTitle(g, now);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  document.addEventListener('visibilitychange', () => Sound.mute(document.hidden));
  // a first press is needed before browsers allow sound
  const start = el('div', 'start', `<h1>Rune Dragons</h1><button type="button">Click here to start</button>`);
  UI().appendChild(start);
  let off;
  const go = () => { off(); Sound.init(); start.remove(); setTimeout(showTitle, 120); };
  off = pushKeys(go); start.onclick = go;
}
