import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBailiff } from '../lib/bailiff.js';
import { listen } from '../test-support/listen.js';

const ndjson = (...events) => new Response(events.map((e) => JSON.stringify(e)).join('\n') + '\n', { status: 200 });

async function bailiff(t, { key = 'k', standing = [], fork, destroy } = {}) {
  const log = [];
  const api = async (url, init = {}) => {
    const method = init.method ?? 'GET';
    log.push({ call: `${method} ${url.replace('https://api.sprites.dev/v1', '')}`, auth: init.headers.authorization, body: init.body && JSON.parse(init.body) });
    if (method === 'GET') return Response.json({ sprites: standing.map((name) => ({ name })) });
    if (url.endsWith('/fork')) return (fork ?? (() => ndjson({ type: 'info' }, { type: 'fork' })))();
    if (method === 'DELETE') return (destroy ?? (() => new Response(null, { status: 204 })))();
    throw new Error('unexpected ' + url);
  };
  const server = createBailiff({ fetch: api, readKey: () => key, main: 'court-main', wait: async () => {} });
  const base = await listen(server);
  t.after(() => server.close());
  const post = async (path, body) => {
    const res = await fetch(base + path, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    });
    return { status: res.status, json: await res.json() };
  };
  return { post, log, base };
}
const ask = { checkpoint: 'v3', witness: 'court-witness-a1' };

test('fetches the chosen sealed day of the main court', async (t) => {
  const b = await bailiff(t);
  assert.equal((await b.post('/summon', ask)).status, 201);
  const fork = b.log.find((l) => l.call.endsWith('/fork'));
  assert.equal(fork.call, 'POST /sprites/court-main/fork');
  assert.deepEqual(fork.body, { id: 'v3', new_sprite_name: 'court-witness-a1' });
  assert.equal(fork.auth, 'Bearer k');
});

test('clears out a forgotten witness first, and touches nothing else', async (t) => {
  const b = await bailiff(t, { standing: ['court-main', 'court-bailiff', 'court-witness-old'] });
  await b.post('/summon', ask);
  assert.deepEqual(b.log.filter((l) => l.call.startsWith('DELETE')).map((l) => l.call), ['DELETE /sprites/court-witness-old']);
});

test('dismisses a witness', async (t) => {
  const b = await bailiff(t);
  assert.deepEqual((await b.post('/dismiss', { witness: 'court-witness-a1' })).json, { gone: true });
  assert.equal(b.log.at(-1).call, 'DELETE /sprites/court-witness-a1');
});

test('a witness that is already gone counts as dismissed, a refused deletion does not', async (t) => {
  const gone = await bailiff(t, { destroy: () => new Response('{}', { status: 404 }) });
  assert.equal((await gone.post('/dismiss', { witness: 'court-witness-a1' })).json.gone, true);
  const refused = await bailiff(t, { destroy: () => new Response('{}', { status: 403 }) });
  assert.equal((await refused.post('/dismiss', { witness: 'court-witness-a1' })).json.gone, false);
});

test('will not touch the court, itself, or anything that is not a witness', async (t) => {
  const b = await bailiff(t);
  for (const witness of ['court-main', 'court-bailiff', 'court-witness-', 'court-witness-a/../../court-main', 'prod', '', undefined]) {
    assert.equal((await b.post('/dismiss', { witness })).status, 400, String(witness));
    assert.equal((await b.post('/summon', { checkpoint: 'v1', witness })).status, 400, String(witness));
  }
  assert.equal((await b.post('/summon', { checkpoint: 'latest', witness: 'court-witness-a1' })).status, 400);
  assert.deepEqual(b.log, []);
});

test('a fork error hidden inside a successful response is reported', async (t) => {
  const b = await bailiff(t, { fork: () => ndjson({ type: 'error', error: 'no such checkpoint' }) });
  const res = await b.post('/summon', ask);
  assert.equal(res.status, 502);
  assert.match(res.json.error, /no such checkpoint/);
});

test('a busy fork is retried', async (t) => {
  let n = 0;
  const b = await bailiff(t, { fork: () => (++n < 3 ? new Response('{}', { status: 409 }) : ndjson({ type: 'fork' })) });
  assert.equal((await b.post('/summon', ask)).status, 201);
  assert.equal(n, 3);
});

test('without a key it says so instead of calling Fly.io', async (t) => {
  const b = await bailiff(t, { key: null });
  const res = await b.post('/summon', ask);
  assert.equal(res.status, 503);
  assert.match(res.json.error, /key/i);
  assert.deepEqual(b.log, []);
});

test('never reveals the key', async (t) => {
  const b = await bailiff(t, { key: 'fm2_supersecret', fork: () => new Response('denied', { status: 403 }) });
  assert.doesNotMatch(JSON.stringify(await b.post('/summon', ask)), /supersecret/);
  assert.equal(await (await fetch(b.base + '/healthz')).text(), '{"role":"bailiff","has_key":true}');
});

const full = () => Response.json({ error: { code: 'dollar_trial_limit', message: 'limited to 3 sprites' } }, { status: 402 });

test('when the last witness is still leaving, it waits and then brings in the next one', async (t) => {
  let n = 0;
  const b = await bailiff(t, { fork: () => (++n < 3 ? full() : ndjson({ type: 'fork' })) });
  assert.equal((await b.post('/summon', ask)).status, 201);
});

test('if the last witness will not leave, it explains the wait in plain words', async (t) => {
  const b = await bailiff(t, { fork: full });
  const res = await b.post('/summon', ask);
  assert.equal(res.status, 503);
  assert.match(res.json.error, /last witness is still leaving/i);
});
