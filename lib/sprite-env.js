// Talks to `sprite-env`, the tool every Sprite has for managing itself.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const PREFIX = 'sealed: ';
const runTool = async (args) =>
  (await promisify(execFile)('/.sprite/bin/sprite-env', args, { timeout: 60_000, maxBuffer: 8e6 })).stdout;

export function createSpriteEnv(run = runTool) {
  const json = async (...args) => JSON.parse(await run(args));
  return {
    // Asked fresh each start: a fork has the same disk as the main court but a different name.
    async ownName() {
      try { return (await json('info')).name ?? null; } catch { return null; }
    },
    async seal(label) {
      const reply = await json('checkpoints', 'create', '--comment', label);
      const checkpoint = reply.drives?.[0]?.local_id;
      if (!checkpoint) throw new Error(`The day could not be sealed: ${reply.error ?? 'no checkpoint came back'}`);
      return { checkpoint };
    },
    async seals() {
      return (await json('checkpoint', 'list')).checkpoints
        .filter((c) => c.name?.startsWith(PREFIX))
        .sort((a, b) => a.created_at - b.created_at)
        .map((c) => ({ checkpoint: c.local_id, at: new Date(c.created_at).toISOString(), label: c.name }));
    },
    async gateway(service) {
      const found = await json('connectors', 'find', service);
      return found.match === 'connected' ? found.connector.gateway_base_url.replace(/\/$/, '') : null;
    },
  };
}
