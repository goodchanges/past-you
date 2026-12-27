import { readFileSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Refusal, serve } from '../lib/http.js';

const root = resolve(import.meta.dirname, '..');
const files = new Map([
  ['/replay/index.html', 'text/html'],
  ['/replay/replay.css', 'text/css'],
  ['/replay/replay.js', 'text/javascript'],
  ['/replay/trial.json', 'application/json'],
  ['/public/court.css', 'text/css'],
  ['/public/stage.js', 'text/javascript'],
  ['/public/judge.js', 'text/javascript'],
]);

export function createReplayServer(trialFile) {
  return serve((key) => {
    // Match the raw request before decoding or normalising any path.
    const [method, url] = key.split(' ');
    const path = url === '/replay/' ? '/replay/index.html' : url;
    const type = files.get(path);
    if (method !== 'GET' || !type) throw new Refusal(404, 'No such replay file.');

    return () => {
      const override = path === '/replay/trial.json' && trialFile;
      const file = override || join(root, path);
      try {
        // Only the explicit command-line argument may point outside the two folders.
        if (override || realpathSync(file) === file) return [200, readFileSync(file, 'utf8'), `${type}; charset=utf-8`];
      } catch { /* Keep local paths out of the response. */ }
      throw new Refusal(404, 'No such replay file.');
    };
  });
}

if (process.argv[1] === import.meta.filename) {
  createReplayServer(process.argv[2]).listen(8098, '127.0.0.1', () => console.log('Replay: http://localhost:8098/replay/'));
}
