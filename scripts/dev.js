// Runs the court on your own computer. Sealing and the witness are pretend, and it says so.
// Never used on a Sprite.
import { fileURLToPath } from 'node:url';
import { openDiary } from '../lib/diary.js';
import { testify } from '../lib/testify.js';
import { createTrials, openDocket } from '../lib/trial.js';
import { createCourt, MAIN } from '../server.js';

const file = (name) => fileURLToPath(new URL(`../data/${name}`, import.meta.url));
const diary = openDiary(file('dev-diary.jsonl'));
const sealed = [];
const seals = async () => sealed;
async function summon({ checkpoint, question, follow_ups = [] }) {
  const day = sealed.find((s) => s.checkpoint === checkpoint);
  const entries = diary.all().filter((e) => e.at <= day.at);
  await new Promise((r) => setTimeout(r, 1500));
  const [first, ...rest] = await Promise.all([question, ...follow_ups].map((q) => testify({ entries, question: q })));
  return { ...first, follow_ups: rest, proof: { checkpoint, sprite: 'PRACTICE (no real Sprite)', arrived_ms: 0, total_ms: 1500, sent_home: true } };
}
const think = async () => { throw new Error('no AI in the practice court'); };
createCourt({
  name: MAIN, diary, seals, summon,
  seal: async (label) => {
    const checkpoint = `v${sealed.length + 1}`;
    sealed.push({ checkpoint, at: new Date().toISOString(), label });
    return { checkpoint };
  },
  trials: createTrials({ docket: openDocket(file('dev-docket.json')), diary, seals, summon, think }),
}).listen(8099, '127.0.0.1', () => console.log('Practice court: http://localhost:8099'));
