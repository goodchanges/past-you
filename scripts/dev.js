// Runs the court on your own computer, with pretend sealing. Never used on a Sprite.
import { openDiary } from '../lib/diary.js';
import { createCourt, MAIN } from '../server.js';

let sealed = [];
createCourt({
  name: MAIN,
  diary: openDiary(new URL('../data/dev-diary.jsonl', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')),
  seal: async (label) => {
    const checkpoint = `v${sealed.length + 1}`;
    sealed.push({ checkpoint, at: new Date().toISOString(), label });
    return { checkpoint };
  },
  seals: async () => sealed,
  summon: async () => { throw new Error('Witnesses can only be summoned on the real Sprite.'); },
}).listen(8099, '127.0.0.1', () => console.log('Practice court: http://localhost:8099'));
