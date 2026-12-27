import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDiary } from '../lib/diary.js';
import { createCourt } from '../server.js';
import { listen } from '../test-support/listen.js';

async function court(t, { name = 'court-main', ...rest } = {}) {
  const diary = openDiary(join(mkdtempSync(join(tmpdir(), 'court-')), 'diary.jsonl'));
  const server = createCourt({ name, diary, ...rest });
  const base = await listen(server);
  t.after(() => server.close());
  const call = async (method, path, body) => {
    const res = await fetch(base + path, {
      method,
      headers: method === 'POST' ? { 'content-type': 'application/json' } : {},
      body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined,
    });
    const text = await res.text();
    let json; try { json = JSON.parse(text); } catch { /* page */ }
    return { status: res.status, json, text };
  };
  return { diary, call, base };
}

test('the main court accepts a diary entry and lists it', async (t) => {
  const { call } = await court(t);
  assert.equal((await call('POST', '/api/diary', { kind: 'promise', text: 'Push code daily' })).status, 201);
  const state = (await call('GET', '/api/state')).json;
  assert.deepEqual(state.entries.map((e) => e.text), ['Push code daily']);
});

test('a refused entry explains why', async (t) => {
  const { call } = await court(t);
  const res = await call('POST', '/api/diary', { kind: 'promise', text: '' });
  assert.equal(res.status, 400);
  assert.match(res.json.error, /Write something/);
});

test('sealing freezes the day and labels it with the entry count', async (t) => {
  const labels = [];
  const { call, diary } = await court(t, { seal: async (label) => { labels.push(label); return { checkpoint: 'v1' }; } });
  assert.equal((await call('POST', '/api/seal')).status, 409, 'an empty diary cannot be sealed');
  diary.add({ kind: 'plan', text: 'x' });
  const res = await call('POST', '/api/seal');
  assert.equal(res.status, 201);
  assert.equal(res.json.checkpoint, 'v1');
  assert.match(labels[0], /1 entr/);
});

test('a witness can testify but every other door is locked', async (t) => {
  for (const name of ['court-witness-1', 'spike', '', undefined]) {
    const { call, diary } = await court(t, { name: name ?? null });
    diary.add({ kind: 'promise', text: 'I will run on Sunday' });
    for (const [m, p, b] of [
      ['GET', '/'], ['GET', '/api/state'], ['POST', '/api/diary', { kind: 'plan', text: 'x' }], ['POST', '/api/seal'],
      ['POST', '/api/question', { checkpoint: 'v1', question: 'x' }],
    ]) assert.equal((await call(m, p, b)).status, 403, `${name} ${m} ${p}`);
    assert.equal(diary.all().length, 1);
    const res = await call('POST', '/testify', { question: 'run on Sunday?' });
    assert.equal(res.status, 200);
    assert.equal(res.json.witness, name ?? null);
    assert.deepEqual(res.json.quotes.map((q) => q.quote), ['I will run on Sunday']);
  }
});

test('healthz says who this is without revealing diary text', async (t) => {
  const { call, diary } = await court(t, { name: 'court-witness-9' });
  diary.add({ kind: 'promise', text: 'secret thing' });
  const res = await call('GET', '/healthz');
  assert.equal(res.json.role, 'witness');
  assert.equal(res.json.entries_known, 1);
  assert.doesNotMatch(res.text, /secret thing/);
});

test('the witness uses the model it is handed, but only through the Sprites gateway', async (t) => {
  const used = [];
  const askModel = async (model) => { used.push(model); return JSON.stringify({ quotes: [{ id: 1, quote: 'run on Sunday' }], statement: 'Yes.' }); };
  const { call, diary } = await court(t, { name: 'court-witness-1', askModel });
  diary.add({ kind: 'promise', text: 'I will run on Sunday' });
  const good = { chat_url: 'http://sprite.internal/v1/gateway/openrouter/abc/v1/chat/completions', name: 'some/model' };
  assert.equal((await call('POST', '/testify', { question: 'run?', model: good })).json.source, 'model');
  assert.deepEqual(used, [good]);
  for (const chat_url of ['http://evil.example/x', 'http://sprite.internal.evil.example/v1/gateway/x', 'http://sprite.internal/v1/self/stop', 'http://sprite.internal/v1/gateway/../self/stop', 'nope']) {
    const res = await call('POST', '/testify', { question: 'run?', model: { chat_url, name: 'm' } });
    assert.equal(res.status, 400, chat_url);
  }
  assert.equal(used.length, 1);
});

