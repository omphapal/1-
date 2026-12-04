import { access } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { resolve } from 'node:path';
import { getDatabase, saveWorkspace } from '../api/_lib/db.js';
import { isAppData } from '../api/_lib/validation.js';

const sqliteFile = resolve(process.env.SQLITE_DATABASE_FILE || 'backend/onepercent.sqlite');
await access(sqliteFile);
const sqlite = new DatabaseSync(sqliteFile, { readOnly: true });
let database;

try {
  const row = sqlite.prepare('SELECT payload FROM workspace WHERE id = 1').get();
  if (!row) throw new Error('The SQLite database has no workspace record to migrate.');
  const payload = JSON.parse(row.payload);
  const notes = sqlite.prepare(`
    SELECT id, title, content, created_at AS createdAt, updated_at AS updatedAt
    FROM notes ORDER BY updated_at DESC
  `).all();
  const workspace = { ...payload, notes };
  if (!isAppData(workspace)) throw new Error('The SQLite workspace data failed validation; nothing was migrated.');

  database = await getDatabase();
  const [existing] = await database.execute('SELECT updated_at FROM onepercent_workspace WHERE id = 1');
  if (existing.length && process.env.CONFIRM_OVERWRITE_TIDB_WORKSPACE !== 'yes') {
    throw new Error('TiDB already has workspace data. Set CONFIRM_OVERWRITE_TIDB_WORKSPACE=yes only if you intend to replace it.');
  }
  await saveWorkspace(database, workspace);
  console.log(`Migrated workspace to TiDB: ${workspace.tasks.length} tasks, ${workspace.habits.length} habits, ${workspace.notes.length} notes.`);
} finally {
  sqlite.close();
  if (database) await database.end();
}
