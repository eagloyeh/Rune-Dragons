/* Raid rules. Plain functions over one JSON state; the caller passes server time, so nothing here needs a timer. */
export const RAID = {
  MIN: 2, MAX: 6, HEARTS: 5, TIME: 300000,
  WINDOW: 15000, GRACE: 1500,          // time to shield, plus slack for the network
  AWAY: 12000, ALONE: 30000,           // silent this long = away; fewer than two here this long = over
  LOBBY: 600000, HOST_WAIT: 60000,     // a lobby's life; after HOST_WAIT anyone in it may start
  ARMOUR: 0.5, REGROUP: 8000,          // at this share of HP only a held shield lets spells through; time to the next charge then
  KEEP: 600000, BUCKET: 8000, FEED: 12, SEEN_HITS: 24,
};
// hp is per player; every = calm time between charges
export const BOSSES = {
  bramblehorn: { hp: 26, every: 30000 }, gloomstump: { hp: 32, every: 28000 }, shardback: { hp: 38, every: 26000 },
  titan: { hp: 44, every: 24000 }, stormcrag: { hp: 50, every: 22000 }, vexnor: { hp: 60, every: 20000 },
};
// ms = the least time a spell can take; spells arriving faster than that on average are ignored
const SPELLS = { quick: { dmg: 1, ms: 600 }, strong: { dmg: 2, ms: 1000 }, mega: { dmg: 3.6, ms: 1500 } };
const PERFECT = 1.25;

const here = r => r.players.filter(p => !p.away);
const need = r => here(r).length >= 5 ? 3 : 2;
export const live = r => r?.phase === 'lobby' || r?.phase === 'fight';
export const member = (r, id) => r?.players.find(p => p.id === id);
const tell = (r, k, who, v) => { r.feed.push({ n: ++r.fed, k, who, v }); if (r.feed.length > RAID.FEED) r.feed.shift(); };
const finish = (r, phase, why, t) => { r.phase = phase; r.why = why; r.over = t; r.charge = null; };
const seat = ({ id, nick, sprite }, now) => ({ id, nick, sprite, seen: now, away: false, hits: 0, ids: [], bucket: RAID.BUCKET, at: now });

export const openRaid = (id, boss, p, now) => ({ id, boss, phase: 'lobby', why: '', at: now, over: 0, players: [seat(p, now)], feed: [], fed: 0, charge: null, charges: 0 });

export function joinRaid(r, p, now) {
  if (member(r, p.id)) return touch(r, p.id, now);
  if (r.phase !== 'lobby') return 'raid-started';
  if (r.players.length >= RAID.MAX) return 'raid-full';
  r.players.push(seat(p, now));
}

// The first player is the host, so when a host goes the next in line takes over.
const canStart = (r, id, now) => r.players[0]?.id === id || now - r.at >= RAID.HOST_WAIT;
export function startRaid(r, id, now) {
  if (r.phase !== 'lobby') return;
  if (!canStart(r, id, now)) return 'not-host';
  if (r.players.length < RAID.MIN) return 'need-two';
  r.phase = 'fight'; r.n = r.players.length; r.hp = r.max = BOSSES[r.boss].hp * r.n; r.hearts = RAID.HEARTS; r.armour = true;
  r.ends = now + RAID.TIME; r.next = now + BOSSES[r.boss].every; r.aloneAt = null;
  for (const p of r.players) { p.seen = now; p.at = now; }
}

// Boss strength follows how many players are really here, keeping the same share of HP left.
function recount(r, t) {
  if (r.phase !== 'fight') return;
  const n = Math.max(RAID.MIN, here(r).length);
  if (n !== r.n) { r.hp *= n / r.n; r.max = BOSSES[r.boss].hp * n; r.n = n; }
  r.aloneAt = here(r).length < RAID.MIN ? r.aloneAt ?? t : null;
  checkShield(r, t);
}
// However fast one player is, the armour stops them until the team has held a shield together.
const armoured = r => r.armour && r.hp <= r.max * RAID.ARMOUR + 0.001;
function hurt(r, dmg, t) {
  r.hp = Math.max(r.armour ? r.max * RAID.ARMOUR : 0, r.hp - dmg);
  if (armoured(r) && !r.charge) r.next = Math.min(r.next, t + RAID.REGROUP);
  if (r.hp < 0.001) { r.hp = 0; finish(r, 'won', '', t); }
}
function checkShield(r, t) {
  if (!r.charge || r.charge.by.length < need(r)) return;
  r.charge = null; r.armour = false; r.next = t + BOSSES[r.boss].every;
  tell(r, 'block', '', r.n); hurt(r, r.n, t);
}
function setAway(r, p, away, t) { if (p.away === away) return; p.away = away; tell(r, away ? 'away' : 'back', p.nick, 0); recount(r, t); }

