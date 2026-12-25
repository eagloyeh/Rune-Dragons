// Friendly duels. The rules run on a made-up clock; the API test needs the local server, see README. Then: node --test test/duel.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { DRAGONS, DUEL, SPELLS, acceptDuel, leaveDuel, openDuel, rematch, strike, tick, touch, view } from '../server/duel.mjs';

const A = { id: 'a', nick: 'Brave Fox' }, C = { id: 'c', nick: 'Sunny Owl' };
let hitNo = 0;
const hit = (kind, extra = { perfect: false }) => ({ id: 'hit-' + String(++hitNo).padStart(6, '0'), kind, ...extra });
const duel = (a = 'hootlet', c = 'hootlet') => { const d = openDuel('duel-1', A, a, 0); assert.equal(acceptDuel(d, C, c, 0), undefined); return d; };
/** Move the clock in polling steps, with these players still there. */
const pass = (d, from, ms, who = 'ac') => { for (let t = from + 500; t <= from + ms; t += 500) { tick(d, t); if (d.phase === 'fight') for (const id of who) touch(d, id, t); } return from + ms; };
const hp = d => d.players.map(p => Math.round(p.hp * 10) / 10);

test('every creature a player can own may duel, with the right element', () => {
  const box = {}; vm.runInNewContext(fs.readFileSync(new URL('../src/data.js', import.meta.url), 'utf8') + ';globalThis.S = SPECIES', box);
  assert.deepEqual({ ...DRAGONS }, Object.fromEntries(Object.entries(box.S).filter(([, s]) => !s.boss).map(([k, s]) => [k, s.el])));
});

test('breath: a spell typed too soon waits, a flood is ignored', () => {
  const d = duel(); let t = pass(d, 0, 1000);
  strike(d, 'a', [hit('quick')], t); assert.deepEqual(hp(d), [100, 100], 'nothing lands before the start');
  t = pass(d, t, 2000); assert.deepEqual(hp(d), [100, 93], 'then the waiting spell flies by itself');
  const h = hit('strong'); strike(d, 'a', [h, h, hit('mega'), hit('quick')], t);
  t = pass(d, t, SPELLS.quick.breath); assert.deepEqual(hp(d), [100, 82], 'one spell waits, repeated and extra ones do not count');
  t = pass(d, t, 20000); assert.deepEqual(hp(d), [100, 82]);
});

test('a mega spell can be shielded', () => {
  const d = duel(); let t = pass(d, 0, 3000);
  strike(d, 'a', [hit('mega')], t);
  const v = view(d, 'c', t); assert.equal(v.foe.mega.left, DUEL.WINDOW); assert.equal(hp(d)[1], 100);
  strike(d, 'a', [hit('shield', { charge: v.foe.mega.n })], t); assert.ok(d.players[0].mega, 'not by the caster');
  strike(d, 'c', [hit('shield', { charge: 99 })], t); assert.ok(d.players[0].mega);
  strike(d, 'c', [hit('shield', { charge: v.foe.mega.n })], t);
  assert.equal(d.players[0].mega, null); assert.deepEqual(hp(d), [100, 92]);
  t = pass(d, t, SPELLS.mega.breath); strike(d, 'a', [hit('mega')], t); pass(d, t, DUEL.WINDOW + DUEL.GRACE);
  assert.deepEqual(hp(d), [100, 72], 'unshielded it hits in full');
});

test('elements matter a little, and the dragon behind takes heart', () => {
  const first = (a, c) => { const d = duel(a, c), t = pass(d, 0, 3000); strike(d, 'a', [hit('strong')], t); return 100 - d.players[1].hp; };
  assert.ok(Math.abs(first('cinderpip', 'mossnip') - 12.1) < 1e-9); assert.ok(Math.abs(first('mossnip', 'cinderpip') - 10.12) < 1e-9); assert.equal(first('hootlet', 'mossnip'), 11);
  const d = duel(), t = pass(d, 0, 3000); d.players[0].hp = 70; strike(d, 'a', [hit('strong')], t); assert.equal(d.players[1].hp, 100 - 11 * 1.5);
  d.players[1].hp = 100; d.players[0].hp = 1; d.players[0].ready = 0; strike(d, 'a', [hit('strong')], t); assert.ok(Math.abs(d.players[1].hp - (100 - 11 * 1.9)) < 1e-9, 'but not without limit');
});

