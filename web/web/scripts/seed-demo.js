import { loadConfig } from '../server/config.js';
import { ensureLocalSql } from '../server/local-sql.js';
import { connectDatabase } from '../server/database.js';
import { ensureLocalAccounts } from '../server/admin-account.js';
import { hashPassword } from '../server/security.js';
import { now, today, daysFromNow } from '../server/common.js';
import { record } from '../server/services/inventory.js';
import { placeOrder, quote, transition } from '../server/services/checkout.js';
import * as data from './demo-data.js';

const marker = 'demo-data-v1';
const config = loadConfig();
await ensureLocalSql(config);
const store = await connectDatabase(config);

async function addAccounts(session, passwordHash) {
  const customers = [];
  for (const role of ['customer', 'staff']) {
    for (let number = 1; number <= 3; number++) {
      const id = `demo-${role}-${number}`;
      const account = {
        _id: id, email: `${role === 'customer' ? 'khach' : 'nhanvien'}${number}@may.local`,
        name: `${role === 'customer' ? 'Khách' : 'Nhân viên'} minh họa ${number}`,
        role, password_hash: passwordHash, active: true, demo: true,
        phone: `090000000${number}`, address: `Địa chỉ minh họa số ${number}, Hà Nội`,
        birthday: '', created_at: daysFromNow(-14)
      };
      await store.c('accounts').insertOne(account, { session });
      if (role === 'customer') customers.push(account);
    }
  }
  return customers;
}

async function addPurchases(session, actor, products) {
  for (let index = 0; index < 3; index++) {
    const supplier = { _id: `demo-supplier-${index + 1}`, ...data.suppliers[index], active: true, demo: true };
    const warehouse = data.warehouses[index];
    await store.c('suppliers').insertOne(supplier, { session });
    const { _id, ...values } = warehouse;
    await store.c('warehouses').updateOne({ _id }, { $setOnInsert: { ...values, active: true, demo: true } }, { upsert: true, session });
    const original = products[index];
    const mini = { ...original, _id: `demo-mini-${index + 1}`, slug: `demo-mini-${index + 1}`,
      name: `Mini ${original.name}`, size: 'Phiên bản mini', price: 59000, old: 79000,
      badge: 'Mini xinh', featured: false, sold: 0, images: [], demo: true, created_at: now() };
    await store.c('products').insertOne(mini, { session });
    const id = `NHAP-DEMO-${index + 1}`, createdAt = daysFromNow(-10);
    const items = [original, mini].map((product, position) => ({
      product_id: product._id, name: product.name, quantity: position ? 5 : 10,
      cost: Math.floor(product.price * .55), expiry: today(daysFromNow(position ? 30 : 365)),
      batch: `MAY-DEMO-${index + 1}-${position + 1}`
    }));
    await store.c('purchases').insertOne({ _id: id, request_id: `demo-purchase-${index + 1}`,
      supplier_id: supplier._id, supplier_name: supplier.name, warehouse_id: warehouse._id,
      items, total: items.reduce((sum, item) => sum + item.quantity * item.cost, 0), actor,
      demo: true, created_at: createdAt }, { session });
    for (const [position, item] of items.entries()) {
      const batchId = `demo-batch-${index + 1}-${position + 1}`;
      await store.c('inventory').insertOne({ _id: batchId, ...item, warehouse_id: warehouse._id,
        purchase_id: id, demo: true, created_at: createdAt }, { session });
      await record(store, item.product_id, batchId, item.quantity, id, actor, session);
    }
  }
}

async function addOrders(session, actor, customers, products) {
  const delivered = [];
  const settings = await store.c('settings').findOne({ _id: 'shop' }, { session });
  for (let index = 0; index < 6; index++) {
    const customer = customers[index % 3], product = products[index % products.length];
    await store.c('carts').updateOne({ _id: customer._id }, { $set: { items: [{ id: product._id, qty: 1 }] } }, { upsert: true, session });
    const pricing = await quote(store, customer, '', session);
    let order = await placeOrder(store, customer, { request_id: `demo-order-${index + 1}`,
      name: customer.name, phone: customer.phone, address: customer.address, note: 'Đơn hàng minh họa cho bài tập lớn',
      payment_method: settings.cod_enabled ? 'cod' : 'bank', code: '', expected_total: pricing.total, expected_gift: pricing.gift?.product_id || '' }, session);
    const stages = index < 3 ? ['confirmed', 'shipping', 'delivered'] : index === 4 ? ['confirmed'] : index === 5 ? ['confirmed', 'shipping'] : [];
    for (const stage of stages) order = await transition(store, order, stage, actor, session);
    const deliveredAt = daysFromNow(-index), createdAt = new Date(deliveredAt.getTime() - 86400000);
    const values = { demo: true, created_at: createdAt,
      history: order.history.map((entry, step) => ({ ...entry,
        at: new Date(createdAt.getTime() + step * (index < 3 ? 86400000 / (order.history.length - 1) : 3600000)) })) };
    if (index < 3) Object.assign(values, { delivered_at: deliveredAt,
      'payment.status': 'paid', 'payment.reference': `DEMO-PAY-${index + 1}`,
      'payment.confirmed_at': deliveredAt, 'payment.confirmed_by': actor });
    await store.c('orders').updateOne({ _id: order._id }, { $set: values }, { session });
    if (index < 3) delivered.push({ ...order, delivered_at: deliveredAt, customer });
  }
  return delivered;
}

