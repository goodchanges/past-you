import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { readJson, Refusal, serve } from './lib/http.js';
import { openDiary } from './lib/diary.js';
import { testify } from './lib/testify.js';
import { createSpriteEnv } from './lib/sprite-env.js';
import { createSummoner } from './lib/summon.js';
import { askModel, courtModel } from './lib/model.js';
import { createTrials, openDocket } from './lib/trial.js';
import { createPushLog } from './lib/github.js';

export const MAIN = 'court-main';
const HERE = dirname(fileURLToPath(import.meta.url));
const file = (name, type) => [200, readFileSync(join(HERE, 'public', name), 'utf8'), `${type}; charset=utf-8`];

function checkGateway(address) {
  let url;
  try { url = new URL(address); } catch { throw new Refusal(400, 'Bad model address.'); }
  if (url.protocol !== 'http:' || url.host !== 'sprite.internal' || !url.pathname.startsWith('/v1/gateway/')) {
    throw new Refusal(400, 'The witness only uses models through the Sprites gateway.');
  }
}

function checkModel(model) {
  if (model === undefined) return;
  checkGateway(model?.chat_url);
  if (typeof model.name !== 'string') throw new Refusal(400, 'Name the model.');
  if (model.google === undefined) return;
  checkGateway(model.google?.base_url);
  if (!Array.isArray(model.google.names) || !model.google.names.every((n) => typeof n === 'string')) throw new Refusal(400, 'Name the Google models.');
}

export function createCourt({ name, diary, seal, seals = async () => [], summon, askModel, trials }) {
  const isMain = name === MAIN; // anything else, including "unknown", is only a witness

  const routes = {
    'GET /healthz': () => {
      const entries = diary.all();
      return [200, { role: isMain ? 'court' : 'witness', name, entries_known: entries.length, known_until: entries.at(-1)?.at ?? null }];
    },
    'POST /testify': async (req) => {
      const { question, model } = await readJson(req);
      checkModel(model);
      if (typeof question !== 'string' || !question.trim() || question.length > 1000) throw new Refusal(400, 'Ask the witness a question.');
      const ask = model && askModel ? (messages, options) => askModel(model, messages, options) : undefined;
      return [200, { witness: name, ...(await testify({ entries: diary.all(), question, ask })) }];
    },
  };

  const mainOnly = {
    'GET /': () => file('index.html', 'text/html'),
    'GET /court.css': () => file('court.css', 'text/css'),
    'GET /court.js': () => file('court.js', 'text/javascript'),
    'GET /stage.js': () => file('stage.js', 'text/javascript'),
    'GET /judge.js': () => file('judge.js', 'text/javascript'),
    'GET /api/state': async () => [200, { entries: diary.all(), seals: await seals(), trials: trials?.all() ?? [] }],
    'POST /api/diary': async (req) => {
      const body = await readJson(req);
      try { return [201, diary.add(body)]; } catch (error) { throw new Refusal(400, error.message); }
    },
    'POST /api/seal': async (req) => {
      await readJson(req);
      const count = diary.all().length;
      if (!count) throw new Refusal(409, 'Write at least one entry before sealing the day.');
      return [201, await seal(`sealed: ${count} ${count === 1 ? 'entry' : 'entries'}`)];
    },
    'POST /api/question': async (req) => {
      const { checkpoint, question } = await readJson(req);
      if (!/^v\d+$/.test(checkpoint ?? '')) throw new Refusal(400, 'Choose a sealed day.');
      if (typeof question !== 'string' || !question.trim() || question.length > 1000) throw new Refusal(400, 'Ask the witness a question.');
      return [200, await summon({ checkpoint, question })];
    },
    'POST /api/trials': async (req) => [201, await trials.charge(await readJson(req))],
    'POST /api/trials/plea': async (req) => [200, await trials.plea(await readJson(req))],
    'POST /api/trials/witness': async (req) => [200, await trials.witness(await readJson(req))],
    'POST /api/trials/verdict': async (req) => [200, await trials.verdict(await readJson(req))],
  };

  return serve((key) => {
    const route = routes[key] ?? (isMain ? mainOnly[key] : undefined);
    if (!route) throw isMain ? new Refusal(404, 'No such room in this courthouse.') : new Refusal(403, 'The witness only answers questions.');
    return route;
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const env = createSpriteEnv();
  const name = await env.ownName();
  const summoner = createSummoner();
  const summon = async (request) => summoner({ ...request, model: await courtModel(env.gateway) });
  const think = async (messages, schema) => {
    const model = await courtModel(env.gateway, { careful: true });
    if (!model) throw new Error('No AI model is connected.');
    return askModel(model, messages, { schema });
  };
  const diary = openDiary(join(HERE, 'data', 'diary.jsonl'));
  const docket = openDocket(join(HERE, 'data', 'docket.json'));
  const repo = JSON.parse(readFileSync(join(HERE, 'package.json'), 'utf8')).repository?.replace('github:', '');
  const github = createPushLog({ gateway: () => env.gateway('github-pushes'), repo }).days;
  const trials = createTrials({ docket, diary, seals: env.seals, summon, think, github });
  const court = createCourt({ name, diary, seal: env.seal, seals: env.seals, summon, askModel, trials });
  court.listen(8080, () => console.log(`${name ?? 'unknown'} is in session as ${name === MAIN ? 'the court' : 'a witness'}`));
}
