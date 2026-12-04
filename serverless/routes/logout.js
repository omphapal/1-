import { clearSession } from '../../api/_lib/auth.js';
import { isSameOrigin, methodNotAllowed, sendJson } from '../../api/_lib/http.js';

export default async function handler(request, response) {
  if (request.method !== 'POST') return methodNotAllowed(response, ['POST']);
  if (!isSameOrigin(request)) return sendJson(response, 403, { error: 'Request origin is not allowed.' });
  clearSession(response);
  return sendJson(response, 200, { loggedOut: true });
}
