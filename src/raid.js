/* Boss raids: a friends group fights one strong boss together. The server keeps the score; this file shows it and sends spells. */

const RAID_KEY = 'runedragons.raid.v1'; // the last raid that paid a reward
const RAID_POLL = 1500, RAID_PATIENCE = 20000, RAID_XP = 60;
const RAID_BOSSES = Object.keys(SPECIES).filter(k => SPECIES[k].boss);
let R = null; // the raid or duel on screen: { path, show, id, view, epoch, outbox, typing, shield, resting, ending }

const groupCall = (path, act, extra) => F ? api(path, { code: F.code, id: F.id, token: F.token, act, ...extra }, 5000) : Promise.resolve({ error: 'not-member' });
const raidCall = (act, extra) => groupCall('raid', act, extra);
const raidSprite = p => Object.hasOwn(SPECIES, p.sprite) ? p.sprite : 'pagewing';
const raidImg = sp => `<img src="${creatureSprite(sp, true).toDataURL()}" alt="">`;
const raidTimer = ms => new Promise(res => setTimeout(res, ms)); // unlike sleep(), this always wakes

/* ---------- on the leaderboard ---------- */
async function watchRaid(box, raid, duels) {
  const e = epoch;
  for (;;) {
    const line = box.querySelector('.raidbar');
    line.classList.toggle('on', !!raid);
    line.textContent = !raid ? 'Boss raid: 2 to 6 friends, playing at the same time, fight one mighty boss.'
      : raid.phase === 'lobby' ? `${raid.host} has a raid open against ${SPECIES[raid.boss].name}! ${raid.count} of ${raid.max} players are in.`
      : raid.mine ? `Your team is fighting ${SPECIES[raid.boss].name} right now. Go back in!` : `A raid against ${SPECIES[raid.boss].name} is going on.`;
    duelLine(box.querySelector('.duelbar'), duels);
    let r;
    do { await raidTimer(6000); if (e !== epoch || !box.isConnected) return; r = document.hidden ? { error: 1 } : await raidCall('peek'); } while (r.error);
    if (e !== epoch || !box.isConnected) return;
    raid = r.raid; duels = r.duels;
  }
}

async function enterRaid() {
  const e = epoch, now = await raidCall('peek');
  if (e !== epoch) return;
  let r = now;
  if (!now.error && now.raid) r = await raidCall('join');
  else if (!now.error) {
    const boss = await menu([...RAID_BOSSES.map((k, i) => ({ label: SPECIES[k].name, sub: ['Tough', 'Tougher', 'Very tough', 'Fierce', 'Very fierce', 'The mightiest'][i], value: k })), { label: 'Back', value: '' }],
      { title: 'Which boss will your team fight?', cls: 'center grid', cancel: '' });
    if (!boss) return friendsBoard();
    r = await raidCall('open', { boss });
  }
  if (e !== epoch) return;
  if (r.error) { await friendNote(friendError(r.error === 'offline' ? 'raid-offline' : r.error)); return friendsBoard(); }
  const me = R = { path: 'raid', show: showRaid, id: r.raid.id, view: r.raid, epoch, outbox: [], typing: null, shield: null, resting: false, ending: false, charge: 0, fed: null, bad: 0, wake: () => {} };
  showRaid(me, r.raid);
  pollRaid(me);
}

/* ---------- talking to the server ---------- */
const raidHere = me => R === me && me.epoch === epoch;
// A paused or hidden fight stays quiet; the server then counts the player as away until they are back. A duel is told at once and waits.
const raidQuiet = me => me.view.phase === 'fight' && (document.hidden || me.resting || me.typing?.paused || me.shield?.paused);

