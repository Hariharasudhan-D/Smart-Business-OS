import test from 'node:test';
import assert from 'node:assert/strict';
import { salesAnalysis } from '../src/utils/salesAnalysis.js';

const products = [{ id: 'a', name: 'White Forest' }];
const sales = [
  { date: '2026-11-30', paidOn: '2026-12-01', paymentMode: 'Cash', total: 100.25, deliveryCharge: 50,
    items: [{ productId: 'a', qty: '0.5', unit: 'kg' }, { productId: 'a', qty: 2, unit: 'pcs' }] },
  { paidOn: '2026-12-31', paymentMode: 'UPI', total: 300.75,
    items: [{ productId: 'a', qty: 0.125, unit: 'kg' }] },
  { source: 'website', date: '2026-12-10', paymentMode: 'Cash', total: 100,
    items: [{ name: 'Brownie', qty: 10, unit: 'pcs' }] },
  { date: '2026-12-05', paidOn: '2027-01-01', paymentMode: 'Card', total: 600, items: [] },
];
const analyze = metric => salesAnalysis(sales, products, '2026-12-01', '2026-12-31', metric);

test('counts a product once per invoice and keeps units separate', () => {
  assert.deepEqual(analyze().topProducts[0], { key: 'a', name: 'White Forest', orders: 2, kg: 0.625, pcs: 2 });
  assert.equal(analyze('pcs').topProducts[0].name, 'Brownie');
  assert.equal(analyze('kg').topProducts.length, 1);
});

test('uses invoice totals once, by paid date, including delivered website sales', () => {
  const result = analyze();
  assert.equal(result.total, 501);
  assert.deepEqual(result.categories.map(c => [c.name, c.value]), [['UPI', 300.75], ['Cash', 200.25]]);
  assert.equal(result.categories.reduce((sum, c) => sum + c.share, 0), 100);
});

test('an empty period returns no chart slices', () => {
  assert.deepEqual(salesAnalysis(sales, products, '2026-11-01', '2026-11-30'),
    { total: 0, categories: [], topProducts: [] });
});
