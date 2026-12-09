import { Problem, now, today, uid } from '../common.js';

export async function available(store, productId, session) {
  const rows = await store.c('inventory').find({ product_id: productId, expiry: { $gte: today() } }, { session }).toArray();
  return rows.reduce((sum, row) => sum + row.quantity, 0);
}
export async function stockTotals(store) {
  const rows = await store.c('inventory').aggregate([
    { $match: { expiry: { $gte: today() } } },
    { $group: { _id: '$product_id', quantity: { $sum: '$quantity' } } }
  ]).toArray();
  return Object.fromEntries(rows.map(row => [row._id, row.quantity]));
}
export async function record(store, productId, batchId, delta, reference, actor, session) {
  await store.c('movements').insertOne({ _id: uid(), product_id: productId, batch_id: batchId, delta, reference, actor, created_at: now() }, { session });
}
export async function allocate(store, productId, quantity, reference, actor, session) {
  let remaining = quantity;
  const allocations = [];
  const batches = await store.c('inventory').find({ product_id: productId, quantity: { $gt: 0 }, expiry: { $gte: today() } }, { session }).sort('expiry', 1).toArray();
  for (const batch of batches) {
    const amount = Math.min(remaining, batch.quantity);
    if (!amount) break;
    const result = await store.c('inventory').updateOne({ _id: batch._id, quantity: { $gte: amount } }, { $inc: { quantity: -amount } }, { session });
    if (!result.modifiedCount) throw new Problem('Tồn kho vừa thay đổi. Vui lòng thử lại.', 409);
    allocations.push({ batch_id: batch._id, quantity: amount, cost: batch.cost });
    await record(store, productId, batch._id, -amount, reference, actor, session);
    remaining -= amount;
  }
  if (remaining) throw new Problem('Sản phẩm hoặc quà tặng không đủ tồn kho.', 409);
  return allocations;
}
export async function restore(store, items, reference, actor, session) {
  for (const item of items) for (const allocation of item.allocations) {
    await store.c('inventory').updateOne({ _id: allocation.batch_id }, { $inc: { quantity: allocation.quantity } }, { session });
    await record(store, item.product_id, allocation.batch_id, allocation.quantity, reference, actor, session);
  }
}
