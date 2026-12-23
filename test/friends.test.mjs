// Friends leaderboard API. Start `npx wrangler dev --port 8799` first, then: node --test test/friends.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

const BASE = process.env.BASE || 'http://localhost:8799';
const post = async (path, body) => {
  const r = await fetch(`${BASE}/api/${path}`, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) });
  return { status: r.status, ...await r.json() };
};

test('friends leaderboard', async () => {
  const a = await post('create', { nick: 'Brave Fox', sprite: 'mossnip', zone: 'America/Toronto' });
  assert.equal(a.status, 200);
  const me = { code: a.code, id: a.id, token: a.token };
  assert.equal((await post('join', { nick: 'Brave Fox', code: a.code })).error, 'nick-taken');
  assert.equal((await post('join', { nick: 'My Real Name', code: a.code })).error, 'bad-nick');
  const b = await post('join', { nick: 'Sunny Owl', code: ` ${a.code.toUpperCase().replaceAll('-', ' ')} ` });
  assert.equal(b.status, 200, 'code works with spaces and capitals');

  const batch = { id: 'batch-0001', stars: 7, spells: 3, perfect: 2 };
  let r = await post('sync', { ...me, batch });
  assert.deepEqual(r.players[0], { me: 1, nick: 'Brave Fox', sprite: 'mossnip', week: 7, perfect: 2, days: 1, total: 7 });
  r = await post('sync', { ...me, batch });
  assert.equal(r.players[0].week, 7, 'a repeated batch counts once');
  r = await post('sync', { ...me, batch: { ...batch, id: 'batch-0002' } });
  assert.equal(r.players[0].week, 14);
  assert.ok(!JSON.stringify(r).includes(a.token) && !JSON.stringify(r).includes(b.id), 'no secrets on the board');

  for (const bad of [{ stars: 99 }, { stars: -1 }, { spells: 1e9 }, { perfect: 4 }, { stars: 1.5 }, { id: 'x' }])
    assert.equal((await post('sync', { ...me, batch: { ...batch, id: 'batch-0003', ...bad } })).error, 'bad-batch');
  assert.equal((await post('sync', { ...me, token: b.token })).error, 'not-member');
  assert.equal((await post('sync', { ...me, code: 'fox-moon-cake-1234' })).error, 'not-member');
  assert.equal((await post('sync', 'nonsense')).error, 'bad-request');

  assert.equal((await post('leave', { code: a.code, id: b.id, token: b.token })).status, 200);
  assert.equal((await post('sync', me)).players.length, 1);

  let last; for (let i = 0; i < 12; i++) last = await post('join', { nick: 'Lucky Lynx', code: `fox-moon-cake-${1000 + i}` });
  assert.equal(last.error, 'slow-down', 'guessing codes is limited');
});