async function pollRaid(me) {
  while (raidHere(me) && !me.ending) {
    if (raidQuiet(me)) { me.bad = 0; if (me.path === 'duel' && !me.told) { me.told = true; duelCall('leave', { duel: me.id }); } }
    else {
      me.told = false;
      const hits = me.outbox.slice(0, 5), r = await groupCall(me.path, 'poll', { [me.path]: me.id, hits });
      if (!raidHere(me) || me.ending) break;
      if (r.error === 'offline' || r.error === 'slow-down') {
        me.bad ||= performance.now();
        document.querySelector('.raidnet')?.classList.add('on');
        if (performance.now() - me.bad > RAID_PATIENCE) return raidLost(me, me.path + '-offline');
      } else if (r.error) return raidLost(me, r.error);
      else {
        me.bad = 0; document.querySelector('.raidnet')?.classList.remove('on');
        me.outbox = me.outbox.filter(h => !hits.includes(h));
        me.show(me, r[me.path]);
        if (me.outbox.length) continue;
      }
    }
    await new Promise(res => { me.wake = res; setTimeout(res, RAID_POLL); });
  }
  if (!me.ending) { if (R === me) R = null; groupCall(me.path, 'leave', { [me.path]: me.id }); } // quit to the title
}
function sendHit(me, hit) {
  me.outbox.push({ id: crypto.randomUUID(), ...hit }); if (me.outbox.length > 5) me.outbox.shift();
  if (!me.bad) me.wake();
}
async function raidLost(me, error) {
  me.ending = true; if (me.lost) return me.lost();
  R = null; abandon(); B = null; Scene.mode = 'title'; Sound.music('title');
  await friendNote(friendError(error)); return error.endsWith('-offline') ? showTitle() : friendsBoard();
}

function showRaid(me, v) {
  const was = me.view, first = me.fed == null; me.view = v;
  if (v.phase === 'lobby') { if (first || raidLook(was) !== raidLook(v)) raidLobby(me); me.fed = 0; return; }
  if (v.phase !== 'fight') return raidEnd(me);
  if (!me.hud) { me.fed = v.feed.at(-1)?.n || 0; raidFight(me); }
  me.at = performance.now(); paintRaid(me);
  for (const f of v.feed) if (f.n > me.fed) { me.fed = f.n; raidEvent(me, f); }
  if (me.shield && v.charge?.n !== me.charge) me.shield.stop?.(v.feed.at(-1)?.k === 'strike' ? 'Too late!' : 'Your team blocked it!');
  // paused since this answer was asked for: the next one brings the charge again
  if (v.charge && v.charge.n !== me.charge && v.charge.left > 2500 && !me.shield && !raidQuiet(me)) { aura('charge', 'foe', 2200, SPECIES[v.boss].el); raidShield(me, v.charge); }
}

/* ---------- lobby ---------- */
const raidLook = v => v.canStart + v.players.map(p => p.nick).join();
async function raidLobby(me) {
  abandon(); me.epoch = epoch; B = null; Scene.mode = 'title';
  const v = me.view, enough = v.players.length >= v.min;
  UI().appendChild(el('div', 'panel lobby', `<h2>Raid: ${SPECIES[v.boss].name}</h2><div class="cols"><div class="boss">${raidImg(v.boss)}</div><div class="seats">${Array.from({ length: v.max }, (_, i) => {
    const p = v.players[i]; return p ? `<div class="${p.me ? 'me' : ''}">${raidImg(raidSprite(p))}<span>${esc(p.nick)}${p.me ? '<small>you</small>' : p.host ? '<small>opened the raid</small>' : ''}</span></div>` : '<div class="free">free place</div>';
  }).join('')}</div></div><p>When the boss charges, at least 2 of you must type a shield spell in time (3 in a team of 5 or 6).<br>At half health it puts on armour that only a team shield can break.</p>
    <p><b>${!enough ? 'Waiting for friends. They choose Friends, then Boss raid.' : v.canStart ? 'Ready when you are!' : `Waiting for ${esc(v.players[0].nick)} to start.`}</b></p><div class="raidnet">Connection trouble. Trying again...</div>`));
  const c = await menu([...(v.canStart ? [{ label: 'Start the raid', value: 'start', disabled: !enough }] : []), { label: 'Leave', value: '' }], { cls: 'bottom row', cancel: '' });
  if (c === 'start') {
    const r = await raidCall('start', { raid: me.id });
    if (!raidHere(me) || me.view.phase !== 'lobby') return;
    if (r.raid) return showRaid(me, r.raid);
    return raidLobby(me); // the next poll tells what changed
  }
  me.ending = true; R = null; abandon();
  await raidCall('leave', { raid: me.id });
  return friendsBoard();
}

