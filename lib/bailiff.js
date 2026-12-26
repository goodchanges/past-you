// The bailiff fetches witnesses and sends them home. It is the only part that
// holds a Sprites key, it is never sealed or forked, and it only handles witnesses.
import { readJson, Refusal, serve } from './http.js';

const API = 'https://api.sprites.dev/v1/sprites';
const WITNESS = /^court-witness-[a-z0-9]+$/;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

export function createBailiff({ fetch = globalThis.fetch, readKey, main, wait = pause }) {
  async function api(method, path, body) {
    const key = readKey();
    if (!key) throw new Refusal(503, 'The bailiff has no key yet.');
    return fetch(API + path, {
      method,
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', 'sprites-api-version': '2026-12-01' },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(60_000),
    });
  }

  const witnessName = (name) => {
    if (typeof name !== 'string' || !WITNESS.test(name)) throw new Refusal(400, 'The bailiff only handles witnesses.');
    return name;
  };

  async function dismiss(witness) {
    const res = await api('DELETE', `/${witness}`);
    if (res.status === 204 || res.status === 404) return true;
    console.error(`Could not delete ${witness}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
    return false;
  }

  // If the court crashed mid-trial, its witness would block the next one.
  async function clearTheStand() {
    const res = await api('GET', '');
    if (!res.ok) throw new Refusal(502, `Fly.io would not list the Sprites (HTTP ${res.status}).`);
    const { sprites = [] } = await res.json();
    for (const { name } of sprites) if (WITNESS.test(name)) await dismiss(name);
  }

  async function fork(checkpoint, witness) {
    for (let attempt = 1; ; attempt += 1) {
      const res = await api('POST', `/${main}/fork`, { id: checkpoint, new_sprite_name: witness });
      const text = await res.text();
      if ((res.status === 409 || res.status === 429) && attempt < 5) { await wait(attempt * 1000); continue; }
      if (res.status === 402 && text.includes('dollar_trial_limit')) {
        // The Free plan allows 3 Sprites, and one that is being deleted still counts.
        if (attempt < 8) { await wait(5000); continue; }
        throw new Refusal(503, 'The last witness is still leaving the building. Try again in a few minutes.');
      }
      if (!res.ok) throw new Refusal(502, `Fly.io refused to bring that day back (HTTP ${res.status}): ${text.slice(0, 200)}`);
      // The API answers 200 first and reports later failures inside the stream.
      const events = text.split('\n').filter(Boolean).map((line) => JSON.parse(line));
      const failed = events.find((e) => e.type === 'error');
      if (failed) throw new Refusal(502, `That day could not be brought back: ${failed.error ?? failed.message ?? 'unknown error'}`);
      if (!events.some((e) => e.type === 'fork')) throw new Refusal(502, 'That day could not be brought back: the copy never finished.');
      return;
    }
  }

  const routes = {
    'GET /healthz': () => [200, { role: 'bailiff', has_key: Boolean(readKey()) }],
    'POST /summon': async (req) => {
      const { checkpoint, witness } = await readJson(req);
      witnessName(witness);
      if (!/^v\d+$/.test(checkpoint ?? '')) throw new Refusal(400, 'Choose a sealed day.');
      await clearTheStand();
      await fork(checkpoint, witness);
      return [201, { witness }];
    },
    'POST /dismiss': async (req) => {
      const { witness } = await readJson(req);
      return [200, { gone: await dismiss(witnessName(witness)) }];
    },
  };

  return serve((key) => {
    if (!routes[key]) throw new Refusal(404, 'The bailiff does not do that.');
    return routes[key];
  });
}
