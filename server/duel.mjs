/* Duel rules: two friends, one dragon each. Plain functions over one JSON state, like raid.mjs; the caller passes server time.

   Keeping it fair: a spell's power depends on its kind, never on the typing level or the dragon's level. After a spell the dragon must
   catch its breath, longer for bigger spells. A spell typed sooner waits for it, so speed above a calm pace only buys time to raise shields. And the dragon that is behind takes heart: its spells hit harder the further behind it is. */
export const DUEL = {
  HP: 100, START: 3000, TIME: 240000,
  WINDOW: 10000, GRACE: 1500, BLOCK: 0.4,  // time to shield against a mega spell, network slack, share that still gets through
  PERFECT: 1.1, BEATS: 1.1, WEAK: 0.92,     // spelling without a mistake; element against element
  HEART: 60, HEART_MAX: 0.9,                // being 60 HP behind would double a spell's power; capped at +90%
  LAST: 1000,                               // after the finishing hit, a spell already on its way still counts
  AWAY: 12000, BUDGET: 30000,               // silent this long = away; the duel stands still for this long in all, per player
  OPEN: 600000, KEEP: 120000, FEED: 12, SEEN_HITS: 24,
};
export const SPELLS = { quick: { dmg: 7, breath: 6000 }, strong: { dmg: 11, breath: 9000 }, mega: { dmg: 20, breath: 14000 } };
// Every creature a player can own, with its element. Has to match src/data.js; the tests check that.
export const DRAGONS = {
  cinderpip: 'fire', cinderwing: 'fire', cindraleth: 'fire', bubblefin: 'water', tidewing: 'water', marivorn: 'water', mossnip: 'leaf', fernwing: 'leaf', oakendrake: 'leaf',
  lantling: 'fire', acornel: 'leaf', hootlet: 'star', pagewing: 'star', pebblit: 'leaf', duskit: 'star', gearbug: 'star', inkpot: 'water', sparkite: 'star', rimeshell: 'water',
};
const BEATS = { fire: 'leaf', leaf: 'water', water: 'fire' };

export const live = d => d?.phase === 'open' || d?.phase === 'fight';
export const seatOf = (d, id) => d ? d.players.findIndex(p => p.id === id) : -1;
const seat = ({ id, nick }, sp, now) => ({ id, nick, sp, seen: now, away: false, awayAt: 0, budget: DUEL.BUDGET, hp: DUEL.HP, ready: 0, queue: null, mega: null, ids: [], spells: 0, again: false, gone: false });
const tell = (d, k, by, v = 0, x = {}) => { d.feed.push({ n: ++d.fed, k, by, v, ...x }); if (d.feed.length > DUEL.FEED) d.feed.shift(); };
const finish = (d, why, winner, t) => { d.phase = 'over'; d.why = why; d.winner = winner; d.over = t; for (const p of d.players) p.queue = p.mega = null; };
const ahead = d => { const [a, b] = d.players.map(p => Math.round(p.hp * 10)); return a === b ? -1 : a > b ? 0 : 1; };

export const openDuel = (id, p, sp, now) => ({ id, phase: 'open', why: '', winner: -1, at: now, over: 0, players: [seat(p, sp, now)], feed: [], fed: 0, megas: 0, lag: 0, froze: null, ko: null, ends: 0, next: '' });
export function acceptDuel(d, p, sp, now) {
  if (d.phase !== 'open') return 'duel-taken';
  d.players.push(seat(p, sp, now)); d.phase = 'fight'; d.ends = now + DUEL.START + DUEL.TIME;
  for (const x of d.players) { x.seen = now; x.ready = now + DUEL.START; }
}

// Game time stands still while a player is away.
const clock = (d, now) => (d.froze ?? now) - d.lag;
function setAway(d, p, away, now) {
  if (p.away === away) return;
  p.away = away; tell(d, away ? 'away' : 'back', d.players.indexOf(p));
  if (away) { p.awayAt = now; d.froze ??= now; return; }
  p.budget -= now - p.awayAt;
  if (!d.players.some(x => x.away)) { d.lag += now - d.froze; d.froze = null; }
}
export function touch(d, id, now) { const p = d.players[seatOf(d, id)]; p.seen = now; if (d.phase === 'fight') setAway(d, p, false, now); }

function land(d, i, kind, perfect, held, t) {
  const p = d.players[i], foe = d.players[1 - i], mine = DRAGONS[p.sp], theirs = DRAGONS[foe.sp];
  const v = SPELLS[kind].dmg * (perfect ? DUEL.PERFECT : 1) * (BEATS[mine] === theirs ? DUEL.BEATS : BEATS[theirs] === mine ? DUEL.WEAK : 1)
    * (1 + Math.min(DUEL.HEART_MAX, Math.max(0, foe.hp - p.hp) / DUEL.HEART)) * (held ? DUEL.BLOCK : 1);
  foe.hp = Math.max(0, foe.hp - v); if (foe.hp < 0.05) foe.hp = 0;
  tell(d, kind, i, Math.round(v * 10) / 10, held ? { held: true } : {});
  if (!foe.hp) d.ko ??= t + DUEL.LAST;
}
function fire(d, i, { kind, perfect }, t) {
  const p = d.players[i];
  p.queue = null; p.ready = t + SPELLS[kind].breath; p.spells++;
  if (kind !== 'mega') return land(d, i, kind, perfect, false, t);
  p.mega = { n: ++d.megas, lands: t + DUEL.WINDOW, perfect }; tell(d, 'charge', i);
}
function landMega(d, i, held, t) { const m = d.players[i].mega; d.players[i].mega = null; land(d, i, 'mega', m.perfect, held, t); }

