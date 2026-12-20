// Match the report's paid dates. Store currency as paise and weights in thousandths.
export function salesAnalysis(sales, products, from, to, metric = 'orders') {
  const catalog = new Map(products.map(p => [p.id, p]));
  const stats = new Map();
  const payments = new Map();
  let total = 0;
  for (const sale of sales) {
    const paid = sale.source === 'website' ? sale.date : sale.paidOn;
    if (!paid || paid < from || paid > to) continue;
    const mode = sale.paymentMode || 'Unspecified';
    const amount = Math.round(Number(sale.total) * 100);
    total += amount;
    payments.set(mode, (payments.get(mode) ?? 0) + amount);

    const seen = new Set();
    for (const item of sale.items) {
      const product = catalog.get(item.productId);
      const name = product?.name || item.name?.trim() || 'Unknown product';
      const key = item.productId ?? 'web:' + name.toLowerCase();
      const row = stats.get(key) ?? { key, name, orders: 0, kg: 0, pcs: 0 };
      if (!seen.has(key)) row.orders++;
      seen.add(key);
      const unit = item.unit || product?.unit;
      if (unit === 'kg' || unit === 'pcs') row[unit] += Math.round(Number(item.qty) * 1000);
      stats.set(key, row);
    }
  }
  const topProducts = [...stats.values()]
    .map(row => ({ ...row, kg: row.kg / 1000, pcs: row.pcs / 1000 }))
    .filter(row => row[metric] > 0)
    .sort((a, b) => b[metric] - a[metric] || a.name.localeCompare(b.name))
    .slice(0, 5);
  const categories = [...payments].filter(([, amount]) => amount > 0)
    .map(([name, amount]) => ({ name, value: amount / 100, share: amount * 100 / total }))
    .sort((a, b) => b.value - a.value);
  return { topProducts, categories, total: total / 100 };
}
