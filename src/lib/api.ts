import type { AppData } from '../store';

export const apiEnabled = import.meta.env.VITE_APP_MODE === 'api';

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/+$/, '');

export class UnauthorizedError extends Error {
  constructor() {
    super('Your session has expired. Please sign in again.');
    this.name = 'UnauthorizedError';
  }
}

function apiUrl(path: string) {
  return `${apiBaseUrl}/${path}`;
}

async function responseError(response: Response, fallback: string, sessionRequired = true): Promise<Error> {
  if (sessionRequired && response.status === 401) return new UnauthorizedError();
  const result: unknown = await response.json().catch(() => null);
  const message = isRecord(result) && typeof result.error === 'string' ? result.error : `${fallback} (${response.status}).`;
  return new Error(message);
}

export async function checkSession(): Promise<boolean> {
  const response = await fetch(apiUrl('session'), { credentials: 'same-origin' });
  if (response.status === 401) return false;
  if (!response.ok) throw await responseError(response, 'Could not verify session');
  const result: unknown = await response.json();
  return isRecord(result) && typeof result.email === 'string';
}

export async function login(email: string, password: string): Promise<void> {
  const response = await fetch(apiUrl('login'), {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!response.ok) throw await responseError(response, 'Sign-in failed', false);
}

export async function logout(): Promise<void> {
  const response = await fetch(apiUrl('logout'), {
    method: 'POST',
    credentials: 'same-origin',
  });
  if (!response.ok) throw await responseError(response, 'Could not sign out');
}

export async function loadWorkspace(): Promise<AppData> {
  const response = await fetch(apiUrl('data'), { credentials: 'same-origin' });
  if (!response.ok) throw await responseError(response, 'Could not load workspace');
  const data: unknown = await response.json();
  if (!isAppData(data)) throw new Error('The API returned invalid workspace data.');
  return data;
}

export async function saveWorkspace(data: AppData): Promise<void> {
  const response = await fetch(apiUrl('data'), {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw await responseError(response, 'Could not save workspace');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isAppData(value: unknown): value is AppData {
  return isRecord(value)
    && Array.isArray(value.tasks)
    && Array.isArray(value.habits)
    && Array.isArray(value.inbox)
    && Array.isArray(value.transactions)
    && Array.isArray(value.sessions)
    && Array.isArray(value.notes)
    && isRecord(value.timer)
    && typeof value.isSample === 'boolean';
}
