/* Friends leaderboard: stars earned here are sent to a small server, grouped by secret code. */

const FRIENDS_KEY = 'runedragons.friends.v1';
let F = store.get(FRIENDS_KEY); // { code, id, token, nick, pending, sending }
const saveFriends = () => F ? store.set(FRIENDS_KEY, F) : store.del(FRIENDS_KEY);
const noStars = () => ({ stars: 0, spells: 0, perfect: 0 });
const KIND_STARS = { quick: 1, strong: 2, mega: 3 };

// Stars are measured against the player's own typing level, so beginners and fast typists earn alike.
function ownLevel() {
  if (!G) return 0;
  return G.cycle && !G.finished ? G.chapter : Math.min(G.unlocked || 0, LEVELS.length - 1);
}
function starsFor(level, kind, r) {
  if (!r.success) return 0;
  return level < ownLevel() ? 1 : KIND_STARS[kind] + (r.errors === 0 ? 1 : 0);
}
function earnStars(level, kind, r) {
  if (!F || !r.success) return;
  F.pending.stars += starsFor(level, kind, r); F.pending.spells++; F.pending.perfect += r.errors === 0 ? 1 : 0;
  saveFriends();
}

async function api(path, body, ms = 10000) {
  try {
    const r = await fetch('/api/' + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) });
    const d = await r.json();
    return r.ok ? d : { error: d.error || 'offline' };
  } catch (e) { return { error: 'offline' }; }
}
const leadSprite = () => G?.party?.[G.active]?.sp || '';

let syncing = null;
function syncFriends() { return syncing ||= doSync().finally(() => { syncing = null; }); }
async function doSync() {
  if (!F) return { error: 'not-member' };
  if (!F.sending && F.pending.spells) {
    // the server takes at most 2000 spells at once
    const p = F.pending, spells = Math.min(p.spells, 2000);
    F.sending = { id: crypto.randomUUID(), spells, perfect: Math.min(p.perfect, spells), stars: Math.min(p.stars, spells * 4) };
    F.pending = noStars(); saveFriends();
  }
  const was = F, batch = F.sending;
  const r = await api('sync', { code: F.code, id: F.id, token: F.token, sprite: leadSprite(), batch });
  if (F !== was) return { error: 'offline' }; // left or loaded a backup meanwhile
  if (r.error === 'not-member') { F = null; saveFriends(); }
  else if (!r.error) { F.sending = null; saveFriends(); if (F.pending.spells) return doSync(); }
  return r;
}
setInterval(() => { if (F && !document.hidden && (F.pending.spells || F.sending)) syncFriends(); }, 60000);

const FRIEND_ERRORS = {
  offline: 'The leaderboard cannot be reached. It needs the internet and the game\'s website. Your stars are kept safe.',
  'no-group': 'No group has that code. Check each word and number.',
  full: 'That group is full.',
  'slow-down': 'Too many tries. Wait one minute, then try again.',
  'not-member': 'You are not in this group any more.',
  'raid-open': 'A friend has just opened a raid. Choose Boss raid to join in!',
  'raid-started': 'That raid has already started. You can join the next one.',
  'raid-full': 'That raid is full. You can join the next one.',
  'no-raid': 'That raid is over. You can open a new one.',
  'raid-gone': 'You are not in that raid any more.',
  'not-host': 'Only the player who opened the raid can start it now.',
  'need-two': 'A raid needs at least two players.',
  'duel-taken': 'That challenge is gone. Someone was quicker, or it was taken back.',
  'duel-busy': 'One of you is already in another duel.',
  'duel-gone': 'That duel is over.',
  'duel-offline': 'The connection was lost. If the duel is still waiting, choose Duel to go back in.',
  'raid-offline': 'The connection was lost. If the raid is still going, choose Boss raid to go back in.',
};
const friendError = e => FRIEND_ERRORS[e] || 'Something went wrong. Please try again.';

function askCode() {
  return new Promise(res => {
    const box = el('div', 'panel center name', '<h2>Type the secret code</h2><input maxlength="40" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="fox-moon-cake-1234" aria-label="Secret code"><p>Enter to join · Esc to go back</p>');
    UI().appendChild(box);
    const input = box.querySelector('input'); input.style.cssText = 'width:600px;font-size:28px'; input.focus();
    const off = pushKeys(e => { if (e.key === 'Escape') done(null); });
    const done = v => { off(); input.blur(); box.remove(); res(v); };
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter' && input.value.trim()) { e.stopPropagation(); done(input.value.trim()); }
      if (e.key === 'Escape') { e.stopPropagation(); done(null); }
    });
  });
}
async function askNick(note = '') {
  for (;;) {
    const names = new Set(); while (names.size < 6) names.add(`${pick(NICK_FIRST)} ${pick(NICK_LAST)}`);
    const n = await menu([...[...names].map(v => ({ label: v, value: v })), { label: 'More names', value: 'more' }, { label: 'Back', value: '' }],
      { title: `${note}Choose your secret nickname`, cls: 'center grid', cancel: '' });
    if (n !== 'more') return n;
  }
}
const friendNote = title => menu([{ label: 'OK', value: 1 }], { title, cls: 'center note', cancel: 1 });

