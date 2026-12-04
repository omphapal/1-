import { getDatabase, loadWorkspace, saveWorkspace } from '../../api/_lib/db.js';
import { readSession } from '../../api/_lib/auth.js';
import { isAppData } from '../../api/_lib/validation.js';
import { isSameOrigin, methodNotAllowed, readJsonBody, sendJson, serverError } from '../../api/_lib/http.js';

export default async function handler(request, response) {
  if (!['GET', 'PUT'].includes(request.method)) return methodNotAllowed(response, ['GET', 'PUT']);
  if (request.method === 'PUT' && !isSameOrigin(request)) return sendJson(response, 403, { error: 'Request origin is not allowed.' });

  try {
    const session = await readSession(request);
    if (!session) return sendJson(response, 401, { error: 'Sign in required.' });

    const database = await getDatabase();
    if (request.method === 'GET') return sendJson(response, 200, await loadWorkspace(database));

    const workspace = await readJsonBody(request);
    if (!isAppData(workspace)) return sendJson(response, 400, { error: 'The submitted workspace data is invalid.' });
    await saveWorkspace(database, workspace);
    return sendJson(response, 200, { saved: true });
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error && typeof error.statusCode === 'number') {
      return sendJson(response, error.statusCode, { error: error.message });
    }
    return serverError(response, error, 'Workspace data could not be loaded or saved.');
  }
}
