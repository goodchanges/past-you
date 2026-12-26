// Asks the bailiff to bring a sealed day back as its own Sprite, questions it, and sends it home.
const BAILIFF = 'court-bailiff';
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const randomName = () => `court-witness-${Date.now().toString(36)}`;

export function createSummoner({ fetch = globalThis.fetch, newName = randomName, wait = pause } = {}) {
  let onTheStand = false;

  const post = (sprite, path, body) => fetch(`http://http--${sprite}--default.sprite.internal${path}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    signal: AbortSignal.timeout(90_000),
  });

  async function question(name, body) {
    for (let attempt = 1; ; attempt += 1) {
      let res;
      try { res = await post(name, '/testify', body); } catch (error) {
        if (attempt < 6) { await wait(attempt * 500); continue; } // still waking up
        throw new Error(`The witness never answered: ${error.message}`);
      }
      if ([502, 503, 504].includes(res.status) && attempt < 6) { await wait(attempt * 500); continue; }
      if (!res.ok) throw new Error(`The witness could not testify (HTTP ${res.status}).`);
      return res.json();
    }
  }

  async function sendHome(name) {
    try { return (await (await post(BAILIFF, '/dismiss', { witness: name })).json()).gone === true; } catch { return false; }
  }

  return async function summon({ checkpoint, question: asked, follow_ups, model }) {
    if (onTheStand) throw new Error('A witness is already on the stand.');
    onTheStand = true;
    const name = newName();
    const started = Date.now();
    try {
      const fetched = await post(BAILIFF, '/summon', { checkpoint, witness: name });
      if (!fetched.ok) throw new Error((await fetched.json().catch(() => ({}))).error ?? `The bailiff failed (HTTP ${fetched.status}).`);
      const arrived = Date.now() - started;
      let testimony; let sentHome;
      try {
        testimony = await question(name, { question: asked, model });
        if (follow_ups) {
          testimony.follow_ups = [];
          for (const next of follow_ups) testimony.follow_ups.push(await question(name, { question: next, model }));
        }
        testimony.proof = { checkpoint, sprite: name, arrived_ms: arrived, total_ms: Date.now() - started };
      } finally {
        sentHome = await sendHome(name);
        if (!sentHome) console.error(`Witness ${name} was not sent home. The next summons will try again.`);
      }
      testimony.proof.sent_home = sentHome;
      return testimony;
    } finally { onTheStand = false; }
  };
}
