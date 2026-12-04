import mysql from 'mysql2/promise';
import { migrations } from './migrations.js';

const poolKey = '__onepercentTiDBPool';
const migrationKey = '__onepercentTiDBMigrations';

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

function getPool() {
  if (globalThis[poolKey]) return globalThis[poolKey];

  const caBase64 = required('TIDB_CA_CERT_BASE64');
  const ca = Buffer.from(caBase64, 'base64').toString('utf8');
  if (!ca.includes('-----BEGIN CERTIFICATE-----')) throw new Error('TIDB_CA_CERT_BASE64 is not a valid PEM certificate.');

  const pool = mysql.createPool({
    host: required('TIDB_HOST'),
    port: Number(process.env.TIDB_PORT || 4000),
    user: required('TIDB_USER'),
    password: required('TIDB_PASSWORD'),
    database: required('TIDB_DATABASE'),
    ssl: { ca, rejectUnauthorized: true, minVersion: 'TLSv1.2' },
    connectionLimit: 2,
    maxIdle: 1,
    idleTimeout: 60_000,
    connectTimeout: 10_000,
    enableKeepAlive: true,
    queueLimit: 20,
  });
  globalThis[poolKey] = pool;
  return pool;
}

async function applyMigrations(pool) {
  for (const migration of migrations) {
    for (const statement of migration.statements) await pool.query(statement);
    await pool.execute(
      'INSERT IGNORE INTO onepercent_schema_migrations (version) VALUES (?)',
      [migration.version],
    );
  }
}

export async function getDatabase() {
  const pool = getPool();
  if (!globalThis[migrationKey]) {
    globalThis[migrationKey] = applyMigrations(pool).catch((error) => {
      globalThis[migrationKey] = undefined;
      throw error;
    });
  }
  await globalThis[migrationKey];
  return pool;
}

export async function loadWorkspace(pool) {
  const [rows] = await pool.execute('SELECT payload FROM onepercent_workspace WHERE id = 1');
  if (!rows.length) {
    return {
      tasks: [], habits: [], inbox: [], transactions: [], sessions: [], notes: [],
      timer: { mode: 'focus', durationSec: 1500, remainingSec: 1500, endsAt: null },
      isSample: false,
    };
  }
  const payload = rows[0].payload;
  return typeof payload === 'string' ? JSON.parse(payload) : payload;
}

export async function saveWorkspace(pool, workspace) {
  await pool.execute(
    `INSERT INTO onepercent_workspace (id, payload) VALUES (1, ?)
     ON DUPLICATE KEY UPDATE payload = VALUES(payload)`,
    [JSON.stringify(workspace)],
  );
}
