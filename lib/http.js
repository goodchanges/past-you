// The small web server shared by the court and the bailiff.
import { createServer } from 'node:http';

const BODY_LIMIT = 64 * 1024;

export class Refusal extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export async function readJson(req) {
  if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) throw new Refusal(415, 'Send JSON.');
  const chunks = []; let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size <= BODY_LIMIT) chunks.push(chunk); // keep draining so the reply still gets through
  }
  if (size > BODY_LIMIT) throw new Refusal(413, 'That is too long for the court.');
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') ?? {}; } catch { throw new Refusal(400, 'That JSON is broken.'); }
}

// find("GET /path") returns a handler, or throws a Refusal.
export function serve(find) {
  return createServer(async (req, res) => {
    const reply = (status, body, type = 'text/html; charset=utf-8') => {
      const page = typeof body === 'string';
      res.writeHead(status, { 'content-type': page ? type : 'application/json', 'cache-control': 'no-store' });
      res.end(page ? body : JSON.stringify(body));
    };
    try {
      reply(...(await find(`${req.method} ${req.url.split('?')[0]}`)(req)));
    } catch (error) {
      if (!(error instanceof Refusal)) console.error(error);
      reply(error.status ?? 500, { error: error.message });
    }
  });
}
