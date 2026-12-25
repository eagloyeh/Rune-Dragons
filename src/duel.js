/* Friendly duels: two friends, one dragon each, live. Polling, shields and spell menus are shared with raid.js. */

const DUEL_KEY = 'runedragons.duel.v1'; // the duels that paid XP today
const DUEL_XP = { me: 20, other: 12 }, DUEL_PAID = 3;
const STARTERS = ['cinderpip', 'bubblefin', 'mossnip'];
const duelCall = (act, extra) => groupCall('duel', act, extra);
const myDragon = sp => G?.started && G.party.find(m => m.sp === sp || EVOLVE[sp]?.[0] === m.sp);

function duelLine(line, duels) {
  const one = duels?.open[0], more = duels?.open.length - 1;
  line.classList.toggle('on', !!(one || duels?.mine));
  line.textContent = duels?.mine === 'fight' ? 'Your duel is waiting for you. Go back in!'
    : one ? `${one.nick} is looking for a duel with ${SPECIES[one.sp].name}!${more > 0 ? ` And ${more} more.` : ''}`
    : `Duel: one friend against another, dragon against dragon.${duels?.going ? ` Going on now: ${duels.going}.` : ''}`;
}

async function enterDuel() {
  const e = epoch, now = await raidCall('peek');
  if (e !== epoch) return;
  const bad = async r => { await friendNote(friendError(r.error === 'offline' ? 'duel-offline' : r.error)); return friendsBoard(); };
  if (now.error) return bad(now);
  const mine = now.duels.mine;
  let foe = '';
  if (!mine && now.duels.open.length) {
    foe = await menu([...now.duels.open.slice(0, 7).map(d => ({ label: `Duel ${esc(d.nick)}`, sub: `${SPECIES[d.sp].name} · ${EL_NAME[SPECIES[d.sp].el]}`, value: d.id })), { label: 'Make my own challenge', value: '' }, { label: 'Back', value: 'back' }],
      { title: 'Who do you want to duel?', cls: 'center grid', cancel: 'back' });
    if (foe === 'back') return friendsBoard();
  }
  let sp = STARTERS[0];
  if (!mine) {
    const own = G?.started && G.party.length ? [...new Set(G.party.map(m => m.sp))] : STARTERS;
    sp = await menu([...own.map(k => ({ label: raidImg(k) + SPECIES[k].name, sub: EL_NAME[SPECIES[k].el], value: k })), { label: 'Back', value: '' }],
      { title: 'Choose your dragon<br><small>Fire beats Leaf, Leaf beats Water, Water beats Fire, by a little</small>', cls: 'center dragons', cancel: '' });
    if (!sp) return friendsBoard();
  }
  const r = await duelCall(foe ? 'accept' : 'open', { sp, duel: foe || undefined });
  if (e !== epoch) return;
  return r.error ? bad(r) : startDuel(r.duel);
}
function startDuel(v) {
  const me = R = { path: 'duel', show: showDuel, id: v.id, view: v, epoch, outbox: [], typing: null, shield: null, resting: false, ending: false, charge: 0, fed: null, bad: 0, wake: () => {} };
  showDuel(me, v);
  pollRaid(me);
}

function showDuel(me, v) {
  const first = me.fed == null; me.view = v; me.at = performance.now();
  if (v.phase === 'open') { if (first) { me.fed = 0; duelWait(me); } return; }
  if (v.phase === 'over') {
    if (v.next) { me.ending = true; return joinNext(me, v.next); }
    return me.done ? duelAgain(me) : duelEnd(me);
  }
  if (!me.hud) { me.fed = v.feed.at(-1)?.n || 0; duelFight(me); }
  paintDuel(me);
  for (const f of v.feed) if (f.n > me.fed) { me.fed = f.n; duelEvent(me, f); }
  const c = v.foe.mega;
  if (me.shield && c?.n !== me.charge) me.shield.stop?.('Too late!');
  if (c && c.n !== me.charge && c.left > 2500 && !me.shield && !raidQuiet(me)) raidShield(me, c, `SHIELD SPELL! ${SPECIES[v.foe.sp].name}'s biggest spell is coming!`);
}

async function duelWait(me) {
  abandon(); me.epoch = epoch; B = null; Scene.mode = 'title';
  UI().appendChild(el('div', 'panel center duelwait', `<h2>Waiting for a friend...</h2>${raidImg(me.view.me.sp)}<p>They choose Friends, then Duel.</p>
    <p>Everyone types at their own level, and every dragon needs to catch its breath after a spell. So spell with care: you do not have to be the fastest!</p><div class="raidnet">Connection trouble. Trying again...</div>`));
  await menu([{ label: 'Take it back', value: 1 }], { cls: 'bottom', cancel: 1 });
  me.ending = true; R = null; abandon();
  await duelCall('leave', { duel: me.id });
  return friendsBoard();
}

