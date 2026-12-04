/** Local-calendar helpers. Day keys are `YYYY-MM-DD` in the user's local timezone. */
const pad = (n: number) => n.toString().padStart(2, '0');

export const dayKey = (d: Date = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function parseDayKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function addDays(key: string, days: number): string {
  const d = parseDayKey(key);
  d.setDate(d.getDate() + days);
  return dayKey(d);
}
/** Oldest → newest, ending with `end`. */
export const lastNDays = (n: number, end: string = dayKey()) => Array.from({ length: n }, (_, i) => addDays(end, i - (n - 1)));

export function monthKey(date: Date | string = new Date()): string {
  if (typeof date === 'string') return date.slice(0, 7);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}
/** Oldest → newest, ending with the month of `end`. */
export const lastNMonths = (n: number, end: Date = new Date()) =>
  Array.from({ length: n }, (_, i) => monthKey(new Date(end.getFullYear(), end.getMonth() - (n - 1 - i), 1)));

export const isoToDayKey = (iso: string) => dayKey(new Date(iso));
export const weekdayShort = (key: string) => parseDayKey(key).toLocaleDateString('en-IN', { weekday: 'short' }).toUpperCase();
export function monthLong(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}
export function monthShort(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'short' });
}
export function friendlyDay(key: string, today: string = dayKey()): string {
  if (key === today) return 'Today';
  if (key === addDays(today, -1)) return 'Yesterday';
  if (key === addDays(today, 1)) return 'Tomorrow';
  return parseDayKey(key).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}
