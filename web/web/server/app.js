import express from 'express';
import { join } from 'node:path';
import { root } from './config.js';
import { connectDatabase } from './database.js';
import { Problem } from './common.js';
import { loadSession } from './security.js';
import { auth } from './routes/auth.js';
import { shop } from './routes/shop.js';
import { admin } from './routes/admin.js';

export async function createApp(config) {
  const store = await connectDatabase(config), app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin',
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'" });
    next();
  });
  app.use('/api', (req, res, next) => {
    req.store = store; req.config = config;
    res.set('Cache-Control', 'no-store');
    next();
  }, express.json({ limit: '256kb' }), loadSession);
  app.use('/api', auth, shop);
  app.use('/api/admin', admin);
  app.get('/', (req, res) => res.sendFile(join(root, 'index.html')));
  for (const file of ['app.js', 'style.css']) app.get('/' + file, (req, res) => res.sendFile(join(root, file)));
  app.use('/assets', express.static(join(root, 'assets'), { dotfiles: 'deny', index: false }));
  app.use((req, res) => res.status(404).json({ error: 'Không tìm thấy trang.' }));
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof Problem) return res.status(error.status).json({ error: error.message, ...(error.code ? { code: error.code } : {}) });
    if (error.code === 11000 || [2601, 2627].includes(error.number)) return res.status(409).json({ error: 'Dữ liệu đã tồn tại hoặc yêu cầu đã được xử lý. Vui lòng tải lại.' });
    if ([400, 413].includes(error.status)) return res.status(error.status).json({ error: 'Dữ liệu gửi lên không hợp lệ hoặc quá lớn.' });
    if (error.status === 404) return res.status(404).json({ error: 'Không tìm thấy tệp.' });
    console.error('request_error', { type: error.name, code: error.code || error.number, route: req.route?.path || 'unknown', message: error.message });
    res.status(error.name?.includes('Connection') ? 503 : 500).json({ error: 'Không thể xử lý lúc này. Vui lòng thử lại.' });
  });
  return { app, store };
}