async function friendsBoard() {
  abandon(); Scene.mode = 'title';
  if (!F) {
    const c = await menu([
      { label: 'Join my friends', sub: 'I have a secret code', value: 'join' },
      { label: 'Start a new group', sub: 'Get a code to share', value: 'create' },
      { label: 'Back', value: '' }], { title: 'Friends leaderboard', cls: 'center', cancel: '' });
    if (!c) return showTitle();
    const code = c === 'join' ? await askCode() : null;
    if (c === 'join' && !code) return friendsBoard();
    let note = '';
    for (;;) {
      const nick = await askNick(note); if (!nick) return friendsBoard();
      const e = epoch, r = await api(c, { nick, code, sprite: leadSprite(), zone: Intl.DateTimeFormat().resolvedOptions().timeZone });
      if (e !== epoch) return;
      if (r.error === 'nick-taken') { note = `${nick} is taken.<br>`; continue; }
      if (r.error) { await friendNote(friendError(r.error)); return friendsBoard(); }
      F = { code: r.code, id: r.id, token: r.token, nick: r.nick, pending: noStars(), sending: null }; saveFriends();
      Sound.fx('level');
      if (c === 'create') await showCode();
      break;
    }
  }
  return showBoard();
}
const showCode = () => friendNote(`Secret code<br><span class="code">${esc(F.code)}</span><br><small>Share it only with friends you know.<br>They choose Friends, then Join my friends.</small>`);

async function showBoard() {
  const e = epoch, wait = el('div', 'popup', 'Counting stars...'); UI().appendChild(wait);
  // a sync already running may have left before the newest stars, so send again
  if (syncing) await syncing;
  const r = await syncFriends();
  if (e !== epoch) return;
  wait.remove();
  if (r.error) { await friendNote(friendError(r.error)); return showTitle(); }
  const box = el('div', 'panel board', `<h2>Stars this week</h2><div class="rows"><table>
    <tr><th></th><th></th><th>Speller</th><th>Stars</th><th>Perfect</th><th>Days</th><th>All time</th></tr>
    ${r.players.map((p, i) => `<tr class="${p.me ? 'me' : ''}"><td>${i + 1}</td><td>${Object.hasOwn(SPECIES, p.sprite) ? `<img src="${creatureSprite(p.sprite, true).toDataURL()}" alt="">` : ''}</td>
      <td>${esc(p.nick)}${p.me ? ' (you)' : ''}</td><td><b>★ ${p.week}</b></td><td>${p.perfect}</td><td>${p.days}</td><td>${p.total}</td></tr>`).join('')}</table></div>
    <p class="raidbar"></p><p class="raidbar duelbar"></p><p>Longer spells and perfect spelling earn more stars. A new race starts every Monday.</p>`);
  UI().appendChild(box);
  box.querySelector('.me')?.scrollIntoView({ block: 'nearest' });
  watchRaid(box, r.raid, r.duels);
  const c = await menu([{ label: 'Back', value: '' }, { label: 'Boss raid', value: 'raid' }, { label: 'Duel', value: 'duel' }, { label: 'Refresh', value: 'again' }, { label: 'Secret code', value: 'code' }, { label: 'Leave', value: 'leave' }], { cls: 'bottom row', cancel: '' });
  box.remove();
  if (c === 'again') return showBoard();
  if (c === 'raid') return enterRaid();
  if (c === 'duel') return enterDuel();
  if (c === 'code') { await showCode(); return showBoard(); }
  if (c === 'leave') {
    const ok = await menu([{ label: 'No, stay', value: false }, { label: 'Yes, leave', sub: 'Your stars on this board are erased', value: true }], { title: 'Leave this group?', cls: 'center', cancel: false });
    if (!ok) return showBoard();
    const e2 = epoch, gone = await api('leave', { code: F.code, id: F.id, token: F.token });
    if (e2 !== epoch) return;
    if (gone.error && gone.error !== 'not-member') { await friendNote(friendError(gone.error)); return showBoard(); }
    F = null; saveFriends(); return friendsBoard();
  }
  return showTitle();
}
