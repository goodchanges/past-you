import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDiary } from '../lib/diary.js';

const tempFile = () => join(mkdtempSync(join(tmpdir(), 'court-')), 'data', 'diary.jsonl');

test('an entry keeps its exact words, kind and time', () => {
  const diary = openDiary(tempFile(), { now: () => new Date('2026-12-26T15:00:00Z') });
  const entry = diary.add({ kind: 'promise', text: 'I will finish chapter 4 by Monday.' });
  assert.equal(entry.id, 1);
  assert.deepEqual(diary.all(), [
    { id: 1, at: '2026-12-26T15:00:00.000Z', kind: 'promise', text: 'I will finish chapter 4 by Monday.' },
  ]);
});

test('entries survive reopening the diary and keep counting', () => {
  const file = tempFile();
  openDiary(file).add({ kind: 'plan', text: 'one' });
  const again = openDiary(file);
  assert.equal(again.add({ kind: 'excuse', text: 'two' }).id, 2);
  assert.deepEqual(openDiary(file).all().map((e) => e.text), ['one', 'two']);
});

test('adding an entry never rewrites earlier ones', () => {
  const file = tempFile();
  const diary = openDiary(file);
  diary.add({ kind: 'promise', text: 'first' });
  const before = readFileSync(file, 'utf8');
  diary.add({ kind: 'promise', text: 'second' });
  assert.ok(readFileSync(file, 'utf8').startsWith(before));
});

test('changing a returned entry does not change the diary', () => {
  const diary = openDiary(tempFile());
  diary.add({ kind: 'promise', text: 'original' });
  diary.all()[0].text = 'tampered';
  assert.equal(diary.all()[0].text, 'original');
});

test('empty, oversized and unknown-kind entries are refused', () => {
  const diary = openDiary(tempFile());
  assert.throws(() => diary.add({ kind: 'promise', text: '   ' }), /Write something/);
  assert.throws(() => diary.add({ kind: 'promise', text: 'x'.repeat(2001) }), /2000/);
  assert.throws(() => diary.add({ kind: 'alibi', text: 'hello' }), /kind/);
  assert.equal(diary.all().length, 0);
});

test('a half-written last line is ignored and the next entry is still readable', () => {
  const file = tempFile();
  openDiary(file).add({ kind: 'promise', text: 'safe' });
  appendFileSync(file, '{"id":2,"at":"2026');
  const diary = openDiary(file);
  assert.deepEqual(diary.all().map((e) => e.text), ['safe']);
  diary.add({ kind: 'plan', text: 'after the crash' });
  assert.deepEqual(diary.all().map((e) => e.text), ['safe', 'after the crash']);
});
