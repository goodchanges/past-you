import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { askModel } from '../lib/model.js';

async function provider(t, handler) {
  const server = createServer(handler);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  return `http://127.0.0.1:${server.address().port}/chat/completions`;
}

test('sends the messages to the chosen model and returns its words', async (t) => {
  let got;
  const chat_url = await provider(t, async (req, res) => {
    let b = ''; for await (const c of req) b += c;
    got = JSON.parse(b);
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ choices: [{ message: { content: 'I object!' } }] }));
  });
  assert.equal(await askModel({ chat_url, name: 'some/model' }, [{ role: 'user', content: 'hi' }]), 'I object!');
  assert.equal(got.model, 'some/model');
  assert.deepEqual(got.messages, [{ role: 'user', content: 'hi' }]);
});

test('a failing model is an error, so the caller can fall back', async (t) => {
  const chat_url = await provider(t, (req, res) => { res.statusCode = 402; res.end('no credit'); });
  await assert.rejects(askModel({ chat_url, name: 'm' }, []), /402/);
});
