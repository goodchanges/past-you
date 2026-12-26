import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testify } from '../lib/testify.js';

const entries = [
  { id: 1, at: '2026-12-26T15:00:00.000Z', kind: 'promise', text: 'I will finish chapter 4 by Monday, no excuses.' },
  { id: 2, at: '2026-12-26T16:30:00.000Z', kind: 'plan', text: 'Sleep before midnight all week.' },
];
const model = (reply) => async () => (typeof reply === 'string' ? reply : JSON.stringify(reply));

test('testimony carries the exact quote, its time, and when the memory ends', async () => {
  const t = await testify({
    entries,
    question: 'Did you promise to finish chapter 4?',
    ask: model({ quotes: [{ id: 1, quote: 'finish chapter 4 by Monday' }], statement: 'Yes, I said that.' }),
  });
  assert.equal(t.format, 1);
  assert.equal(t.source, 'model');
  assert.equal(t.known_until, '2026-12-26T16:30:00.000Z');
  assert.equal(t.entries_known, 2);
  assert.deepEqual(t.quotes, [
    { id: 1, at: '2026-12-26T15:00:00.000Z', kind: 'promise', quote: 'finish chapter 4 by Monday' },
  ]);
  assert.equal(t.statement, 'Yes, I said that.');
});

test('a quote that is not in the diary word for word is thrown out', async () => {
  const t = await testify({
    entries,
    question: 'chapter 4?',
    ask: model({
      quotes: [{ id: 1, quote: 'finish chapter 4 by Sunday' }, { id: 1, quote: 'no excuses' }],
      statement: 'I said it.',
    }),
  });
  assert.deepEqual(t.quotes.map((q) => q.quote), ['no excuses']);
  assert.equal(t.rejected_quotes, 1);
});

test('a real quote pinned to the wrong entry is thrown out', async () => {
  const t = await testify({
    entries, question: 'sleep?',
    ask: model({ quotes: [{ id: 1, quote: 'Sleep before midnight' }], statement: 'Yes.' }),
  });
  assert.equal(t.rejected_quotes, 1);
});

test('a statement that puts invented words in quotation marks is replaced', async () => {
  const t = await testify({
    entries, question: 'chapter 4?',
    ask: model({ quotes: [{ id: 1, quote: 'no excuses' }], statement: 'I clearly said "I will finish the whole book".' }),
  });
  assert.doesNotMatch(t.statement, /whole book/);
});

test('when every model quote is invented, the witness falls back to searching the diary', async () => {
  const t = await testify({
    entries, question: 'What about chapter 4?',
    ask: model({ quotes: [{ id: 1, quote: 'I swear on my life' }], statement: 'I swore.' }),
  });
  assert.equal(t.source, 'search');
  assert.deepEqual(t.quotes.map((q) => q.quote), [entries[0].text]);
});

test('with no model, a broken model or nonsense output, it still finds the right entry', async () => {
  const broken = async () => { throw new Error('model is down'); };
  for (const ask of [undefined, broken, model('not json at all'), model('null'), model({ quotes: 'x' })]) {
    const t = await testify({ entries, question: 'Did you plan to sleep before midnight?', ask });
    assert.equal(t.source, 'search');
    assert.deepEqual(t.quotes.map((q) => q.id), [2]);
  }
});

test('JSON wrapped in a code fence is still understood', async () => {
  const t = await testify({
    entries, question: 'chapter?',
    ask: model('```json\n{"quotes":[{"id":1,"quote":"no excuses"}],"statement":"Yes."}\n```'),
  });
  assert.equal(t.source, 'model');
});

test('the witness admits it when the diary says nothing about the question', async () => {
  const t = await testify({ entries, question: 'Did you buy a giraffe?' });
  assert.deepEqual(t.quotes, []);
  assert.match(t.statement, /no record/i);
});

test('an empty diary produces no testimony and no crash', async () => {
  const t = await testify({ entries: [], question: 'Anything?' });
  assert.equal(t.known_until, null);
  assert.deepEqual(t.quotes, []);
});

test('the model is only shown what is in this diary, plus the question', async () => {
  let seen = '';
  await testify({ entries, question: 'chapter 4?', ask: async (messages) => { seen = JSON.stringify(messages); return '{}'; } });
  assert.match(seen, /finish chapter 4 by Monday/);
  assert.match(seen, /chapter 4\?/);
});

test('an empty question is refused', async () => {
  await assert.rejects(testify({ entries, question: '  ' }), /question/i);
});

test('when the model fails, the testimony says why', async () => {
  const t = await testify({ entries, question: 'chapter 4?', ask: async () => { throw new Error('HTTP 429 busy'); } });
  assert.equal(t.source, 'search');
  assert.equal(t.model_error, 'HTTP 429 busy');
  const fine = await testify({ entries, question: 'chapter 4?', ask: model({ quotes: [{ id: 1, quote: 'no excuses' }], statement: 'Yes.' }) });
  assert.equal(fine.model_error, null);
});

test('tells the model exactly what shape to answer in, and not to embellish', async () => {
  let seen;
  await testify({ entries, question: 'chapter 4?', ask: async (messages, options) => { seen = { messages, options }; return '{"quotes":[],"statement":"No record."}'; } });
  assert.deepEqual(seen.options.schema.required, ['quotes', 'statement']);
  assert.match(seen.messages[0].content, /never add facts/i);
});
