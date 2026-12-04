import type { AppData } from '../store';

export const apiEnabled = import.meta.env.VITE_APP_MODE === 'api';

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1').replace(/\/+$/, '');

export async function loadWorkspace(): Promise<AppData> {
  const response = await fetch(`${apiBaseUrl}/data`);
  if (!response.ok) throw new Error(`Could not load workspace (${response.status}).`);
  const data: unknown = await response.json();
  if (!isAppData(data)) throw new Error('The API returned invalid workspace data.');
  return data;
}

export async function saveWorkspace(data: AppData): Promise<void> {
  const response = await fetch(`${apiBaseUrl}/data`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const result: unknown = await response.json().catch(() => null);
    const message = isRecord(result) && typeof result.error === 'string' ? result.error : `Could not save workspace (${response.status}).`;
    throw new Error(message);
  }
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
