import { test } from 'node:test';
import assert from 'node:assert/strict';
import { askModel, courtModel } from '../lib/model.js';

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


test('backup models travel in the same request, so a busy favourite costs one request, not several', async () => {
  const p = provider(() => answer('ok'));
  await askModel({ chat_url: OPENROUTER, name: 'a', backups: ['b', 'c'] }, [], p.options);
  assert.deepEqual(p.sent[0].models, ['a', 'b', 'c']);
  assert.equal(p.sent[0].model, undefined);
});

const GOOGLE = 'http://sprite.internal/v1/gateway/gemini/xyz';
const gemini = (...parts) => Response.json({ candidates: [{ finishReason: 'STOP', content: { parts } }] });
const both = { chat_url: OPENROUTER, name: 'spare', google: { base_url: GOOGLE, names: ['g-one', 'g-two'] } };
const talk = [{ role: 'system', content: 'You are the witness.' }, { role: 'user', content: 'Did you?' }];

test('asks Google in its own format, with the answer shape, and drops its private thinking', async () => {
  const p = provider(() => gemini({ text: 'hmm', thought: true }, { text: '{"a":' }, { text: '1}' }));
  const schema = { type: 'OBJECT', properties: { a: { type: 'INTEGER' } } };
  assert.equal(await askModel(both, talk, { ...p.options, schema }), '{"a":1}');
  assert.equal(p.sent[0].url, `${GOOGLE}/v1beta/models/g-one:generateContent`);
  assert.deepEqual(p.sent[0].systemInstruction, { parts: [{ text: 'You are the witness.' }] });
  assert.deepEqual(p.sent[0].contents, [{ role: 'user', parts: [{ text: 'Did you?' }] }]);
  assert.equal(p.sent[0].generationConfig.responseMimeType, 'application/json');
  assert.deepEqual(p.sent[0].generationConfig.responseSchema, schema);
});

test('if one Google model fails it tries the next, then the other provider', async () => {
  const second = provider(() => new Response('busy', { status: 503 }), () => gemini({ text: 'second' }));
  assert.equal(await askModel(both, talk, second.options), 'second');
  assert.match(second.sent[1].url, /g-two/);
  const spare = provider(() => new Response('busy', { status: 429 }), () => gemini(), () => answer('spare voice'));
  assert.equal(await askModel(both, talk, spare.options), 'spare voice');
  assert.equal(spare.sent[2].url, OPENROUTER);
});

test('when every provider fails, the error names each reason', async () => {
  const p = provider(() => new Response('g-one down', { status: 503 }), () => new Response('g-two down', { status: 503 }), () => new Response('no credit', { status: 402 }));
  await assert.rejects(askModel(both, talk, p.options), /g-one.*503.*g-two.*503.*402/s);
});

test('the court offers Google first, in a way that days sealed with older code still accept', async () => {
  const connected = (...names) => async (s) => (names.includes(s) ? `http://sprite.internal/v1/gateway/${s}/id` : null);
  const all = await courtModel(connected('gemini', 'openrouter'));
  assert.equal(all.chat_url, 'http://sprite.internal/v1/gateway/openrouter/id/v1/chat/completions', 'older code reads this one');
  assert.equal(all.google.base_url, 'http://sprite.internal/v1/gateway/gemini/id');
  assert.ok(all.google.names.length >= 2);
  const google = await courtModel(connected('gemini'));
  assert.match(google.chat_url, /^http:\/\/sprite\.internal\/v1\/gateway\//, 'older code rejects a model without an address');
  assert.equal((await courtModel(connected('openrouter'))).google, undefined);
  assert.equal(await courtModel(connected()), undefined);
  assert.equal(await courtModel(async () => { throw new Error('offline'); }), undefined);
});

test('the judge and prosecutor get the most careful model, with the quick ones as backups', async () => {
  const connected = async (s) => `http://sprite.internal/v1/gateway/${s}/id`;
  const quick = (await courtModel(connected)).google.names;
  const careful = (await courtModel(connected, { careful: true })).google.names;
  assert.equal(careful.length, quick.length + 1);
  assert.deepEqual(careful.slice(1), quick);
});