/** Play out everything that was due by now, oldest first. */
export function tick(d, now) {
  if (d.phase === 'open' && (now - d.players[0].seen >= DUEL.AWAY || now - d.at >= DUEL.OPEN)) finish(d, 'gone', -1, now);
  while (d.phase === 'fight') {
    const due = d.players.map((p, i) => p.away
      ? [p.awayAt + p.budget, t => finish(d, 'left', d.players[1 - i].away ? -1 : 1 - i, t)]
      : [p.seen + DUEL.AWAY, t => setAway(d, p, true, t)]);
    if (d.froze == null) {
      const add = (at, act) => due.push([at + d.lag, () => act(at)]);
      add(d.ends, () => finish(d, 'time', ahead(d), now));
      if (d.ko != null) add(d.ko, () => finish(d, 'ko', ahead(d), now));
      d.players.forEach((p, i) => {
        if (p.queue) add(p.ready, t => fire(d, i, p.queue, t));
        if (p.mega) add(p.mega.lands + DUEL.GRACE, t => landMega(d, i, false, t));
      });
    }
    const [t, act] = due.reduce((a, b) => b[0] < a[0] ? b : a);
    if (t > now) break;
    act(t);
  }
}

/** Hits must already have passed readHits in raid.mjs. Each id counts once; one spell may wait for the dragon's breath. */
export function strike(d, id, hits, now) {
  const i = seatOf(d, id), p = d.players[i], t = clock(d, now);
  for (const h of hits) {
    if (d.phase !== 'fight') return;
    if (p.ids.includes(h.id)) continue;
    p.ids.push(h.id); if (p.ids.length > DUEL.SEEN_HITS) p.ids.shift();
    if (h.kind === 'shield') { if (d.players[1 - i].mega?.n === h.charge) landMega(d, 1 - i, true, t); }
    else if (p.queue) continue;
    else if (t >= p.ready) fire(d, i, h, t);
    else p.queue = { kind: h.kind, perfect: h.perfect };
  }
}

/** Leaving a fight only stops the clock for a while, so a pause or a slip can be undone. */
export function leaveDuel(d, id, now, forGood = false) {
  const i = seatOf(d, id), p = d.players[i]; if (!p) return;
  p.gone = d.phase !== 'fight' || forGood; p.again = false;
  if (d.phase === 'open') finish(d, 'gone', -1, now);
  else if (d.phase === 'fight') { if (forGood) finish(d, 'left', 1 - i, now); else setAway(d, p, true, now); }
}
/** Both asked for another round: a new duel. The dragon is named again, as it may have evolved. */
export function rematch(d, id, sp, newId, now) {
  const p = d.players[seatOf(d, id)], [a, b] = d.players;
  if (d.phase !== 'over' || d.next) return null;
  p.again = true; p.gone = false; p.sp = sp;
  if (!a.again || !b.again || [a, b].some(x => now - x.seen > DUEL.AWAY)) return null;
  const n = openDuel(newId, a, a.sp, now); acceptDuel(n, b, b.sp, now); d.next = newId;
  return n;
}

/** What one player may see: 'me' and 'foe' by seat, nicknames only, never ids. */
export function view(d, id, now) {
  const i = seatOf(d, id), t = clock(d, now), who = n => n < 0 ? '' : n === i ? 'me' : 'foe', left = at => Math.max(0, at - t);
  const v = { id: d.id, phase: d.phase, why: d.why, winner: who(d.winner), next: d.next };
  const show = p => p && { nick: p.nick, sp: p.sp, hp: Math.ceil(p.hp), max: DUEL.HP, away: p.away, spells: p.spells, breath: left(p.ready), queue: !!p.queue, again: p.again,
    mega: p.mega && { n: p.mega.n, left: left(p.mega.lands) }, gone: p.gone || now - p.seen > DUEL.AWAY };
  const gone = d.players.find(p => p.away);
  return { ...v, me: show(d.players[i]), foe: show(d.players[1 - i]) || null, left: left(d.ends), wait: gone && d.phase === 'fight' ? Math.max(0, gone.awayAt + gone.budget - now) : 0,
    feed: d.feed.map(f => ({ ...f, by: who(f.by) })) };
}
export const brief = (list, id) => {
  const mine = list.find(d => live(d) && seatOf(d, id) >= 0);
  return { mine: mine ? mine.phase : '', open: list.filter(d => d.phase === 'open' && d !== mine).slice(0, 8).map(d => ({ id: d.id, nick: d.players[0].nick, sp: d.players[0].sp })), going: list.filter(d => d.phase === 'fight').length };
};
