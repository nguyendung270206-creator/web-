import { randomBytes, createHash, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { Problem, daysFromNow, publicData, uid } from './common.js';

const scrypt = promisify(scryptCallback);
export const digest = value => createHash('sha256').update(value).digest('hex');
export const token = () => randomBytes(32).toString('base64url');
export function equal(left, right) {
  const a = Buffer.from(left || ''), b = Buffer.from(right || '');
  return a.length === b.length && timingSafeEqual(a, b);
}
export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = await scrypt(password, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 128 * 1024 * 1024 });
  return `scrypt:32768:8:1$${salt}$${hash.toString('hex')}`;
}
export async function verifyPassword(stored, password) {
  // Compatible with passwords already stored by the previous backend.
  const [method, salt, hash] = String(stored).split('$');
  if (!['scrypt:32768:8:1', 'scrypt:16384:8:1'].includes(method) || !salt || !/^[a-f0-9]{128}$/.test(hash || '')) return false;
  const [, n, r, p] = method.split(':').map(Number);
  const result = await scrypt(password, salt, 64, { N: n, r, p, maxmem: 128 * 1024 * 1024 });
  return equal(result.toString('hex'), hash);
}
export function requireLogin(...roles) {
  return (req, res, next) => {
    if (!req.user) throw new Problem('Vui lòng đăng nhập.', 401);
    if (roles.length && !roles.includes(req.user.role)) throw new Problem('Bạn không có quyền thực hiện thao tác này.', 403);
    next();
  };
}
export async function loadSession(req, res, next) {
  const { c } = req.store;
  const cookie = (req.headers.cookie || '').split(';').map(part => part.trim()).find(part => part.startsWith('may_session='));
  req.authSession = cookie ? await c('sessions').findOne({ token: digest(cookie.slice(12)), expires: { $gt: new Date() } }) : null;
  req.user = req.authSession?.user_id ? await c('accounts').findOne({ _id: req.authSession.user_id, active: true }) : null;
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && (!req.authSession || !equal(req.get('X-CSRF-Token'), req.authSession.csrf))) {
    throw new Problem('Phiên làm việc đã hết hạn. Vui lòng tải lại trang.', 403);
  }
  next();
}
export async function newSession(req, res, user = null) {
  const { c } = req.store;
  const value = token(), csrf = token();
  if (req.authSession) await c('sessions').deleteOne({ _id: req.authSession._id });
  await c('sessions').insertOne({ _id: uid(), token: digest(value), csrf, user_id: user?._id || null, expires: daysFromNow(7) });
  res.cookie('may_session', value, { httpOnly: true, secure: req.config.secureCookie, sameSite: 'lax', maxAge: 7 * 86400000, path: '/' });
  res.json({ user: publicData(user), csrf });
}
export async function throttle(req, bucket, maximum = 12) {
  const key = digest(`${req.ip}:${bucket}:${Math.floor(Date.now() / 900000)}`);
  const row = await req.store.c('rate_limits').findOneAndUpdate({ _id: key },
    { $inc: { count: 1 }, $setOnInsert: { expires: new Date(Date.now() + 1200000) } }, { upsert: true, returnDocument: 'after' });
  if (row.count > maximum) throw new Problem('Bạn thao tác quá nhiều lần. Vui lòng thử lại sau 15 phút.', 429);
}
