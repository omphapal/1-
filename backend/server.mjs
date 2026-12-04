import { DatabaseSync } from 'node:sqlite';
import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { clearSession, clientIpHash, createSession, readSession, verifyPassword } from '../api/_lib/auth.js';

const backendDirectory = dirname(fileURLToPath(import.meta.url));
const defaultDatabaseFile = resolve(backendDirectory, 'onepercent.sqlite');
const defaultOrigins = ['http://localhost:5173', 'http://127.0.0.1:5173'];
const allowedOrigins = new Set((process.env.CORS_ORIGINS || defaultOrigins.join(',')).split(',').map((origin) => origin.trim()).filter(Boolean));
const dataKeys = ['tasks', 'habits', 'inbox', 'transactions', 'sessions', 'notes'];

function emptyData() {
  return {
    tasks: [],
    habits: [],
    inbox: [],
    transactions: [],
    sessions: [],
    notes: [],
    timer: { mode: 'focus', durationSec: 1500, remainingSec: 1500, endsAt: null },
    isSample: false,
  };
}

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringOrNull(value) {
  return typeof value === 'string' || value === null;
}

function isAppData(value) {
  if (!isRecord(value) || !dataKeys.every((key) => Array.isArray(value[key]))) return false;
  if (typeof value.isSample !== 'boolean' || !isRecord(value.timer)) return false;

  const { timer } = value;
  if (!['focus', 'short', 'long'].includes(timer.mode)
    || !Number.isSafeInteger(timer.durationSec) || timer.durationSec <= 0
    || !Number.isSafeInteger(timer.remainingSec) || timer.remainingSec < 0
    || !(timer.endsAt === null || Number.isFinite(timer.endsAt))) return false;

  return value.tasks.every((task) => isRecord(task)
      && typeof task.id === 'string' && typeof task.title === 'string'
      && typeof task.project === 'string' && ['High', 'Medium', 'Low'].includes(task.priority)
      && isStringOrNull(task.due) && isStringOrNull(task.time)
      && typeof task.done === 'boolean' && typeof task.createdAt === 'string'
      && isStringOrNull(task.completedAt))
    && value.habits.every((habit) => isRecord(habit)
      && typeof habit.id === 'string' && typeof habit.name === 'string'
      && ['Health', 'Money', 'Skills', 'People', 'Meaning'].includes(habit.area)
      && Number.isSafeInteger(habit.minutes) && habit.minutes >= 0
      && Array.isArray(habit.log) && habit.log.every((day) => typeof day === 'string')
      && typeof habit.createdAt === 'string')
    && value.inbox.every((item) => isRecord(item)
      && typeof item.id === 'string' && typeof item.title === 'string'
      && ['Idea', 'Link', 'Reminder', 'Note'].includes(item.type)
      && typeof item.createdAt === 'string' && typeof item.important === 'boolean'
      && typeof item.archived === 'boolean')
    && value.transactions.every((transaction) => isRecord(transaction)
      && typeof transaction.id === 'string' && typeof transaction.title === 'string'
      && typeof transaction.category === 'string'
      && Number.isSafeInteger(transaction.amountMinor) && transaction.amountMinor >= 0
      && ['income', 'expense'].includes(transaction.kind)
      && typeof transaction.date === 'string' && typeof transaction.createdAt === 'string')
    && value.sessions.every((session) => isRecord(session)
      && typeof session.id === 'string' && typeof session.label === 'string'
      && typeof session.startedAt === 'string'
      && Number.isSafeInteger(session.durationSec) && session.durationSec > 0)
    && value.notes.every((note) => isRecord(note)
      && typeof note.id === 'string' && typeof note.title === 'string'
      && typeof note.content === 'string' && typeof note.createdAt === 'string'
      && typeof note.updatedAt === 'string');
}

async function readJson(request, maxBytes = 2 * 1024 * 1024) {
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length > maxBytes) throw Object.assign(new Error('Request body exceeds the allowed size.'), { statusCode: 413 });
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw Object.assign(new Error('Request body must be valid JSON.'), { statusCode: 400 });
  }
}

