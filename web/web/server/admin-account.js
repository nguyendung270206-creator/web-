import { uid, now } from './common.js';
import { hashPassword } from './security.js';

// Create the requested local accounts once; never reset an existing password.
export async function ensureLocalAccounts(store, config) {
  if (!['127.0.0.1', 'localhost', '::1'].includes(config.host)) return;
  if (!['127.0.0.1', 'localhost', '::1', '.'].includes(String(config.sqlServer || '').toLowerCase())) return;
  const defaults = [
    { email: 'admin@may.local', name: 'Admin Mây', role: 'admin', password: 'admin@123' },
    { email: 'user1@may.local', name: 'User 1', role: 'customer', password: 'user1@123' }
  ];
  for (const { password, ...account } of defaults) {
    if (await store.c('accounts').findOne({ email: account.email })) continue;
    await store.c('accounts').insertOne({
      _id: uid(), ...account, active: true, password_hash: await hashPassword(password),
      phone: '', address: '', birthday: '', created_at: now()
    });
    console.log(`Đã tạo tài khoản local ${account.email}. Thông tin đăng nhập nằm trong README.md.`);
  }
}