/* ---------- the fight ---------- */
function raidFight(me) {
  abandon(); me.epoch = epoch; Sound.fx('encounter'); Sound.music('boss');
  const v = me.view, e = epoch, S = SPECIES[v.boss], theme = CHAPTERS.find(c => c.boss === v.boss).theme;
  B = { theme, t: performance.now(), spells: [], shake: 0, foe: { sp: v.boss, t: performance.now() }, me: null, intro: performance.now() };
  Scene.mode = 'battle';
  me.hud = el('div', 'hud raid', `<div class="card me"><div class="nm"><b class="hearts"></b><span class="clock"></span></div></div>
    <div class="card foe"><div class="nm"><b>${S.name}</b><span class="num2"></span></div><div class="meta"><em style="background:${EL_COLOR[S.el]}">${EL_NAME[S.el]}</em><div class="hp"><i></i></div></div></div>
    <div class="team"></div><div class="charge"></div><div class="news" aria-live="polite"></div><div class="raidnet">Connection trouble. Trying again...</div>`);
  UI().appendChild(me.hud);
  const clock = setInterval(() => { if (e !== epoch) return clearInterval(clock); paintClock(me); }, 250);
  raidSpells(me, G?.started && leadSprite() || raidSprite(v.players.find(p => p.me)), { title: 'Choose a spell for your team', quit: 'Your team fights on without you', note: 'The raid goes on. Hurry back!' });
}
function paintClock(me) {
  const gone = performance.now() - me.at, s = Math.ceil(Math.max(0, me.view.left - gone) / 1000), c = me.view.charge, bar = me.hud.querySelector('.charge');
  me.hud.querySelector('.clock').textContent = `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`;
  bar.classList.toggle('on', !!c);
  if (c) bar.textContent = `Charging! Shields ${c.got} of ${c.need} · ${Math.ceil(Math.max(0, c.left - gone) / 1000)}s`;
}
function paintRaid(me) {
  const v = me.view, h = me.hud, pct = 100 * v.hp / v.maxHp, bar = h.querySelector('.hp i');
  h.querySelector('.hearts').innerHTML = '♥'.repeat(v.hearts) + `<s>${'♥'.repeat(v.maxHearts - v.hearts)}</s>`;
  h.querySelector('.num2').textContent = v.armour ? 'Armour up!' : `HP ${Math.ceil(v.hp)}/${v.maxHp}`; h.querySelector('.hp').classList.toggle('armour', v.armour);
  bar.style.width = pct + '%'; bar.className = pct < 25 ? 'low' : pct < 55 ? 'mid' : '';
  const team = h.querySelector('.team'), look = v.players.map(p => p.nick + p.sprite).join();
  if (team.dataset.look !== look) {
    team.dataset.look = look;
    team.innerHTML = v.players.map(p => `<div class="${p.me ? 'me' : ''}">${raidImg(raidSprite(p))}<span>${esc(p.nick)}<small></small></span></div>`).join('');
  }
  v.players.forEach((p, i) => {
    const d = team.children[i]; d.classList.toggle('away', p.away); d.classList.toggle('shielded', p.shield);
    d.querySelector('small').textContent = p.away ? 'away' : p.shield ? 'shield up!' : `${p.hits} spell${p.hits === 1 ? '' : 's'}${p.me ? ' · you' : ''}`;
  });
  paintClock(me);
}
function raidEvent(me, f) {
  const i = me.view.players.findIndex(p => p.nick === f.who), p = me.view.players[i], who = p?.me ? 'You' : f.who;
  const news = me.hud.querySelector('.news');
  news.textContent = { block: 'Your team shield held! The magic bounces back!', strike: `The boss strikes! The team loses ${f.v} heart${f.v === 1 ? '' : 's'}.`, shield: `${who} raised a shield!`, away: `${who} went away.`, back: `${who} came back!` }[f.k]
    || (!f.v ? `${p?.me ? 'Your' : who + "'s"} spell bounced off the armour. Shield together!` : `${who} hit with a ${f.k} spell! −${Math.round(f.v * 10) / 10}`);
  if (f.k === 'strike') { animate('boss', 'me'); me.hud.querySelector('.hearts').animate?.([{ transform: 'scale(1.5)' }, { transform: 'none' }], 500); }
  else if (f.k === 'block') { Sound.fx('success'); aura('shield', 'me', 1200); animate('star', 'foe'); }
  else if (KIND[f.k] && p) {
    animate(SPECIES[raidSprite(p)].el, 'foe', f.k, { from: [40 + i % 2 * 70, 46 + (i >> 1) * 22] });
    me.hud.querySelector('.team').children[i]?.animate?.([{ transform: 'translateX(14px)' }, { transform: 'none' }], 400);
  }
}