async function addCustomerContent(session, orders) {
  for (const [index, order] of orders.entries()) {
    const customer = order.customer, item = order.items.find(item => !item.gift);
    await store.c('reviews').insertOne({ _id: `demo-review-${index + 1}`, user_id: customer._id,
      product_id: item.product_id, name: customer.name, rating: index === 1 ? 4 : 5,
      comment: data.reviews[index], status: 'approved', demo: true, created_at: now() }, { session });
    await store.c('returns').insertOne({ _id: `demo-return-${index + 1}`, order_id: order._id,
      user_id: customer._id, kind: index === 1 ? 'exchange' : 'refund',
      reason: ['Mình muốn trả lại đơn vì chọn nhầm sản phẩm.', 'Mình nhận sản phẩm bị móp bao bì, xin đổi cùng loại.', 'Mình muốn trả sản phẩm sau khi đã mở và sử dụng.'][index],
      status: ['pending', 'approved', 'rejected'][index],
      response: ['', 'Mây đã tiếp nhận. Vui lòng gửi hàng về để kiểm tra trước khi đổi.', 'Sản phẩm đã sử dụng chưa đáp ứng điều kiện đổi trả. Mây sẽ hỗ trợ tư vấn thêm.'][index],
      demo: true, created_at: now() }, { session });
    await store.c('support').insertOne({ _id: `demo-support-${index + 1}`, user_id: customer._id,
      name: customer.name, email: customer.email, ...data.support[index], demo: true, created_at: now() }, { session });
  }
}

try {
  await ensureLocalAccounts(store, config);
  const passwordHash = await hashPassword('demo@123');
  const added = await store.transaction(async session => {
    if (await store.c('settings').findOne({ _id: marker }, { session })) return false;
    const actor = await store.c('accounts').findOne({ role: 'admin', active: true }, { session });
    const products = await store.c('products').find({ active: true, gift_only: { $ne: true }, demo: { $ne: true } }, { session }).sort('_id', 1).limit(6).toArray();
    if (!actor || products.length < 6) throw new Error('Cần Admin và ít nhất 6 sản phẩm trước khi thêm dữ liệu mẫu.');
    const customers = await addAccounts(session, passwordHash);
    await addPurchases(session, actor._id, products);
    for (const [index, promotion] of data.promotions.entries()) {
      await store.c('promotions').insertOne({ _id: `demo-promotion-${index + 1}`, ...promotion,
        start: today(daysFromNow(-7)), end: today(daysFromNow(90)), used: 0, active: true, demo: true }, { session });
    }
    for (const [kind, entries] of [['banner', data.banners], ['article', data.articles]]) {
      for (const [index, entry] of entries.entries()) await store.c('content').insertOne({
        _id: `demo-${kind}-${index + 1}`, ...entry, kind, image: '', active: true, demo: true, created_at: now() }, { session });
    }
    await addCustomerContent(session, await addOrders(session, actor._id, customers, products));
    await store.c('settings').insertOne({ _id: marker, version: 1, created_at: now() }, { session });
    return true;
  });
  console.log(added ? 'Đã thêm dữ liệu mẫu liên kết vào SQL Server 2022 cho các mục Admin.' : 'Dữ liệu mẫu đã có; không tạo trùng hoặc thay đổi dữ liệu hiện tại.');
  const counts = {};
  for (const name of ['accounts', 'products', 'categories', 'brands', 'skin_types', 'suppliers', 'warehouses', 'purchases', 'inventory', 'movements', 'orders', 'promotions', 'reviews', 'returns', 'support', 'content']) counts[name] = await store.c(name).countDocuments();
  console.table(counts);
} finally { await store.client.close(); }
