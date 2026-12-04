import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import bcrypt from 'bcryptjs';
import { createAppServer } from './server.mjs';

const servers = [];
const temporaryDirectories = [];
const testEmail = 'owner@example.test';
const testPassword = 'test-password-123';
const originalAuthEnvironment = {
  ADMIN_EMAIL: process.env.ADMIN_EMAIL,
  ADMIN_PASSWORD_HASH: process.env.ADMIN_PASSWORD_HASH,
  SESSION_SECRET: process.env.SESSION_SECRET,
};
process.env.ADMIN_EMAIL = testEmail;
process.env.ADMIN_PASSWORD_HASH = await bcrypt.hash(testPassword, 4);
process.env.SESSION_SECRET = 'test-only-session-secret-that-is-long-enough';

async function startServer(databaseFile) {
  const server = await createAppServer({ databaseFile });
  servers.push(server);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, baseUrl: `http://127.0.0.1:${server.address().port}/api/v1` };
}

async function closeServer(server) {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  servers.splice(servers.indexOf(server), 1);
}

async function signIn(baseUrl) {
  const response = await fetch(`${baseUrl}/login`, {
    method: 'POST',
    headers: { origin: 'http://localhost:5173', 'content-type': 'application/json' },
    body: JSON.stringify({ email: testEmail, password: testPassword }),
  });
  assert.equal(response.status, 200);
  return response.headers.get('set-cookie').split(';')[0];
}

after(async () => {
  await Promise.all(servers.map((server) => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  })));
  await Promise.all(temporaryDirectories.map((directory) => rm(directory, { recursive: true, force: true })));
  for (const [name, value] of Object.entries(originalAuthEnvironment)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

test('SQLite workspace persists dashboard records and notes after restart', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'onepercent-api-'));
  temporaryDirectories.push(directory);
  const databaseFile = join(directory, 'workspace.sqlite');
  const { server, baseUrl } = await startServer(databaseFile);

  const health = await fetch(`${baseUrl}/health`);
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { status: 'ok' });

  const unauthorized = await fetch(`${baseUrl}/data`);
  assert.equal(unauthorized.status, 401);
  const unauthenticatedSession = await fetch(`${baseUrl}/session`);
  assert.equal(unauthenticatedSession.status, 401);
  const rejectedOrigin = await fetch(`${baseUrl}/login`, {
    method: 'POST',
    headers: { origin: 'https://attacker.example', 'content-type': 'application/json' },
    body: JSON.stringify({ email: testEmail, password: testPassword }),
  });
  assert.equal(rejectedOrigin.status, 403);
  const badPassword = await fetch(`${baseUrl}/login`, {
    method: 'POST',
    headers: { origin: 'http://localhost:5173', 'content-type': 'application/json' },
    body: JSON.stringify({ email: testEmail, password: 'wrong-password' }),
  });
  assert.equal(badPassword.status, 401);
  const overlongPassword = await fetch(`${baseUrl}/login`, {
    method: 'POST',
    headers: { origin: 'http://localhost:5173', 'content-type': 'application/json' },
    body: JSON.stringify({ email: testEmail, password: `${testPassword}${'x'.repeat(73)}` }),
  });
  assert.equal(overlongPassword.status, 401);
  const cookie = await signIn(baseUrl);
  const authenticatedSession = await fetch(`${baseUrl}/session`, { headers: { cookie } });
  assert.deepEqual(await authenticatedSession.json(), { email: testEmail });
  const initial = await fetch(`${baseUrl}/data`, { headers: { cookie } });
  assert.deepEqual(await initial.json(), {
    tasks: [], habits: [], inbox: [], transactions: [], sessions: [], notes: [],
    timer: { mode: 'focus', durationSec: 1500, remainingSec: 1500, endsAt: null },
    isSample: false,
  });

  const now = new Date().toISOString();
  const workspace = {
    tasks: [{
      id: 'task-1', title: 'Persist this task', project: 'Tests', due: null, time: null,
      priority: 'High', done: false, createdAt: now, completedAt: null,
    }],
    habits: [],
    inbox: [],
    transactions: [],
    sessions: [],
    notes: [{ id: 'note-1', title: 'A thought', content: 'Keep writing.', createdAt: now, updatedAt: now }],
    timer: { mode: 'focus', durationSec: 1500, remainingSec: 1500, endsAt: null },
    isSample: false,
  };
  const saved = await fetch(`${baseUrl}/data`, {
    method: 'PUT',
    headers: { cookie, origin: 'http://localhost:5173', 'content-type': 'application/json' },
    body: JSON.stringify(workspace),
  });
  assert.equal(saved.status, 200);
  assert.deepEqual(await (await fetch(`${baseUrl}/data`, { headers: { cookie } })).json(), workspace);
  assert.equal((await readFile(databaseFile)).toString('utf8', 0, 15), 'SQLite format 3');

  const invalid = await fetch(`${baseUrl}/data`, {
    method: 'PUT',
    headers: { cookie, origin: 'http://localhost:5173', 'content-type': 'application/json' },
    body: '{}',
  });
  assert.equal(invalid.status, 400);
  await closeServer(server);

  const restarted = await startServer(databaseFile);
  assert.deepEqual(await (await fetch(`${restarted.baseUrl}/data`, { headers: { cookie } })).json(), workspace);
});

test('imports existing JSON workspace data into a new SQLite database', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'onepercent-legacy-'));
  temporaryDirectories.push(directory);
  const databaseFile = join(directory, 'workspace.sqlite');
  const now = new Date().toISOString();
  const legacy = {
    tasks: [{
      id: 'legacy-task', title: 'Keep this', project: 'Migration', due: null, time: null,
      priority: 'Medium', done: false, createdAt: now, completedAt: null,
    }],
    habits: [], inbox: [], transactions: [], sessions: [],
    timer: { mode: 'focus', durationSec: 1500, remainingSec: 1500, endsAt: null },
    isSample: false,
  };
  await writeFile(join(directory, 'data.json'), JSON.stringify(legacy));

  const { baseUrl } = await startServer(databaseFile);
  const cookie = await signIn(baseUrl);
  const migrated = await (await fetch(`${baseUrl}/data`, { headers: { cookie } })).json();
  assert.deepEqual(migrated.tasks, legacy.tasks);
  assert.deepEqual(migrated.notes, []);
});
