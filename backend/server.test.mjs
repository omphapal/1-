import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { createAppServer } from './server.mjs';

const servers = [];
const temporaryDirectories = [];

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

after(async () => {
  await Promise.all(servers.map((server) => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  })));
  await Promise.all(temporaryDirectories.map((directory) => rm(directory, { recursive: true, force: true })));
});

test('SQLite workspace persists dashboard records and notes after restart', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'onepercent-api-'));
  temporaryDirectories.push(directory);
  const databaseFile = join(directory, 'workspace.sqlite');
  const { server, baseUrl } = await startServer(databaseFile);

  const health = await fetch(`${baseUrl}/health`);
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { status: 'ok' });

  const initial = await fetch(`${baseUrl}/data`);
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
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(workspace),
  });
  assert.equal(saved.status, 200);
  assert.deepEqual(await (await fetch(`${baseUrl}/data`)).json(), workspace);
  assert.equal((await readFile(databaseFile)).toString('utf8', 0, 15), 'SQLite format 3');

  const invalid = await fetch(`${baseUrl}/data`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: '{}',
  });
  assert.equal(invalid.status, 400);
  await closeServer(server);

  const restarted = await startServer(databaseFile);
  assert.deepEqual(await (await fetch(`${restarted.baseUrl}/data`)).json(), workspace);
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
  const migrated = await (await fetch(`${baseUrl}/data`)).json();
  assert.deepEqual(migrated.tasks, legacy.tasks);
  assert.deepEqual(migrated.notes, []);
});
