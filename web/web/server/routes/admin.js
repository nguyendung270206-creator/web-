import { Router } from 'express';
import { body, text, integer, boolean, email, profile, document, Problem, publicData, uid, now } from '../common.js';
import { requireLogin, hashPassword } from '../security.js';
import { stockTotals } from '../services/inventory.js';
import { fields, validateEntity, checkArchive } from '../services/admin-fields.js';
import { operations } from './admin-operations.js';
import { reports } from './reports.js';

export const admin = Router();
const readOnly = ['orders', 'inventory', 'purchases', 'movements', 'reviews', 'returns', 'support'];
export async function audit(req, action, target, session) {
  await req.store.c('audit').insertOne({ _id: uid(), actor: req.user._id, action, target, created_at: now() }, { session });
}
admin.use(requireLogin('admin', 'staff'));
admin.get('/meta', (req, res) => res.json({ fields }));
admin.get('/entities/:resource', async (req, res) => {
  const { resource } = req.params, { c } = req.store;
  const accountViews = ['accounts', 'customers', 'staff'];
  if (![...Object.keys(fields), ...readOnly, ...accountViews].includes(resource)) throw new Problem('Không tìm thấy chức năng.', 404);
  if (accountViews.includes(resource) && req.user.role !== 'admin') throw new Problem('Chức năng này dành cho Admin.', 403);
  const collection = accountViews.includes(resource) ? 'accounts' : resource;
  const query = {}, search = text(req.query, 'q', 0, 100);
  if (resource === 'customers') query.role = 'customer';
  if (resource === 'staff') query.role = { $in: ['staff', 'admin'] };
  if (search) {
    const regex = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    query.$or = ['name', 'email', 'code', '_id', 'order_id', 'supplier_id', 'supplier_name', 'customer.name', 'customer.phone', 'batch', 'product_id', 'reference'].map(key => ({ [key]: { $regex: regex, $options: 'i' } }));
  }
  const page = integer({ page: req.query.page ?? 1 }, 'page', 1, 10000);
  const rows = await c(collection).find(query).sort('_id', 1).skip((page - 1) * 50).limit(50).toArray();
  if (resource === 'products') {
    const stock = await stockTotals(req.store);
    rows.forEach(row => row.stock = stock[row._id] || 0);
  }
  res.json({ items: publicData(rows), total: await c(collection).countDocuments(query), page });
});

async function saveEntity(req, res) {
  const { resource } = req.params, { c, transaction } = req.store;
  if (!Object.hasOwn(fields, resource)) throw new Problem('Không hỗ trợ chỉnh sửa dữ liệu này.', 404);
  const values = await validateEntity(req.store, resource, body(req)), id = req.params.id || uid();
  await transaction(async session => {
    if (req.params.id) {
      const before = await document(c(resource), id, session);
      if (!values.active) await checkArchive(req.store, resource, before, session);
      await c(resource).updateOne({ _id: id }, { $set: values }, { session });
      if (resource === 'brands' && before.name !== values.name) await c('products').updateMany({ brand: before.name }, { $set: { brand: values.name } }, { session });
    } else {
      const row = { _id: id, ...values, created_at: now() };
      if (resource === 'products') Object.assign(row, { slug: id, sold: 0, type: 'bottle', label: 'BEAUTY' });
      if (resource === 'promotions') row.used = 0;
      await c(resource).insertOne(row, { session });
    }
    await audit(req, 'save:' + resource, id, session);
  });
  res.json({ item: publicData(await document(c(resource), id)) });
}
admin.post('/entities/:resource', requireLogin('admin'), saveEntity);
admin.patch('/entities/:resource/:id', requireLogin('admin'), saveEntity);
admin.delete('/entities/:resource/:id', requireLogin('admin'), async (req, res) => {
  const { resource, id } = req.params, { c, transaction } = req.store;
  if (!Object.hasOwn(fields, resource)) throw new Problem('Không thể xóa loại dữ liệu này.');
  await transaction(async session => {
    await checkArchive(req.store, resource, await document(c(resource), id, session), session);
    await c(resource).updateOne({ _id: id }, { $set: { active: false } }, { session });
    await audit(req, 'archive:' + resource, id, session);
  });
  res.json({ message: 'Đã ngừng hiển thị; lịch sử vẫn được giữ lại.' });
});

async function saveAccount(req, res) {
  const data = body(req), role = text(data, 'role', 1, 20), id = req.params.id || uid(), { c, transaction } = req.store;
  if (!['admin', 'staff', 'customer'].includes(role)) throw new Problem('Vai trò không hợp lệ.');
  const values = { ...profile(data), email: email(data), role, active: boolean({ active: true, ...data }, 'active') };
  if (id === req.user._id && (!values.active || role !== 'admin')) throw new Problem('Không thể tự khóa hoặc hạ quyền tài khoản đang dùng.');
  if (id === req.user._id && data.password) throw new Problem('Đổi mật khẩu của bạn tại Tài khoản → Đổi mật khẩu.');
  if (!req.params.id || data.password) values.password_hash = await hashPassword(text(data, 'password', 8, 128));
  const result = await transaction(async session => {
    if (req.params.id) {
      await document(c('accounts'), id, session);
      await c('accounts').updateOne({ _id: id }, { $set: values }, { session });
      if (id !== req.user._id) await c('sessions').deleteMany({ user_id: id }, { session });
    } else await c('accounts').insertOne({ _id: id, ...values, created_at: now() }, { session });
    await audit(req, 'save:account', id, session);
    return document(c('accounts'), id, session);
  });
  res.json({ item: publicData(result) });
}
admin.post('/accounts', requireLogin('admin'), saveAccount);
admin.patch('/accounts/:id', requireLogin('admin'), saveAccount);
admin.get('/accounts/:id/orders', requireLogin('admin'), async (req, res) => {
  res.json({ items: publicData(await req.store.c('orders').find({ user_id: req.params.id }).sort('created_at', -1).limit(500).toArray()) });
});
admin.get('/settings', requireLogin('admin'), async (req, res) => res.json({ item: publicData(await document(req.store.c('settings'), 'shop')) }));
admin.patch('/settings', requireLogin('admin'), async (req, res) => {
  const data = body(req), values = {}, { c } = req.store;
  for (const key of ['birthday_percent', 'birthday_cap', 'gift_threshold', 'shipping_fee', 'free_shipping', 'low_stock', 'expiry_days', 'return_days']) {
    values[key] = integer(data, key, 0, key === 'birthday_percent' ? 100 : ['expiry_days', 'return_days'].includes(key) ? 3650 : 1e9);
  }
  for (const key of ['phone', 'email', 'address', 'bank_details', 'gift_product_id']) values[key] = text(data, key, 0, 1000);
  for (const key of ['birthday_enabled', 'gift_enabled', 'cod_enabled', 'bank_enabled']) values[key] = boolean(data, key);
  const gift = await document(c('products'), values.gift_product_id);
  if (values.gift_enabled && !gift.active) throw new Problem('Quà tặng đang ngừng hoạt động.');
  if (values.bank_enabled && !values.bank_details) throw new Problem('Cần thông tin chuyển khoản trước khi bật phương thức này.');
  if (!values.cod_enabled && !values.bank_enabled) throw new Problem('Cần ít nhất một phương thức thanh toán.');
  await c('settings').updateOne({ _id: 'shop' }, { $set: values });
  await audit(req, 'save:settings', 'shop');
  res.json({ item: publicData(await document(c('settings'), 'shop')) });
});
admin.use(operations);
admin.use(reports);
