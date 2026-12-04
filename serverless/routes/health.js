import { getDatabase } from '../../api/_lib/db.js';
import { methodNotAllowed, sendJson, serverError } from '../../api/_lib/http.js';

export default async function handler(request, response) {
  if (request.method !== 'GET') return methodNotAllowed(response, ['GET']);
  try {
    const database = await getDatabase();
    await database.query('SELECT 1');
    return sendJson(response, 200, { status: 'ok' });
  } catch (error) {
    return serverError(response, error, 'Workspace API is unavailable.');
  }
}
