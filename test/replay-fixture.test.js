import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { publicTrial } from '../lib/replay.js';

test('the browser fixture is the public export of the cactus case', () => {
  const promise = { id: 4, kind: 'promise', at: '2026-12-23T19:05:00.000Z', text: 'I will teach my cactus the ukulele by noon.' };
  const excuse = { id: 5, kind: 'excuse', at: '2026-12-24T07:00:00.000Z', text: 'I taught the fern instead.' };
  const seal = { checkpoint: 'v3', at: '2026-12-23T19:10:00.000Z' }; // Already 24 December in Kolkata.
  const words = 'I never promised lessons.';
  const question = 'What did you promise about the cactus?';
  const trial = {
    id: 2, stage: 'closed', timezone: 'Asia/Kolkata',
    opened_at: '2026-12-24T08:00:00.000Z', closed_at: '2026-12-24T08:01:00.000Z',
    promise, github: null,
    charge: { text: 'You stood up a cactus. For a fern!', suspicion: false, question, evidence: [{ ...excuse, quote: excuse.text }] },
    plea: { plea: 'not guilty', words },
    testimony: {
      sealed_at: seal.at, known_until: promise.at, entries_since: 1, confirmed: true,
      answers: [
        { question, statement: 'A ukulele lesson by noon.', quotes: [{ ...promise, quote: promise.text }] },
        {
          question: `You are being quoted by yourself, from a later day: "${words}" What does your diary say about that?`,
          statement: 'I did promise. Sorry, cactus.', quotes: [],
        },
      ],
      proof: { checkpoint: seal.checkpoint, sprite: 'fake-cactus-witness', total_ms: 4200, sent_home: true },
    },
    verdict: {
      verdict: 'guilty', offence: 'false denial', reason: 'The cactus has it in writing.',
      sentence: 'Serenade the cactus.', overruled: false, cites: [],
    },
  };
  const state = {
    entries: [promise, excuse],
    seals: [{ at: '2026-12-21T12:00:00.000Z' }, { at: '2026-12-22T12:00:00.000Z' }, seal],
    trials: [{ id: 1, stage: 'closed', closed_at: '2026-12-22T13:00:00.000Z', verdict: { verdict: 'guilty' } }, trial],
  };
  const fixture = JSON.parse(readFileSync(new URL('./fixtures/trial.json', import.meta.url), 'utf8'));
  assert.deepEqual(publicTrial(state, trial.id), fixture);
});
