import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPushLog } from '../lib/github.js';

const IST = 'Asia/Kolkata';
const push = (timestamp, over = {}) => ({ timestamp, activity_type: 'push', ref: 'refs/heads/main', actor: { login: 'me' }, ...over });
function log(items, { gateway = async () => 'http://gw/custom/id', status = 200 } = {}) {
  const asked = [];
  const fetch = async (url) => { asked.push(url); return Response.json(items, { status }); };
  return { asked, days: createPushLog({ gateway, fetch, repo: 'me/thing' }).days };
}

test('reads the push log of one repo through the gateway', async () => {
  const l = log([]);
  await l.days({ from: '2026-12-26T08:00:00Z', now: '2026-12-26T09:00:00Z', timezone: IST });
  assert.match(l.asked[0], /^http:\/\/gw\/custom\/id\/repos\/me\/thing\/activity\?/);
});

test('sorts pushes into days on the defendant’s own clock', async () => {
  // 20:00 UTC on the 26th is already 01:30 on the 27th in India.
  const days = await log([push('2026-12-26T20:00:00Z'), push('2026-12-26T09:04:00Z'), push('2026-12-26T09:34:00Z')])
    .days({ from: '2026-12-26T08:48:00Z', now: '2026-12-28T06:00:00Z', timezone: IST });
  assert.deepEqual(days.map((d) => [d.date, d.pushes, d.missed]), [['2026-12-26', 2, false], ['2026-12-27', 1, false], ['2026-12-28', 0, false]]);
  assert.match(days[0].text, /Saturday 26 December: 2 pushes to GitHub, the last at 15:04/);
  assert.match(days[1].text, /1 push to GitHub, at 01:30/);
});

test('a day with no pushes only counts as missed once it is over', async () => {
  const days = await log([]).days({ from: '2026-12-26T08:48:00Z', now: '2026-12-27T10:00:00Z', timezone: IST });
  assert.deepEqual(days.map((d) => d.missed), [true, false]);
  assert.match(days[0].text, /no pushes to GitHub/);
  assert.match(days[1].text, /not over yet/);
  assert.equal(days[0].at, '2026-12-26T18:29:59.000Z', 'missed at the end of the day in India');
});

test('counts real pushes only, not deleted branches or other people', async () => {
  const days = await log([
    push('2026-12-26T09:00:00Z', { activity_type: 'branch_deletion' }), push('2026-12-26T09:01:00Z', { actor: { login: 'someone' } }),
    push('2026-12-26T09:02:00Z', { activity_type: 'branch_creation' }), push('2026-12-26T09:03:00Z', { activity_type: 'force_push' }),
  ]).days({ from: '2026-12-26T08:00:00Z', now: '2026-12-26T10:00:00Z', timezone: IST });
  assert.equal(days[0].pushes, 2);
});

test('no connection, an error, or a strange reply means no evidence, never "missed"', async () => {
  const when = { from: '2026-12-20T08:00:00Z', now: '2026-12-26T10:00:00Z', timezone: IST };
  assert.equal(await log([], { gateway: async () => null }).days(when), null);
  assert.equal(await log({ message: 'Bad credentials' }, { status: 401 }).days(when), null);
  assert.equal(await log({ surprise: true }).days(when), null);
});

test('looks back two weeks at most', async () => {
  const days = await log([]).days({ from: '2026-11-01T08:00:00Z', now: '2026-12-26T10:00:00Z', timezone: IST });
  assert.equal(days.length, 14);
  assert.equal(days.at(-1).date, '2026-12-26');
});
