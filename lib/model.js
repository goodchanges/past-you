// Calls an AI model through the Sprites gateway, which adds the key. No key ever lives here.
export async function askModel({ chat_url, name }, messages) {
  const res = await fetch(chat_url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: name, messages, temperature: 0.4, max_tokens: 700 }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`The model refused (HTTP ${res.status}): ${(await res.text()).slice(0, 200)}`);
  const content = (await res.json()).choices?.[0]?.message?.content;
  if (typeof content !== 'string') throw new Error('The model sent back nothing.');
  return content;
}
