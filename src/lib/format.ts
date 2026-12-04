export const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** Money is stored as integer paise so totals never drift. */
export const formatMoney = (minor: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: minor % 100 === 0 ? 0 : 2 }).format(minor / 100);

export function formatCompactMoney(minor: number): string {
  const rupees = Math.abs(minor) / 100;
  const sign = minor < 0 ? '−' : '';
  if (rupees >= 100000) return `${sign}₹${(Math.round(rupees / 10000) / 10).toFixed(1)}L`;
  if (rupees >= 1000) return `${sign}₹${(Math.round(rupees / 100) / 10).toFixed(1)}k`;
  return `${sign}₹${Math.round(rupees)}`;
}
/** "1,250.50" → 125050. Negative, empty and non-numeric input → 0. */
export function rupeesToMinor(input: string): number {
  const n = Number(input.replace(/[,\s₹]/g, ''));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
}
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;
}
export function formatDuration(minutes: number): string {
  const m = Math.round(minutes);
  const h = Math.floor(m / 60);
  return h ? `${h}h ${(m % 60).toString().padStart(2, '0')}m` : `${m}m`;
}
export function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}
export function formatRelative(iso: string, now: number = Date.now()): string {
  const mins = Math.round((now - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  const days = Math.round(hrs / 24);
  return days === 1 ? 'Yesterday' : `${days} days ago`;
}
export function formatClockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }).toUpperCase();
}
