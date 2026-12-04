import data from '../serverless/routes/data.js';
import health from '../serverless/routes/health.js';
import login from '../serverless/routes/login.js';
import logout from '../serverless/routes/logout.js';
import session from '../serverless/routes/session.js';
import { sendJson } from './_lib/http.js';

const routes = new Map([
  ['/api/v1/data', data],
  ['/api/v1/health', health],
  ['/api/v1/login', login],
  ['/api/v1/logout', logout],
  ['/api/v1/session', session],
]);

export default async function handler(request, response) {
  const pathname = new URL(request.url || '/', 'https://onepercent.invalid').pathname;
  const route = routes.get(pathname);
  if (!route) return sendJson(response, 404, { error: 'Not found.' });
  return route(request, response);
}