export function touch(r, id, now) { const p = member(r, id); p.seen = now; if (r.phase === 'fight') setAway(r, p, false, now); }

/** Play out everything that was due by now, oldest first. */
export function tick(r, now) {
  if (r.phase === 'lobby') {
    r.players = r.players.filter(p => now - p.seen < RAID.AWAY);
    if (!r.players.length || now - r.at >= RAID.LOBBY) finish(r, 'gone', '', now);
  }
  while (r.phase === 'fight') {
    const due = here(r).map(p => [p.seen + RAID.AWAY, t => setAway(r, p, true, t)]);
    due.push([r.ends, t => finish(r, 'lost', 'time', t)]);
    if (r.aloneAt != null) due.push([r.aloneAt + RAID.ALONE, t => finish(r, 'lost', 'left', t)]);
    if (r.charge) due.push([r.charge.lands + RAID.GRACE, t => {
      const lost = Math.min(r.hearts, r.charge.by.length ? 1 : 2); // one shield softens the blow
      r.hearts -= lost; r.charge = null; r.next = t + (armoured(r) ? RAID.REGROUP : BOSSES[r.boss].every); tell(r, 'strike', '', lost);
      if (!r.hearts) finish(r, 'lost', 'hearts', t);
    }]);
    else due.push([r.next, t => { r.charge = { n: ++r.charges, lands: t + RAID.WINDOW, by: [] }; }]);
    const [t, act] = due.reduce((a, b) => b[0] < a[0] ? b : a);
    if (t > now) break;
    act(t);
  }
}

/** Hits must already have passed readHits. Each id counts once. */
export function strike(r, id, hits, now) {
  const p = member(r, id);
  for (const h of hits) {
    if (r.phase !== 'fight') return;
    if (p.ids.includes(h.id)) continue;
    p.ids.push(h.id); if (p.ids.length > RAID.SEEN_HITS) p.ids.shift();
    if (h.kind === 'shield') {
      if (r.charge?.n !== h.charge || r.charge.by.includes(id)) continue;
      r.charge.by.push(id); p.hits++; tell(r, 'shield', p.nick, 0); checkShield(r, now); continue;
    }
    p.bucket = Math.min(RAID.BUCKET, p.bucket + now - p.at); p.at = now;
    const s = SPELLS[h.kind]; if (p.bucket < s.ms) continue;
    p.bucket -= s.ms; p.hits++;
    const dmg = armoured(r) ? 0 : s.dmg * (h.perfect ? PERFECT : 1);
    tell(r, h.kind, p.nick, dmg); hurt(r, dmg, now);
  }
}

/** Leaving a fight only marks the player away, so a slip of the finger can be undone by joining again. */
export function leaveRaid(r, id, now, forGood = false) {
  const p = member(r, id); if (!p) return;
  if (r.phase === 'fight' && !forGood) return setAway(r, p, true, now);
  if (!live(r) && !forGood) return;
  if (r.charge) r.charge.by = r.charge.by.filter(x => x !== id);
  r.players = r.players.filter(x => x !== p);
  if (!r.players.length) finish(r, 'gone', '', now); else recount(r, now);
}

export function readHits(list) {
  if (list == null) return [];
  if (!Array.isArray(list) || list.length > 5) return null;
  const ok = list.every(h => h && typeof h === 'object' && typeof h.id === 'string' && /^[\w-]{8,40}$/.test(h.id)
    && (h.kind === 'shield' ? Number.isInteger(h.charge) : Object.hasOwn(SPELLS, h.kind) && typeof h.perfect === 'boolean'));
  return ok ? list : null;
}

export const brief = (r, id) => live(r) ? { boss: r.boss, phase: r.phase, count: r.players.length, max: RAID.MAX, mine: !!member(r, id), host: r.players[0].nick } : null;

/** What one player may see: nicknames only, never ids. */
export function view(r, id, now) {
  const v = { id: r.id, boss: r.boss, phase: r.phase, why: r.why, canStart: r.phase === 'lobby' && canStart(r, id, now), min: RAID.MIN, max: RAID.MAX,
    players: r.players.map((p, i) => ({ me: p.id === id, host: i === 0, nick: p.nick, sprite: p.sprite, away: p.away, hits: p.hits, shield: !!r.charge?.by.includes(p.id) })) };
  if (r.phase === 'lobby') return v;
  return { ...v, hp: Math.ceil(r.hp * 10) / 10, maxHp: r.max, hearts: r.hearts, armour: armoured(r), maxHearts: RAID.HEARTS, left: Math.max(0, r.ends - now), feed: r.feed,
    charge: r.charge && { n: r.charge.n, left: Math.max(0, r.charge.lands - now), got: r.charge.by.length, need: need(r) } };
}
