import { test } from 'node:test';
import assert from 'node:assert/strict';
import { count, createPerformer, dayOf, sentences, spoken, when } from '../public/stage.js';

test('captions keep punctuation together and include the last unfinished sentence', () => {
  assert.deepEqual(sentences('  Wait... Really?!\nYes.  One more thing  '), ['Wait...', 'Really?!', 'Yes.', 'One more thing']);
  assert.deepEqual(sentences(''), []);
  assert.deepEqual(sentences('   \n  '), []);
});

test('only one takes the singular, and entries have their own plural', () => {
  assert.equal(count(0, 'mug'), '0 mugs');
  assert.equal(count(1, 'mug'), '1 mug');
  assert.equal(count(2, 'mug'), '2 mugs');
  assert.equal(count(3, 'entry', 'entries'), '3 entries');
});

test('dates default to local time and can follow the trial across midnight', () => {
  const iso = '2026-12-25T01:30:00Z';
  const date = new Date(iso);
  const day = { day: 'numeric', month: 'short' };
  const stamp = { ...day, weekday: 'short', hour: 'numeric', minute: '2-digit' };
  assert.equal(when(iso), date.toLocaleString([], stamp));
  assert.equal(dayOf(iso), date.toLocaleDateString([], day));
  for (const timeZone of ['America/Los_Angeles', 'Asia/Tokyo']) {
    assert.equal(when(iso, timeZone), date.toLocaleString([], { ...stamp, timeZone }));
    assert.equal(dayOf(iso, timeZone), date.toLocaleDateString([], { ...day, timeZone }));
  }
});

test('the prosecutor reads the charge and the judge only asks for a missing plea', () => {
  const charge = { text: 'You neglected the cactus.' };
  const accusation = { role: 'prosecutor', text: charge.text };
  assert.deepEqual(spoken.charge({ charge }), [accusation, { role: 'judge', text: 'How do you plead?' }]);
  assert.deepEqual(spoken.charge({ charge, plea: { plea: 'not guilty' } }), [accusation]);
});

test('the witness reads each answer in order', () => {
  const answers = [{ statement: 'I promised.' }, { statement: 'In writing.' }];
  assert.deepEqual(spoken.testimony({ testimony: { answers } }), [
    { role: 'witness', text: 'I promised.' }, { role: 'witness', text: 'In writing.' },
  ]);
});

test('the judge reads the verdict and reason, then any sentence', () => {
  assert.deepEqual(spoken.verdict({ verdict: { verdict: 'not proven', reason: 'No evidence.' } }), [
    { role: 'judge', text: 'Not proven. No evidence.' },
  ]);
  assert.deepEqual(spoken.verdict({ verdict: { verdict: 'guilty', reason: 'You confessed.', sentence: 'Water it.' } }), [
    { role: 'judge', text: 'Guilty. You confessed.' }, { role: 'judge', text: 'Your sentence. Water it.' },
  ]);
});

test('without speech, captions advance one sentence at a time and report completion', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const shown = [];
  const { perform } = createPerformer({ caption: (role, text) => shown.push(text), speech: null });
  const done = perform([{ role: 'judge', text: 'One. Two!' }], true);
  assert.equal(shown.at(-1), 'One.');
  t.mock.timers.tick(1100);
  await Promise.resolve();
  assert.equal(shown.at(-1), 'Two!');
  t.mock.timers.tick(1100);
  assert.equal(await done, true);
  assert.deepEqual(shown.filter(Boolean), ['One.', 'Two!']);
  assert.equal(shown.at(-1), undefined);
});

test('stopping a silent scene interrupts its wait and leaves the caption idle', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const shown = [];
  const { perform, stop } = createPerformer({ caption: (role, text) => shown.push(text) });
  const done = perform([{ role: 'judge', text: 'Stop. Never read this.' }], false);
  stop();
  assert.equal(await done, false);
  t.mock.timers.runAll();
  assert.deepEqual(shown.filter(Boolean), ['Stop.']);
  assert.equal(shown.at(-1), undefined);
});

test('new speech cancels the old voice even if the browser never acknowledges cancellation', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const shown = [];
  const events = [];
  let active;
  class Utterance { constructor(text) { this.text = text; } }
  const speech = {
    getVoices: () => [],
    speak(u) { assert.ok(!active); active = u; events.push(u.text); },
    cancel() { if (active) events.push('cancel'); active = null; },
  };
  const { perform } = createPerformer({ caption: (role, text) => shown.push(text), speech, Utterance });
  const old = perform([{ role: 'witness', text: 'First. Never read this.' }], true);
  const lateEnd = active.onend;
  const next = perform([{ role: 'judge', text: 'Second.' }], true);
  assert.equal(await old, false);
  lateEnd();
  assert.equal(shown.at(-1), 'Second.');
  active.onend();
  t.mock.timers.tick(1000);
  assert.equal(await next, true);
  t.mock.timers.runAll();
  assert.deepEqual(events, ['First.', 'cancel', 'Second.']);
  assert.deepEqual(shown.filter(Boolean), ['First.', 'Second.']);
  assert.equal(shown.at(-1), undefined);
});

test('a local-only performance uses captions when only remote voices are available', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const voices = [{ lang: 'en-US', localService: false }];
  const heard = [];
  const speech = { getVoices: () => voices, speak(u) { heard.push(u.voice); u.onend(); }, cancel() {} };
  const shown = [];
  const player = createPerformer({ caption: (role, text) => shown.push(text), speech, Utterance: class {}, localOnly: true });
  const lines = [{ role: 'judge', text: 'A cactus!' }];
  const silent = player.perform(lines, true);
  t.mock.timers.runAll();
  assert.equal(await silent, true);
  assert.ok(shown.includes('A cactus!'));
  assert.deepEqual(heard, []);
  voices.push({ lang: 'en-GB', localService: true });
  const spoken = player.perform(lines, true);
  t.mock.timers.runAll();
  assert.equal(await spoken, true);
  assert.deepEqual(heard, [voices[1]]);
});
