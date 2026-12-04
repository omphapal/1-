import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { addDays, dayKey, lastNDays } from './lib/date';
import { uid } from './lib/format';

/* ------------------------------------------------------------------ types */
export type LifeArea = 'Health' | 'Money' | 'Skills' | 'People' | 'Meaning';
export const LIFE_AREAS: LifeArea[] = ['Health', 'Money', 'Skills', 'People', 'Meaning'];
export const AREA_COLORS: Record<LifeArea, string> = { Health: '#83b7a7', Money: '#d7b66f', Skills: '#9b98d4', People: '#d69b88', Meaning: '#91a8c8' };

export type Priority = 'High' | 'Medium' | 'Low';
export interface Task { id: string; title: string; project: string; due: string | null; time: string | null; priority: Priority; done: boolean; createdAt: string; completedAt: string | null }
export interface Habit { id: string; name: string; area: LifeArea; minutes: number; log: string[]; createdAt: string }
export type InboxType = 'Idea' | 'Link' | 'Reminder' | 'Note';
export const INBOX_TYPES: InboxType[] = ['Idea', 'Link', 'Reminder', 'Note'];
export interface InboxItem { id: string; title: string; type: InboxType; createdAt: string; important: boolean; archived: boolean }
export type TxKind = 'income' | 'expense';
export const EXPENSE_CATEGORIES = ['Food', 'Bills', 'Transport', 'Learning', 'Health', 'Shopping', 'Other'] as const;
export const INCOME_CATEGORIES = ['Salary', 'Freelance', 'Other income'] as const;
export interface Transaction { id: string; title: string; category: string; amountMinor: number; kind: TxKind; date: string; createdAt: string }
export interface FocusSession { id: string; label: string; startedAt: string; durationSec: number }
export interface Note { id: string; title: string; content: string; createdAt: string; updatedAt: string }

export type TimerMode = 'focus' | 'short' | 'long';
export const TIMER_DURATIONS: Record<TimerMode, number> = { focus: 25 * 60, short: 5 * 60, long: 15 * 60 };
export interface TimerState {
  mode: TimerMode;
  durationSec: number;
  remainingSec: number;
  /** Epoch ms when the running timer ends; null when paused/idle. Survives reloads and background tabs. */
  endsAt: number | null;
}

export interface AppData {
  tasks: Task[]; habits: Habit[]; inbox: InboxItem[]; transactions: Transaction[]; sessions: FocusSession[]; notes: Note[];
  timer: TimerState; isSample: boolean;
}

export type NewTask = { title: string; priority?: Priority; due?: string | null; time?: string | null; project?: string };
export type NewTransaction = { title: string; amountMinor: number; kind: TxKind; category?: string; date?: string };

interface Actions {
  addTask: (input: NewTask) => void;
  toggleTask: (id: string) => void;
  deleteTask: (id: string) => void;
  addHabit: (name: string, area: LifeArea, minutes: number) => void;
  toggleHabit: (id: string, day?: string) => void;
  deleteHabit: (id: string) => void;
  addInbox: (title: string, type?: InboxType) => void;
  toggleInboxImportant: (id: string) => void;
  archiveInbox: (id: string) => void;
  deleteInbox: (id: string) => void;
  addTransaction: (input: NewTransaction) => void;
  deleteTransaction: (id: string) => void;
  addNote: () => Note;
  updateNote: (id: string, changes: Partial<Pick<Note, 'title' | 'content'>>) => void;
  deleteNote: (id: string) => void;
  startTimer: () => void;
  pauseTimer: () => void;
  resetTimer: () => void;
  setTimerMode: (mode: TimerMode) => void;
  /** Called when the running timer reaches zero. Returns the logged focus session, if any. */
  completeTimer: () => FocusSession | null;
  loadSample: () => void;
  clearAll: () => void;
}
export type AppState = AppData & Actions;

/* ------------------------------------------------------------------- seed */
const at = (key: string, hour: number, minute = 0) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, hour, minute).toISOString();
};
const idleTimer = (mode: TimerMode = 'focus'): TimerState => ({ mode, durationSec: TIMER_DURATIONS[mode], remainingSec: TIMER_DURATIONS[mode], endsAt: null });

export function createEmptyData(): AppData {
  return { tasks: [], habits: [], inbox: [], transactions: [], sessions: [], notes: [], timer: idleTimer(), isSample: false };
}

