// The diary only ever grows: there is no way to edit or delete an entry.
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, writeSync } from 'node:fs';
import { dirname } from 'node:path';

export const KINDS = ['promise', 'plan', 'excuse'];
const MAX = 2000;

export function openDiary(file, { now = () => new Date() } = {}) {
  mkdirSync(dirname(file), { recursive: true });

  const raw = () => (existsSync(file) ? readFileSync(file, 'utf8') : '');

  function all() {
    const entries = [];
    for (const line of raw().split('\n')) {
      if (!line) continue;
      try { entries.push(JSON.parse(line)); } catch { /* a line cut short by a crash */ }
    }
    return entries;
  }

  function add({ kind, text } = {}) {
    if (!KINDS.includes(kind)) throw new Error(`The kind must be one of: ${KINDS.join(', ')}.`);
    if (typeof text !== 'string' || !text.trim()) throw new Error('Write something first.');
    if (text.length > MAX) throw new Error(`Keep it under ${MAX} characters.`);
    const entry = { id: (all().at(-1)?.id ?? 0) + 1, at: now().toISOString(), kind, text: text.trim() };
    const before = raw();
    const fd = openSync(file, 'a');
    try {
      writeSync(fd, (before && !before.endsWith('\n') ? '\n' : '') + JSON.stringify(entry) + '\n');
      fsyncSync(fd); // it must be on disk before the day is sealed
    } finally { closeSync(fd); }
    return entry;
  }

  return { all, add };
}
