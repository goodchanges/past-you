import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { linkSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { publicTrial } from '../lib/replay.js';

const secret = 'PRIVATE UKULELE LESSON';
const at = (day) => new Date(Date.UTC(2026, 11, day, 12)).toISOString();
const cactus = {
  id: 2, opened_at: at(23), closed_at: at(24), timezone: 'Asia/Kolkata',
  promise: { kind: 'promise', at: at(19), text: 'I will code a singing cactus. 🌵' },
  charge: {
    text: 'Your cactus is silent.', suspicion: false,
    evidence: [{ kind: 'excuse', at: at(22), quote: 'I played the ukulele instead.' }],
  },
  github: [{ date: '2026-12-21', text: 'No cactus commits.', missed: true }],
  plea: { plea: 'not guilty', words: 'I promised a duet.' },
  testimony: {
    sealed_at: at(20), known_until: at(19), entries_since: 1,
    answers: [
      { question: 'What did you promise?', statement: 'A musical plant.', quotes: [{ kind: 'promise', at: at(19), quote: 'a singing cactus' }] },
      { question: 'What about a duet?', statement: 'I never mentioned a duet.', quotes: [] },
    ],
    proof: { checkpoint: 'v1', sprite: 'fake-cactus-witness', total_ms: 1234, sent_home: false },
  },
  verdict: { verdict: 'guilty', offence: 'broken promise', reason: 'No serenade.', sentence: 'Sing to the cactus.', overruled: true },
};

function state() {
  const trial = { ...structuredClone(cactus), stage: 'closed' };
  trial.promise.id = 61;
  trial.charge.question = secret;
  trial.charge.evidence[0].id = 62;
  trial.github[0].pushes = 0;
  trial.github[0].at = at(21);
  trial.testimony.entries_known = 61;
  trial.testimony.confirmed = true;
  trial.testimony.answers[0].source = secret;
  trial.testimony.answers[0].quotes[0].id = 61;
  trial.testimony.proof.arrived_ms = 300;
  trial.verdict.cites = [{ quote: secret }];
  return {
    entries: [{ text: secret }],
    seals: [{ at: at(25) }, { at: at(20), label: secret }, { at: at(24) }],
    trials: [
      { id: 1, stage: 'closed', closed_at: at(26), verdict: { verdict: 'guilty', reason: secret } },
      trial,
      { id: 3, stage: 'closed', closed_at: at(21), verdict: { verdict: 'guilty', reason: secret } },
      { id: 4, stage: 'closed', closed_at: at(22), verdict: { verdict: 'not guilty' } },
      { id: 5, stage: 'verdict' }, { id: 6, stage: 'dropped' },
    ],
  };
}

test('only the named fields of one case become public, even when new fields appear at every depth', () => {
  const input = state();
  function plant(value) {
    if (!value || typeof value !== 'object') return;
    for (const child of Object.values(value)) plant(child);
    if (!Array.isArray(value)) value.unexpected = secret;
  }
  plant(input);
  const before = structuredClone(input);
  const replay = publicTrial(input, 2);
  assert.ok(!JSON.stringify(replay).includes(secret));
  assert.deepEqual(replay, { format: 1, ...cactus, mugs: 2, horrors: 2 });
  assert.deepEqual(input, before);
});

test('an allowed text field cannot smuggle new private fields into the replay', () => {
  const input = state();
  input.trials[1].testimony.answers[0].quotes[0].quote = { unexpected: secret };
  assert.throws(() => publicTrial(input, 2), /invalid|field/i);
});

test('the sweater counts by the closing instant, regardless of case number or time zone', () => {
  const input = state();
  input.seals = [{ at: '2026-12-24T13:00:00+01:00' }];
  input.trials.push({ id: 7, stage: 'closed', closed_at: '2026-12-24T13:30:00+02:00', verdict: { verdict: 'guilty' } });
  const replay = publicTrial(input, 2);
  assert.equal(replay.mugs, 1);
  assert.equal(replay.horrors, 3);
});

test('a case without a conviction keeps its empty fields and adds no horror', () => {
  const input = state();
  const trial = input.trials[1];
  trial.github = null;
  trial.plea.words = '';
  trial.charge.evidence = [];
  trial.testimony.entries_since = 0;
  trial.verdict = { verdict: 'not proven', offence: 'none', reason: 'No cactus.', sentence: null, overruled: false };
  const replay = publicTrial(input, 2);
  assert.equal(replay.horrors, 1);
  assert.equal(replay.github, null);
  assert.equal(replay.plea.words, '');
  assert.deepEqual(replay.charge.evidence, []);
  assert.equal(replay.testimony.entries_since, 0);
  assert.deepEqual(replay.verdict, trial.verdict);
});

test('absent, unfinished and dropped cases cannot be published', () => {
  assert.throws(() => publicTrial(state(), 99), /no such case|not found|does not exist/i);
  for (const id of [5, 6]) assert.throws(() => publicTrial(state(), id), /closed|finished/i);
});

const script = fileURLToPath(new URL('../scripts/export-trial.js', import.meta.url));
const run = (file, id, input) => spawnSync(process.execPath, [script, id, file], { input, encoding: 'utf8' });

function folder(t) {
  const dir = mkdtempSync(join(tmpdir(), 'cactus-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('the script writes the replay and prints the entire public record for review', (t) => {
  const dir = join(folder(t), 'public');
  const file = join(dir, 'case.json');
  const result = run(file, '2', JSON.stringify(state()));
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  const saved = readFileSync(file, 'utf8');
  assert.deepEqual(JSON.parse(saved), { format: 1, ...cactus, mugs: 2, horrors: 2 });
  assert.equal(result.stdout, saved);
  assert.deepEqual(readdirSync(dir), ['case.json']);
});

test('a successful export replaces the file without truncating the previous copy', (t) => {
  const dir = folder(t);
  const file = join(dir, 'case.json');
  const previous = join(dir, 'previous.json');
  writeFileSync(file, 'previous');
  linkSync(file, previous); // Writing directly to the old file would change both names.
  const result = run(file, '2', JSON.stringify(state()));
  assert.equal(result.status, 0, result.stderr);
  assert.equal(readFileSync(previous, 'utf8'), 'previous');
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).id, 2);
});

test('a refusal leaves the old replay intact and explains why in one line without quoting the input', (t) => {
  const dir = folder(t);
  const file = join(dir, 'case.json');
  writeFileSync(file, 'previous');
  const json = JSON.stringify(state());
  for (const [id, input, reason] of [
    ['2', secret + '\n{', /JSON/i],
    ['99', json, /no such case|not found|does not exist/i],
    ['5', json, /closed|finished/i],
    ['2abc', json, /case|number|usage/i],
  ]) {
    const result = run(file, id, input);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /^[^\r\n]+\r?\n$/);
    assert.match(result.stderr, reason);
    assert.ok(!result.stderr.includes(secret));
    assert.equal(readFileSync(file, 'utf8'), 'previous');
    assert.deepEqual(readdirSync(dir), ['case.json']);
  }
});

test('a failed rename leaves no temporary file and prints no review', (t) => {
  const dir = folder(t);
  const file = join(dir, 'case.json');
  mkdirSync(file);
  const result = run(file, '2', JSON.stringify(state()));
  assert.equal(result.status, 1);
  assert.match(result.stderr, /^[^\r\n]+\r?\n$/);
  assert.equal(result.stdout, '');
  assert.deepEqual(readdirSync(dir), ['case.json']);
});
