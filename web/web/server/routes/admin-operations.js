import { Router } from 'express';
import { body, text, integer, boolean, dateValue, document, Problem, publicData, uid, now, today } from '../common.js';
import { requireLogin } from '../security.js';
import { record, allocate, restore } from '../services/inventory.js';
import { transition } from '../services/checkout.js';

export const operations = Router();
operations.post('/purchases', async (req, res) => {
  const data = body(req), supplierId = text(data, 'supplier_id', 1, 100), warehouseId = text(data, 'warehouse_id', 1, 100), requestId = text(data, 'request_id', 10, 100);
  if (!Array.isArray(data.items) || !data.items.length || data.items.length > 100) throw new Problem('Phiếu nhập cần 1–100 dòng hàng.');
  const rows = data.items.map(row => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Problem('Dòng nhập không hợp lệ.');
    const item = { product_id: text(row, 'product_id', 1, 100), quantity: integer(row, 'quantity', 1, 100000), cost: integer(row, 'cost'), expiry: dateValue(row, 'expiry', true), batch: text(row, 'batch', 1, 100) };
    if (item.expiry < today()) throw new Problem('Không nhập lô đã hết hạn.');
    return item;
  });
  const { c, transaction } = req.store;
  const result = await transaction(async session => {
    const previous = await c('purchases').findOne({ request_id: requestId }, { session });
    if (previous) return previous;
    const supplier = await document(c('suppliers'), supplierId, session), warehouse = await document(c('warehouses'), warehouseId, session);
    if (!supplier.active || !warehouse.active) throw new Problem('Nhà cung cấp hoặc kho đã ngừng hoạt động.');
    const id = 'NHAP-' + uid().slice(0, 12).toUpperCase(), items = [];
    for (const row of rows) {
      const product = await document(c('products'), row.product_id, session);
      items.push({ ...row, name: product.name });
    }
    const purchaseDoc = { _id: id, request_id: requestId, supplier_id: supplierId, supplier_name: supplier.name, warehouse_id: warehouseId,
      items, total: items.reduce((sum, item) => sum + item.quantity * item.cost, 0), created_at: now(), actor: req.user._id };
    await c('purchases').insertOne(purchaseDoc, { session });
    for (const item of items) {
      const batchId = uid();
      await c('inventory').insertOne({ _id: batchId, ...item, warehouse_id: warehouseId, purchase_id: id, created_at: now() }, { session });
      await record(req.store, item.product_id, batchId, item.quantity, id, req.user._id, session);
    }
    return purchaseDoc;
  });
  res.status(201).json({ item: publicData(result) });
});
operations.post('/inventory/:id/adjust', async (req, res) => {
  const data = body(req), quantity = integer(data, 'quantity', 0, 1000000), expected = integer(data, 'expected', 0, 1000000), reason = text(data, 'reason', 5, 500);
  const { c, transaction } = req.store;
  const result = await transaction(async session => {
    const row = await document(c('inventory'), req.params.id, session);
    if (row.quantity !== expected) throw new Problem('Tồn kho đã thay đổi. Tải lại trước khi điều chỉnh.', 409);
    await c('inventory').updateOne({ _id: row._id }, { $set: { quantity } }, { session });
    await record(req.store, row.product_id, row._id, quantity - expected, 'adjust:' + reason, req.user._id, session);
    return { ...row, quantity };
  });
  res.json({ item: publicData(result) });
});
operations.post('/orders/:id/status', async (req, res) => {
  const target = text(body(req), 'status', 1, 20);
  const result = await req.store.transaction(async session => transition(req.store,
    await document(req.store.c('orders'), req.params.id, session), target, req.user._id, session));
  res.json({ item: publicData(result) });
});
operations.post('/orders/:id/payment', requireLogin('admin'), async (req, res) => {
  const data = body(req), status = text(data, 'status', 1, 20), reference = text(data, 'reference', 5, 200), { c, transaction } = req.store;
  const result = await transaction(async session => {
    const order = await document(c('orders'), req.params.id, session);
    if (!['unpaid:paid', 'refund_pending:refunded'].includes(order.payment.status + ':' + status)) throw new Problem('Trạng thái thanh toán không hợp lệ.', 409);
    if (status === 'paid' && ['cancelled', 'returned'].includes(order.status)) throw new Problem('Không xác nhận thu tiền cho đơn đã hủy/trả.');
    await c('orders').updateOne({ _id: order._id }, { $set: { 'payment.status': status, 'payment.reference': reference,
      'payment.confirmed_at': now(), 'payment.confirmed_by': req.user._id } }, { session });
    return document(c('orders'), order._id, session);
  });
  res.json({ item: publicData(result) });
});
operations.post('/reviews/:id/moderate', async (req, res) => {
  const status = text(body(req), 'status', 1, 20), { c } = req.store;
  if (!['approved', 'rejected'].includes(status)) throw new Problem('Trạng thái kiểm duyệt không hợp lệ.');
  await document(c('reviews'), req.params.id);
  await c('reviews').updateOne({ _id: req.params.id }, { $set: { status } });
  res.json({ message: 'Đã cập nhật đánh giá.' });
});
operations.post('/support/:id/reply', async (req, res) => {
  const response = text(body(req), 'response', 5, 2000), { c } = req.store;
  await document(c('support'), req.params.id);
  await c('support').updateOne({ _id: req.params.id }, { $set: { response, status: 'answered' } });
  res.json({ message: 'Đã lưu phản hồi. Khách xem trong mục hỗ trợ.' });
});
operations.post('/returns/:id/process', async (req, res) => {
  const data = body(req), target = text(data, 'status', 1, 20), response = text(data, 'response', 5, 1000), restock = boolean({ restock: false, ...data }, 'restock');
  const { c, transaction } = req.store;
  const result = await transaction(async session => {
    const row = await document(c('returns'), req.params.id, session);
    if (!{ pending: ['approved', 'rejected'], approved: ['completed'] }[row.status]?.includes(target)) throw new Problem('Không thể chuyển trạng thái đổi trả.', 409);
    const order = await document(c('orders'), row.order_id, session);
    if (target === 'completed') {
      if (restock) await restore(req.store, order.items, 'return:' + row._id, req.user._id, session);
      if (row.kind === 'exchange') {
        const replacements = [];
        for (const item of order.items) if (!item.gift) replacements.push({ ...item,
          allocations: await allocate(req.store, item.product_id, item.quantity, 'exchange:' + row._id, req.user._id, session) });
        const extra = replacements.reduce((sum, item) => sum + item.allocations.reduce((n, a) => n + a.cost * a.quantity, 0), 0);
        await c('orders').updateOne({ _id: order._id }, { $inc: { cost: extra - (restock ? order.cost : 0) } }, { session });
        await c('returns').updateOne({ _id: row._id }, { $set: { replacement_items: replacements } }, { session });
      } else {
        const values = { status: 'returned' };
        if (order.payment.status === 'paid') values['payment.status'] = 'refund_pending';
        await c('orders').updateOne({ _id: order._id }, { $set: values, $push: { history: { status: 'returned', at: now(), actor: req.user._id } } }, { session });
        for (const item of order.items) if (!item.gift) await c('products').updateOne({ _id: item.product_id }, { $inc: { sold: -item.quantity } }, { session });
      }
    }
    await c('returns').updateOne({ _id: row._id }, { $set: { status: target, response, restocked: target === 'completed' && restock } }, { session });
    return document(c('returns'), row._id, session);
  });
  res.json({ item: publicData(result) });
});