/* ---------- the fight ---------- */
function duelFight(me) {
  abandon(); me.epoch = epoch; Sound.fx('encounter'); Sound.music('battle');
  const v = me.view, e = epoch, now = performance.now();
  // both players see the same place
  B = { theme: CHAPTERS[parseInt(v.id.slice(0, 4), 16) % CHAPTERS.length].theme, t: now, spells: [], shake: 0, foe: { sp: v.foe.sp, t: now }, me: { sp: v.me.sp, t: now }, intro: now };
  Scene.mode = 'battle';
  const card = (p, cls, you) => `<div class="card ${cls}"><div class="nm"><b>${esc(p.nick)}${you ? ' (you)' : ''}</b><span></span></div><div class="meta"><em style="background:${EL_COLOR[SPECIES[p.sp].el]}">${EL_NAME[SPECIES[p.sp].el]}</em><div class="hp"><i></i></div></div><div class="breath"><i></i></div></div>`;
  me.hud = el('div', 'hud duel', `${card(v.me, 'me', true)}${card(v.foe, 'foe')}<div class="clock"></div><div class="charge"></div><div class="news" aria-live="polite">${esc(v.foe.nick)} and ${SPECIES[v.foe.sp].name} are ready. Have fun!</div><div class="raidnet">Connection trouble. Trying again...</div>`);
  UI().appendChild(me.hud);
  const clock = setInterval(() => { if (e !== epoch) return clearInterval(clock); duelClock(me); }, 200);
  raidSpells(me, v.me.sp, { title: `Choose a spell for ${SPECIES[v.me.sp].name}`, quit: 'Your friend wins this duel', note: 'Your friend waits for you, but not for long', gate: duelBreath });
}
const duelLeft = (me, ms) => Math.max(0, ms - (me.view.wait ? 0 : performance.now() - me.at)); // the clock stands still while someone is away
function duelClock(me) {
  const v = me.view, h = me.hud, s = Math.ceil(duelLeft(me, v.left) / 1000), c = v.foe.mega || v.me.mega, bar = h.querySelector('.charge');
  h.querySelector('.clock').textContent = `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`;
  for (const [cls, p] of [['me', v.me], ['foe', v.foe]]) h.querySelector(`.card.${cls} .breath i`).style.width = 100 - Math.min(100, duelLeft(me, p.breath) / 140) + '%';
  bar.classList.toggle('on', !!(v.wait || c)); bar.classList.toggle('mine', !!v.wait || !v.foe.mega);
  if (v.wait) bar.textContent = `Waiting for ${v.foe.away ? v.foe.nick : 'you'} · ${Math.ceil(Math.max(0, v.wait - (performance.now() - me.at)) / 1000)}s`;
  else if (c) bar.textContent = `${v.foe.mega ? 'Big spell coming!' : 'Your big spell is gathering'} · ${Math.ceil(duelLeft(me, c.left) / 1000)}s`;
}
function paintDuel(me) {
  for (const [cls, p] of [['me', me.view.me], ['foe', me.view.foe]]) {
    const card = me.hud.querySelector('.card.' + cls), bar = card.querySelector('.hp i'), pct = 100 * p.hp / p.max;
    card.querySelector('.nm span').textContent = `HP ${p.hp}`; card.classList.toggle('away', p.away);
    bar.style.width = pct + '%'; bar.className = pct < 25 ? 'low' : pct < 55 ? 'mid' : '';
  }
  duelClock(me);
}
function duelEvent(me, f) {
  const v = me.view, mine = f.by === 'me', p = v[f.by], S = SPECIES[p.sp], who = mine ? 'Your' : `${p.nick}'s`, name = MOVES[S.el].find(m => m[1] === f.k)?.[0], news = me.hud.querySelector('.news');
  news.textContent = { charge: `${who} ${S.name} gathers its biggest spell!`, away: `${mine ? 'You' : p.nick} took a break.`, back: `${mine ? 'You are' : p.nick + ' is'} back!` }[f.k]
    || `${who} ${name}${f.held ? ' hit a shield!' : '!'} −${Math.max(1, Math.round(f.v))}`;
  if (f.k === 'charge') aura('charge', f.by, 2200, S.el);
  else if (name) animate(S.el, mine ? 'foe' : 'me', f.k, { held: f.held });
}
// One finished spell may wait for the dragon's breath; until it is off there is nothing new to type.
async function duelBreath(me) {
  const busy = () => me.outbox.length || me.view.me.queue;
  if (!busy()) return;
  await sleep(250); if (!busy()) return;
  const box = el('div', 'breathing'); UI().appendChild(box);
  let early; const off = pushKeys(ev => { if (ev.key === 'Escape') early = 'pause'; });
  while (busy() && !early) {
    const s = Math.ceil(duelLeft(me, me.view.me.breath) / 1000);
    box.innerHTML = `Your spell is ready!<small>${s ? `${SPECIES[me.view.me.sp].name} is catching its breath... ${s}` : 'Here it goes...'}</small>`;
    if (!s) me.wake();
    await sleep(200);
  }
  off(); box.remove(); return early;
}

