import { Router } from 'express';
import { document, publicData, dateValue, today, daysFromNow, Problem } from '../common.js';
import { requireLogin } from '../security.js';
import { stockTotals } from '../services/inventory.js';

export const reports = Router();
reports.get('/dashboard', async (req, res) => {
  const { c } = req.store, settings = await document(c('settings'), 'shop');
  const [products, stock, expiring, orders, returns, customers] = await Promise.all([
    c('products').find({ active: true }).toArray(), stockTotals(req.store),
    c('inventory').find({ quantity: { $gt: 0 }, expiry: { $lte: today(daysFromNow(settings.expiry_days)) } }).sort('expiry', 1).limit(100).toArray(),
    c('orders').countDocuments({ status: 'pending' }), c('returns').countDocuments({ status: 'pending' }),
    c('accounts').countDocuments({ role: 'customer', active: true })
  ]);
  res.json({ pending_orders: orders, pending_returns: returns, customers, expiring: publicData(expiring),
    low_stock: products.map(p => ({ id: p._id, name: p.name, stock: stock[p._id] || 0 })).filter(p => p.stock <= settings.low_stock) });
});
reports.get('/reports', requireLogin('admin'), async (req, res) => {
  const start = dateValue({ start: req.query.start ?? today().slice(0, 8) + '01' }, 'start', true);
  const end = dateValue({ end: req.query.end ?? today() }, 'end', true), period = req.query.period || 'day';
  if (!['day', 'month', 'year'].includes(period) || end < start) throw new Problem('Khoảng thời gian không hợp lệ.');
  const rows = await req.store.c('orders').aggregate([
    { $match: { status: 'delivered', 'payment.status': 'paid' } },
    { $addFields: { local_date: { $dateToString: { date: '$delivered_at', format: '%Y-%m-%d', timezone: '+07:00' } } } },
    { $match: { local_date: { $gte: start, $lte: end } } }
  ]).toArray();
  const grouped = new Map(), best = new Map();
  for (const order of rows) {
    const key = order.local_date.slice(0, { day: 10, month: 7, year: 4 }[period]);
    const row = grouped.get(key) || { period: key, orders: 0, revenue: 0, cost: 0, profit: 0 };
    row.orders++; row.revenue += order.subtotal - order.discount; row.cost += order.cost;
    row.profit += order.subtotal - order.discount - order.cost; grouped.set(key, row);
    for (const item of order.items) if (!item.gift) {
      const entry = best.get(item.product_id) || { name: item.name, quantity: 0 };
      entry.quantity += item.quantity; best.set(item.product_id, entry);
    }
  }
  const periods = [...grouped.values()].sort((a, b) => a.period.localeCompare(b.period));
  res.json({ periods, best_sellers: [...best.values()].sort((a, b) => b.quantity - a.quantity).slice(0, 20),
    customers: new Set(rows.map(o => o.user_id)).size,
    totals: Object.fromEntries(['orders', 'revenue', 'cost', 'profit'].map(key => [key, periods.reduce((sum, row) => sum + row[key], 0)])) });
});
