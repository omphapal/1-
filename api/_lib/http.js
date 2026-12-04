export function sendJson(response, status, payload) {
  response.setHeader('content-type', 'application/json; charset=utf-8');
  response.setHeader('cache-control', 'no-store');
  response.status(status).json(payload);
}

export function methodNotAllowed(response, allowed) {
  response.setHeader('allow', allowed.join(', '));
  sendJson(response, 405, { error: 'Method not allowed.' });
}

export function isSameOrigin(request) {
  const origin = request.headers.origin;
  if (typeof origin !== 'string') return false;
  const forwardedHost = request.headers['x-forwarded-host'];
  const requestHost = Array.isArray(forwardedHost) ? forwardedHost[0] : forwardedHost || request.headers.host;
  if (typeof requestHost !== 'string') return false;

  try {
    return new URL(origin).host.toLowerCase() === requestHost.split(',')[0].trim().toLowerCase();
  } catch {
    return false;
  }
}

export async function readJsonBody(request, maxBytes = 2 * 1024 * 1024) {
  if (request.body !== undefined) {
    const body = typeof request.body === 'string' ? JSON.parse(request.body) : request.body;
    if (Buffer.byteLength(JSON.stringify(body)) > maxBytes) throw Object.assign(new Error('Request body exceeds the allowed size.'), { statusCode: 413 });
    return body;
  }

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

export function serverError(response, error, message) {
  console.error(message, error);
  sendJson(response, 500, { error: message });
}