const raidClear = async me => { while (me.shield) await me.shield.done; };
// Choosing and typing spells, for raids and duels. gate: something to wait for before the next choice.
async function raidSpells(me, sp, { title, quit, note, gate }) {
  const S = SPECIES[sp];
  for (;;) {
    await raidClear(me);
    const early = await gate?.(me); await raidClear(me);
    const kind = early || await menu([...MOVES[S.el].map(([label, k]) => ({ label, sub: KIND[k].tag, value: k })), { label: 'Pause', sub: 'or Esc', value: 'pause' }], { title, cls: 'moves four', cancel: 'pause' });
    if (kind === 'pause') {
      me.resting = true;
      const c = await menu([{ label: 'Keep battling', value: 'go' }, { label: 'Quit to title', sub: quit, value: 'quit' }], { title: `Paused<br><small>${note}</small>`, cls: 'center', cancel: 'go' });
      if (c === 'quit') { saveGame(); return showTitle(); }
      me.resting = false; me.wake(); continue;
    }
    await raidClear(me);
    const level = ownLevel(), text = phrase(level, kind), ctl = me.typing = {};
    const r = await typeChallenge({ text, limit: timeLimit(text, level, 1.15), label: `${MOVES[S.el].find(m => m[1] === kind)[0]}! Type the spell`, tone: S.el, ctl });
    me.typing = null; record(level, r, kind);
    if (r.success) { Sound.fx('success'); sendHit(me, { kind, perfect: r.errors === 0 }); }
    else { Sound.fx('fail'); me.hud.querySelector('.news').textContent = 'The spell fizzled. Try another one!'; }
  }
}
// A charge can come at any moment, so whatever is being typed is set aside and comes back afterwards.
async function raidShield(me, c, label = 'SHIELD SPELL! Protect your team!') {
  const level = ownLevel(), text = phrase(level, 'shield'), ctl = me.shield = {};
  me.charge = c.n; me.typing?.hold(true); Sound.fx('encounter');
  let free; ctl.done = new Promise(res => { free = res; });
  const r = await typeChallenge({ text, limit: c.left, label, tone: 'danger', wait: 500, ctl });
  if (r) {
    record(level, r);
    if (r.success) { Sound.fx('success'); sendHit(me, { kind: 'shield', charge: c.n }); } else Sound.fx('fail');
  }
  me.shield = null; me.typing?.hold(false); free();
}

/* ---------- the end ---------- */
async function raidEnd(me) {
  if (me.ending) return; me.ending = true;
  const v = me.view, won = v.phase === 'won', mine = v.players.find(p => p.me);
  if (me.hud) {
    paintRaid(me);
    // a spell finished this very moment still has to be written down
    if (me.typing?.over || me.shield?.over) { await raidTimer(500); if (!raidHere(me)) return; }
    abandon(); me.epoch = epoch;
    if (won) { Sound.fx('faint'); B.foe.faint = performance.now(); await sleep(700); }
  } else { abandon(); me.epoch = epoch; }
  R = null; Sound.fx(won ? 'victory' : 'fail');
  const why = { time: 'Time ran out.', hearts: 'The team ran out of hearts.', left: 'There were not enough players left.' }[v.why];
  const pay = won && mine.hits > 0 && G?.started && G.party.length && store.get(RAID_KEY) !== v.id;
  let ups = [];
  if (pay) {
    store.set(RAID_KEY, v.id);
    ups = G.party.map((m, i) => [m, addXp(m, i === G.active ? RAID_XP : RAID_XP / 2)]);
    saveGame();
  }
  UI().appendChild(el('div', 'panel center raidend', `<h2>${won ? `Your team beat ${SPECIES[v.boss].name}!` : `${SPECIES[v.boss].name} got away`}</h2>
    <p>${won ? 'Nobody could have done it alone.' : `${why} So close! Try again together.`}</p>
    <div class="seats">${v.players.map(p => `<div class="${p.me ? 'me' : ''}">${raidImg(raidSprite(p))}<span>${esc(p.nick)}<small>${p.hits} spell${p.hits === 1 ? '' : 's'}</small></span></div>`).join('')}</div>
    ${pay ? `<p><b>Your dragon gained ${RAID_XP} XP${G.party.length > 1 ? `, and its friends ${RAID_XP / 2}` : ''}!</b></p>` : ''}`));
  await sleep(1500); // so keys still being typed do not press the button
  for (const [m, events] of ups) await levelUps(m, events);
  await menu([{ label: 'Back to friends', value: 1 }], { cls: 'bottom', cancel: 1 });
  return friendsBoard();
}
