import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSummoner } from '../lib/summon.js';

function world({ summon, testify, dismiss } = {}) {
  const log = [];
  const fetch = async (url, init) => {
    log.push([url.replace(/^http:\/\/http--|--default\.sprite\.internal/g, ''), JSON.parse(init.body)]);
    if (url.endsWith('/summon')) return (summon ?? (() => Response.json({}, { status: 201 })))();
    if (url.endsWith('/testify')) return (testify ?? (() => Response.json({ statement: 'I said it.' })))();
    if (url.endsWith('/dismiss')) return (dismiss ?? (() => Response.json({ gone: true })))();
    throw new Error('unexpected ' + url);
  };
  return { log, places: () => log.map((l) => l[0]), summon: createSummoner({ fetch, newName: () => 'court-witness-t1', wait: async () => {} }) };
}

test('summons the chosen day, asks, then sends the witness home', async () => {
  const w = world();
  const model = { chat_url: 'u', name: 'm' };
  const result = await w.summon({ checkpoint: 'v3', question: 'Did you?', model });
  assert.equal(result.statement, 'I said it.');
  assert.equal(result.proof.checkpoint, 'v3');
  assert.equal(result.proof.sprite, 'court-witness-t1');
  assert.equal(result.proof.sent_home, true);
  assert.deepEqual(w.log, [
    ['court-bailiff/summon', { checkpoint: 'v3', witness: 'court-witness-t1' }],
    ['court-witness-t1/testify', { question: 'Did you?', model }],
    ['court-bailiff/dismiss', { witness: 'court-witness-t1' }],
  ]);
});

test('the witness is sent home even when questioning fails', async () => {
  const w = world({ testify: () => new Response('boom', { status: 500 }) });
  await assert.rejects(w.summon({ checkpoint: 'v1', question: 'q' }), /witness/i);
  assert.equal(w.places().at(-1), 'court-bailiff/dismiss');
});

test("the bailiff's reason is passed on when a summons fails", async () => {
  const w = world({ summon: () => Response.json({ error: 'The bailiff has no key.' }, { status: 503 }) });
  await assert.rejects(w.summon({ checkpoint: 'v1', question: 'q' }), /no key/);
  assert.ok(!w.places().includes('court-witness-t1/testify'));
});

test('a witness who is still waking up is asked again', async () => {
  let n = 0;
  const w = world({ testify: () => { if (++n < 3) throw new TypeError('connection reset'); return Response.json({ statement: 'awake' }); } });
  assert.equal((await w.summon({ checkpoint: 'v1', question: 'q' })).statement, 'awake');
});

test('a witness left behind is reported, not hidden', async () => {
  const w = world({ dismiss: () => Response.json({ gone: false }) });
  assert.equal((await w.summon({ checkpoint: 'v1', question: 'q' })).proof.sent_home, false);
});

test('only one witness can be on the stand at a time', async () => {
  let release;
  const w = world({ testify: () => new Promise((r) => { release = () => r(Response.json({ statement: 'ok' })); }) });
  const first = w.summon({ checkpoint: 'v1', question: 'q' });
  await new Promise((r) => setTimeout(r, 20));
  await assert.rejects(w.summon({ checkpoint: 'v2', question: 'q' }), /already/i);
  release();
  await first;
  const again = w.summon({ checkpoint: 'v2', question: 'q' });
  await new Promise((r) => setTimeout(r, 20)); release();
  await again;
});

test('the same witness answers follow-up questions before going home', async () => {
  let n = 0;
  const w = world({ testify: () => Response.json({ statement: `answer ${++n}` }) });
  const result = await w.summon({ checkpoint: 'v3', question: 'one', follow_ups: ['two'], model: { name: 'm' } });
  assert.equal(result.statement, 'answer 1');
  assert.deepEqual(result.follow_ups, [{ statement: 'answer 2' }]);
  assert.deepEqual(w.places(), ['court-bailiff/summon', 'court-witness-t1/testify', 'court-witness-t1/testify', 'court-bailiff/dismiss']);
});
