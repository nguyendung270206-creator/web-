import { existsSync, readFileSync, copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve, join } from 'node:path';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export function loadConfig(overrides = {}) {
  const path = join(root, '.env');
  if (!existsSync(path)) copyFileSync(join(root, '.env.example'), path);
  const env = { ...process.env };
  for (const line of readFileSync(path, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const value = line.trim();
    const index = value.indexOf('=');
    if (value.startsWith('#') || index < 1) continue;
    const key = value.slice(0, index).trim();
    env[key] ??= value.slice(index + 1).trim().replace(/^"|"$/g, '');
  }
  const sqlAuth = (env.SQL_AUTH || 'sql').toLowerCase();
  const sqlServer = env.SQL_SERVER || '127.0.0.1';
  const sqlPort = Number(env.SQL_PORT || 1433);
  const sqlInstance = env.SQL_INSTANCE || '';
  const database = env.SQL_DATABASE || 'may_beauty';
  const sqlUser = env.SQL_USER || 'sa';
  const sqlPassword = env.SQL_PASSWORD || 'MayBeauty@2026';
  const encrypt = env.SQL_ENCRYPT === '1';
  const trustServerCertificate = env.SQL_TRUST_CERT !== '0';

  const config = {
    sqlAuth,
    sqlServer,
    sqlPort,
    sqlInstance,
    database,
    sqlUser,
    sqlPassword,
    encrypt,
    trustServerCertificate,
    host: env.HOST || '127.0.0.1',
    port: Number(env.PORT || 3000),
    secureCookie: env.COOKIE_SECURE === '1',
    ...overrides
  };
  if (!Number.isInteger(config.port) || config.port < 0 || config.port > 65535) throw new Error('PORT không hợp lệ.');
  return config;
}

export function buildSqlConfig(config, database = config.database) {
  const base = {
    server: config.sqlServer,
    database,
    options: {
      encrypt: config.encrypt,
      trustServerCertificate: config.trustServerCertificate,
      enableArithAbort: true,
      useUTC: true,
      ...(config.sqlInstance ? { instanceName: config.sqlInstance } : {})
    },
    pool: { max: 15, min: 0, idleTimeoutMillis: 30000 },
    connectionTimeout: 8000,
    requestTimeout: 15000
  };
  if (!config.sqlInstance && config.sqlPort) base.port = config.sqlPort;
  if (config.sqlAuth === 'windows') {
    base.options.trustedConnection = true;
  } else {
    base.user = config.sqlUser;
    base.password = config.sqlPassword;
  }
  return base;
}
