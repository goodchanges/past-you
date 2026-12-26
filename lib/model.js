// Calls an AI model through the Sprites gateway, which adds the key. No key ever lives here.
// Google's free plan may use what it is sent to improve its products, so the diary
// should only hold things its owner would show in public.
const TRIES = 2; // free plans count every try against the day's limit
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const post = (fetch, url, body, ms) => fetch(url, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms),
});

async function wordsFrom(res, pick) {
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).replace(/\s+/g, ' ').slice(0, 120)}`);
  const content = pick(await res.json());
  if (typeof content !== 'string' || !content.trim()) throw new Error('said nothing');
  return content;
}

async function askGoogle(base, name, messages, schema, fetch) {
  const text = (role) => messages.filter((m) => (m.role === 'system') === (role === 'system')).map((m) => ({ text: m.content }));
  const res = await post(fetch, `${base}/v1beta/models/${encodeURIComponent(name)}:generateContent`, {
    systemInstruction: { parts: text('system') },
    contents: [{ role: 'user', parts: text('user') }],
    generationConfig: { temperature: 0.4, maxOutputTokens: 3000, ...(schema && { responseMimeType: 'application/json', responseSchema: schema }) },
  }, 12_000);
  return wordsFrom(res, (j) => (j.candidates?.[0]?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? '').join(''));
}

async function askOpenAiStyle({ chat_url, name, backups = [] }, messages, fetch, wait) {
  const body = { ...(backups.length ? { models: [name, ...backups] } : { model: name }), messages, temperature: 0.4, max_tokens: 1500 };
  // Diary text must never train an OpenRouter model, whatever the account settings say.
  if (chat_url.includes('/gateway/openrouter/')) body.provider = { data_collection: 'deny' };
  for (let attempt = 1; ; attempt += 1) {
    const res = await post(fetch, chat_url, body, 25_000);
    if ((res.status === 429 || res.status >= 500) && attempt < TRIES) { await wait(3000); continue; }
    return wordsFrom(res, (j) => j.choices?.[0]?.message?.content);
  }
}

export async function askModel(model, messages, { fetch = globalThis.fetch, wait = pause, schema } = {}) {
  const failures = [];
  for (const name of model.google?.names ?? []) {
    try { return await askGoogle(model.google.base_url, name, messages, schema, fetch); } catch (error) { failures.push(`${name}: ${error.message}`); }
  }
  try { return await askOpenAiStyle(model, messages, fetch, wait); } catch (error) { failures.push(`${model.name}: ${error.message}`); }
  throw new Error(failures.join(' | '));
}

// The court picks the model and tells each witness. The first sealed day only understands
// chat_url and name, so those are always there, and newer days read google first.
const QUICK = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
const CAREFUL = ['gemini-3-flash-preview', ...QUICK]; // better with dates and jokes, for the judge and prosecutor

export async function courtModel(gateway, { careful = false } = {}) {
  const [google, openrouter] = await Promise.all(['gemini', 'openrouter'].map((s) => gateway(s).catch(() => null)));
  if (!google && !openrouter) return undefined;
  return {
    chat_url: `${openrouter ?? google}/v1/chat/completions`,
    name: 'google/gemma-4-31b-it:free',
    ...(google && { google: { base_url: google, names: careful ? CAREFUL : QUICK } }),
  };
}