/** Sample data is generated relative to "now" and clearly labelled in the UI; clear it in Settings-like controls. */
export function createSampleData(now: Date = new Date()): AppData {
  const today = dayKey(now);
  const nowMs = now.getTime();
  let seed = 42;
  const rand = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };

  const sessions: FocusSession[] = [];
  const labels = ['Java collections revision', 'OnePercent OS UI', 'DSA — arrays', 'Spring Security course', 'Portfolio write-up'];
  for (const key of lastNDays(21, today)) {
    [9, 10, 14, 16, 20].forEach((hour, i) => {
      if (rand() > (hour < 12 ? 0.78 : 0.4)) return;
      const startedAt = at(key, hour, Math.floor(rand() * 30));
      const durationSec = ((i < 2 ? 50 : 25) - Math.floor(rand() * 6)) * 60;
      if (new Date(startedAt).getTime() + durationSec * 1000 > nowMs) return; // never in the future
      sessions.push({ id: `s-${key}-${hour}`, label: labels[Math.floor(rand() * labels.length)], startedAt, durationSec });
    });
  }

  const log = (rate: number, includeToday: boolean) =>
    lastNDays(21, addDays(today, -1)).filter(() => rand() < rate).concat(includeToday ? [today] : []);
  const created = at(addDays(today, -30), 9);
  const habits: Habit[] = [
    { id: 'h-move', name: 'Morning movement', area: 'Health', minutes: 20, log: log(0.8, true), createdAt: created },
    { id: 'h-deep', name: 'Deep work session', area: 'Skills', minutes: 90, log: log(0.85, true), createdAt: created },
    { id: 'h-read', name: 'Read 10 pages', area: 'Meaning', minutes: 15, log: log(0.6, false), createdAt: created },
    { id: 'h-money', name: 'Track every expense', area: 'Money', minutes: 2, log: log(0.7, false), createdAt: created },
    { id: 'h-people', name: 'Reach out to someone', area: 'People', minutes: 10, log: log(0.45, false), createdAt: created },
  ];

  const mk = (title: string, project: string, priority: Priority, due: string | null, time: string | null, done = false): Task => ({
    id: uid(), title, project, priority, due, time, done, createdAt: at(addDays(today, -2), 9),
    completedAt: done ? at(today, Math.min(now.getHours(), 8), 0) : null,
  });
  const tasks: Task[] = [
    mk('Complete Java collections revision', 'Career acceleration', 'High', today, '09:30'),
    mk('Ship dashboard responsive pass', 'OnePercent OS', 'High', today, '11:00', true),
    mk('Solve 2 array problems', 'DSA practice', 'Medium', today, '14:00'),
    mk('Follow up with recruiter', 'Job search', 'Low', addDays(today, 1), '16:30'),
  ];

  const inbox: InboxItem[] = [
    { id: uid(), title: 'Spring Boot security playlist', type: 'Link', createdAt: new Date(nowMs - 12 * 60000).toISOString(), important: true, archived: false },
    { id: uid(), title: 'Frontend inspiration — editorial dashboard', type: 'Idea', createdAt: new Date(nowMs - 3600000).toISOString(), important: false, archived: false },
    { id: uid(), title: 'Follow up after technical round', type: 'Reminder', createdAt: new Date(nowMs - 26 * 3600000).toISOString(), important: true, archived: false },
  ];

  const transactions: Transaction[] = [];
  const thisMonth = dayKey(now).slice(0, 7);
  for (let back = 3; back >= 0; back--) {
    const first = new Date(now.getFullYear(), now.getMonth() - back, 1);
    const month = `${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, '0')}`;
    const push = (title: string, category: string, rupees: number, kind: TxKind, d: number) => {
      const date = `${month}-${String(d).padStart(2, '0')}`;
      if (month === thisMonth && date > today) return;
      transactions.push({ id: uid(), title, category, amountMinor: Math.round(rupees * 100), kind, date, createdAt: at(date, 12) });
    };
    push('Monthly stipend', 'Salary', 45000, 'income', 1);
    push('Freelance landing page', 'Freelance', 6000 + Math.round(rand() * 9000), 'income', 12);
    push('Rent share', 'Bills', 9000, 'expense', 2);
    push('Internet bill', 'Bills', 799, 'expense', 5);
    push('Groceries', 'Food', 2200 + Math.round(rand() * 1200), 'expense', 8);
    push('Online course', 'Learning', 1499, 'expense', 14);
    push('Transport pass', 'Transport', 900, 'expense', 3);
    push('Eating out', 'Food', 800 + Math.round(rand() * 900), 'expense', 18);
  }

  return { tasks, habits, inbox, transactions, sessions, notes: [], timer: idleTimer(), isSample: true };
}

