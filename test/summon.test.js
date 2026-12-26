import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSummoner } from '../lib/summon.js';

const ndjson = (...events) => new Response(events.map((e) => JSON.stringify(e)).join('\n') + '\n', { status: 200 });

function fakeSprites({ fork, testify, destroy } = {}) {
  const log = [];
  const fetch = async (url, init = {}) => {
    const method = init.method ?? 'GET';
    log.push(`${method} ${url}`);
    if (url.endsWith('/fork')) return (fork ?? (() => ndjson({ type: 'info' }, { type: 'fork' })))(init);
    if (url.endsWith('/testify')) return (testify ?? (() => Response.json({ statement: 'I said it.' })))(init);
    if (method === 'DELETE') return (destroy ?? (() => new Response(null, { status: 204 })))(init);
    throw new Error('unexpected ' + url);
  };
  return { fetch, log };
}
const make = (s) => createSummoner({
  fetch: s.fetch, apiBase: async () => 'http://gw/api', main: 'court-main',
  newName: () => 'court-witness-t1', wait: async () => {},
});

test('summons the chosen day, asks, then always sends the witness home', async () => {
  const s = fakeSprites();
  const result = await make(s)({ checkpoint: 'v3', question: 'Did you?' });
  assert.equal(result.statement, 'I said it.');
  assert.equal(result.proof.checkpoint, 'v3');
  assert.equal(result.proof.sprite, 'court-witness-t1');
  assert.deepEqual(s.log, [
    'POST http://gw/api/v1/sprites/court-main/fork',
    'POST http://http--court-witness-t1--default.sprite.internal/testify',
    'DELETE http://gw/api/v1/sprites/court-witness-t1',
  ]);
});

test('the witness is deleted even when questioning fails', async () => {
  const s = fakeSprites({ testify: () => new Response('boom', { status: 500 }) });
  await assert.rejects(make(s)({ checkpoint: 'v1', question: 'q' }), /witness/i);
  assert.ok(s.log.some((l) => l.startsWith('DELETE') && l.endsWith('/court-witness-t1')));
});

test('a fork error reported inside a successful response counts as a failure', async () => {
  const s = fakeSprites({ fork: () => ndjson({ type: 'error', error: 'no such checkpoint' }) });
  await assert.rejects(make(s)({ checkpoint: 'v9', question: 'q' }), /no such checkpoint/);
  assert.ok(!s.log.some((l) => l.includes('/testify')));
});

test('a busy fork is retried', async () => {
  let n = 0;
  const s = fakeSprites({ fork: () => (++n < 3 ? new Response('{}', { status: 409 }) : ndjson({ type: 'fork' })) });
  await make(s)({ checkpoint: 'v1', question: 'q' });
  assert.equal(n, 3);
});

test('a failed deletion is reported, not hidden', async () => {
  const s = fakeSprites({ destroy: () => new Response('no', { status: 403 }) });
  const result = await make(s)({ checkpoint: 'v1', question: 'q' });
  assert.equal(result.proof.sent_home, false);
});

test('only one witness can be on the stand at a time', async () => {
  let release;
  const s = fakeSprites({ testify: () => new Promise((r) => { release = () => r(Response.json({ statement: 'ok' })); }) });
  const summon = make(s);
  const first = summon({ checkpoint: 'v1', question: 'q' });
  await new Promise((r) => setTimeout(r, 20));
  await assert.rejects(summon({ checkpoint: 'v2', question: 'q' }), /already/i);
  release();
  await first;
  const again = summon({ checkpoint: 'v2', question: 'q' });
  await new Promise((r) => setTimeout(r, 20)); release();
  await again;
});

test('it refuses to delete anything that is not a witness', async () => {
  const s = fakeSprites();
  const summon = createSummoner({ fetch: s.fetch, apiBase: async () => 'http://gw/api', main: 'court-main', newName: () => 'court-main', wait: async () => {} });
  await assert.rejects(summon({ checkpoint: 'v1', question: 'q' }), /witness name/i);
  assert.deepEqual(s.log, []);
});
