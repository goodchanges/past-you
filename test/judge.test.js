import { test } from 'node:test';
import assert from 'node:assert/strict';
import { YARN, convictions, letters, sweaterChart } from '../public/judge.js';

const sameWidth = (rows) => new Set(rows.map((r) => r.length)).size === 1;

test('every word the court knits comes out as seven even rows', () => {
  for (const word of ['PAST YOU V. YOU', 'GUILTY', 'NOT GUILTY', 'NOT PROVEN']) {
    const rows = letters(word);
    assert.equal(rows.length, 7, word);
    assert.ok(sameWidth(rows), word);
  }
});

test('the sweater is a full chart in yarns the judge owns', () => {
  for (const mugs of [0, 1, 6, 40]) {
    const chart = sweaterChart(mugs);
    assert.equal(chart.length, 42);
    assert.ok(chart.every((row) => row.length === 50), `${mugs} mugs`);
    for (const c of new Set(chart.join(''))) assert.ok(YARN[c], `no such yarn: ${c}`);
  }
});

test('one cocoa mug is knitted for each sealed day', () => {
  const cocoa = (n) => sweaterChart(n).join('').split('C').length - 1;
  assert.equal(cocoa(0), 0);
  assert.equal(cocoa(2), 2 * cocoa(1));
  assert.equal(cocoa(40), cocoa(6), 'there is only room for six');
});

test('only guilty verdicts make the sweater worse', () => {
  const closed = (verdict) => ({ stage: 'closed', verdict: { verdict } });
  assert.equal(convictions([closed('guilty'), closed('not guilty'), closed('not proven'), { stage: 'plea' }, closed('guilty')]), 2);
});
