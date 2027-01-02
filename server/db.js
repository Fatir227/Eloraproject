import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

// Supports both DATABASE_URL (e.g. mysql://user:pass@host:3306/db)
// and individual DB_* environment variables for local development / Hostinger hPanel.
function buildPoolConfig() {
  const connectionLimit = Math.min(20, Math.max(1, Number(process.env.DB_CONNECTION_LIMIT) || 5));
  const common = {
    waitForConnections: true,
    connectionLimit,
    queueLimit: 50,
    connectTimeout: Number(process.env.DB_CONNECT_TIMEOUT_MS) || 10000,
    charset: 'utf8mb4',
    enableKeepAlive: true,
    keepAliveInitialDelay: 10000,
    multipleStatements: false,
  };

  if (process.env.DATABASE_URL) {
    try {
      const parsed = new URL(process.env.DATABASE_URL);
      return {
        ...common,
        host: parsed.hostname,
        port: Number(parsed.port) || 3306,
        user: decodeURIComponent(parsed.username),
        password: decodeURIComponent(parsed.password),
        database: parsed.pathname.replace(/^\/+/, ''),
        ...(process.env.DB_SSL === 'true' ? { ssl: { rejectUnauthorized: true } } : {}),
      };
    } catch {
      throw new Error('DATABASE_URL is invalid. Expected mysql://user:password@host:port/database');
    }
  }

  return {
    ...common,
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'elara_store',
    ...(process.env.DB_SSL === 'true' ? { ssl: { rejectUnauthorized: true } } : {}),
  };
}

const pool = mysql.createPool(buildPoolConfig());

export async function closePool() {
  await pool.end();
}

export default pool;
