import { test } from 'node:test';
import assert from 'node:assert/strict';
import { askModel, openRouterModel } from '../lib/model.js';

const answer = (content) => Response.json({ choices: [{ message: { content } }] });
const OPENROUTER = 'http://sprite.internal/v1/gateway/openrouter/abc/v1/chat/completions';

function provider(...replies) {
  const sent = [];
  const fetch = async (url, init) => { sent.push({ url, ...JSON.parse(init.body) }); return replies[Math.min(sent.length, replies.length) - 1](); };
  return { sent, options: { fetch, wait: async () => {} } };
}

test('sends the messages to the chosen model and returns its words', async () => {
  const p = provider(() => answer('I object!'));
  assert.equal(await askModel({ chat_url: OPENROUTER, name: 'some/model' }, [{ role: 'user', content: 'hi' }], p.options), 'I object!');
  assert.equal(p.sent[0].url, OPENROUTER);
  assert.equal(p.sent[0].model, 'some/model');
  assert.deepEqual(p.sent[0].messages, [{ role: 'user', content: 'hi' }]);
});

test('OpenRouter is always told not to let anyone train on the diary', async () => {
  const p = provider(() => answer('ok'));
  await askModel({ chat_url: OPENROUTER, name: 'm' }, [], p.options);
  assert.deepEqual(p.sent[0].provider, { data_collection: 'deny' });
});

test('other providers are not sent the OpenRouter-only setting', async () => {
  const p = provider(() => answer('ok'));
  await askModel({ chat_url: 'http://sprite.internal/v1/gateway/gemini/abc/v1beta/openai/chat/completions', name: 'm' }, [], p.options);
  assert.equal('provider' in p.sent[0], false);
});

test('a busy model is tried again', async () => {
  const p = provider(() => new Response('busy', { status: 429 }), () => answer('sorry, I am here now'));
  assert.equal(await askModel({ chat_url: OPENROUTER, name: 'm' }, [], p.options), 'sorry, I am here now');
});

test('a model that stays busy, refuses or says nothing is an error, so the witness can search instead', async () => {
  const busy = provider(() => new Response('busy', { status: 429 }));
  await assert.rejects(askModel({ chat_url: OPENROUTER, name: 'm' }, [], busy.options), /429/);
  assert.equal(busy.sent.length, 2, 'free plans count every try');
  const refused = provider(() => new Response('no credit', { status: 402 }));
  await assert.rejects(askModel({ chat_url: OPENROUTER, name: 'm' }, [], refused.options), /402/);
  assert.equal(refused.sent.length, 1, 'a refusal is not retried');
  await assert.rejects(askModel({ chat_url: OPENROUTER, name: 'm' }, [], provider(() => answer(null)).options), /nothing/);
});

test('uses OpenRouter when it is connected, and no model at all when it is not', async () => {
  assert.deepEqual(await openRouterModel(async () => 'http://sprite.internal/v1/gateway/openrouter/abc'), { chat_url: OPENROUTER, name: 'google/gemma-4-31b-it:free' });
  assert.equal(await openRouterModel(async () => null), undefined);
  assert.equal(await openRouterModel(async () => { throw new Error('offline'); }), undefined);
});

test('backup models travel in the same request, so a busy favourite costs one request, not several', async () => {
  const p = provider(() => answer('ok'));
  await askModel({ chat_url: OPENROUTER, name: 'a', backups: ['b', 'c'] }, [], p.options);
  assert.deepEqual(p.sent[0].models, ['a', 'b', 'c']);
  assert.equal(p.sent[0].model, undefined);
});