/* ---------- the end and another round ---------- */
// The first few duels of the day give a little XP, about the same for both, so nobody has to win or play all day.
function payDuel(v) {
  const m = myDragon(v.me.sp), was = store.get(DUEL_KEY), paid = was?.day === today() ? was.ids : [];
  if (!m || v.me.spells < 3 || paid.includes(v.id) || paid.length >= DUEL_PAID) return null;
  store.set(DUEL_KEY, { day: today(), ids: [...paid, v.id] });
  const name = monName(m), xp = v.winner === 'me' ? DUEL_XP.me : DUEL_XP.other, events = addXp(m, xp);
  saveGame(); return { m, name, xp, events };
}
async function duelEnd(me) {
  me.done = true;
  const v = me.view, won = v.winner === 'me', tie = !v.winner, foe = esc(v.foe.nick), mine = SPECIES[v.me.sp].name;
  if (me.hud) {
    paintDuel(me);
    for (const f of v.feed) if (f.n > me.fed) { me.fed = f.n; duelEvent(me, f); }
    if (me.typing?.over || me.shield?.over) { await raidTimer(500); if (!raidHere(me)) return; }
    const hud = me.hud; abandon(); me.epoch = epoch; UI().appendChild(hud);
    await sleep(1300);
    if (v.why === 'ko') { Sound.fx('faint'); for (const k of ['me', 'foe']) if (!v[k].hp) B[k].faint = performance.now(); await sleep(700); }
    hud.remove();
  } else { abandon(); me.epoch = epoch; }
  Sound.fx(won || tie ? 'victory' : 'heal');
  const pay = payDuel(v);
  const text = v.why === 'left' ? [won ? `${foe} had to go` : 'The duel is over', won ? `You two can finish it another time. ${mine} takes the win.` : 'You were away for a while. Try again any time!']
    : tie ? ['It is a tie!', `${mine} and ${SPECIES[v.foe.sp].name} bow to each other. What a match!`]
    : won ? [`${mine} wins!`, `Great spelling! ${foe} gave you a real challenge.`]
    : [`${foe} wins this time`, `${mine} is proud of you. Every spell makes you both stronger!`];
  UI().appendChild(el('div', 'panel center raidend', `<h2>${text[0]}</h2><p>${text[1]}</p><div class="seats">${[v.me, v.foe].map((p, i) => `<div class="${i ? '' : 'me'}">${raidImg(p.sp)}<span>${esc(p.nick)}<small>${p.spells} spell${p.spells === 1 ? '' : 's'} · HP ${p.hp}</small></span></div>`).join('')}</div>
    ${pay ? `<p><b>${pay.name} gained ${pay.xp} XP!</b></p>` : ''}<p class="again"></p>`));
  duelAgain(me); me.lost = () => { me.gone = true; duelAgain(me); };
  await sleep(1500);
  if (pay) await levelUps(pay.m, pay.events);
  let c = await menu([{ label: 'Rematch', value: 'again' }, { label: 'Back to friends', value: '' }], { cls: 'bottom row', cancel: '' });
  if (c) {
    me.asked = true; duelAgain(me);
    const r = me.ending ? { error: 'duel-gone' } : await duelCall('again', { duel: me.id, sp: pay?.m.sp || myDragon(v.me.sp)?.sp || v.me.sp });
    if (!raidHere(me)) return;
    if (r.error) { me.asked = false; me.gone = true; duelAgain(me); } else if (!me.ending) showDuel(me, r.duel);
    if (!raidHere(me)) return;
    await menu([{ label: 'Back to friends', value: '' }], { cls: 'bottom', cancel: '' });
  }
  me.ending = true; R = null; abandon(); B = null;
  await duelCall('leave', { duel: me.id });
  return friendsBoard();
}
function duelAgain(me) {
  const line = document.querySelector('.raidend .again'), foe = me.view.foe;
  if (line) line.textContent = me.gone || foe.gone ? `${foe.nick} has gone. You can make a new challenge.` : foe.again ? `${foe.nick} wants a rematch!` : me.asked ? `Waiting for ${foe.nick}...` : '';
}
async function joinNext(me, id) {
  const e = epoch, r = await duelCall('poll', { duel: id });
  if (e !== epoch || R !== me) return;
  if (r.error) { me.gone = true; return duelAgain(me); }
  startDuel(r.duel);
}
