import { randomUUID } from 'node:crypto';

export class Problem extends Error {
  constructor(message, status = 400, code = '') { super(message); this.status = status; this.code = code; }
}
export const uid = () => randomUUID().replaceAll('-', '');
export const now = () => new Date();
export const today = (date = now()) => new Date(date.getTime() + 7 * 3600000).toISOString().slice(0, 10);
export const daysFromNow = days => new Date(Date.now() + days * 86400000);
export const pick = (object, keys) => Object.fromEntries(keys.map(key => [key, object[key]]));

export function body(req) {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) throw new Problem('Dữ liệu không hợp lệ.');
  return req.body;
}
export function text(data, key, minimum = 0, maximum = 500) {
  const value = data[key] ?? '';
  if (typeof value !== 'string' || value.trim().length < minimum || value.trim().length > maximum) {
    throw new Problem(`${key}: cần từ ${minimum} đến ${maximum} ký tự.`);
  }
  return value.trim();
}
export function integer(data, key, minimum = 0, maximum = 1000000000) {
  let value = data[key];
  if (typeof value === 'string' && /^\d+$/.test(value)) value = Number(value);
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum) throw new Problem(`${key}: phải là số nguyên từ ${minimum} đến ${maximum}.`);
  return value;
}
export function boolean(data, key) {
  if (typeof data[key] !== 'boolean') throw new Problem(`${key}: trạng thái không hợp lệ.`);
  return data[key];
}
export function email(data) {
  const value = text(data, 'email', 5, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw new Problem('Email không hợp lệ.');
  return value;
}
export function dateValue(data, key, required = false) {
  const value = text(data, key, required ? 10 : 0, 10);
  if (value && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value)) {
    throw new Problem(`${key}: ngày không hợp lệ.`);
  }
  return value;
}
export function publicData(value) {
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(publicData);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value)
    .filter(([key]) => !['password_hash', 'token', 'csrf', 'password_version'].includes(key))
    .map(([key, entry]) => [key === '_id' ? 'id' : key, publicData(entry)]));
  return value;
}
export async function document(collection, id, session) {
  const result = await collection.findOne({ _id: String(id) }, { session });
  if (!result) throw new Problem('Không tìm thấy dữ liệu.', 404);
  return result;
}
export function profile(data) {
  const birthday = dateValue(data, 'birthday');
  if (birthday && (birthday > today() || birthday < '1900-01-01')) throw new Problem('Ngày sinh không hợp lệ.');
  return { name: text(data, 'name', 2, 80), phone: text(data, 'phone', 0, 20), address: text(data, 'address', 0, 400), birthday };
}
