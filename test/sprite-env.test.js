import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSpriteEnv } from '../lib/sprite-env.js';

const env = (replies) => {
  const calls = [];
  return { calls, tool: createSpriteEnv(async (args) => { calls.push(args); return JSON.stringify(replies[args.slice(0, 2).join(' ')] ?? replies[args[0]]); }) };
};

test('reads its own name', async () => {
  assert.equal(await env({ info: { name: 'court-main', status: 'running' } }).tool.ownName(), 'court-main');
});

test('has no name when the tool is missing, so it can never pass as the main court', async () => {
  const tool = createSpriteEnv(async () => { throw new Error('ENOENT'); });
  assert.equal(await tool.ownName(), null);
});

test('sealing returns the short checkpoint name', async () => {
  const { tool, calls } = env({ 'checkpoints create': { checkpoint_id: 'cp:abc:v7', drives: [{ local_id: 'v7' }], type: 'checkpoint' } });
  assert.deepEqual(await tool.seal('sealed: 3 entries'), { checkpoint: 'v7' });
  assert.deepEqual(calls[0], ['checkpoints', 'create', '--comment', 'sealed: 3 entries']);
});

test('sealing fails loudly when no checkpoint comes back', async () => {
  await assert.rejects(env({ 'checkpoints create': { type: 'error', error: 'busy' } }).tool.seal('x'), /seal/i);
});

test('lists only sealed days, oldest first', async () => {
  const { tool } = env({ 'checkpoint list': { checkpoints: [
    { created_at: 2000, local_id: 'v2', name: 'sealed: 2 entries' },
    { created_at: 1500, local_id: 'v9', name: 'other backup' },
    { created_at: 1000, local_id: 'v1', name: 'sealed: 1 entry' },
  ] } });
  assert.deepEqual(await tool.seals(), [
    { checkpoint: 'v1', at: '1970-01-01T00:00:01.000Z', label: 'sealed: 1 entry' },
    { checkpoint: 'v2', at: '1970-01-01T00:00:02.000Z', label: 'sealed: 2 entries' },
  ]);
});

test('finds a connector only when this Sprite may use it', async () => {
  const yes = env({ 'connectors find': { match: 'connected', connector: { gateway_base_url: 'http://sprite.internal/v1/gateway/x/1/' } } });
  assert.equal(await yes.tool.gateway('x'), 'http://sprite.internal/v1/gateway/x/1');
  const no = env({ 'connectors find': { match: 'restricted', connector: {} } });
  assert.equal(await no.tool.gateway('x'), null);
});