/* ------------------------------------------------------------------ store */
const nowIso = () => new Date().toISOString();

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      ...createEmptyData(),

      addTask: ({ title, priority = 'Medium', due = dayKey(), time = null, project = 'Personal' }) =>
        set((s) => ({ tasks: [{ id: uid(), title, priority, due, time, project, done: false, createdAt: nowIso(), completedAt: null }, ...s.tasks] })),
      toggleTask: (id) =>
        set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? { ...t, done: !t.done, completedAt: t.done ? null : nowIso() } : t)) })),
      deleteTask: (id) => set((s) => ({ tasks: s.tasks.filter((t) => t.id !== id) })),

      addHabit: (name, area, minutes) => set((s) => ({ habits: [...s.habits, { id: uid(), name, area, minutes, log: [], createdAt: nowIso() }] })),
      toggleHabit: (id, day = dayKey()) =>
        set((s) => ({ habits: s.habits.map((h) => (h.id === id ? { ...h, log: h.log.includes(day) ? h.log.filter((d) => d !== day) : [...h.log, day] } : h)) })),
      deleteHabit: (id) => set((s) => ({ habits: s.habits.filter((h) => h.id !== id) })),

      addInbox: (title, type = 'Idea') => set((s) => ({ inbox: [{ id: uid(), title, type, createdAt: nowIso(), important: false, archived: false }, ...s.inbox] })),
      toggleInboxImportant: (id) => set((s) => ({ inbox: s.inbox.map((i) => (i.id === id ? { ...i, important: !i.important } : i)) })),
      archiveInbox: (id) => set((s) => ({ inbox: s.inbox.map((i) => (i.id === id ? { ...i, archived: !i.archived } : i)) })),
      deleteInbox: (id) => set((s) => ({ inbox: s.inbox.filter((i) => i.id !== id) })),

      addTransaction: ({ title, amountMinor, kind, category, date = dayKey() }) =>
        set((s) => ({
          transactions: [{ id: uid(), title, amountMinor, kind, date, createdAt: nowIso(), category: category ?? (kind === 'income' ? 'Other income' : 'Other') }, ...s.transactions],
        })),
      deleteTransaction: (id) => set((s) => ({ transactions: s.transactions.filter((t) => t.id !== id) })),

      addNote: () => {
        const now = nowIso();
        const note: Note = { id: uid(), title: 'Untitled note', content: '', createdAt: now, updatedAt: now };
        set((s) => ({ notes: [note, ...s.notes] }));
        return note;
      },
      updateNote: (id, changes) => set((s) => ({
        notes: s.notes.map((note) => note.id === id ? { ...note, ...changes, updatedAt: nowIso() } : note),
      })),
      deleteNote: (id) => set((s) => ({ notes: s.notes.filter((note) => note.id !== id) })),

      startTimer: () => {
        const { timer } = get();
        if (timer.endsAt) return;
        const remaining = timer.remainingSec > 0 ? timer.remainingSec : timer.durationSec;
        set({ timer: { ...timer, remainingSec: remaining, endsAt: Date.now() + remaining * 1000 } });
      },
      pauseTimer: () => {
        const { timer } = get();
        if (!timer.endsAt) return;
        set({ timer: { ...timer, remainingSec: Math.max(0, Math.ceil((timer.endsAt - Date.now()) / 1000)), endsAt: null } });
      },
      resetTimer: () => set((s) => ({ timer: idleTimer(s.timer.mode) })),
      setTimerMode: (mode) => set({ timer: idleTimer(mode) }),
      completeTimer: () => {
        const { timer } = get();
        let session: FocusSession | null = null;
        if (timer.mode === 'focus') {
          session = { id: uid(), label: 'Deep focus', startedAt: new Date(Date.now() - timer.durationSec * 1000).toISOString(), durationSec: timer.durationSec };
        }
        set((s) => ({ sessions: session ? [...s.sessions, session] : s.sessions, timer: idleTimer(timer.mode === 'focus' ? 'short' : 'focus') }));
        return session;
      },

      loadSample: () => set({ ...createSampleData() }),
      clearAll: () => set({ ...createEmptyData() }),
    }),
    {
      name: 'onepercent-os-v2',
      version: 4,
      migrate: (persistedState, version) => {
        if (version < 3 && persistedState && typeof persistedState === 'object' && 'isSample' in persistedState && persistedState.isSample === true) {
          return createEmptyData();
        }
        if (persistedState && typeof persistedState === 'object' && !('notes' in persistedState)) {
          return { ...persistedState, notes: [] };
        }
        return persistedState as AppData;
      },
      partialize: (s) => ({ tasks: s.tasks, habits: s.habits, inbox: s.inbox, transactions: s.transactions, sessions: s.sessions, notes: s.notes, timer: s.timer, isSample: s.isSample }),
    },
  ),
);

/* ------------------------------------------------------------ preferences */
interface PrefsState { dark: boolean; collapsed: boolean; setDark: (v: boolean) => void; setCollapsed: (v: boolean) => void }
export const usePrefs = create<PrefsState>()(
  persist(
    (set) => ({ dark: true, collapsed: false, setDark: (dark) => set({ dark }), setCollapsed: (collapsed) => set({ collapsed }) }),
    { name: 'onepercent-prefs-v1' },
  ),
);
