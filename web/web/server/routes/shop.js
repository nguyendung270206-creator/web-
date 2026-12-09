import { Router } from 'express';
import { body, text, integer, boolean, email, document, Problem, publicData, pick, uid, now, today } from '../common.js';
import { requireLogin, throttle } from '../security.js';
import { available, stockTotals } from '../services/inventory.js';
import { quote, placeOrder, transition } from '../services/checkout.js';

export const shop = Router();
function customerOrder(order) {
  const result = publicData(order);
  delete result.cost;
  result.items.forEach(item => delete item.allocations);
  return result;
}
shop.get('/catalog', async (req, res) => {
  const { c } = req.store;
  const [products, stock, ratings, categories, brands, skins, settings, content, promotions] = await Promise.all([
    c('products').find({ active: true, gift_only: { $ne: true } }).limit(2000).toArray(), stockTotals(req.store),
    c('reviews').aggregate([{ $match: { status: 'approved' } }, { $group: { _id: '$product_id', rating: { $avg: '$rating' }, count: { $sum: 1 } } }]).toArray(),
    c('categories').find({ active: true }).toArray(), c('brands').find({ active: true }).toArray(),
    c('skin_types').find({ active: true }).toArray(), document(c('settings'), 'shop'),
    c('content').find({ active: true }).sort('created_at', -1).limit(100).toArray(),
    c('promotions').find({ active: true, start: { $lte: today() }, end: { $gte: today() } }).limit(50).toArray()
  ]);
  const ratingById = new Map(ratings.map(row => [row._id, row]));
  products.forEach(p => Object.assign(p, { stock: stock[p._id] || 0, rating: ratingById.get(p._id)?.rating || null, review_count: ratingById.get(p._id)?.count || 0 }));
  res.json(publicData({ products, categories, brands, skin_types: skins, settings, content, promotions }));
});
shop.get('/cart', requireLogin(), async (req, res) => {
  res.json({ items: (await req.store.c('carts').findOne({ _id: req.user._id }))?.items || [] });
});
shop.put('/cart', requireLogin(), async (req, res) => {
  const data = body(req), rows = [], seen = new Set();
  if (!Array.isArray(data.items) || data.items.length > 100) throw new Problem('Giỏ hàng không hợp lệ.');
  for (const row of data.items) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Problem('Sản phẩm trong giỏ không hợp lệ.');
    const id = text(row, 'id', 1, 100), qty = integer(row, 'qty', 1, 99);
    if (seen.has(id)) throw new Problem('Sản phẩm bị trùng trong giỏ.');
    const p = await document(req.store.c('products'), id);
    if (!p.active || p.gift_only || qty > await available(req.store, id)) throw new Problem(`${p.name}: không đủ tồn kho.`, 409);
    rows.push({ id, qty }); seen.add(id);
  }
  await req.store.c('carts').updateOne({ _id: req.user._id }, { $set: { items: rows } }, { upsert: true });
  res.json({ items: rows });
});
shop.delete('/cart/:id', requireLogin(), async (req, res) => {
  await req.store.c('carts').updateOne({ _id: req.user._id }, { $pull: { items: { id: req.params.id } } });
  res.json({ items: (await req.store.c('carts').findOne({ _id: req.user._id }))?.items || [] });
});
shop.post('/quote', requireLogin(), async (req, res) => {
  const code = text(body(req), 'code', 0, 40);
  res.json(publicData(await req.store.transaction(session => quote(req.store, req.user, code, session))));
});
shop.post('/orders', requireLogin(), async (req, res) => {
  const data = body(req);
  const order = await req.store.transaction(session => placeOrder(req.store, req.user, data, session));
  res.status(201).json({ order: customerOrder(order) });
});
shop.get('/orders', requireLogin(), async (req, res) => {
  const { c } = req.store;
  const orders = await c('orders').find({ user_id: req.user._id }).sort('created_at', -1).limit(500).toArray();
  const requests = new Map((await c('returns').find({ user_id: req.user._id }).toArray()).map(row => [row.order_id,
    publicData(pick(row, ['_id', 'kind', 'reason', 'status', 'response', 'created_at']))]));
  res.json({ orders: orders.map(order => ({ ...customerOrder(order), return_request: requests.get(order._id) || null })) });
});
shop.post('/orders/:id/cancel', requireLogin(), async (req, res) => {
  const result = await req.store.transaction(async session => {
    const order = await document(req.store.c('orders'), req.params.id, session);
    if (order.user_id !== req.user._id) throw new Problem('Không tìm thấy đơn hàng.', 404);
    if (order.status !== 'pending') throw new Problem('Chỉ hủy trực tiếp khi đơn đang chờ xác nhận. Vui lòng liên hệ cửa hàng.', 409);
    return transition(req.store, order, 'cancelled', req.user._id, session);
  });
  res.json({ order: customerOrder(result) });
});
shop.post('/orders/:id/simulate-qr', requireLogin(), async (req, res) => {
  const { c, transaction } = req.store;
  const result = await transaction(async session => {
    const order = await document(c('orders'), req.params.id, session);
    if (order.user_id !== req.user._id) throw new Problem('Không tìm thấy đơn hàng.', 404);
    if (order.payment.status !== 'unpaid' || ['cancelled', 'returned'].includes(order.status)) {
      throw new Problem('Đơn hàng này không ở trạng thái chờ thanh toán.', 409);
    }
    const reference = 'QR-' + order._id.replace(/[^A-Z0-9]/g, '').slice(-8);
    await c('orders').updateOne({ _id: order._id }, {
      $set: {
        'payment.method': 'qr',
        'payment.status': 'paid',
        'payment.reference': reference,
        'payment.confirmed_at': now(),
        'payment.confirmed_by': req.user._id
      }
    }, { session });
    return document(c('orders'), order._id, session);
  });
  res.json({ order: customerOrder(result) });
});
shop.post('/orders/:id/return', requireLogin(), async (req, res) => {
  const data = body(req), reason = text(data, 'reason', 10, 1000), kind = text(data, 'kind', 6, 10), { c } = req.store;
  if (!['refund', 'exchange'].includes(kind)) throw new Problem('Loại yêu cầu không hợp lệ.');
  const result = await req.store.transaction(async session => {
    const order = await document(c('orders'), req.params.id, session);
    if (order.user_id !== req.user._id) throw new Problem('Không tìm thấy đơn hàng.', 404);
    const settings = await document(c('settings'), 'shop', session);
    if (order.status !== 'delivered' || order.delivered_at.getTime() + settings.return_days * 86400000 < Date.now()) throw new Problem('Đơn chưa giao thành công hoặc đã hết thời hạn đổi trả.');
    const row = { _id: uid(), order_id: order._id, user_id: req.user._id, kind, reason, status: 'pending', response: '', created_at: now() };
    await c('returns').insertOne(row, { session });
    return row;
  });
  res.status(201).json({ request: publicData(result) });
});
shop.get('/favorites', requireLogin(), async (req, res) => {
  res.json({ items: (await req.store.c('favorites').findOne({ _id: req.user._id }))?.items || [] });
});
shop.put('/favorites/:id', requireLogin(), async (req, res) => {
  const { c } = req.store;
  await document(c('products'), req.params.id);
  const active = boolean(body(req), 'active');
  await c('favorites').updateOne({ _id: req.user._id }, { [active ? '$addToSet' : '$pull']: { items: req.params.id } }, { upsert: true });
  res.json({ items: (await c('favorites').findOne({ _id: req.user._id })).items || [] });
});
shop.get('/products/:id/reviews', async (req, res) => {
  res.json({ reviews: publicData(await req.store.c('reviews').find({ product_id: req.params.id, status: 'approved' }, { projection: { user_id: 0 } }).sort('created_at', -1).limit(100).toArray()) });
});
shop.post('/products/:id/reviews', requireLogin(), async (req, res) => {
  const data = body(req), rating = integer(data, 'rating', 1, 5), comment = text(data, 'comment', 5, 1000), { c } = req.store;
  if (!await c('orders').findOne({ user_id: req.user._id, status: 'delivered', items: { $elemMatch: { product_id: req.params.id, gift: false } } })) throw new Problem('Bạn cần mua và nhận sản phẩm trước khi đánh giá.', 403);
  await c('reviews').updateOne({ user_id: req.user._id, product_id: req.params.id }, { $set: {
    name: req.user.name, rating, comment, status: 'pending', created_at: now() }, $setOnInsert: { _id: uid() } }, { upsert: true });
  res.json({ message: 'Đánh giá đã được gửi và đang chờ duyệt.' });
});
shop.post('/support', async (req, res) => {
  await throttle(req, 'support', 8);
  const data = body(req), row = { _id: uid(), user_id: req.user?._id || null, name: text(data, 'name', 2, 80),
    email: email(data), message: text(data, 'message', 10, 2000), status: 'open', response: '', created_at: now() };
  await req.store.c('support').insertOne(row);
  res.status(201).json({ message: 'Mây đã nhận yêu cầu của bạn.', id: row._id });
});
shop.get('/support', requireLogin(), async (req, res) => {
  res.json({ items: publicData(await req.store.c('support').find({ user_id: req.user._id }).sort('created_at', -1).limit(100).toArray()) });
});
