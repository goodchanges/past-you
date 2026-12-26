// Brings one sealed day back as its own Sprite, asks it a question, and deletes it.
const WITNESS = /^court-witness-[a-z0-9-]+$/;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const randomName = () => `court-witness-${Date.now().toString(36)}`;

export function createSummoner({ fetch = globalThis.fetch, apiBase, main, newName = randomName, wait = pause }) {
  let onTheStand = false;

  async function api(base, method, path, body) {
    return fetch(`${base}/v1/sprites/${path}`, {
      method,
      headers: { 'content-type': 'application/json', 'sprites-api-version': '2026-12-01' },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(60_000),
    });
  }

  async function fork(base, checkpoint, name) {
    for (let attempt = 1; ; attempt += 1) {
      const res = await api(base, 'POST', `${main}/fork`, { id: checkpoint, new_sprite_name: name });
      const text = await res.text();
      if ((res.status === 409 || res.status === 429) && attempt < 5) { await wait(attempt * 1000); continue; }
      if (!res.ok) throw new Error(`Could not summon the witness (HTTP ${res.status}): ${text.slice(0, 200)}`);
      // The API answers 200 first and reports later failures inside the stream.
      const events = text.split('\n').filter(Boolean).map((l) => JSON.parse(l));
      const failed = events.find((e) => e.type === 'error');
      if (failed) throw new Error(`Could not summon the witness: ${failed.error ?? failed.message ?? 'unknown error'}`);
      if (!events.some((e) => e.type === 'fork')) throw new Error('Could not summon the witness: the fork never finished.');
      return;
    }
  }

  async function question(name, body) {
    for (let attempt = 1; ; attempt += 1) {
      let res;
      try {
        res = await fetch(`http://http--${name}--default.sprite.internal/testify`, {
          method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
          signal: AbortSignal.timeout(75_000),
        });
      } catch (error) {
        if (attempt < 5) { await wait(attempt * 1000); continue; }
        throw new Error(`The witness never answered: ${error.message}`);
      }
      if ([502, 503, 504].includes(res.status) && attempt < 5) { await wait(attempt * 1000); continue; }
      if (!res.ok) throw new Error(`The witness could not testify (HTTP ${res.status}).`);
      return res.json();
    }
  }

  async function sendHome(base, name) {
    try {
      const res = await api(base, 'DELETE', name);
      return res.status === 204 || res.status === 404;
    } catch { return false; }
  }

  return async function summon({ checkpoint, question: asked, model }) {
    if (onTheStand) throw new Error('A witness is already on the stand.');
    const name = newName();
    if (!WITNESS.test(name)) throw new Error(`"${name}" is not a valid witness name.`);
    onTheStand = true;
    try {
      const base = await apiBase();
      if (!base) throw new Error('The court cannot summon witnesses yet: connect the Sprites API first.');
      const started = Date.now();
      let testimony; let sentHome;
      try {
        await fork(base, checkpoint, name);
        const forked = Date.now() - started;
        testimony = await question(name, { question: asked, model });
        testimony.proof = { checkpoint, sprite: name, fork_ms: forked, total_ms: Date.now() - started };
      } finally {
        sentHome = await sendHome(base, name);
        if (!sentHome) console.error(`Witness ${name} was not deleted. Delete it by hand.`);
      }
      testimony.proof.sent_home = sentHome;
      return testimony;
    } finally { onTheStand = false; }
  };
}
