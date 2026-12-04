import { describe, expect, it } from 'vitest';
import { addDays, lastNDays } from './date';
import { formatClock, formatCompactMoney, percentChange, rupeesToMinor } from './format';
import { areaScores, bestFocusWindow, focusSeries, habitStreak, monthTotals, tasksForDay, toCsv } from './stats';
import { createEmptyData, createSampleData } from '../store';
import type { FocusSession, Habit, Task, Transaction } from '../store';

const today = '2026-12-04';
const at = (day: string, hour: number) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d, hour).toISOString(); };

describe('dates & formats', () => {
  it('builds ordered windows and rolls over month ends', () => {
    expect(lastNDays(3, today)).toEqual(['2026-12-02', '2026-12-03', '2026-12-04']);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
  it('keeps money as integer paise and rejects bad input', () => {
    expect(rupeesToMinor('1,250.50')).toBe(125050);
    expect(rupeesToMinor('-5')).toBe(0);
    expect(rupeesToMinor('abc')).toBe(0);
    expect(formatCompactMoney(1245000)).toBe('₹12.5k');
    expect(formatClock(1500)).toBe('25:00');
    expect(percentChange(150, 100)).toBe(50);
    expect(percentChange(5, 0)).toBeNull();
  });
});

describe('focus analytics', () => {
  const sessions: FocusSession[] = [
    { id: '1', label: 'a', startedAt: at(today, 9), durationSec: 1500 },
    { id: '2', label: 'b', startedAt: at(today, 10), durationSec: 3000 },
    { id: '3', label: 'c', startedAt: at(addDays(today, -1), 9), durationSec: 1500 },
    { id: '4', label: 'd', startedAt: at(addDays(today, -2), 20), durationSec: 600 },
  ];
  it('sums minutes per day', () => expect(focusSeries(sessions, 3, today).map((d) => d.minutes)).toEqual([10, 25, 75]));
  it('finds the strongest window, or null with too little data', () => {
    expect(bestFocusWindow(sessions, 14, today)?.startHour).toBe(9);
    expect(bestFocusWindow(sessions.slice(0, 2), 14, today)).toBeNull();
  });
});

describe('habits, tasks, money', () => {
  const habit: Habit = { id: 'h', name: 'x', area: 'Health', minutes: 5, createdAt: '', log: [addDays(today, -3), addDays(today, -2), addDays(today, -1)] };
  it('counts streaks from today or yesterday', () => {
    expect(habitStreak(habit, today)).toBe(3);
    expect(habitStreak({ ...habit, log: [...habit.log, today] }, today)).toBe(4);
    expect(habitStreak({ ...habit, log: [addDays(today, -5)] }, today)).toBe(0);
  });
  it('gives null for life areas without habits', () => {
    const s = areaScores([habit], today);
    expect(s.Health).not.toBeNull();
    expect(s.Money).toBeNull();
  });
  it('includes overdue open tasks and today’s completions only', () => {
    const base = { project: '', time: null, priority: 'Low', createdAt: '' } as const;
    const tasks: Task[] = [
      { ...base, id: 'a', title: 'overdue', due: addDays(today, -2), done: false, completedAt: null },
      { ...base, id: 'b', title: 'future', due: addDays(today, 2), done: false, completedAt: null },
      { ...base, id: 'c', title: 'done today', due: null, done: true, completedAt: at(today, 8) },
    ];
    expect(tasksForDay(tasks, today).map((t) => t.id)).toEqual(['a', 'c']);
  });
  it('totals a month exactly in minor units', () => {
    const tx: Transaction[] = [
      { id: '1', title: 'pay', category: 'Salary', amountMinor: 1000010, kind: 'income', date: '2026-12-01', createdAt: '' },
      { id: '2', title: 'food', category: 'Food', amountMinor: 33333, kind: 'expense', date: '2026-12-02', createdAt: '' },
      { id: '3', title: 'old', category: 'Food', amountMinor: 99999, kind: 'expense', date: '2026-11-30', createdAt: '' },
    ];
    expect(monthTotals(tx, '2026-12')).toEqual({ month: '2026-12', income: 1000010, expense: 33333, net: 966677 });
  });
  it('escapes CSV fields', () => expect(toCsv([['a,b', 'say "hi"']])).toBe('"a,b","say ""hi"""'));
});

describe('sample data', () => {
  it('starts a new workspace without fabricated records', () => {
    expect(createEmptyData()).toMatchObject({
      tasks: [],
      habits: [],
      inbox: [],
      transactions: [],
      sessions: [],
      notes: [],
      isSample: false,
    });
  });

  it('never contains future sessions or future-dated transactions', () => {
    const now = new Date(2026, 11, 4, 8, 30);
    const d = createSampleData(now);
    expect(d.sessions.every((s) => new Date(s.startedAt).getTime() + s.durationSec * 1000 <= now.getTime())).toBe(true);
    expect(d.transactions.every((t) => t.date <= '2026-12-04')).toBe(true);
    expect(d.isSample).toBe(true);
  });
});
