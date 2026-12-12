import test from 'node:test';
import assert from 'node:assert/strict';
import { validMoney, validDuration, validQuantity, validDate, readAllPages, reportProductTotal } from '../lib/business-validation.ts';

test('numeric boundaries reject non-finite, fractional quantity and invalid duration', () => {
  for (const value of [NaN, Infinity, -1, 10.001]) assert.equal(validMoney(value), false);
  for (const value of [0, 50, 150.25]) assert.equal(validMoney(value), true);
  for (const value of [0, -2, 1.5, NaN, Infinity, 6]) assert.equal(validQuantity(value, 5), false);
  assert.equal(validQuantity(5, 5), true);
  for (const value of [4, 721, 30.5, NaN]) assert.equal(validDuration(value), false);
  for (const value of [5, 45, 720]) assert.equal(validDuration(value), true);
});

test('dates reject calendar rollover', () => {
  assert.equal(validDate('2026-02-30'), false);
  assert.equal(validDate('2026-02-29'), false);
  assert.equal(validDate('2028-02-29'), true);
});

test('agenda retrieves 1,205 records even with a 100 row server cap', async () => {
  const data = Array.from({length:1205}, (_, id) => ({id}));
  const rows = await readAllPages(async path => {
    const offset = Number(new URL(path, 'https://example.test').searchParams.get('offset'));
    return data.slice(offset, offset + 100);
  }, '/bookings?order=id');
  assert.deepEqual(rows, data);
});

test('failed later page fails the whole load instead of reporting partial records', async () => {
  await assert.rejects(readAllPages(async path => {
    if (path.endsWith('offset=0')) return [{id:1}];
    throw new Error('timeout');
  }, '/bookings?order=id'), /timeout/);
});

test('daily products use authoritative report, including amounts beyond 100 sales', () => {
  assert.equal(reportProductTotal([{products_total:'12050.25'}]), 12050.25);
  assert.equal(reportProductTotal([{products_total:0}]), 0);
  assert.throws(() => reportProductTotal([]));
  assert.throws(() => reportProductTotal([{products_total:null}]));
});