test('finishing hits at the same moment are a tie', () => {
  const end = (gap, both = true) => { const d = duel(), t = pass(d, 0, 3000); d.players[0].hp = d.players[1].hp = 5; strike(d, 'a', [hit('quick')], t); assert.equal(d.phase, 'fight'); tick(d, t + gap); if (both) strike(d, 'c', [hit('quick')], t + gap); tick(d, t + 5000); return [d.why, d.winner]; };
  assert.deepEqual(end(600), ['ko', -1]); assert.deepEqual(end(1200), ['ko', 0], 'later is too late'); assert.deepEqual(end(0, false), ['ko', 0]);
});

test('the clock', () => {
  const d = duel(), t = pass(d, 0, 3000); strike(d, 'c', [hit('quick')], t);
  pass(d, t, DUEL.TIME - 500); assert.equal(d.phase, 'fight'); pass(d, t + DUEL.TIME - 500, 1000); assert.deepEqual([d.phase, d.why, d.winner], ['over', 'time', 1]);
  const e = duel(); pass(e, 0, DUEL.START + DUEL.TIME); assert.deepEqual([e.why, e.winner], ['time', -1]);
});

test('pause, silence and leaving', () => {
  const d = duel(); let t = pass(d, 0, 3000);
  strike(d, 'a', [hit('mega')], t); t = pass(d, t, 4000);
  leaveDuel(d, 'c', t); t = pass(d, t, 20000, 'a');
  assert.equal(d.phase, 'fight'); assert.equal(hp(d)[1], 100, 'nothing lands on a player who is away');
  assert.equal(view(d, 'a', t).wait, 10000);
  touch(d, 'c', t); assert.equal(view(d, 'c', t).foe.mega.left, 6000, 'the spell goes on where it stopped');
  t = pass(d, t, 8000); assert.equal(hp(d)[1], 80);
  t = pass(d, t, 12000 + 9000, 'a'); assert.equal(d.phase, 'fight', 'silence counts as away');
  t = pass(d, t, 2000, 'a'); assert.deepEqual([d.why, d.winner], ['left', 0], 'the waiting time is shared by all pauses');
  const e = duel(); tick(e, 3600000); assert.deepEqual([e.phase, e.why], ['over', 'left'], 'an abandoned duel ends by itself');
  const o = openDuel('duel-2', A, 'mossnip', 0); tick(o, 13000); assert.equal(o.why, 'gone', 'so does a forgotten challenge');
});

test('rematch needs both', () => {
  const d = duel(), t = 5000; assert.equal(rematch(d, 'a', 'mossnip', 'n', t), null, 'not during the duel'); leaveDuel(d, 'c', t, true);
  assert.equal(rematch(d, 'a', 'fernwing', 'duel-2', t), null); assert.equal(rematch(d, 'a', 'fernwing', 'duel-2', t), null);
  leaveDuel(d, 'a', t); assert.equal(rematch(d, 'c', 'hootlet', 'duel-2', t), null, 'not with someone who asked and then left');
  touch(d, 'a', t); assert.equal(rematch(d, 'a', 'fernwing', 'duel-2', t + 13000), null, 'nor with someone who went silent');
  touch(d, 'a', t); touch(d, 'c', t); const n = rematch(d, 'c', 'hootlet', 'duel-2', t); assert.equal(n.phase, 'fight'); assert.equal(n.players[0].sp, 'fernwing'); assert.equal(d.next, 'duel-2');
  assert.equal(rematch(d, 'a', 'mossnip', 'duel-3', t), null, 'only once');
});

const BASE = process.env.BASE || 'http://localhost:8799';
const post = async (path, body) => { const r = await fetch(`${BASE}/api/${path}`, { method: 'POST', body: JSON.stringify(body) }); return { status: r.status, ...await r.json() }; };

