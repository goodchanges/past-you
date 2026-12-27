import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { publicTrial } from '../lib/replay.js';

function save(file, json) {
  mkdirSync(dirname(file), { recursive: true });
  // Keep the temporary file beside the replay so the rename is atomic.
  const temp = `${file}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temp, json, { flag: 'wx', flush: true });
    renameSync(temp, file);
  } catch (error) {
    rmSync(temp, { force: true });
    throw error;
  }
}

try {
  const [number, file = 'replay/trial.json'] = process.argv.slice(2);
  const id = Number(number);
  if (!/^[1-9]\d*$/.test(number) || !Number.isSafeInteger(id)) throw new Error('Give a positive case number.');

  const state = JSON.parse(readFileSync(0, 'utf8'));
  const json = JSON.stringify(publicTrial(state, id), null, 2) + '\n';
  save(file, json);
  process.stdout.write(json); // Review exactly what will become public.
} catch (error) {
  // A JSON parser's own error can include a piece of the private diary.
  if (error instanceof SyntaxError) console.error('Expected valid JSON from /api/state on standard input.');
  else if (error instanceof TypeError) console.error('The court state is incomplete or invalid.');
  else console.error(error.message.replace(/[\r\n]+/g, ' '));
  process.exitCode = 1;
}