function sendJson(response, statusCode, body) {
  response.writeHead(statusCode, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  response.end(JSON.stringify(body));
}

function saveWorkspace(database, data) {
  const { notes, ...workspace } = data;
  database.exec('BEGIN IMMEDIATE');
  try {
    database.prepare(`
      INSERT INTO workspace (id, payload) VALUES (1, ?)
      ON CONFLICT(id) DO UPDATE SET payload = excluded.payload
    `).run(JSON.stringify(workspace));
    database.exec('DELETE FROM notes');
    const insertNote = database.prepare(`
      INSERT INTO notes (id, title, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?)
    `);
    for (const note of notes) insertNote.run(note.id, note.title, note.content, note.createdAt, note.updatedAt);
    database.exec('COMMIT');
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
}

function loadWorkspace(database) {
  const row = database.prepare('SELECT payload FROM workspace WHERE id = 1').get();
  const notes = database.prepare(`
    SELECT id, title, content, created_at AS createdAt, updated_at AS updatedAt
    FROM notes ORDER BY updated_at DESC
  `).all();
  return { ...(row ? JSON.parse(row.payload) : emptyData()), notes };
}

async function loadLegacyData(database, databaseFile) {
  if (database.prepare('SELECT 1 FROM workspace WHERE id = 1').get()) return;

  const oldDataFile = resolve(dirname(databaseFile), 'data.json');
  try {
    const legacy = JSON.parse(await readFile(oldDataFile, 'utf8'));
    if (!Array.isArray(legacy.notes)) legacy.notes = [];
    if (!isAppData(legacy)) throw new Error(`Invalid legacy workspace data in ${oldDataFile}`);
    saveWorkspace(database, legacy);
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
      saveWorkspace(database, emptyData());
      return;
    }
    throw error;
  }
}

export async function createAppServer({ databaseFile = defaultDatabaseFile } = {}) {
  await mkdir(dirname(databaseFile), { recursive: true });
  const database = new DatabaseSync(databaseFile);
  database.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS workspace (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      payload TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS notes (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS login_attempts (
      ip_hash TEXT PRIMARY KEY,
      attempts INTEGER NOT NULL,
      window_started_at INTEGER NOT NULL
    );
  `);
  await loadLegacyData(database, databaseFile);

  const server = createServer(async (request, response) => {
    const origin = request.headers.origin;
    if (origin && !allowedOrigins.has(origin)) {
      sendJson(response, 403, { error: 'This origin is not allowed.' });
      return;
    }
    if (origin) {
      response.setHeader('access-control-allow-origin', origin);
      response.setHeader('vary', 'Origin');
      response.setHeader('access-control-allow-methods', 'GET, PUT, POST, OPTIONS');
      response.setHeader('access-control-allow-headers', 'content-type');
      response.setHeader('access-control-allow-credentials', 'true');
    }

    if (request.method === 'OPTIONS') {
      response.writeHead(204);
      response.end();
      return;
    }

    const url = new URL(request.url || '/', 'http://localhost');
    if (request.method === 'GET' && url.pathname === '/api/v1/health') {
      sendJson(response, 200, { status: 'ok' });
      return;
    }

    if (url.pathname === '/api/v1/session') {
      if (request.method !== 'GET') {
        response.setHeader('allow', 'GET');
        sendJson(response, 405, { error: 'Method not allowed.' });
        return;
      }
      try {
        const session = await readSession(request);
        sendJson(response, session ? 200 : 401, session ?? { error: 'Sign in required.' });
      } catch (error) {
        console.error('Session configuration error:', error);
        sendJson(response, 500, { error: 'Authentication is not configured.' });
      }
      return;
    }

    if (url.pathname === '/api/v1/login') {
      if (request.method !== 'POST') {
        response.setHeader('allow', 'POST');
        sendJson(response, 405, { error: 'Method not allowed.' });
        return;
      }
      if (!origin || !allowedOrigins.has(origin)) {
        sendJson(response, 403, { error: 'Request origin is not allowed.' });
        return;
      }
      try {
        const incoming = await readJson(request, 4096);
        const ipHash = clientIpHash(request);
        const now = Date.now();
        database.prepare(`
          INSERT INTO login_attempts (ip_hash, attempts, window_started_at) VALUES (?, 1, ?)
          ON CONFLICT(ip_hash) DO UPDATE SET
            attempts = CASE WHEN window_started_at <= excluded.window_started_at - 900000 THEN 1 ELSE attempts + 1 END,
            window_started_at = CASE WHEN window_started_at <= excluded.window_started_at - 900000 THEN excluded.window_started_at ELSE window_started_at END
        `).run(ipHash, now);
        const attempt = database.prepare('SELECT attempts FROM login_attempts WHERE ip_hash = ?').get(ipHash);
        if (attempt.attempts > 10) {
          response.setHeader('retry-after', '900');
          sendJson(response, 429, { error: 'Too many sign-in attempts. Try again in 15 minutes.' });
          return;
        }
        const email = await verifyPassword(incoming?.email, incoming?.password);
        if (!email) {
          sendJson(response, 401, { error: 'Email or password is incorrect.' });
          return;
        }
        database.prepare('DELETE FROM login_attempts WHERE ip_hash = ?').run(ipHash);
        await createSession(response, email);
        sendJson(response, 200, { email });
      } catch (error) {
        const statusCode = error && typeof error === 'object' && 'statusCode' in error && typeof error.statusCode === 'number' ? error.statusCode : 500;
        if (statusCode === 500) console.error('Sign-in failed:', error);
        sendJson(response, statusCode, { error: statusCode === 500 ? 'Sign-in is unavailable.' : error.message });
      }
      return;
    }

    if (url.pathname === '/api/v1/logout') {
      if (request.method !== 'POST') {
        response.setHeader('allow', 'POST');
        sendJson(response, 405, { error: 'Method not allowed.' });
        return;
      }
      if (!origin || !allowedOrigins.has(origin)) {
        sendJson(response, 403, { error: 'Request origin is not allowed.' });
        return;
      }
      clearSession(response);
      sendJson(response, 200, { loggedOut: true });
      return;
    }

    if (url.pathname !== '/api/v1/data') {
      sendJson(response, 404, { error: 'Not found.' });
      return;
    }

    try {
      const session = await readSession(request);
      if (!session) {
        sendJson(response, 401, { error: 'Sign in required.' });
        return;
      }
    } catch (error) {
      console.error('Session verification failed:', error);
      sendJson(response, 500, { error: 'Authentication is not configured.' });
      return;
    }

    if (request.method === 'GET') {
      sendJson(response, 200, loadWorkspace(database));
      return;
    }
    if (request.method !== 'PUT') {
      sendJson(response, 405, { error: 'Method not allowed.' });
      return;
    }
    if (!origin || !allowedOrigins.has(origin)) {
      sendJson(response, 403, { error: 'Request origin is not allowed.' });
      return;
    }

    try {
      const incoming = await readJson(request);
      if (!isAppData(incoming)) {
        sendJson(response, 400, { error: 'The submitted workspace data is invalid.' });
        return;
      }
      saveWorkspace(database, incoming);
      sendJson(response, 200, { saved: true });
    } catch (error) {
      const statusCode = error && typeof error === 'object' && 'statusCode' in error && typeof error.statusCode === 'number' ? error.statusCode : 500;
      if (statusCode === 500) console.error('Failed to save workspace data:', error);
      sendJson(response, statusCode, { error: statusCode === 500 ? 'Failed to save workspace data.' : error.message });
    }
  });

  server.on('close', () => database.close());
  return server;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = await createAppServer();
  const host = process.env.HOST || '127.0.0.1';
  const port = Number(process.env.PORT || 3000);
  server.listen(port, host, () => {
    console.log(`ONEPERCENT OS API listening on http://${host}:${port}`);
  });
}
