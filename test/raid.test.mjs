// Boss raids. The rules run on a made-up clock; the API test needs `npx wrangler dev --port 8799`. Then: node --test test/raid.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { BOSSES, RAID, joinRaid, leaveRaid, openRaid, readHits, startRaid, strike, tick, touch, view } from '../server/raid.mjs';

const NICKS = ['Brave Fox', 'Sunny Owl', 'Lucky Lynx', 'Jolly Panda', 'Misty Otter', 'Silver Gecko', 'Happy Koala'];
const P = NICKS.map((nick, i) => ({ id: 'p' + i, nick, sprite: 'mossnip' }));
let hitNo = 0;
const hit = (kind, extra = { perfect: false }) => ({ id: 'hit-' + String(++hitNo).padStart(6, '0'), kind, ...extra });
const shield = r => hit('shield', { charge: r.charge.n });
/** Move the clock in polling steps, with these players still there. */
function pass(r, from, ms, ids) { for (let t = from + 1000; t <= from + ms; t += 1000) { tick(r, t); if (r.phase === 'fight') ids.forEach(i => touch(r, 'p' + i, t)); } return from + ms; }
function fight(n, boss = 'bramblehorn') { const r = openRaid('raid-1', boss, P[0], 0); for (let i = 1; i < n; i++) joinRaid(r, P[i], 0); assert.equal(startRaid(r, 'p0', 0), undefined); return r; }

test('lobby', () => {
  const r = openRaid('raid-1', 'titan', P[0], 0);
  assert.equal(startRaid(r, 'p0', 0), 'need-two');
  for (let i = 1; i < 6; i++) assert.equal(joinRaid(r, P[i], 0), undefined);
  assert.equal(joinRaid(r, P[6], 0), 'raid-full');
  assert.equal(startRaid(r, 'p1', 0), 'not-host');
  leaveRaid(r, 'p0', 1000);
  assert.equal(startRaid(r, 'p1', 1000), undefined, 'the next player takes over when the host leaves');
  assert.equal(r.max, BOSSES.titan.hp * 5);
  assert.equal(joinRaid(r, P[6], 1000), 'raid-started');

  const s = openRaid('raid-2', 'titan', P[0], 0); joinRaid(s, P[1], 0);
  for (let t = 0; t <= RAID.HOST_WAIT; t += 1000) { tick(s, t); touch(s, 'p0', t); touch(s, 'p1', t); }
  assert.equal(view(s, 'p1', RAID.HOST_WAIT).canStart, true, 'a sleeping host does not block the others');
  touch(s, 'p1', 70000); tick(s, 73000);
  assert.deepEqual(s.players.map(p => p.id), ['p1'], 'players who stop polling leave the lobby');
  tick(s, 90000); assert.equal(s.phase, 'gone', 'an empty lobby is gone');
});

test('shields need two different players', () => {
  const r = fight(2); let t = pass(r, 0, 30000, [0, 1]);
  assert.equal(r.charge.n, 1);
  strike(r, 'p0', [shield(r), shield(r)], t);
  assert.equal(r.charge.by.length, 1, 'one player cannot shield twice');
  strike(r, 'p1', [hit('shield', { charge: 99 })], t); assert.equal(r.charge.by.length, 1, 'a shield for another charge does not count');
  strike(r, 'p1', [shield(r)], t);
  assert.equal(r.charge, null); assert.equal(r.hearts, RAID.HEARTS); assert.equal(r.hp, r.max - 2, 'the magic bounces back');

  const s = fight(2); t = pass(s, 0, 30000, [0, 1]); strike(s, 'p0', [shield(s)], t);
  t = pass(s, t, 17000, [0, 1]); assert.equal(s.hearts, 4, 'one shield only softens the blow');
  t = pass(s, t, 47000, [0, 1]); assert.equal(s.hearts, 2);
  pass(s, t, 48000, [0, 1]); assert.equal(s.phase, 'lost'); assert.equal(s.why, 'hearts');
  const five = fight(5); t = pass(five, 0, 30000, [0, 1, 2, 3, 4]);
  strike(five, 'p0', [shield(five)], t); strike(five, 'p1', [shield(five)], t); assert.ok(five.charge, 'a big team needs three');
  strike(five, 'p2', [shield(five)], t); assert.equal(five.charge, null);
});

test('damage is bounded and counted once', () => {
  const r = fight(2), h = hit('mega', { perfect: true });
  strike(r, 'p0', [h], 0); strike(r, 'p0', [h], 0);
  assert.equal(r.hp, 52 - 4.5);
  for (let i = 0; i < 50; i++) strike(r, 'p0', [hit('mega')], 100);
  assert.equal(r.players[0].hits, 5, 'a flood of spells is ignored');
  assert.equal(readHits([{ id: 'abcdefgh', kind: 'mega', perfect: 'yes' }]), null);
  for (const bad of ['x', [null], [hit('toString')], [hit('quick', {})], [{ ...hit('quick'), id: 'x' }], [hit('shield', { charge: 'a' })], Array(6).fill(hit('quick'))]) assert.equal(readHits(bad), null);
});

test('one very fast player cannot win alone', () => {
  const r = fight(2);
  for (let t = 1000; r.phase === 'fight'; t += 1000) { tick(r, t); if (r.phase !== 'fight') break; touch(r, 'p0', t); touch(r, 'p1', t); strike(r, 'p0', [r.charge ? shield(r) : hit('mega', { perfect: true })], t); }
  assert.equal(r.phase, 'lost'); assert.equal(r.hp, r.max / 2, 'the armour holds until two players shield together');
});

