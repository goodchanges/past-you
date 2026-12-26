// Calls an AI model through the Sprites gateway, which adds the key. No key ever lives here.
const TRIES = 2; // free plans count every try against the day's limit
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

export async function askModel({ chat_url, name, backups = [] }, messages, { fetch = globalThis.fetch, wait = pause } = {}) {
  const body = { ...(backups.length ? { models: [name, ...backups] } : { model: name }), messages, temperature: 0.4, max_tokens: 1500 };
  // Diary text must never train a model, whatever the account settings say.
  if (chat_url.includes('/gateway/openrouter/')) body.provider = { data_collection: 'deny' };
  const deadline = AbortSignal.timeout(45_000);
  for (let attempt = 1; ; attempt += 1) {
    const res = await fetch(chat_url, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: deadline,
    });
    if ((res.status === 429 || res.status >= 500) && attempt < TRIES) { await wait(3000); continue; }
    if (!res.ok) throw new Error(`The model refused (HTTP ${res.status}): ${(await res.text()).slice(0, 200)}`);
    const content = (await res.json()).choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) throw new Error('The model said nothing.');
    return content;
  }
}

// The court picks the model and tells each witness, so old witnesses can use newer models.
export async function openRouterModel(gateway) {
  const base = await gateway('openrouter').catch(() => null);
  return base ? { chat_url: `${base}/v1/chat/completions`, name: 'google/gemma-4-31b-it:free' } : undefined;
}