test('questioning a past day returns the testimony', async (t) => {
  const { call } = await court(t, { summon: async (a) => ({ asked: a, statement: 'I said it.' }) });
  const res = await call('POST', '/api/question', { checkpoint: 'v2', question: 'Did you?' });
  assert.equal(res.status, 200);
  assert.deepEqual(res.json.asked, { checkpoint: 'v2', question: 'Did you?' });
  assert.equal((await call('POST', '/api/question', { checkpoint: '../x', question: 'q' })).status, 400);
});

test('other websites cannot post to the court', async (t) => {
  const { base, diary } = await court(t);
  const res = await fetch(base + '/api/diary', {
    method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ kind: 'plan', text: 'forged' }),
  });
  assert.equal(res.status, 415);
  assert.equal(diary.all().length, 0);
});

test('broken JSON and huge bodies are refused politely', async (t) => {
  const { base } = await court(t);
  const post = (body) => fetch(base + '/api/diary', { method: 'POST', headers: { 'content-type': 'application/json' }, body });
  assert.equal((await post('{oops')).status, 400);
  assert.equal((await post(JSON.stringify({ kind: 'plan', text: 'x'.repeat(200_000) }))).status, 413);
});

test('a Google address must also go through the Sprites gateway', async (t) => {
  const used = [];
  const askModel = async (model) => { used.push(model); return JSON.stringify({ quotes: [], statement: 'No record.' }); };
  const { call, diary } = await court(t, { name: 'court-witness-a1', askModel });
  diary.add({ kind: 'promise', text: 'I will run on Sunday' });
  const chat_url = 'http://sprite.internal/v1/gateway/openrouter/abc/v1/chat/completions';
  const model = (base_url) => ({ chat_url, name: 'm', google: { base_url, names: ['g'] } });
  assert.equal((await call('POST', '/testify', { question: 'run?', model: model('http://sprite.internal/v1/gateway/gemini/x') })).status, 200);
  for (const bad of ['http://evil.example/x', 'http://sprite.internal/v1/self/stop', undefined]) {
    assert.equal((await call('POST', '/testify', { question: 'run?', model: model(bad) })).status, 400, String(bad));
  }
  assert.equal(used.length, 1);
});

test('the main court runs trials, and a witness cannot', async (t) => {
  const step = (name) => async (body) => ({ step: name, ...body });
  const trials = { all: () => [{ id: 1 }], charge: step('charge'), plea: step('plea'), witness: step('witness'), verdict: step('verdict') };
  const main = await court(t, { trials });
  assert.deepEqual((await main.call('GET', '/api/state')).json.trials, [{ id: 1 }]);
  assert.deepEqual(await main.call('POST', '/api/trials', { entry_id: 2 }).then((r) => [r.status, r.json]), [201, { step: 'charge', entry_id: 2 }]);
  for (const s of ['plea', 'witness', 'verdict']) assert.deepEqual((await main.call('POST', `/api/trials/${s}`, { id: 1 })).json, { step: s, id: 1 });
  const witness = await court(t, { name: 'court-witness-9', trials });
  for (const s of ['', '/plea', '/witness', '/verdict']) assert.equal((await witness.call('POST', `/api/trials${s}`, { id: 1 })).status, 403);
});

test('the main court serves its own page files, and a witness serves none', async (t) => {
  const main = await court(t);
  const witness = await court(t, { name: 'court-witness-9' });
  for (const [path, type] of [
    ['/', 'text/html'], ['/court.css', 'text/css'], ['/court.js', 'text/javascript'],
    ['/stage.js', 'text/javascript'], ['/judge.js', 'text/javascript'],
  ]) {
    const res = await fetch(main.base + path);
    assert.equal(res.status, 200, path);
    assert.match(res.headers.get('content-type'), new RegExp(`^${type}`), path);
    assert.equal((await witness.call('GET', path)).status, 403, path);
  }
  assert.equal((await main.call('GET', '/server.js')).status, 404);
});
