/** Pure analytics derived from the user's own records — every dashboard number comes from here. */
import { addDays, isoToDayKey, lastNDays, lastNMonths, monthKey } from './date';
import type { FocusSession, Habit, LifeArea, Task, Transaction } from '../store';
import { LIFE_AREAS } from '../store';

export const sessionsOn = (sessions: FocusSession[], day: string) => sessions.filter((s) => isoToDayKey(s.startedAt) === day);
export const focusMinutesOn = (sessions: FocusSession[], day: string) => sessionsOn(sessions, day).reduce((a, s) => a + s.durationSec / 60, 0);

export function focusSeries(sessions: FocusSession[], days: number, end: string) {
  const byDay = new Map<string, number>();
  for (const s of sessions) { const k = isoToDayKey(s.startedAt); byDay.set(k, (byDay.get(k) ?? 0) + s.durationSec / 60); }
  return lastNDays(days, end).map((day) => ({ day, minutes: Math.round(byDay.get(day) ?? 0) }));
}

export const tasksCompletedOn = (tasks: Task[], day: string) => tasks.filter((t) => t.done && t.completedAt && isoToDayKey(t.completedAt) === day).length;

/** Open tasks due today or overdue, plus anything completed today. */
export const tasksForDay = (tasks: Task[], day: string) =>
  tasks.filter((t) => (!t.done && t.due !== null && t.due <= day) || (t.done && t.completedAt !== null && isoToDayKey(t.completedAt) === day));

export const habitRateOn = (habits: Habit[], day: string) => (habits.length ? habits.filter((h) => h.log.includes(day)).length / habits.length : 0);
export const habitRateSeries = (habits: Habit[], days: number, end: string) => lastNDays(days, end).map((d) => Math.round(habitRateOn(habits, d) * 100));

/** Consecutive days done, counting back from today (or yesterday if today isn't done yet). */
export function habitStreak(habit: Habit, today: string): number {
  const set = new Set(habit.log);
  let cursor = set.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (set.has(cursor)) { n += 1; cursor = addDays(cursor, -1); }
  return n;
}
export function habitConsistency(habit: Habit, days: number, today: string): number {
  const window = lastNDays(days, today);
  return window.filter((d) => habit.log.includes(d)).length / window.length;
}

/** Per life area: average 14-day consistency of its habits (0–100), or null when the area has no habits. */
export function areaScores(habits: Habit[], today: string): Record<LifeArea, number | null> {
  const out = {} as Record<LifeArea, number | null>;
  for (const area of LIFE_AREAS) {
    const own = habits.filter((h) => h.area === area);
    out[area] = own.length ? Math.round((own.reduce((a, h) => a + habitConsistency(h, 14, today), 0) / own.length) * 100) : null;
  }
  return out;
}

export interface MonthTotals { month: string; income: number; expense: number; net: number }
export function monthTotals(transactions: Transaction[], month: string): MonthTotals {
  let income = 0, expense = 0;
  for (const t of transactions) {
    if (monthKey(t.date) !== month) continue;
    if (t.kind === 'income') income += t.amountMinor; else expense += t.amountMinor;
  }
  return { month, income, expense, net: income - expense };
}
export const monthlySeries = (transactions: Transaction[], months: number, end: Date) => lastNMonths(months, end).map((m) => monthTotals(transactions, m));

export function spendingByCategory(transactions: Transaction[], month: string) {
  const map = new Map<string, number>();
  for (const t of transactions) if (t.kind === 'expense' && monthKey(t.date) === month) map.set(t.category, (map.get(t.category) ?? 0) + t.amountMinor);
  return [...map.entries()].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount);
}

/** The 2-hour window (start hour) with the most focused minutes in the last N days; null if there is too little data. */
export function bestFocusWindow(sessions: FocusSession[], days: number, end: string) {
  const window = new Set(lastNDays(days, end));
  const recent = sessions.filter((s) => window.has(isoToDayKey(s.startedAt)));
  if (recent.length < 3) return null;
  const byHour = new Array<number>(24).fill(0);
  for (const s of recent) byHour[new Date(s.startedAt).getHours()] += s.durationSec / 60;
  let best = 0, bestVal = -1;
  for (let h = 0; h < 23; h++) { const v = byHour[h] + byHour[h + 1]; if (v > bestVal) { bestVal = v; best = h; } }
  return { startHour: best, sessions: recent.length };
}

export function toCsv(rows: (string | number)[][]): string {
  return rows.map((r) => r.map((c) => { const s = String(c); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(',')).join('\n');
}
