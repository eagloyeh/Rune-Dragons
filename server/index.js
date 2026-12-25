/* Friends leaderboard, raid and duel API. Each secret group code is its own Durable Object. */
import { DurableObject } from 'cloudflare:workers';
import { NICK_FIRST, NICK_LAST } from '../src/names.js';
import { BOSSES, RAID, brief, joinRaid, leaveRaid, live, member, openRaid, readHits, startRaid, strike, tick, touch, view } from './raid.mjs';
import * as Duel from './duel.mjs';

const WORDS = 'apple arrow bear bell bird boat book bridge cake candle castle cloud comet corn crown daisy drum eagle feather fern fire fish flute forest fox frog garden gem hill honey island jungle kite lake lamp leaf lemon lion maple melon moon mountain ocean otter owl peach pearl pepper piano pine planet pond rain river robin rocket rose seed shell snow star sun tiger tree'.split(' ');
const CODE_RE = /^[a-z]{3,8}-[a-z]{3,8}-[a-z]{3,8}-\d{4}$/;
const MAX_PLAYERS = 40, MAX_SPELLS = 2000, MAX_STARS_PER_SPELL = 4, MAX_STARS_PER_DAY = 5000;

const rand = n => crypto.getRandomValues(new Uint32Array(1))[0] % n;
const newCode = () => `${WORDS[rand(WORDS.length)]}-${WORDS[rand(WORDS.length)]}-${WORDS[rand(WORDS.length)]}-${1000 + rand(9000)}`;
const cleanCode = s => typeof s === 'string' ? s.trim().toLowerCase().replace(/[\s-]+/g, '-').slice(0, 40) : '';
const goodNick = s => { const [a, b, extra] = String(s).split(' '); return !extra && NICK_FIRST.includes(a) && NICK_LAST.includes(b); };
const goodSprite = s => typeof s === 'string' && /^[a-z]{1,16}$/.test(s) ? s : '';
const whole = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;
const goodZone = z => { try { new Intl.DateTimeFormat('en-CA', { timeZone: z }); return typeof z === 'string'; } catch { return false; } };
const fail = (status, error) => ({ status, error });

