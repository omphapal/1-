import { readSession } from '../../api/_lib/auth.js';
import { methodNotAllowed, sendJson, serverError } from '../../api/_lib/http.js';

export default async function handler(request, response) {
  if (request.method !== 'GET') return methodNotAllowed(response, ['GET']);
  try {
    const session = await readSession(request);
    if (!session) return sendJson(response, 401, { error: 'Sign in required.' });
    return sendJson(response, 200, { email: session.email });
  } catch (error) {
    return serverError(response, error, 'Authentication is not configured.');
  }
}
