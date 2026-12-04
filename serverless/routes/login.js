import { getDatabase } from '../../api/_lib/db.js';
import { clientIpHash, createSession, verifyPassword } from '../../api/_lib/auth.js';
import { isSameOrigin, methodNotAllowed, readJsonBody, sendJson, serverError } from '../../api/_lib/http.js';

export default async function handler(request, response) {
  if (request.method !== 'POST') return methodNotAllowed(response, ['POST']);
  if (!isSameOrigin(request)) return sendJson(response, 403, { error: 'Request origin is not allowed.' });

  try {
    const body = await readJsonBody(request, 4096);
    const database = await getDatabase();
    const ipHash = clientIpHash(request);
    await database.execute(
      `INSERT INTO onepercent_login_attempts (ip_hash, attempts, window_started_at)
       VALUES (?, 1, UTC_TIMESTAMP(3))
       ON DUPLICATE KEY UPDATE
         attempts = IF(window_started_at < DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 15 MINUTE), 1, attempts + 1),
         window_started_at = IF(window_started_at < DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 15 MINUTE), UTC_TIMESTAMP(3), window_started_at)`,
      [ipHash],
    );
    const [attemptRows] = await database.execute(
      'SELECT attempts FROM onepercent_login_attempts WHERE ip_hash = ?',
      [ipHash],
    );
    if (Number(attemptRows[0]?.attempts) > 10) {
      response.setHeader('retry-after', '900');
      return sendJson(response, 429, { error: 'Too many sign-in attempts. Try again in 15 minutes.' });
    }

    const email = await verifyPassword(body?.email, body?.password);
    if (!email) return sendJson(response, 401, { error: 'Email or password is incorrect.' });

    await database.execute('DELETE FROM onepercent_login_attempts WHERE ip_hash = ?', [ipHash]);
    await createSession(response, email);
    return sendJson(response, 200, { email });
  } catch (error) {
    return serverError(response, error, 'Sign-in is unavailable.');
  }
}