/** Monday of the week holding a YYYY-MM-DD date. */
export function mondayOf(day) {
  const d = new Date(day + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
  return d.toISOString().slice(0, 10);
}

export class Group extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.sql = ctx.storage.sql; }

  // A wrong code must not leave anything stored, so tables exist only once a group is created.
  exists() { return this.sql.exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'players'").toArray().length > 0; }

  create(zone) {
    if (this.exists()) return false;
    this.sql.exec(`
      CREATE TABLE info (zone TEXT NOT NULL);
      CREATE TABLE players (id TEXT PRIMARY KEY, token TEXT NOT NULL, nick TEXT NOT NULL UNIQUE, sprite TEXT NOT NULL, batch TEXT NOT NULL DEFAULT '');
      CREATE TABLE days (player TEXT NOT NULL, day TEXT NOT NULL, stars INTEGER NOT NULL, spells INTEGER NOT NULL, perfect INTEGER NOT NULL, PRIMARY KEY (player, day));
    `);
    this.sql.exec('INSERT INTO info VALUES (?)', zone);
    return true;
  }

  join(nick, sprite) {
    if (!this.exists()) return fail(404, 'no-group');
    const { n } = this.sql.exec('SELECT COUNT(*) AS n FROM players').one();
    if (n >= MAX_PLAYERS) return fail(409, 'full');
    if (this.sql.exec('SELECT 1 FROM players WHERE nick = ?', nick).toArray().length) return fail(409, 'nick-taken');
    const id = crypto.randomUUID(), token = crypto.randomUUID();
    this.sql.exec('INSERT INTO players (id, token, nick, sprite) VALUES (?, ?, ?, ?)', id, token, nick, sprite);
    return { status: 200, id, token, nick };
  }

  player(id, token) {
    if (!this.exists()) return null;
    return this.sql.exec('SELECT * FROM players WHERE id = ? AND token = ?', id, token).toArray()[0] || null;
  }

  today() { return new Intl.DateTimeFormat('en-CA', { timeZone: this.sql.exec('SELECT zone FROM info').one().zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }

  sync(id, token, sprite, batch) {
    const p = this.player(id, token);
    if (!p) return fail(401, 'not-member');
    const day = this.today();
    // A batch sent twice (after a lost reply) counts once.
    if (batch && batch.id !== p.batch) {
      this.sql.exec(`INSERT INTO days VALUES (?, ?, ?, ?, ?) ON CONFLICT (player, day) DO UPDATE SET
        stars = MIN(stars + excluded.stars, ?), spells = spells + excluded.spells, perfect = perfect + excluded.perfect`,
        id, day, Math.min(batch.stars, MAX_STARS_PER_DAY), batch.spells, batch.perfect, MAX_STARS_PER_DAY);
      this.sql.exec('UPDATE players SET batch = ? WHERE id = ?', batch.id, id);
    }
    if (sprite && sprite !== p.sprite) this.sql.exec('UPDATE players SET sprite = ? WHERE id = ?', sprite, id);
    const monday = mondayOf(day);
    const players = this.sql.exec(`SELECT p.id = ? AS me, p.nick, p.sprite,
        COALESCE(SUM(CASE WHEN d.day >= ? THEN d.stars END), 0) AS week,
        COALESCE(SUM(CASE WHEN d.day >= ? THEN d.perfect END), 0) AS perfect,
        COUNT(CASE WHEN d.day >= ? THEN 1 END) AS days,
        COALESCE(SUM(d.stars), 0) AS total
      FROM players p LEFT JOIN days d ON d.player = p.id
      GROUP BY p.id ORDER BY week DESC, perfect DESC, total DESC, p.nick`, id, monday, monday, monday).toArray();
    return { status: 200, players, raid: this.raidNow(id), duels: this.duelsNow(id) };
  }

  leave(id, token) {
    if (!this.player(id, token)) return fail(401, 'not-member');
    const s = this.raids();
    if (s.raid) { leaveRaid(s.raid, id, Date.now(), true); this.saveRaids(); }
    for (const d of this.duels()) if (Duel.live(d) && Duel.seatOf(d, id) >= 0) Duel.leaveDuel(d, id, Date.now(), true);
    this.saveDuels();
    this.sql.exec('DELETE FROM days WHERE player = ?', id);
    this.sql.exec('DELETE FROM players WHERE id = ?', id);
    return { status: 200 };
  }

  /* One raid at a time, kept as one JSON row: raid = the current one, last = the one before, for players who are slow to see how it ended.
     Groups made before raids existed have no such table; only a member opening a raid creates it. */
  raids() {
    if (!this.state) {
      const has = this.sql.exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'raid'").toArray().length;
      const row = has && this.sql.exec('SELECT state FROM raid').toArray()[0];
      this.state = row ? JSON.parse(row.state) : { raid: null, last: null }; this.savedAt = Date.now(); this.saved = this.raidMark();
    }
    const s = this.state, now = Date.now();
    if (s.raid) tick(s.raid, now);
    if (s.raid?.phase === 'gone' || s.raid && !live(s.raid) && now - s.raid.over > RAID.KEEP) s.raid = null;
    if (s.last && now - s.last.over > RAID.KEEP) s.last = null;
    return s;
  }
  raidMark() { const r = this.state.raid; return r ? [r.id, r.phase, r.fed, r.charges, !!r.charge, r.charge?.by.length, r.hearts, r.players.length].join() : ''; }
  // Quiet polls only move the last-seen times, so those are written every few seconds rather than every time.
  saveRaids() {
    const now = Date.now(), mark = this.raidMark();
    if (mark === this.saved && (!mark || now - this.savedAt < 5000)) return;
    this.sql.exec('CREATE TABLE IF NOT EXISTS raid (one INTEGER PRIMARY KEY, state TEXT NOT NULL)');
    this.sql.exec('INSERT OR REPLACE INTO raid VALUES (1, ?)', JSON.stringify(this.state));
    this.saved = mark; this.savedAt = now;
  }
  raidNow(id) { const s = this.raids(); this.saveRaids(); return brief(s.raid, id); }

  raid(id, token, act, { boss, raid, hits }) {
    const p = this.player(id, token);
    if (!p) return fail(401, 'not-member');
    const reply = this.raidAct(p, act, boss, raid, hits, Date.now());
    this.saveRaids();
    return reply;
  }
  raidAct(p, act, boss, raid, hits, now) {
    const s = this.raids(), r = s.raid, show = x => ({ status: 200, raid: view(x, p.id, now) });
    if (act === 'peek') return { status: 200, raid: brief(r, p.id), duels: this.duelsNow(p.id) };
    if (act === 'open') {
      if (live(r)) return member(r, p.id) ? (touch(r, p.id, now), show(r)) : fail(409, 'raid-open');
      if (r) s.last = r;
      return show(s.raid = openRaid(crypto.randomUUID(), boss, p, now));
    }
    if (act === 'join') {
      if (!live(r)) return fail(404, 'no-raid');
      const error = joinRaid(r, p, now);
      return error ? fail(409, error) : show(r);
    }
    const mine = [r, s.last].find(x => x && x.id === raid && member(x, p.id));
    if (!mine) return fail(404, 'raid-gone');
    if (act === 'leave') { leaveRaid(mine, p.id, now); return { status: 200 }; }
    touch(mine, p.id, now);
    if (act === 'start') { const error = startRaid(mine, p.id, now); if (error) return fail(409, error); }
    else strike(mine, p.id, hits, now);
    return show(mine);
  }

  /* Duels: many at a time, one row each, in a table that only a member's first challenge creates. */
  duels() {
    if (!this.duelRows) {
      const has = this.sql.exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'duel'").toArray().length;
      this.duelRows = new Map(has ? this.sql.exec('SELECT id, state FROM duel').toArray().map(r => [r.id, { d: JSON.parse(r.state), mark: '', at: 1 }]) : []);
    }
    const now = Date.now(), rows = [...this.duelRows.values()];
    for (const { d } of rows) Duel.tick(d, now);
    return rows.map(r => r.d);
  }
  saveDuels() {
    const now = Date.now();
    for (const [id, row] of this.duelRows) {
      const { d } = row, mark = [d.phase, d.fed, d.next, ...d.players.map(p => [p.ids.at(-1), p.again, p.gone])].join();
      if (d.why === 'gone' || d.phase === 'over' && now - d.over > Duel.DUEL.KEEP) {
        this.duelRows.delete(id); if (row.at) this.sql.exec('DELETE FROM duel WHERE id = ?', id);
      } else if (mark !== row.mark || now - row.at >= 5000) {
        this.sql.exec('CREATE TABLE IF NOT EXISTS duel (id TEXT PRIMARY KEY, state TEXT NOT NULL)');
        this.sql.exec('INSERT OR REPLACE INTO duel VALUES (?, ?)', id, JSON.stringify(d));
        row.mark = mark; row.at = now;
      }
    }
  }
  addDuel(d) { this.duelRows.set(d.id, { d, mark: '', at: 0 }); return d; }
  duelsNow(id) { const list = this.duels(); this.saveDuels(); return Duel.brief(list, id); }

  duel(id, token, act, ask) {
    const p = this.player(id, token);
    if (!p) return fail(401, 'not-member');
    const reply = this.duelAct(p, act, ask, Date.now());
    this.saveDuels();
    return reply;
  }
  duelAct(p, act, { sp, duel, hits }, now) {
    const list = this.duels(), show = d => ({ status: 200, duel: Duel.view(d, p.id, now) });
    const own = list.find(d => Duel.live(d) && Duel.seatOf(d, p.id) >= 0), d = list.find(x => x.id === duel);
    if (act === 'open') {
      if (own) { Duel.touch(own, p.id, now); return show(own); }
      return show(this.addDuel(Duel.openDuel(crypto.randomUUID(), p, sp, now)));
    }
    if (act === 'accept') {
      if (d && d === own && d.phase === 'fight') { Duel.touch(d, p.id, now); return show(d); } // asked again after a lost reply
      if (own?.phase === 'fight') return fail(409, 'duel-busy');
      if (!d || d === own || d.phase !== 'open') return fail(409, 'duel-taken');
      if (own) Duel.leaveDuel(own, p.id, now);
      Duel.acceptDuel(d, p, sp, now);
      return show(d);
    }
    if (!d || d.why === 'gone' || Duel.seatOf(d, p.id) < 0) return fail(404, 'duel-gone');
    if (act === 'leave') { Duel.leaveDuel(d, p.id, now); return { status: 200 }; }
    Duel.touch(d, p.id, now);
    if (act === 'again') {
      // someone who has started another duel meanwhile cannot be pulled out of it
      if (d.players.some(x => list.some(o => Duel.live(o) && Duel.seatOf(o, x.id) >= 0))) { if (!d.next) return fail(409, 'duel-busy'); }
      else { const next = Duel.rematch(d, p.id, sp, crypto.randomUUID(), now); if (next) this.addDuel(next); }
    } else Duel.strike(d, p.id, hits, now);
    return show(d);
  }
}

function readBatch(b) {
  if (b == null) return null;
  const ok = typeof b === 'object' && typeof b.id === 'string' && /^[\w-]{8,40}$/.test(b.id) && whole(b.spells, MAX_SPELLS)
    && whole(b.perfect, b.spells) && whole(b.stars, b.spells * MAX_STARS_PER_SPELL);
  return ok ? { id: b.id, stars: b.stars, spells: b.spells, perfect: b.perfect } : undefined;
}

async function handle(path, body, env, ip) {
  if (path === '/api/create' || path === '/api/join') {
    if (!(await env.JOIN_LIMIT.limit({ key: ip })).success) return fail(429, 'slow-down');
    if (!goodNick(body.nick)) return fail(400, 'bad-nick');
    const sprite = goodSprite(body.sprite);
    if (path === '/api/join') {
      const code = cleanCode(body.code);
      if (!CODE_RE.test(code)) return fail(404, 'no-group');
      return { ...await env.GROUPS.getByName(code).join(body.nick, sprite), code };
    }
    const zone = goodZone(body.zone) ? body.zone : 'UTC';
    for (let i = 0; i < 5; i++) {
      const code = newCode(), group = env.GROUPS.getByName(code);
      if (await group.create(zone)) return { ...await group.join(body.nick, sprite), code };
    }
    return fail(500, 'try-again');
  }
  if (path === '/api/sync' || path === '/api/leave') {
    if (!(await env.SYNC_LIMIT.limit({ key: ip })).success) return fail(429, 'slow-down');
    const code = cleanCode(body.code), { id, token } = body;
    if (!CODE_RE.test(code) || typeof id !== 'string' || typeof token !== 'string') return fail(401, 'not-member');
    const group = env.GROUPS.getByName(code);
    if (path === '/api/leave') return group.leave(id, token);
    const batch = readBatch(body.batch);
    if (batch === undefined) return fail(400, 'bad-batch');
    return group.sync(id, token, goodSprite(body.sprite), batch);
  }
  if (path === '/api/raid') {
    if (!(await env.RAID_LIMIT.limit({ key: ip })).success) return fail(429, 'slow-down');
    const code = cleanCode(body.code), { id, token, act } = body;
    if (!CODE_RE.test(code) || typeof id !== 'string' || typeof token !== 'string') return fail(401, 'not-member');
    if (!['peek', 'open', 'join', 'start', 'poll', 'leave'].includes(act)) return fail(400, 'bad-raid');
    if (act === 'open' && !(typeof body.boss === 'string' && Object.hasOwn(BOSSES, body.boss))) return fail(400, 'bad-boss');
    if (['start', 'poll', 'leave'].includes(act) && !(typeof body.raid === 'string' && body.raid.length <= 40)) return fail(400, 'bad-raid');
    const hits = readHits(body.hits);
    if (!hits) return fail(400, 'bad-hits');
    return env.GROUPS.getByName(code).raid(id, token, act, { boss: body.boss, raid: body.raid, hits });
  }
  if (path === '/api/duel') {
    if (!(await env.DUEL_LIMIT.limit({ key: ip })).success) return fail(429, 'slow-down');
    const code = cleanCode(body.code), { id, token, act, sp, duel } = body;
    if (!CODE_RE.test(code) || typeof id !== 'string' || typeof token !== 'string') return fail(401, 'not-member');
    if (!['open', 'accept', 'poll', 'leave', 'again'].includes(act)) return fail(400, 'bad-duel');
    if (['open', 'accept', 'again'].includes(act) && !(typeof sp === 'string' && Object.hasOwn(Duel.DRAGONS, sp))) return fail(400, 'bad-dragon');
    if (act !== 'open' && !(typeof duel === 'string' && duel.length <= 40)) return fail(400, 'bad-duel');
    const hits = readHits(body.hits);
    if (!hits) return fail(400, 'bad-hits');
    return env.GROUPS.getByName(code).duel(id, token, act, { sp, duel, hits });
  }
  return fail(404, 'not-found');
}

export default {
  async fetch(request, env) {
    const reply = ({ status, ...data }) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } });
    const { pathname } = new URL(request.url);
    if (!pathname.startsWith('/api/')) return new Response('Not found', { status: 404 });
    if (request.method !== 'POST') return reply(fail(405, 'post-only'));
    const text = await request.text();
    let body;
    try { body = text.length < 2000 ? JSON.parse(text) : null; } catch { body = null; }
    if (!body || typeof body !== 'object') return reply(fail(400, 'bad-request'));
    return reply(await handle(pathname, body, env, request.headers.get('cf-connecting-ip') || 'local'));
  },
};
