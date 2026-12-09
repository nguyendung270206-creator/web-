import { loadConfig } from './config.js';
import { ensureLocalSql } from './local-sql.js';
import { createApp } from './app.js';
import { ensureLocalAccounts } from './admin-account.js';

let store, server;
try {
  const config = loadConfig();
  console.log('Đang khởi động Mây Beauty (SQL Server 2022)…');
  await ensureLocalSql(config);
  const application = await createApp(config);
  store = application.store;
  await ensureLocalAccounts(store, config);
  await new Promise((resolve, reject) => {
    server = application.app.listen(config.port, config.host, resolve);
    server.once('error', reject);
  });
  console.log(`\nMây Beauty: http://localhost:${config.port}\nBackend: Node.js + SQL Server 2022 (${config.sqlServer}:${config.sqlPort}/${config.database}). Nhấn Ctrl+C để dừng.\n`);
  let closing = false;
  const stop = () => {
    if (closing) return;
    closing = true;
    server.close(async () => { await store.client.close(); process.exit(0); });
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGINT', stop); process.on('SIGTERM', stop);
} catch (error) {
  if (store) await store.client.close();
  console.error(error.code === 'EADDRINUSE' ? 'Cổng đang được dùng. Dừng terminal chạy website cũ hoặc đổi PORT trong .env rồi chạy lại npm run dev.' : error.message);
  process.exitCode = 1;
}
