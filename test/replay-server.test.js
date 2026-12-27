import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { get } from 'node:http';
import { fileURLToPath } from 'node:url';
import { listen } from '../test-support/listen.js';
import { createReplayServer } from '../scripts/replay.js';

async function replay(t, trial) {
  const server = createReplayServer(trial);
  const base = await listen(server);
  t.after(() => server.close());
  return base;
}

test('the replay serves the page and shared stage with their own types', async (t) => {
  const base = await replay(t);
  for (const [path, type] of [
    ['/replay/', 'text/html'], ['/replay/index.html', 'text/html'],
    ['/replay/replay.css', 'text/css'], ['/replay/replay.js', 'text/javascript'],
    ['/public/court.css', 'text/css'], ['/public/stage.js', 'text/javascript'], ['/public/judge.js', 'text/javascript'],
  ]) {
    const res = await fetch(base + path);
    assert.equal(res.status, 200, path);
    assert.match(res.headers.get('content-type'), new RegExp(`^${type}`), path);
    assert.ok((await res.text()).length, path);
  }
});

test('the selected trial is only available at the replay URL', async (t) => {
  const file = fileURLToPath(new URL('./fixtures/trial.json', import.meta.url));
  const base = await replay(t, file);
  const res = await fetch(base + '/replay/trial.json');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /^application\/json/);
  assert.equal(await res.text(), readFileSync(file, 'utf8'));
  assert.equal((await fetch(base + '/test/fixtures/trial.json')).status, 404);
});

test('a missing trial does not expose the local filename', async (t) => {
  const base = await replay(t, 'missing-private-file.json');
  const res = await fetch(base + '/replay/trial.json');
  assert.equal(res.status, 404);
  assert.doesNotMatch(await res.text(), /missing-private-file|ENOENT/);
});

test('the replay refuses unrelated files and traversal, including encoded paths', async (t) => {
  const base = await replay(t);
  for (const path of [
    '/server.js', '/api/state', '/data/diary.jsonl', '/public/court.js',
    '/replay/../public/stage.js', '/public/%2e%2e/replay/index.html', '/replay/..%2fpackage.json',
    '/public/..%5cserver.js', '/replay/%252e%252e/server.js', '/replay/%',
  ]) {
    // Pass the raw path so the client cannot resolve ".." before the server sees it.
    const status = await new Promise((resolve, reject) => {
      get(base, { path }, (res) => { res.resume(); resolve(res.statusCode); }).on('error', reject);
    });
    assert.equal(status, 404, path);
  }
  assert.equal((await fetch(base + '/replay/', { method: 'POST' })).status, 404);
});