test('away players', () => {
  const r = fight(3); r.hp = 39; // half
  let t = pass(r, 0, 14000, [0, 1]);
  assert.equal(r.players[2].away, true); assert.equal(r.max, 52); assert.equal(r.hp, 26, 'the boss shrinks but keeps its share of HP');
  touch(r, 'p2', t); assert.equal(r.max, 78); assert.equal(r.hp, 39, 'and grows back');
  leaveRaid(r, 'p1', t); leaveRaid(r, 'p2', t);
  tick(r, t + 5000); touch(r, 'p0', t + 5000); assert.equal(r.phase, 'fight');
  assert.equal(joinRaid(r, P[1], t + 6000), undefined, 'a player who left can come back');
  assert.equal(r.aloneAt, null);
  tick(r, t + 3600000); assert.equal(r.phase, 'lost', 'an abandoned raid ends by itself'); assert.equal(r.why, 'left');
});

test('time runs out', () => {
  const r = fight(2);
  for (let t = 1000; r.phase === 'fight'; t += 1000) { tick(r, t); if (r.phase !== 'fight') break; for (const p of ['p0', 'p1']) { touch(r, p, t); if (r.charge) strike(r, p, [shield(r)], t); } }
  assert.equal(r.why, 'time'); assert.equal(r.over, RAID.TIME);
});

const BASE = process.env.BASE || 'http://localhost:8799';
const post = async (path, body) => { const r = await fetch(`${BASE}/api/${path}`, { method: 'POST', body: JSON.stringify(body) }); return { status: r.status, ...await r.json() }; };

test('raid API', async () => {
  const a = await post('create', { nick: 'Brave Fox', sprite: 'mossnip', zone: 'UTC' }), b = await post('join', { nick: 'Sunny Owl', code: a.code }), c = await post('join', { nick: 'Lucky Lynx', code: a.code });
  assert.equal(c.status, 200);
  const as = p => (act, extra) => post('raid', { code: a.code, id: p.id, token: p.token, act, ...extra }), A = as(a), Bo = as(b), C = as(c);
  assert.equal((await A('peek')).raid, null);
  assert.equal((await post('raid', { code: 'fox-moon-cake-1234', id: a.id, token: a.token, act: 'open', boss: 'titan' })).error, 'not-member');
  assert.equal((await post('raid', { code: a.code, id: a.id, token: b.token, act: 'open', boss: 'titan' })).error, 'not-member');
  assert.equal((await A('open', { boss: 'mossnip' })).error, 'bad-boss');
  assert.equal((await A('open', { boss: 'constructor' })).error, 'bad-boss');
  assert.equal((await A('dance')).error, 'bad-raid');
  assert.equal((await Bo('join')).error, 'no-raid');

  const { raid } = await A('open', { boss: 'bramblehorn' }), at = { raid: raid.id };
  assert.equal(raid.phase, 'lobby');
  assert.equal((await A('open', { boss: 'titan' })).raid.id, raid.id, 'opening again after a lost reply is harmless');
  assert.equal((await Bo('open', { boss: 'titan' })).error, 'raid-open');
  assert.equal((await A('start', at)).error, 'need-two');
  assert.equal((await Bo('poll', at)).error, 'raid-gone', 'only raiders may poll');
  assert.equal((await Bo('join')).raid.players.length, 2);
  assert.deepEqual((await post('sync', { code: a.code, id: c.id, token: c.token })).raid, { boss: 'bramblehorn', phase: 'lobby', count: 2, max: 6, mine: false, host: 'Brave Fox' });
  assert.equal((await Bo('start', at)).error, 'not-host');
  let r = await A('start', at);
  assert.equal(r.raid.phase, 'fight'); assert.equal(r.raid.maxHp, 52); assert.equal(r.raid.hearts, 5);
  assert.equal((await C('join')).error, 'raid-started');
  for (const s of [a.id, a.token, b.id, b.token]) assert.ok(!JSON.stringify(r).includes(s), 'no secrets in a raid');

  const one = hit('mega', { perfect: true });
  await A('poll', { ...at, hits: [one] });
  r = await A('poll', { ...at, hits: [one] });
  assert.equal(r.raid.hp, 47.5, 'a repeated hit counts once');
  assert.equal((await A('poll', { ...at, hits: [{ ...one, kind: 'nuke' }] })).error, 'bad-hits');
  assert.equal((await A('leave', at)).status, 200);
  assert.equal((await Bo('poll', at)).raid.players[0].away, true);
  assert.equal((await A('join')).raid.players[0].away, false, 'back in the fight');

  for (let i = 0; i < 40 && r.raid.phase === 'fight'; i++) {
    for (const X of [A, Bo]) r = await X('poll', { ...at, hits: [r.raid.charge ? hit('shield', { charge: r.raid.charge.n }) : hit('mega', { perfect: true })] });
    await new Promise(res => setTimeout(res, 500));
  }
  assert.equal(r.raid.phase, 'won');
  assert.equal((await A('peek')).raid, null, 'a finished raid is not open');
  const next = await C('open', { boss: 'vexnor' });
  assert.equal(next.status, 200);
  assert.equal((await A('poll', at)).raid.phase, 'won', 'slow players still see how the last raid ended');
  assert.equal((await post('leave', { code: a.code, id: c.id, token: c.token })).status, 200);
  assert.equal((await A('peek')).raid, null, 'leaving the group leaves the raid');
});
