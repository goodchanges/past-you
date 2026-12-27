import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createReplay, trialDate } from '../replay/replay.js';

const trial = JSON.parse(readFileSync(new URL('./fixtures/trial.json', import.meta.url), 'utf8'));

function setup(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const papers = [];
  const calls = [];
  let active;
  let endings = 0;
  const replay = createReplay(trial, {
    show(part) {
      if (part === 'charge') papers.length = 0;
      assert.ok(!papers.includes(part), 'each paper appears only once');
      papers.push(part);
    },
    perform(lines, aloud) {
      assert.ok(!active, 'the previous voice has stopped');
      calls.push({ lines, aloud });
      return new Promise((resolve) => { active = resolve; });
    },
    stop() { active?.(false); active = null; },
    end() { endings++; },
  });
  return {
    ...replay, papers, calls, endings: () => endings,
    async finish() { active(true); active = null; await Promise.resolve(); },
  };
}

test('papers and voices follow the trial, leaving the plea and proof on screen to read', async (t) => {
  const player = setup(t);
  assert.deepEqual(player.papers, []);
  player.play();
  assert.deepEqual(player.papers, ['charge']);
  await player.finish();
  t.mock.timers.tick(2500);
  assert.deepEqual(player.papers, ['charge', 'plea']);
  t.mock.timers.runAll();
  assert.equal(player.papers.at(-1), 'witness');
  await player.finish();
  t.mock.timers.tick(3000);
  assert.equal(player.papers.at(-1), 'proof');
  t.mock.timers.runAll();
  assert.deepEqual(player.papers, ['charge', 'plea', 'witness', 'proof', 'verdict']);
  assert.deepEqual(player.calls.map((c) => c.lines[0].role), ['prosecutor', 'witness', 'judge']);
  assert.equal(player.endings(), 0);
  await player.finish();
  assert.equal(player.endings(), 1);
});

test('skipping stops speech and cancels a pending reading pause', async (t) => {
  const player = setup(t);
  player.play();
  player.skip();
  assert.equal(player.papers.at(-1), 'plea');
  player.skip();
  t.mock.timers.runAll();
  await Promise.resolve();
  assert.deepEqual(player.papers, ['charge', 'plea', 'witness']);
  await player.finish();
  assert.equal(player.papers.at(-1), 'proof');
});

test('playing again halfway invalidates a completion that already reached the event queue', async (t) => {
  const player = setup(t);
  player.play();
  player.skip();
  player.skip();
  const late = player.finish();
  player.play();
  await late;
  t.mock.timers.runAll();
  assert.deepEqual(player.papers, ['charge']);
  await player.finish();
  assert.deepEqual(player.papers, ['charge', 'plea']);
  player.play();
  t.mock.timers.runAll();
  assert.deepEqual(player.papers, ['charge']);
});

test('rapid sound changes, skips and restarts never duplicate a scene or finish twice', async (t) => {
  const player = setup(t);
  player.skip();
  player.play();
  player.play();
  player.sound(false);
  player.sound(true);
  player.sound(false);
  assert.equal(player.calls.at(-1).aloud, false);
  player.skip();
  player.sound(true);
  t.mock.timers.runAll();
  assert.equal(player.calls.at(-1).aloud, true);
  player.skip();
  player.skip();
  player.sound(false);
  player.sound(true);
  for (let i = 0; i < 10; i++) player.skip();
  await Promise.resolve();
  t.mock.timers.runAll();
  assert.deepEqual(player.papers, ['charge', 'plea', 'witness', 'proof', 'verdict']);
  assert.equal(player.endings(), 1);
  player.play();
  assert.deepEqual(player.papers, ['charge']);
  player.stop();
  await Promise.resolve();
  t.mock.timers.runAll();
  assert.deepEqual(player.papers, ['charge']);
});

test('the introduction uses the closing day in the trial time zone', () => {
  assert.equal(trialDate({ ...trial, closed_at: '2026-12-24T19:00:00Z' }), '25 December 2026');
});

test('reject unsupported or damaged records before showing any papers', () => {
  assert.throws(() => trialDate({ ...trial, format: 2 }), /format/i);
  for (const changes of [
    { timezone: 'Cactus/Ukulele' }, { closed_at: 'yesterday' }, { plea: null }, { horrors: -1 },
    { verdict: { ...trial.verdict, verdict: 'maybe' } }, { charge: { ...trial.charge, evidence: [null] } },
    { testimony: { ...trial.testimony, proof: null } }, { testimony: { ...trial.testimony, answers: [] } },
    { github: [{ text: 42 }] }, { promise: { ...trial.promise, text: {} } },
  ]) assert.throws(() => trialDate({ ...trial, ...changes }));
});