test('duel API', async () => {
  const p = [await post('create', { nick: 'Brave Fox', sprite: 'mossnip', zone: 'UTC' })], { code } = p[0];
  for (const nick of ['Sunny Owl', 'Lucky Lynx', 'Jolly Panda']) p.push(await post('join', { nick, code }));
  assert.equal(p[3].status, 200);
  const [a, b, c, e] = p.map(x => (act, extra) => post('duel', { code, id: x.id, token: x.token, act, ...extra })), board = async i => (await post('raid', { code, id: p[i].id, token: p[i].token, act: 'peek' })).duels;
  assert.deepEqual(await board(0), { mine: '', open: [], going: 0 });
  assert.equal((await post('duel', { code: 'fox-moon-cake-1234', id: p[0].id, token: p[0].token, act: 'open', sp: 'mossnip' })).error, 'not-member');
  assert.equal((await post('duel', { code, id: p[0].id, token: p[1].token, act: 'open', sp: 'mossnip' })).error, 'not-member');
  for (const sp of ['vexnor', 'constructor', '', undefined]) assert.equal((await a('open', { sp })).error, 'bad-dragon');
  assert.equal((await a('dance')).error, 'bad-duel');

  const { duel: d } = await a('open', { sp: 'cinderpip' }), at = { duel: d.id };
  assert.equal((await a('open', { sp: 'mossnip' })).duel.id, d.id, 'opening again after a lost reply is harmless');
  assert.deepEqual((await board(1)).open, [{ id: d.id, nick: 'Brave Fox', sp: 'cinderpip' }]);
  assert.equal((await a('accept', { ...at, sp: 'mossnip' })).error, 'duel-taken', 'nobody duels themselves');
  let r = await b('accept', { ...at, sp: 'mossnip' });
  assert.equal(r.duel.phase, 'fight'); assert.equal(r.duel.me.nick, 'Sunny Owl'); assert.equal(r.duel.foe.nick, 'Brave Fox');
  for (const x of p) for (const s of [x.id, x.token]) assert.ok(!JSON.stringify(r).includes(s), 'no secrets in a duel');
  assert.equal((await b('accept', { ...at, sp: 'mossnip' })).duel.id, d.id);
  assert.equal((await c('accept', { ...at, sp: 'mossnip' })).error, 'duel-taken');
  assert.equal((await c('poll', at)).error, 'duel-gone', 'only the two may look in');

  // a second pair and a raid go on beside it
  const two = await c('open', { sp: 'duskit' });
  assert.equal((await b('accept', { duel: two.duel.id, sp: 'mossnip' })).error, 'duel-busy');
  assert.equal((await e('accept', { duel: two.duel.id, sp: 'inkpot' })).duel.phase, 'fight');
  assert.equal((await board(2)).going, 2);
  assert.equal((await post('raid', { code, id: p[0].id, token: p[0].token, act: 'open', boss: 'titan' })).status, 200);

  const one = hit('quick', { perfect: true });
  await a('poll', { ...at, hits: [one] }); r = await a('poll', { ...at, hits: [one, { ...one }] });
  assert.equal(r.duel.me.queue, true); assert.equal(r.duel.foe.hp, 100);
  assert.equal((await a('poll', { ...at, hits: [{ ...one, kind: 'nuke' }] })).error, 'bad-hits');
  await new Promise(res => setTimeout(res, 3200)); await b('poll', at); r = await a('poll', at);
  assert.equal(r.duel.foe.hp, 92, 'fire against leaf, perfect: 7 x 1.1 x 1.1 = 8.47'); assert.equal(r.duel.me.spells, 1);
  await a('leave', at); r = await b('poll', at); assert.equal(r.duel.foe.away, true); assert.ok(r.duel.wait > 25000);
  assert.equal((await board(0)).mine, 'fight'); assert.equal((await a('open', { sp: 'mossnip' })).duel.foe.nick, 'Sunny Owl', 'back in the duel');

  assert.equal((await post('leave', { code, id: p[3].id, token: p[3].token })).status, 200);
  r = await c('poll', { duel: two.duel.id }); assert.deepEqual([r.duel.phase, r.duel.why, r.duel.winner], ['over', 'left', 'me'], 'leaving the group ends the duel');
});
