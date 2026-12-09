import sql from 'mssql';
import { setTimeout as delay } from 'node:timers/promises';
import { buildSqlConfig } from './config.js';

export async function getSqlDriver(config) {
  if (config.sqlAuth === 'windows') {
    try {
      const mod = await import('mssql/msnodesqlv8.js');
      return mod.default || mod;
    } catch {
      throw new Error('Chế độ SQL_AUTH=windows cần cài thêm gói msnodesqlv8 (chạy: npm i msnodesqlv8), hoặc đổi SQL_AUTH=sql trong .env để dùng tài khoản sa.');
    }
  }
  return sql;
}

export async function ensureLocalSql(config) {
  const driver = await getSqlDriver(config);
  const masterConfig = buildSqlConfig(config, 'master');
  let lastError;
  for (let attempt = 0; attempt < 15; attempt++) {
    let pool;
    try {
      pool = await new driver.ConnectionPool(masterConfig).connect();
      const dbName = config.database.replace(/\]/g, ']]');
      await pool.request()
        .input('dbName', driver.NVarChar(128), config.database)
        .query(`IF DB_ID(@dbName) IS NULL EXEC(N'CREATE DATABASE [${dbName}]');`);
      return;
    } catch (error) {
      lastError = error;
      if (error.code === 'ELOGIN') {
        throw new Error(`Đăng nhập SQL Server 2022 thất bại (${error.message}). Kiểm tra lại SQL_USER, SQL_PASSWORD hoặc SQL_AUTH trong file .env.`);
      }
      await delay(1000);
    } finally {
      if (pool) await pool.close().catch(() => {});
    }
  }
  throw new Error(
    `Không kết nối được SQL Server 2022 tại ${config.sqlServer}:${config.sqlPort} (${lastError?.message || 'timeout'}). ` +
    'Hãy bật dịch vụ SQL Server (hoặc chạy: npm run db:setup) rồi chạy lại npm run dev.'
  );
}
