import { Router } from 'express';


import { body, text, email, profile, Problem, publicData, uid, now } from '../common.js';
import { requireLogin, newSession, throttle, hashPassword, verifyPassword } from '../security.js';

export const auth = Router();
const password = data => text(data, 'password', 8, 128);

auth.get('/session', async (req, res) => {
  if (!req.authSession) return newSession(req, res);
  res.json({ user: publicData(req.user), csrf: req.authSession.csrf });
});
auth.post('/auth/register', async (req, res) => {
  await throttle(req, 'register', 8);
  const data = body(req);
  const user = { _id: uid(), email: email(data), ...profile(data), role: 'customer',
    password_hash: await hashPassword(password(data)), active: true, created_at: now() };
  await req.store.c('accounts').insertOne(user);
  await newSession(req, res, user);
});
auth.post('/auth/login', async (req, res) => {
  await throttle(req, 'login');
  const data = body(req);
  const identifier = text(data, 'email', 1, 254).toLowerCase();
  const address = /^(admin|user1|nhanvien\d+|khach\d+)$/.test(identifier) ? identifier + '@may.local' : email(data);
  const user = await req.store.c('accounts').findOne({ email: address, active: true });
  const value = text(data, 'password', 1, 128);
  if (!user || !await verifyPassword(user.password_hash, value)) throw new Problem('Email hoặc mật khẩu không đúng.', 401);
  await newSession(req, res, user);
});
auth.post('/auth/logout', (req, res) => newSession(req, res));
auth.patch('/profile', requireLogin(), async (req, res) => {
  const values = profile(body(req)), { c } = req.store;
  if (req.user.birthday && values.birthday !== req.user.birthday) throw new Problem('Ngày sinh đã được ghi nhận. Liên hệ cửa hàng nếu cần sửa.');
  const result = await c('accounts').updateOne({ _id: req.user._id, birthday: req.user.birthday || '' }, { $set: values });
  if (!result.matchedCount) throw new Problem('Hồ sơ vừa thay đổi. Vui lòng tải lại.', 409);
  res.json({ user: publicData(await c('accounts').findOne({ _id: req.user._id })) });
});
auth.post('/auth/password', requireLogin(), async (req, res) => {
  const data = body(req), { c, transaction } = req.store;
  if (!await verifyPassword(req.user.password_hash, text(data, 'current_password', 1, 128))) throw new Problem('Mật khẩu hiện tại chưa đúng.');
  const hashed = await hashPassword(password(data));
  await transaction(async session => {
    await c('accounts').updateOne({ _id: req.user._id }, { $set: { password_hash: hashed } }, { session });
    await c('sessions').deleteMany({ user_id: req.user._id }, { session });
  });
  await newSession(req, res, req.user);
});
