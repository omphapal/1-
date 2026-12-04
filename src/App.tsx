import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import {
  Activity, AlarmClock, ArrowDownRight, ArrowRight, ArrowUpRight, Bell, BookOpen, BrainCircuit, BriefcaseBusiness, CalendarDays, Check, CheckCheck,
  ChevronDown, ChevronLeft, ChevronRight, Clock3, Compass, CreditCard, FileText, Flame, FolderKanban, Github, Goal, Grid2X2,
  HeartPulse, Inbox, LayoutDashboard, Lightbulb, ListChecks, MessageSquareText, MoreHorizontal, Plus, Search, Settings,
  Sparkles, Target, Timer, TrendingUp, Wallet, X, Zap, BookMarked,
  Briefcase, CalendarCheck, ClipboardList, Download, ExternalLink, Flag, GraduationCap, Handshake, Layers3, Moon, Play, Pause, RotateCcw, ShieldCheck, SlidersHorizontal, Smile, Sun, Users,
  Video, WandSparkles, Workflow, CircleDollarSign, Code, LogOut, Trash2, type LucideIcon,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import HeroVisual from './components/HeroVisual';
import Sparkline from './components/Sparkline';
import { useAppStore, usePrefs, AREA_COLORS, LIFE_AREAS, EXPENSE_CATEGORIES, INCOME_CATEGORIES, INBOX_TYPES } from './store';
import type { InboxType, LifeArea, Task } from './store';
import { addDays, dayKey, friendlyDay, lastNDays, monthShort, parseDayKey, weekdayShort } from './lib/date';
import { formatClock, formatClockTime, formatCompactMoney, formatDuration, formatMoney, formatRelative, percentChange, rupeesToMinor } from './lib/format';
import { downloadFile, useNow } from './lib/hooks';
import { apiEnabled, checkSession, loadWorkspace, login, logout, saveWorkspace, UnauthorizedError } from './lib/api';
import {
  areaScores, bestFocusWindow, focusMinutesOn, focusSeries, habitRateSeries, habitStreak, monthTotals, monthlySeries,
  sessionsOn, spendingByCategory, tasksCompletedOn, tasksForDay, toCsv,
} from './lib/stats';
import './styles.css';

gsap.registerPlugin(ScrollTrigger);

type NavItem = { id: string; label: string; icon: LucideIcon; badge?: string };
type NavGroup = { label: string; items: NavItem[] };
type SyncStatus = 'local' | 'loading' | 'connected' | 'saving' | 'error';

const navGroups: NavGroup[] = [
  { label: 'WORKSPACE', items: [
    { id: 'Today', label: 'Today', icon: LayoutDashboard },
    { id: 'Assistant', label: 'AI Assistant', icon: BrainCircuit },
    { id: 'Inbox', label: 'Universal inbox', icon: Inbox },
    { id: 'Calendar', label: 'Calendar', icon: CalendarDays },
  ] },
  { label: 'PERSONAL SYSTEM', items: [
    { id: 'Goals', label: 'Goals & vision', icon: Goal },
    { id: 'Tasks', label: 'Tasks & projects', icon: ListChecks },
    { id: 'Focus', label: 'Focus studio', icon: Timer },
    { id: 'Habits', label: 'Habits & routines', icon: Activity },
    { id: 'Journal', label: 'Journal', icon: BookOpen },
  ] },
  { label: 'GROWTH & WORK', items: [
    { id: 'Money', label: 'Money manager', icon: Wallet },
    { id: 'Career', label: 'Career & jobs', icon: BriefcaseBusiness },
    { id: 'Freelance', label: 'Freelance studio', icon: Handshake },
    { id: 'Learning', label: 'Learning hub', icon: GraduationCap },
    { id: 'Coding', label: 'Coding practice', icon: Code },
    { id: 'GitHub', label: 'GitHub studio', icon: Github },
    { id: 'Knowledge', label: 'Knowledge brain', icon: Layers3 },
    { id: 'Content', label: 'Content studio', icon: WandSparkles },
  ] },
  { label: 'INTELLIGENCE', items: [
    { id: 'Automation', label: 'Automation', icon: Workflow },
    { id: 'Reports', label: 'Reports & insights', icon: TrendingUp },
    { id: 'People', label: 'People & network', icon: Users },
    { id: 'Life admin', label: 'Life admin', icon: ClipboardList },
  ] },
];

const pageDescriptions: Record<string, { eyebrow: string; title: string; description: string; icon: LucideIcon }> = {
  Assistant: { eyebrow: 'YOUR THINKING PARTNER', title: 'Personal assistant', description: 'Turn your real activity into a clearer next move.', icon: BrainCircuit },
  Inbox: { eyebrow: 'CAPTURE · CLARIFY · COMMIT', title: 'Universal inbox', description: 'Everything worth remembering, in one calm place.', icon: Inbox },
  Calendar: { eyebrow: 'TIME IS YOUR MOST VALUABLE ASSET', title: 'Your calendar', description: 'Make room for the work and life that matter.', icon: CalendarDays },
  Goals: { eyebrow: 'DIRECTION BEFORE SPEED', title: 'Goals & vision', description: 'Translate your long-term direction into achievable steps.', icon: Goal },
  Tasks: { eyebrow: 'MAKE PROGRESS VISIBLE', title: 'Tasks & projects', description: 'A clear view of commitments, priorities and delivery.', icon: ListChecks },
  Focus: { eyebrow: 'PROTECT YOUR ATTENTION', title: 'Focus studio', description: 'Create space for meaningful, uninterrupted work.', icon: Timer },
  Habits: { eyebrow: 'SMALL ACTIONS · COMPOUNDING RESULTS', title: 'Habits & routines', description: 'Build consistency without turning life into a checklist.', icon: Activity },
  Journal: { eyebrow: 'NOTICE WHAT IS HAPPENING', title: 'Personal journal', description: 'Reflect, learn and keep a record of your days.', icon: BookOpen },
  Money: { eyebrow: 'KNOW WHERE YOUR MONEY GOES', title: 'Money manager', description: 'A clearer picture of cash flow, spending and savings.', icon: Wallet },
  Career: { eyebrow: 'MAKE YOUR NEXT MOVE COUNT', title: 'Career command centre', description: 'Keep opportunities, applications and preparation connected.', icon: BriefcaseBusiness },
  Freelance: { eyebrow: 'FROM LEAD TO PAID PROJECT', title: 'Freelance studio', description: 'Manage client relationships, delivery and business health.', icon: Handshake },
  Learning: { eyebrow: 'LEARN · PRACTISE · REMEMBER', title: 'Learning hub', description: 'Bring videos, books, notes and practical exercises together.', icon: GraduationCap },
  Coding: { eyebrow: 'PRACTICE WITH PURPOSE', title: 'Coding practice', description: 'Track problems, patterns, mistakes and improvement.', icon: Code },
  GitHub: { eyebrow: 'PROOF OF YOUR WORK', title: 'GitHub studio', description: 'Connect what you learn with what you build and publish.', icon: Github },
  Knowledge: { eyebrow: 'YOUR SECOND BRAIN', title: 'Knowledge brain', description: 'Connect notes, documents, ideas and useful discoveries.', icon: Layers3 },
  Content: { eyebrow: 'MAKE IDEAS REAL', title: 'Content studio', description: 'Research, write, plan and publish with intention.', icon: WandSparkles },
  Automation: { eyebrow: 'LET SYSTEMS HANDLE REPETITION', title: 'Automation studio', description: 'Design workflows that connect your personal operating system.', icon: Workflow },
  Reports: { eyebrow: 'THE REALITY, NOT THE STORY', title: 'Reports & insights', description: 'Understand patterns across your time, money and effort.', icon: TrendingUp },
  People: { eyebrow: 'RELATIONSHIPS ARE PART OF THE SYSTEM', title: 'People & network', description: 'Keep important connections warm and thoughtful.', icon: Users },
  'Life admin': { eyebrow: 'KEEP THE SMALL THINGS IN ORDER', title: 'Life administration', description: 'Bills, renewals, documents and responsibilities in one place.', icon: ClipboardList },
};

function Sidebar({ active, onNavigate, collapsed, setCollapsed }: { active: string; onNavigate: (page: string) => void; collapsed: boolean; setCollapsed: (value: boolean) => void }) {
  const inboxCount = useAppStore((s) => s.inbox.filter((i) => !i.archived).length);
  return (
    <aside className={`sidebar ${collapsed ? 'sidebar-collapsed' : ''}`}>
      <div className="brand-row">
        <div className="brand-mark"><span>1</span><i /></div>
        {!collapsed && <div className="brand-type"><strong>onepercent<span>.</span></strong><small>PERSONAL OPERATING SYSTEM</small></div>}
        <button className="icon-button sidebar-collapse" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!collapsed}><ChevronLeft size={15} /></button>
      </div>
      <div className="profile-mini">
        <div className="avatar">OP</div>
        {!collapsed && <div className="profile-copy"><strong>Omkar Phapal</strong><span>Personal workspace <i className="online-dot" /></span></div>}
        {!collapsed && <MoreHorizontal size={17} className="muted-icon" />}
      </div>
      <nav className="side-nav">
        {navGroups.map((group) => (
          <div className="nav-group" key={group.label}>
            {!collapsed && <div className="nav-group-label">{group.label}</div>}
            {group.items.map((item) => {
              const Icon = item.icon;
              return <button key={item.id} className={`nav-item ${active === item.id ? 'active' : ''}`} onClick={() => onNavigate(item.id)} title={collapsed ? item.label : undefined} aria-current={active === item.id ? 'page' : undefined}>
                <Icon size={17} strokeWidth={1.8} />
                {!collapsed && <span>{item.label}</span>}
                {!collapsed && item.id === 'Inbox' && inboxCount > 0 && <small className="nav-badge">{inboxCount}</small>}
              </button>;
            })}
          </div>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <div className="upgrade-card">
          <div className="upgrade-orb"><Sparkles size={14} /></div>
          {!collapsed && <><strong>Your next 1% starts here.</strong><span>Review your week and reset your focus.</span><button onClick={() => onNavigate('Reports')}>Open weekly review <ArrowUpRight size={13} /></button></>}
        </div>
        <button className={`nav-item ${active === 'Settings' ? 'active' : ''}`} onClick={() => onNavigate('Settings')}><Settings size={17}/>{!collapsed && <span>Settings</span>}</button>
        {!collapsed && <div className="sidebar-foot"><span>ONEPERCENT OS</span><span>PREVIEW 0.2.0</span></div>}
      </div>
    </aside>
  );
}

function Topbar({ onCommand, onQuickAdd, onNotifications, onLogout, dark, setDark, title, syncStatus }: { onCommand: () => void; onQuickAdd: () => void; onNotifications: () => void; onLogout: () => void; dark: boolean; setDark: (value: boolean) => void; title: string; syncStatus: SyncStatus }) {
  const isSample = useAppStore((s) => s.isSample);
  const unread = useNotifications().length;
  const statusLabel = syncStatus === 'connected' ? 'API CONNECTED' : syncStatus === 'saving' ? 'SAVING' : syncStatus === 'error' ? 'SYNC ERROR' : 'SAVED LOCALLY';
  return (
    <header className="topbar">
      <div className="topbar-left"><div className="breadcrumb"><span>Workspace</span><ChevronRight size={13}/><strong>{title}</strong></div><span className="environment-pill" title={isSample ? 'Showing sample data — clear it in Settings' : apiEnabled ? 'Data is saved by the workspace API' : 'Data is saved in this browser'}><i/> {isSample ? 'SAMPLE DATA' : statusLabel}</span></div>
      <div className="topbar-actions">
        <button className="search-trigger" onClick={onCommand} aria-label="Open command palette"><Search size={15}/><span>Search anything...</span><kbd>CTRL K</kbd></button>
        <button className="icon-button theme-toggle" onClick={() => setDark(!dark)} aria-label={`Switch to ${dark ? "light" : "dark"} theme`}>{dark ? <Sun size={17}/> : <Moon size={17}/>}</button>
        <button className="icon-button notification-button" onClick={onNotifications} aria-label={`Notifications${unread ? ` (${unread})` : ''}`}><Bell size={17}/>{unread > 0 && <i/>}</button>
        {apiEnabled && <button className="icon-button" onClick={onLogout} aria-label="Sign out" title="Sign out"><LogOut size={16}/></button>}
        <button className="top-add" onClick={onQuickAdd}><Plus size={16}/><span>Quick add</span></button>
      </div>
    </header>
  );
}

function MiniStat({ label, value, change, positive, icon: Icon, data, color }: { label: string; value: string; change: string; positive: boolean; icon: LucideIcon; data: number[]; color: string }) {
  return <motion.div className="stat-card" whileHover={{ y: -3 }} transition={{ duration: 0.2 }}>
    <div className="stat-top"><span>{label}</span><div className="stat-icon" style={{ color }}><Icon size={16}/></div></div>
    <div className="stat-value-row"><strong>{value}</strong><span className={`stat-change ${positive ? 'positive' : 'negative'}`}>{positive ? <ArrowUpRight size={12}/> : <ArrowDownRight size={12}/>} {change}</span></div>
    <Sparkline values={data} color={color} height={38} fill />
  </motion.div>;
}

function WeekActivityChart({ week, today }: { week: { day: string; minutes: number }[]; today: string }) {
  const peak = Math.max(60, ...week.map((w) => w.minutes));
  const top = Math.ceil(peak / 120) * 2; // axis top in hours, multiple of 2
  const labels = [top, top * 0.75, top * 0.5, top * 0.25, 0].map((h) => `${Number.isInteger(h) ? h : h.toFixed(1)}h`);
  return <div className="week-chart" role="img" aria-label={`Focus minutes per day: ${week.map((w) => `${weekdayShort(w.day)} ${w.minutes}`).join(', ')}`}>
    <div className="chart-y-labels">{labels.map((l, i) => <span key={i}>{l}</span>)}</div>
    <div className="chart-main">
      <div className="chart-grid"><i/><i/><i/><i/><i/></div>
      <div className="bar-row">{week.map((w) => <div className="bar-col" key={w.day}><div className={`chart-bar ${w.day === today ? 'bar-highlight' : ''}`} style={{ height: `${Math.max(2, (w.minutes / 60 / top) * 100)}%` }}><span>{(w.minutes / 60).toFixed(1)}h</span></div><small>{weekdayShort(w.day)}</small></div>)}</div>
    </div>
  </div>;
}

function ProgressRing({ percent, size = 76, stroke = 6, color = '#c8a667' }: { percent: number | null; size?: number; stroke?: number; color?: string }) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const p = percent ?? 0;
  return <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="progress-ring" role="img" aria-label={percent === null ? 'No data yet' : `${p}%`}>
    <circle cx={size/2} cy={size/2} r={radius} stroke="rgba(255,255,255,.09)" strokeWidth={stroke} fill="none" />
    <circle cx={size/2} cy={size/2} r={radius} stroke={color} strokeWidth={stroke} strokeLinecap="round" fill="none" strokeDasharray={circumference} strokeDashoffset={circumference * (1 - p / 100)} transform={`rotate(-90 ${size/2} ${size/2})`} />
    <text x="50%" y="52%" dominantBaseline="middle" textAnchor="middle" className="ring-text">{percent === null ? '—' : `${p}%`}</text>
  </svg>;
}

const AREA_ORDER = LIFE_AREAS;

function Dashboard({ onNavigate, onQuickAdd }: { onNavigate: (page: string) => void; onQuickAdd: () => void }) {
  const now = useNow();
  const today = dayKey(now);
  const yesterday = addDays(today, -1);
  const { tasks, habits, sessions, transactions, isSample } = useAppStore();
  const toggleTask = useAppStore((s) => s.toggleTask);
  const toggleHabit = useAppStore((s) => s.toggleHabit);
  const greeting = now.getHours() < 12 ? 'Good morning' : now.getHours() < 17 ? 'Good afternoon' : 'Good evening';

  const parallaxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!parallaxRef.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.to('.parallax-glow', { yPercent: -16, ease: 'none', scrollTrigger: { trigger: parallaxRef.current, start: 'top top', end: 'bottom top', scrub: 0.8 } });
    }, parallaxRef);
    return () => ctx.revert();
  }, []);

  const d = useMemo(() => {
    const focusToday = focusMinutesOn(sessions, today);
    const focusYesterday = focusMinutesOn(sessions, yesterday);
    const week = focusSeries(sessions, 7, today);
    const prevWeek = focusSeries(sessions, 7, addDays(today, -7));
    const weekTotal = week.reduce((a, x) => a + x.minutes, 0);
    const prevTotal = prevWeek.reduce((a, x) => a + x.minutes, 0);
    const dayTasks = tasksForDay(tasks, today);
    const doneToday = tasksCompletedOn(tasks, today);
    const month = dayKey(now).slice(0, 7);
    const months = monthlySeries(transactions, 3, now);
    const scores = areaScores(habits, today);
    const scored = AREA_ORDER.map((a) => scores[a]).filter((v): v is number => v !== null);
    const balance = scored.length ? Math.round(scored.reduce((a, b) => a + b, 0) / scored.length) : null;
    const ranked = AREA_ORDER.filter((a) => scores[a] !== null).sort((a, b) => (scores[b] ?? 0) - (scores[a] ?? 0));
    const rate7 = habitRateSeries(habits, 7, today);
    const consistency = rate7.length ? Math.round(rate7.reduce((a, b) => a + b, 0) / rate7.length) : 0;
    const bestStreak = habits.reduce((m, h) => Math.max(m, habitStreak(h, today)), 0);
    const timeline = [
      ...sessionsOn(sessions, today).map((s) => ({ at: s.startedAt, title: 'Focus session completed', desc: `${s.label} · ${formatDuration(s.durationSec / 60)}`, icon: BrainCircuit, color: 'gold' })),
      ...tasks.filter((t) => t.done && t.completedAt && t.completedAt.slice(0, 10) >= today.slice(0, 10) && dayKey(new Date(t.completedAt)) === today).map((t) => ({ at: t.completedAt as string, title: 'Task completed', desc: t.title, icon: CheckCheck, color: 'teal' })),
      ...transactions.filter((t) => t.date === today).map((t) => ({ at: t.createdAt, title: t.kind === 'income' ? 'Income recorded' : 'Expense recorded', desc: `${t.title} · ${formatMoney(t.amountMinor)}`, icon: Wallet, color: 'coral' })),
    ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 4);
    return {
      focusToday, focusYesterday, week, weekTotal, prevTotal, dayTasks, doneToday, scores, balance, ranked, consistency, bestStreak, timeline,
      thisMonth: monthTotals(transactions, month), prevMonth: monthTotals(transactions, months[months.length - 2].month), months,
      best: bestFocusWindow(sessions, 14, today),
      focusSpark: focusSeries(sessions, 9, today).map((x) => x.minutes),
      taskSpark: lastNDays(9, today).map((k) => tasksCompletedOn(tasks, k)),
      habitSpark: habitRateSeries(habits, 9, today),
      saveSpark: monthlySeries(transactions, 6, now).map((m) => m.net / 100),
    };
  }, [sessions, tasks, habits, transactions, today, yesterday, now]);

  const habitsDone = habits.filter((h) => h.log.includes(today)).length;
  const monthName = monthShort(dayKey(now).slice(0, 7));
  const hour = (h: number) => `${((h + 11) % 12) + 1}:00 ${h < 12 ? 'AM' : 'PM'}`;
  const maxBar = Math.max(1, ...d.months.flatMap((m) => [m.income, m.expense]));

  return (
    <div className="page-content dashboard-page" ref={parallaxRef}>
      <div className="dashboard-hero">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-line"/>{now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).toUpperCase()}</div>
          <h1>{greeting},<br/><em>Omkar.</em></h1>
          <p>Make today count. Focus on what moves you forward, and let the small wins compound.</p>
          <div className="hero-cta-row"><button className="primary-button" onClick={onQuickAdd}><Plus size={16}/> Capture a thought</button><button className="text-button" onClick={() => onNavigate('Reports')}>View reality review <ArrowRight size={15}/></button></div>
          <div className="hero-footnote"><span className="pulse-dot"/> <span>{isSample ? 'SHOWING SAMPLE DATA' : 'YOUR DATA, SAVED IN THIS WORKSPACE'}</span><b>{d.bestStreak ? `${d.bestStreak}-DAY STREAK` : 'DAY ONE'}</b></div>
        </div>
        <div className="hero-visual">
          <div className="parallax-glow" />
          {d.ranked[0] && <div className="orbit-caption orbit-caption-one"><span className="orbit-dot gold"/> {d.ranked[0].toUpperCase()} <b>{d.scores[d.ranked[0]]}%</b></div>}
          {d.ranked.length > 1 && <div className="orbit-caption orbit-caption-two"><span className="orbit-dot teal"/> {d.ranked[d.ranked.length - 1].toUpperCase()} <b>{d.scores[d.ranked[d.ranked.length - 1]]}%</b></div>}
          <HeroVisual scores={d.scores} />
          <div className="orbit-center-label"><span>YOUR CONSISTENCY</span><strong>{d.consistency}<span>%</span></strong><small>HABITS · LAST 7 DAYS</small></div>
          <div className="orbit-bottom-caption">THE ORBIT OF PROGRESS <span>— 05 DIMENSIONS</span></div>
        </div>
      </div>

      <div className="section-heading-row"><div><div className="eyebrow small">YOUR SIGNALS</div><h2>Today at a glance</h2></div><button className="link-button" onClick={() => onNavigate('Reports')}>Full analytics <ArrowUpRight size={14}/></button></div>
      <div className="stats-grid">
        <MiniStat label="FOCUS TIME" value={formatDuration(d.focusToday)} change={d.focusYesterday ? `${Math.abs(percentChange(d.focusToday, d.focusYesterday) ?? 0)}%` : 'new'} positive={d.focusToday >= d.focusYesterday} icon={Clock3} data={d.focusSpark} color="#c9a765"/>
        <MiniStat label="TASKS DONE TODAY" value={`${d.doneToday}/${d.dayTasks.length}`} change={d.dayTasks.length - d.doneToday ? `${d.dayTasks.length - d.doneToday} left` : 'all clear'} positive icon={CheckCheck} data={d.taskSpark} color="#8bb8a8"/>
        <MiniStat label="HABITS TODAY" value={`${habitsDone}/${habits.length}`} change={`${d.consistency}% 7d`} positive={d.consistency >= 50} icon={Flame} data={d.habitSpark} color="#9e9bd2"/>
        <MiniStat label={`NET · ${monthName.toUpperCase()}`} value={formatCompactMoney(d.thisMonth.net)} change={d.prevMonth.net ? `${Math.abs(percentChange(d.thisMonth.net, d.prevMonth.net) ?? 0)}%` : 'new'} positive={d.thisMonth.net >= d.prevMonth.net} icon={Wallet} data={d.saveSpark} color="#d69a83"/>
      </div>

      <div className="dashboard-grid-main">
        <section className="panel activity-panel">
          <div className="panel-header"><div><div className="eyebrow small">TIME WELL SPENT</div><h3>Focus activity</h3></div><button className="select-chip" onClick={() => onNavigate('Focus')}>Last 7 days <ChevronDown size={13}/></button></div>
          <div className="chart-legend"><span><i className="legend-dot gold-bg"/> Deep work</span><span className="chart-total">{formatDuration(d.weekTotal)} <small>total</small></span></div>
          <WeekActivityChart week={d.week} today={today} />
          <div className="chart-footer"><span><TrendingUp size={14}/> <b>{d.prevTotal ? `${(percentChange(d.weekTotal, d.prevTotal) ?? 0) >= 0 ? '+' : ''}${percentChange(d.weekTotal, d.prevTotal)}%` : '—'}</b> vs previous 7 days</span><button className="icon-link" onClick={() => onNavigate('Reports')}>Explore report <ArrowUpRight size={13}/></button></div>
        </section>

        <section className="panel reality-panel">
          <div className="panel-header"><div><div className="eyebrow small">THE BIG PICTURE</div><h3>Life balance</h3></div></div>
          <div className="balance-center"><ProgressRing percent={d.balance} size={116} stroke={7}/><div><strong>{d.balance === null ? 'No data yet' : d.balance >= 70 ? 'In rhythm' : d.balance >= 40 ? 'Building' : 'Just starting'}</strong><span>From your habits, last 14 days</span></div></div>
          <div className="life-area-list">
            {AREA_ORDER.map((area) => { const v = d.scores[area]; return <div className="life-row" key={area}><span className="life-name"><i style={{ background: AREA_COLORS[area] }}/>{area}</span><div className="life-track"><i style={{ width: `${v ?? 0}%`, background: AREA_COLORS[area] }}/></div><b>{v === null ? '—' : `${v}%`}</b></div>; })}
          </div>
          <button className="full-width-link" onClick={() => onNavigate('Habits')}>Open habits <ArrowRight size={14}/></button>
        </section>
      </div>

      <div className="dashboard-grid-secondary">
        <section className="panel tasks-panel">
          <div className="panel-header"><div><div className="eyebrow small">MAKE IT HAPPEN</div><h3>Today's priorities</h3></div><button className="icon-button subtle" onClick={onQuickAdd} aria-label="Add task"><Plus size={16}/></button></div>
          <div className="task-list">{d.dayTasks.slice(0, 4).map((task) => <TaskRow task={task} onToggle={() => toggleTask(task.id)} key={task.id}/>)}{!d.dayTasks.length && <div className="empty-hint">Nothing due today. Add a task, or enjoy the space.</div>}</div>
          <button className="full-width-link" onClick={() => onNavigate('Tasks')}>View all tasks <ArrowRight size={14}/></button>
        </section>
        <section className="panel habits-panel">
          <div className="panel-header"><div><div className="eyebrow small">SHOW UP FOR YOURSELF</div><h3>Daily rituals</h3></div>{d.bestStreak > 0 && <span className="streak-pill"><Flame size={13}/> {d.bestStreak} day streak</span>}</div>
          {habits.length ? <>
            <div className="habit-progress-header"><span>{habitsDone} of {habits.length} completed</span><b>{Math.round(habitsDone / habits.length * 100)}%</b></div>
            <div className="habit-progress-track"><i style={{ width: `${habitsDone / habits.length * 100}%` }}/></div>
            <div className="habit-list">{habits.slice(0, 5).map((h) => { const done = h.log.includes(today); return <button className={`habit-row ${done ? 'habit-done' : ''}`} key={h.id} onClick={() => toggleHabit(h.id)} aria-pressed={done}><span className="habit-check">{done && <Check size={13}/>}</span><span className="habit-copy"><strong>{h.name}</strong><small>{h.minutes} min · {h.area}</small></span><span className="habit-status">{done ? 'DONE' : 'MARK DONE'}</span></button>; })}</div>
          </> : <div className="empty-hint">No habits yet — add your first ritual.</div>}
          <button className="full-width-link" onClick={() => onNavigate('Habits')}>Manage habits <ArrowRight size={14}/></button>
        </section>
        <section className="panel insight-panel">
          <div className="insight-kicker"><Sparkles size={14}/> ONEPERCENT INSIGHT</div>
          <div className="insight-orb"><div/></div>
          {d.best ? <>
            <h3>Your best work happens<br/><em>{hour(d.best.startHour)}–{hour(d.best.startHour + 2)}.</em></h3>
            <p>That two-hour window holds the most focused minutes in your recent sessions. Protect it for your hardest work.</p>
            <div className="insight-source"><span>BASED ON</span><b>{d.best.sessions} focus sessions</b><span>·</span><b>Last 14 days</b></div>
          </> : <>
            <h3>Log a few focus sessions<br/><em>to unlock insights.</em></h3>
            <p>After three sessions in two weeks, this card shows when you focus best. Nothing here is guessed.</p>
          </>}
          <button className="insight-action" onClick={() => onNavigate('Focus')}>Start a focus session <ArrowUpRight size={14}/></button>
        </section>
      </div>

      <div className="dashboard-bottom-grid">
        <section className="panel finance-panel">
          <div className="panel-header"><div><div className="eyebrow small">MONEY WITH INTENTION</div><h3>Cash flow snapshot</h3></div><button className="select-chip" onClick={() => onNavigate('Money')}>Last 3 months <ChevronDown size={13}/></button></div>
          <div className="money-total"><strong>{formatMoney(d.thisMonth.net)}</strong>{d.prevMonth.net !== 0 && <span className={d.thisMonth.net >= d.prevMonth.net ? 'positive' : ''}><TrendingUp size={13}/> {Math.abs(percentChange(d.thisMonth.net, d.prevMonth.net) ?? 0)}%</span>}<small>NET THIS MONTH</small></div>
          <div className="money-bars">{d.months.flatMap((m) => [
            <div key={`${m.month}i`} className="money-bar income" style={{ height: `${Math.max(4, (m.income / maxBar) * 100)}%` }} title={`${monthShort(m.month)} income`}><span>{formatCompactMoney(m.income)}</span></div>,
            <div key={`${m.month}e`} className="money-bar expense" style={{ height: `${Math.max(4, (m.expense / maxBar) * 100)}%` }} title={`${monthShort(m.month)} expenses`}><span>{formatCompactMoney(m.expense)}</span></div>,
          ])}</div>
          <div className="money-legend"><span><i className="legend-dot teal-bg"/> Income</span><span><i className="legend-dot gold-bg"/> Expenses</span><button onClick={() => onNavigate('Money')}>View money <ArrowRight size={13}/></button></div>
        </section>
        <section className="panel timeline-panel">
          <div className="panel-header"><div><div className="eyebrow small">THE DAY SO FAR</div><h3>Activity timeline</h3></div></div>
          <div className="timeline-list">
            {d.timeline.map((t, i) => <TimelineItem key={i} time={formatClockTime(t.at)} title={t.title} desc={t.desc} icon={t.icon} color={t.color}/>)}
            {!d.timeline.length && <div className="empty-hint">Nothing logged yet today. Complete a task or focus session and it appears here.</div>}
          </div>
          <button className="full-width-link" onClick={() => onNavigate('Reports')}>Explore your timeline <ArrowRight size={14}/></button>
        </section>
      </div>
      <div className="dashboard-signoff"><span>KEEP IT SIMPLE. NEVER STUPID.</span><span>YOUR NEXT 1% IS BUILT TODAY <i>✳</i></span></div>
    </div>
  );
}

function TaskRow({ task, onToggle, onDelete }: { task: Task; onToggle: () => void; onDelete?: () => void }) {
  const today = dayKey();
  const overdue = !task.done && task.due !== null && task.due < today;
  return <div className={`task-row ${task.done ? 'task-complete' : ''}`}>
    <button className="task-checkbox" onClick={onToggle} aria-label={task.done ? `Mark "${task.title}" incomplete` : `Mark "${task.title}" complete`} aria-pressed={task.done}>{task.done && <Check size={12}/>}</button>
    <div className="task-copy"><strong>{task.title}</strong><small>{task.project}{overdue ? ' · overdue' : ''}</small></div>
    <span className="task-time">{task.time ?? (task.due ? friendlyDay(task.due, today) : '')}</span>
    <span className={`priority-dot ${task.priority.toLowerCase()}`} title={`${task.priority} priority`}/>
    {onDelete && <button className="icon-button ghost" onClick={onDelete} aria-label={`Delete "${task.title}"`}><Trash2 size={14}/></button>}
  </div>;
}

function TimelineItem({ time, title, desc, icon: Icon, color }: { time: string; title: string; desc: string; icon: LucideIcon; color: string }) {
  return <div className="timeline-item"><div className={`timeline-icon ${color}`}><Icon size={14}/></div><div className="timeline-copy"><strong>{title}</strong><small>{desc}</small></div><time>{time}</time></div>;
}

function EmptyState({ icon: Icon, title, text }: { icon: LucideIcon; title: string; text: string }) {
  return <div className="empty-state panel"><Icon size={22}/><b>{title}</b><p>{text}</p></div>;
}

function TasksPage() {
  const tasks = useAppStore((s) => s.tasks);
  const { addTask, toggleTask, deleteTask } = useAppStore.getState();
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<Task['priority']>('Medium');
  const [due, setDue] = useState(dayKey());
  const [filter, setFilter] = useState<'Open' | 'Done' | 'All'>('Open');
  const today = dayKey();
  const shown = tasks.filter((t) => filter === 'All' || (filter === 'Done') === t.done)
    .sort((a, b) => Number(a.done) - Number(b.done) || (a.due ?? '9999').localeCompare(b.due ?? '9999') || ['High', 'Medium', 'Low'].indexOf(a.priority) - ['High', 'Medium', 'Low'].indexOf(b.priority));
  const submit = (e: FormEvent) => { e.preventDefault(); if (!title.trim()) return; addTask({ title: title.trim(), priority, due: due || null }); setTitle(''); };
  const open = tasks.filter((t) => !t.done);
  return <div className="page-content module-page">
    <PageIntro page="Tasks" action={<span className="live-pill"><i/> {open.length} OPEN · {open.filter((t) => t.due && t.due < today).length} OVERDUE</span>}/>
    <form className="panel composer-row" onSubmit={submit}>
      <input aria-label="New task" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What needs to get done?" maxLength={120}/>
      <select aria-label="Priority" value={priority} onChange={(e) => setPriority(e.target.value as Task['priority'])}><option>High</option><option>Medium</option><option>Low</option></select>
      <input aria-label="Due date" type="date" value={due} onChange={(e) => setDue(e.target.value)}/>
      <button className="primary-button" type="submit" disabled={!title.trim()}><Plus size={15}/> Add</button>
    </form>
    <div className="filter-tabs" role="tablist" aria-label="Filter tasks">{(['Open', 'Done', 'All'] as const).map((f) => <button key={f} role="tab" aria-selected={filter === f} className={filter === f ? 'active' : ''} onClick={() => setFilter(f)}>{f}</button>)}</div>
    {shown.length ? <div className="panel task-page-list">{shown.map((t) => <TaskRow key={t.id} task={t} onToggle={() => toggleTask(t.id)} onDelete={() => deleteTask(t.id)}/>)}</div>
      : <EmptyState icon={ListChecks} title={filter === 'Done' ? 'Nothing completed yet' : 'All clear'} text="Add a task above — small, specific and finishable works best."/>}
  </div>;
}

function HabitsPage() {
  const habits = useAppStore((s) => s.habits);
  const { addHabit, toggleHabit, deleteHabit } = useAppStore.getState();
  const [name, setName] = useState('');
  const [area, setArea] = useState<LifeArea>('Health');
  const [minutes, setMinutes] = useState('10');
  const today = dayKey();
  const days = lastNDays(14, today);
  const submit = (e: FormEvent) => { e.preventDefault(); if (!name.trim()) return; addHabit(name.trim(), area, Math.max(1, Number(minutes) || 5)); setName(''); };
  const doneToday = habits.filter((h) => h.log.includes(today)).length;
  return <div className="page-content module-page">
    <PageIntro page="Habits" action={<span className="live-pill"><i/> {doneToday}/{habits.length} TODAY</span>}/>
    <form className="panel composer-row" onSubmit={submit}>
      <input aria-label="New habit" value={name} onChange={(e) => setName(e.target.value)} placeholder="New ritual, e.g. 10-minute walk after lunch" maxLength={60}/>
      <select aria-label="Life area" value={area} onChange={(e) => setArea(e.target.value as LifeArea)}>{LIFE_AREAS.map((a) => <option key={a}>{a}</option>)}</select>
      <input aria-label="Minutes" type="number" min={1} max={240} value={minutes} onChange={(e) => setMinutes(e.target.value)} style={{ width: 80 }}/>
      <button className="primary-button" type="submit" disabled={!name.trim()}><Plus size={15}/> Add habit</button>
    </form>
    {habits.length ? <div className="panel habit-table-wrap"><table className="habit-table">
      <thead><tr><th scope="col">Ritual</th>{days.map((d) => <th scope="col" key={d} className={d === today ? 'is-today' : ''}>{weekdayShort(d).slice(0, 1)}<b>{parseDayKey(d).getDate()}</b></th>)}<th scope="col">Streak</th><th scope="col"><span className="sr-only">Delete</span></th></tr></thead>
      <tbody>{habits.map((h) => <tr key={h.id}>
        <th scope="row"><span className="life-name"><i style={{ background: AREA_COLORS[h.area] }}/>{h.name}</span><small>{h.area} · {h.minutes} min</small></th>
        {days.map((d) => { const on = h.log.includes(d); return <td key={d}><button className={`habit-cell ${on ? 'on' : ''}`} style={on ? { background: AREA_COLORS[h.area] } : undefined} onClick={() => toggleHabit(h.id, d)} aria-pressed={on} aria-label={`${h.name} on ${friendlyDay(d, today)}`}>{on && <Check size={11}/>}</button></td>; })}
        <td><span className="streak-pill"><Flame size={12}/> {habitStreak(h, today)}</span></td>
        <td><button className="icon-button ghost" onClick={() => { if (confirm(`Delete “${h.name}”?`)) deleteHabit(h.id); }} aria-label={`Delete ${h.name}`}><Trash2 size={14}/></button></td>
      </tr>)}</tbody></table></div>
      : <EmptyState icon={Activity} title="No habits yet" text="Start with something so small it feels almost too easy. Consistency beats intensity."/>}
  </div>;
}

function FocusPage() {
  const timer = useAppStore((s) => s.timer);
  const sessions = useAppStore((s) => s.sessions);
  const { startTimer, pauseTimer, resetTimer, setTimerMode } = useAppStore.getState();
  const now = useNow(1000);
  const running = timer.endsAt !== null;
  const seconds = running ? Math.max(0, Math.ceil(((timer.endsAt as number) - now.getTime()) / 1000)) : timer.remainingSec;
  const circumference = 2 * Math.PI * 112;
  const progress = 1 - seconds / timer.durationSec;
  const today = dayKey(now);
  const todays = sessionsOn(sessions, today);
  const minutes = todays.reduce((a, s) => a + s.durationSec / 60, 0);
  const modeLabel = { focus: 'FOCUS SESSION', short: 'SHORT RESET', long: 'LONG RESET' }[timer.mode];
  return <div className="page-content module-page"><PageIntro page="Focus" action={<span className="live-pill"><i/> {running ? 'SESSION RUNNING' : 'SESSION READY'}</span>}/>
    <div className="focus-layout"><section className="panel focus-clock-panel">
      <div className="focus-mode-tabs">{(['focus', 'short', 'long'] as const).map((m) => <button className={timer.mode === m ? 'selected' : ''} key={m} onClick={() => setTimerMode(m)}>{m === 'focus' ? 'Deep focus' : m === 'short' ? 'Short break' : 'Long break'}</button>)}</div>
      <div className="timer-visual"><svg viewBox="0 0 250 250" aria-hidden="true"><circle cx="125" cy="125" r="112" className="timer-track"/><circle cx="125" cy="125" r="112" className="timer-progress" strokeDasharray={circumference} strokeDashoffset={circumference * (1 - progress)}/></svg>
        <div className="timer-center"><span>{running ? 'IN THE ZONE' : 'READY WHEN YOU ARE'}</span><strong role="timer" aria-live="off">{formatClock(seconds)}</strong><small>{modeLabel}</small></div></div>
      <div className="timer-controls"><button className="primary-button timer-main" onClick={running ? pauseTimer : startTimer}>{running ? <Pause size={17}/> : <Play size={17}/>} {running ? 'Pause session' : timer.remainingSec < timer.durationSec ? 'Resume' : 'Start focus'}</button><button className="icon-button timer-reset" onClick={resetTimer} aria-label="Reset timer"><RotateCcw size={17}/></button></div>
      <div className="focus-note"><ShieldCheck size={15}/> The timer keeps counting even if you switch tabs or reload.</div>
    </section>
    <section className="focus-side">
      <div className="panel session-summary"><div className="panel-header"><h3>Today's focus</h3><span className="soft-pill">{todays.length ? 'LOGGED' : 'NO SESSIONS YET'}</span></div>
        <div className="session-summary-grid"><div><strong>{formatDuration(minutes)}</strong><small>FOCUSED TIME</small></div><div><strong>{todays.length}</strong><small>SESSIONS</small></div><div><strong>{todays.length ? formatDuration(minutes / todays.length) : '—'}</strong><small>AVG LENGTH</small></div></div></div>
      <div className="panel"><div className="panel-header"><h3>Recent sessions</h3></div>
        {[...sessions].sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 6).map((s) => <TimelineItem key={s.id} time={`${friendlyDay(dayKey(new Date(s.startedAt)), today)} ${formatClockTime(s.startedAt)}`} title={s.label} desc={formatDuration(s.durationSec / 60)} icon={Timer} color="gold"/>)}
        {!sessions.length && <div className="empty-hint">Finish a focus block and it is logged here automatically.</div>}</div>
    </section></div></div>;
}

const typeIcon: Record<InboxType, LucideIcon> = { Idea: Lightbulb, Link: ExternalLink, Reminder: Bell, Note: FileText };
function guessType(text: string): InboxType {
  if (/^https?:\/\//i.test(text) || /\bwww\./i.test(text)) return 'Link';
  if (/\b(remind|follow up|call|pay|renew|tomorrow)\b/i.test(text)) return 'Reminder';
  return 'Idea';
}

function InboxPage() {
  const items = useAppStore((s) => s.inbox);
  const { addInbox, toggleInboxImportant, archiveInbox, deleteInbox, addTask } = useAppStore.getState();
  const filters = ['All', 'Important', ...INBOX_TYPES, 'Archived'];
  const [filter, setFilter] = useState('All');
  const [capture, setCapture] = useState('');
  const [query, setQuery] = useState('');
  const filtered = items.filter((i) => {
    if (filter === 'Archived') { if (!i.archived) return false; } else if (i.archived) return false;
    if (filter === 'Important' && !i.important) return false;
    if ((INBOX_TYPES as string[]).includes(filter) && i.type !== filter) return false;
    return !query || i.title.toLowerCase().includes(query.toLowerCase());
  });
  const submit = () => { const t = capture.trim(); if (!t) return; addInbox(t, guessType(t)); setCapture(''); };
  return <div className="page-content module-page"><PageIntro page="Inbox" action={<span className="live-pill"><i/> {items.filter((i) => !i.archived).length} TO PROCESS</span>}/>
    <div className="inbox-capture panel"><div className="capture-icon"><Inbox size={18}/></div><input id="inbox-capture" aria-label="Capture" value={capture} onChange={(e) => setCapture(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') submit(); }} placeholder="Capture a thought, link or reminder — type is detected automatically…"/><button onClick={submit} aria-label="Capture"><ArrowUpRight size={17}/></button></div>
    <div className="toolbar-row"><div className="filter-tabs" role="tablist" aria-label="Filter inbox">{filters.map((f) => <button key={f} role="tab" aria-selected={filter === f} className={filter === f ? 'active' : ''} onClick={() => setFilter(f)}>{f}</button>)}</div>
      <input className="search-input" type="search" placeholder="Search inbox…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search inbox"/></div>
    <div className="inbox-list">{filtered.map((item) => { const Icon = typeIcon[item.type]; return <div className="inbox-entry panel" key={item.id}>
      <div className="inbox-entry-icon"><Icon size={17}/></div>
      <div className="inbox-entry-main"><b>{item.title}</b><span>{formatRelative(item.createdAt)}</span></div>
      <span className="inbox-type">{item.type}</span>
      <button className={`icon-button ${item.important ? 'saved' : ''}`} onClick={() => toggleInboxImportant(item.id)} aria-pressed={item.important} aria-label="Toggle important"><Flag size={15}/></button>
      <button className="icon-button" onClick={() => { addTask({ title: item.title }); archiveInbox(item.id); }} aria-label="Turn into task" title="Turn into task"><ListChecks size={15}/></button>
      <button className="icon-button" onClick={() => archiveInbox(item.id)} aria-label={item.archived ? 'Restore' : 'Archive'} title={item.archived ? 'Restore' : 'Archive'}><Download size={15}/></button>
      <button className="icon-button ghost" onClick={() => deleteInbox(item.id)} aria-label="Delete"><Trash2 size={15}/></button>
    </div>; })}
    {!filtered.length && <EmptyState icon={Inbox} title="Nothing here" text="Capture something above — you can turn any item into a task later."/>}</div></div>;
}

const CAT_COLORS = ['#d7b66f', '#86b6a8', '#9c98d2', '#d58e81', '#91a8c8', '#c9a765', '#7d8799'];

function MoneyPage() {
  const transactions = useAppStore((s) => s.transactions);
  const deleteTransaction = useAppStore((s) => s.deleteTransaction);
  const now = new Date();
  const [month, setMonth] = useState(dayKey(now).slice(0, 7));
  const series = monthlySeries(transactions, 6, now);
  const idx = series.findIndex((m) => m.month === month);
  const current = monthTotals(transactions, month);
  const prev = idx > 0 ? series[idx - 1] : null;
  const categories = spendingByCategory(transactions, month);
  const spend = categories.reduce((a, c) => a + c.amount, 0);
  const list = transactions.filter((t) => t.date.slice(0, 7) === month).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const rate = current.income ? Math.round((current.net / current.income) * 100) : null;
  const exportCsv = () => {
    downloadFile(`onepercent-transactions-${dayKey()}.csv`, toCsv([['date', 'title', 'category', 'kind', 'amount_inr'], ...[...transactions].sort((a, b) => a.date.localeCompare(b.date)).map((t) => [t.date, t.title, t.category, t.kind, (t.amountMinor / 100).toFixed(2)])]), 'text/csv');
  };
  return <div className="page-content module-page"><PageIntro page="Money" action={<button className="primary-button" onClick={() => window.dispatchEvent(new CustomEvent('onepercent:quick-add', { detail: 'expense' }))}><Plus size={15}/> Add transaction</button>}/>
    <div className="toolbar-row"><label className="month-picker">Month <select value={month} onChange={(e) => setMonth(e.target.value)}>{[...series].reverse().map((m) => <option key={m.month} value={m.month}>{new Date(`${m.month}-01T00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</option>)}</select></label>
      <button className="text-button" onClick={exportCsv}><Download size={14}/> Export CSV</button></div>
    <div className="money-overview-grid">
      <div className="panel balance-card"><span>NET FLOW · {monthShort(month).toUpperCase()}</span><strong>{formatMoney(current.net)}</strong><small><TrendingUp size={13}/> {rate === null ? 'No income recorded this month' : `Saving ${rate}% of income`}</small><Sparkline values={series.map((m) => m.net / 100)} color="#d8b979" height={82} fill/></div>
      <MiniStat label="TOTAL INCOME" value={formatMoney(current.income)} change={prev?.income ? `${Math.abs(percentChange(current.income, prev.income) ?? 0)}%` : 'new'} positive={!prev || current.income >= prev.income} icon={ArrowDownRight} data={series.map((m) => m.income / 100)} color="#8bb8a8"/>
      <MiniStat label="TOTAL EXPENSES" value={formatMoney(current.expense)} change={prev?.expense ? `${Math.abs(percentChange(current.expense, prev.expense) ?? 0)}%` : 'new'} positive={!prev || current.expense <= prev.expense} icon={CreditCard} data={series.map((m) => m.expense / 100)} color="#d69a83"/>
    </div>
    {categories.length > 0 && <div className="panel"><div className="panel-header"><div><div className="eyebrow small">WHERE IT WENT</div><h3>Spending by category</h3></div></div>
      <div className="category-list">{categories.map((c, i) => <div className="life-row" key={c.category}><span className="life-name"><i style={{ background: CAT_COLORS[i % CAT_COLORS.length] }}/>{c.category}</span><div className="life-track"><i style={{ width: `${(c.amount / spend) * 100}%`, background: CAT_COLORS[i % CAT_COLORS.length] }}/></div><b>{formatMoney(c.amount)}</b></div>)}</div></div>}
    <div className="panel transaction-panel"><div className="panel-header"><div><div className="eyebrow small">RECENT ACTIVITY</div><h3>Transactions</h3></div></div>
      {list.map((t) => <div className="transaction-row" key={t.id}><div className={`transaction-icon ${t.kind}`}><CircleDollarSign size={16}/></div><div className="transaction-copy"><b>{t.title}</b><small>{t.category} · {friendlyDay(t.date)}</small></div><strong className={t.kind === 'income' ? 'positive' : ''}>{t.kind === 'income' ? '+' : '−'}{formatMoney(t.amountMinor)}</strong><button className="icon-button ghost" onClick={() => { if (confirm(`Delete “${t.title}”?`)) deleteTransaction(t.id); }} aria-label={`Delete ${t.title}`}><Trash2 size={14}/></button></div>)}
      {!list.length && <div className="empty-hint">No transactions in this month yet.</div>}</div>
    <div className="empty-hint">Stored only in this browser. Amounts are kept as whole paise, so totals never drift.</div></div>;
}

function JournalPage() {
  const notes = useAppStore((s) => s.notes);
  const addNote = useAppStore((s) => s.addNote);
  const updateNote = useAppStore((s) => s.updateNote);
  const deleteNote = useAppStore((s) => s.deleteNote);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const filteredNotes = useMemo(() => {
    const search = query.trim().toLocaleLowerCase();
    return [...notes]
      .filter((note) => !search || `${note.title}\n${note.content}`.toLocaleLowerCase().includes(search))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [notes, query]);
  const selected = notes.find((note) => note.id === selectedId) ?? (selectedId ? null : filteredNotes[0] ?? null);
  const wordCount = selected?.content.trim() ? selected.content.trim().split(/\s+/).length : 0;
  const characterCount = selected?.content.length ?? 0;

  const createNote = () => {
    const note = addNote();
    setSelectedId(note.id);
    setQuery('');
  };
  const removeSelected = () => {
    if (!selected) return;
    deleteNote(selected.id);
    setSelectedId(filteredNotes.find((note) => note.id !== selected.id)?.id ?? null);
  };

  return <div className="page-content module-page journal-page">
    <PageIntro page="Journal" action={<button className="primary-button" onClick={createNote}><Plus size={15}/> New note</button>}/>
    <div className="journal-banner panel">
      <div className="journal-banner-icon"><BookOpen size={19}/></div>
      <div><span className="eyebrow small">A SPACE TO THINK</span><h2>Make room for the thought.</h2><p>Capture a rough idea, write a reflection, or let a thought find its shape.</p></div>
      <div className="journal-banner-mark" aria-hidden="true">01</div>
    </div>
    <section className="notepad panel" aria-label="Personal notes">
      <aside className="notepad-sidebar">
        <div className="notepad-sidebar-head"><div><span className="eyebrow small">YOUR NOTEBOOK</span><strong>{notes.length} {notes.length === 1 ? 'note' : 'notes'}</strong></div><button className="icon-button" onClick={createNote} aria-label="Create new note"><Plus size={16}/></button></div>
        <label className="notepad-search"><Search size={14}/><input aria-label="Search notes" type="search" placeholder="Find a thought…" value={query} onChange={(event) => setQuery(event.target.value)}/></label>
        <div className="notepad-list">
          {filteredNotes.map((note) => (
            <button key={note.id} className={`notepad-note ${selected?.id === note.id ? 'selected' : ''}`} onClick={() => setSelectedId(note.id)} aria-current={selected?.id === note.id ? 'true' : undefined}>
              <span className="notepad-note-title">{note.title.trim() || 'Untitled note'}</span>
              <span className="notepad-note-preview">{note.content.trim().replace(/\s+/g, ' ') || 'An empty page, ready for you.'}</span>
              <span className="notepad-note-date">{formatRelative(note.updatedAt)}</span>
            </button>
          ))}
          {!filteredNotes.length && <div className="notepad-empty">{query ? 'No notes match that search.' : 'Your notebook is empty. Start with one small thought.'}</div>}
        </div>
        <div className="notepad-sidebar-foot"><span><i/> PRIVATE WORKSPACE</span><span>{notes.length} SAVED</span></div>
      </aside>
      <div className="notepad-editor">
        {selected ? <>
          <div className="notepad-editor-toolbar">
            <span className="notepad-save-state"><i/> AUTOSAVED</span>
            <button className="icon-button danger-hover" onClick={removeSelected} aria-label="Delete current note"><Trash2 size={15}/></button>
          </div>
          <div className="notepad-paper">
            <div className="notepad-date">{new Date(selected.createdAt).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).toUpperCase()}</div>
            <input className="notepad-title-input" aria-label="Note title" maxLength={120} value={selected.title} onChange={(event) => updateNote(selected.id, { title: event.target.value })} placeholder="Give this thought a name"/>
            <textarea className="notepad-writing" aria-label="Note content" value={selected.content} onChange={(event) => updateNote(selected.id, { content: event.target.value })} placeholder="Start writing here…&#10;&#10;No templates. No pressure. Just a place for what’s on your mind." spellCheck/>
            <div className="notepad-paper-foot"><span>{wordCount} {wordCount === 1 ? 'WORD' : 'WORDS'} · {characterCount} CHARACTERS</span><span>CREATED {formatRelative(selected.createdAt)}</span></div>
          </div>
        </> : <div className="notepad-welcome">
          <div className="notepad-welcome-orb"><FileText size={23}/></div>
          <span className="eyebrow small">THE PAGE IS YOURS</span>
          <h2>{query ? 'Nothing found yet.' : 'A quiet place to begin.'}</h2>
          <p>{query ? 'Try another search, or make a fresh note.' : 'Keep a thought, plan your day, or write until things make sense.'}</p>
          {!query && <button className="primary-button" onClick={createNote}><Plus size={15}/> Write a note</button>}
        </div>}
      </div>
    </section>
  </div>;
}

function PageIntro({ page, action }: { page: string; action?: ReactNode }) {
  const meta = pageDescriptions[page] ?? { eyebrow: 'YOUR PERSONAL WORKSPACE', title: page, description: 'A focused space to make steady progress.', icon: Compass };
  const Icon = meta.icon;
  return <div className="module-intro"><div><div className="eyebrow"><span className="eyebrow-line"/>{meta.eyebrow}</div><h1>{meta.title}</h1><p>{meta.description}</p></div><div className="module-intro-actions">{action ?? <button className="icon-button"><MoreHorizontal size={18}/></button>}<div className="module-icon"><Icon size={22}/></div></div></div>;
}

function FeatureTile({ icon: Icon, title, description, badge }: { icon: LucideIcon; title: string; description: string; badge?: string }) {
  return <motion.div className="feature-tile panel" whileHover={{ y: -3 }}><div className="feature-tile-icon"><Icon size={18}/></div><div className="feature-tile-title"><b>{title}</b>{badge && <span>{badge}</span>}</div><p>{description}</p><div className="feature-tile-foot"><span>AVAILABLE IN WORKSPACE PREVIEW</span><ArrowUpRight size={14}/></div></motion.div>;
}

function GenericModule({ page, onQuickAdd }: { page: string; onQuickAdd: () => void }) {
  const tiles: Record<string, { icon: LucideIcon; title: string; description: string; badge?: string }[]> = {
    Assistant: [
      { icon: Sparkles, title: 'Daily briefing', description: 'A clear snapshot of your priorities, schedule and open loops.', badge: 'PLANNED' },
      { icon: BrainCircuit, title: 'Ask your workspace', description: 'Search your goals, tasks, learning and activity in natural language.', badge: 'PLANNED' },
      { icon: Target, title: 'Next best action', description: 'Surface one useful action based on what matters now.' },
      { icon: MessageSquareText, title: 'Decision journal', description: 'Record a decision, assumptions and a date to review the outcome.' },
    ],
    Career: [
      { icon: Briefcase, title: 'Application pipeline', description: 'Track saved roles, applications, assessments and interviews.', badge: 'PLANNED' },
      { icon: FileText, title: 'Resume studio', description: 'Maintain role-specific resume versions and evidence for every skill.' },
      { icon: Target, title: 'Skill gap analysis', description: 'Compare a job description with your actual projects and skills.' },
      { icon: CalendarCheck, title: 'Interview preparation', description: 'Build question sets, preparation tasks and follow-up reminders.' },
    ],
    Freelance: [
      { icon: Users, title: 'Client CRM', description: 'Keep leads, conversations, next steps and relationships organised.', badge: 'PLANNED' },
      { icon: FileText, title: 'Proposal builder', description: 'Create polished proposals with scope, milestones and pricing.' },
      { icon: Clock3, title: 'Project time & costs', description: 'Compare planned hours with actual delivery effort.' },
      { icon: Wallet, title: 'Invoices & profit', description: 'Track payment status, expenses and project-level profitability.' },
    ],
    Learning: [
      { icon: Video, title: 'YouTube library', description: 'Save videos, playlists, notes and timestamped bookmarks.', badge: 'PLANNED' },
      { icon: BookMarked, title: 'Reading room', description: 'Keep PDFs, highlights, annotations and reading progress together.' },
      { icon: BrainCircuit, title: 'Active recall', description: 'Create flashcards, quizzes and spaced revision sessions.' },
      { icon: GraduationCap, title: 'Skill roadmaps', description: 'Turn learning goals into practical projects and milestones.' },
    ],
    Coding: [
      { icon: Code, title: 'Problem tracker', description: 'Record DSA problems, attempts, topics and revision dates.', badge: 'PLANNED' },
      { icon: Target, title: 'Topic mastery', description: 'See patterns, weak areas and areas that need another attempt.' },
      { icon: Github, title: 'Project evidence', description: 'Connect practice to repositories and portfolio projects.' },
      { icon: BookOpen, title: 'Mistake journal', description: 'Keep the reason behind each mistake, not just the final answer.' },
    ],
    GitHub: [
      { icon: Github, title: 'Repository portfolio', description: 'Curate projects with descriptions, technologies and live demos.', badge: 'PLANNED' },
      { icon: Activity, title: 'Contribution rhythm', description: 'Visualise verified activity from authorised GitHub data.' },
      { icon: FolderKanban, title: 'Project showcase', description: 'Turn shipped work into professional portfolio evidence.' },
      { icon: Github, title: 'Pull requests & issues', description: 'Bring useful development activity into your personal timeline.' },
    ],
    Knowledge: [
      { icon: Layers3, title: 'Knowledge graph', description: 'Connect skills, ideas, people, projects and reference material.' },
      { icon: Search, title: 'Universal search', description: 'Find a concept across documents, notes and saved resources.' },
      { icon: FileText, title: 'Notes & backlinks', description: 'Link related notes and see how ideas connect.' },
      { icon: Sparkles, title: 'Source-grounded answers', description: 'Ask questions and trace answers to source pages or notes.' },
    ],
    Content: [
      { icon: Lightbulb, title: 'Idea bank', description: 'Save hooks, topics, research and inspiration before they disappear.' },
      { icon: FileText, title: 'Writing studio', description: 'Draft technical articles, LinkedIn posts and video scripts.', badge: 'PLANNED' },
      { icon: CalendarDays, title: 'Editorial calendar', description: 'Move content from idea to research, draft and publication.' },
      { icon: FileText, title: 'Asset library', description: 'Organise images, references, templates and published links.' },
    ],
    Automation: [
      { icon: Workflow, title: 'Visual workflow builder', description: 'Compose WHEN → CONDITION → ACTION automations.', badge: 'PLANNED' },
      { icon: Zap, title: 'Suggested recipes', description: 'Start with interview, invoice, review and renewal workflows.' },
      { icon: ShieldCheck, title: 'Approvals & permissions', description: 'Review sensitive actions before external systems are changed.' },
      { icon: Activity, title: 'Execution history', description: 'Inspect runs, retries, errors and automation outcomes.' },
    ],
    Reports: [
      { icon: TrendingUp, title: 'Life scorecard', description: 'Track configured indicators across five life areas.', badge: 'PLANNED' },
      { icon: Clock3, title: 'Time intelligence', description: 'Understand where focus time goes and what competes for it.' },
      { icon: Wallet, title: 'Financial reports', description: 'Compare spending, income, savings and planned budgets.' },
      { icon: Target, title: '90-day review', description: 'Measure outcomes, identify friction and adjust the next cycle.' },
    ],
    People: [
      { icon: Users, title: 'Relationship map', description: 'Keep meaningful contacts, mentors, recruiters and clients.' },
      { icon: CalendarCheck, title: 'Follow-up reminders', description: 'Remember conversations and make thoughtful next steps.' },
      { icon: MessageSquareText, title: 'Interaction history', description: 'Keep context from meetings and important conversations.' },
      { icon: Handshake, title: 'Opportunity network', description: 'Connect people to roles, projects and collaborations.' },
    ],
    'Life admin': [
      { icon: CreditCard, title: 'Recurring bills', description: 'See payment dates, renewals and subscriptions.', badge: 'PLANNED' },
      { icon: FileText, title: 'Document locker', description: 'Organise important personal documents with private access.' },
      { icon: AlarmClock, title: 'Renewal calendar', description: 'Track warranties, memberships and contract expiry dates.' },
      { icon: ShieldCheck, title: 'Annual checklist', description: 'Keep personal administration from becoming last-minute stress.' },
    ],
    Journal: [
      { icon: BookOpen, title: 'Daily reflection', description: 'Capture wins, challenges, lessons and one thing to improve.' },
      { icon: Smile, title: 'Mood & energy', description: 'Notice personal patterns without turning them into a diagnosis.' },
      { icon: HeartPulse, title: 'Wellbeing notes', description: 'Track sleep, movement and how the day felt.' },
      { icon: Download, title: 'Private export', description: 'Keep control of your personal writing and reflections.' },
    ],
    Calendar: [
      { icon: CalendarDays, title: 'Time blocks', description: 'Reserve realistic windows for deep work, learning and life.' },
      { icon: AlarmClock, title: 'Smart scheduling', description: 'Spot conflicts and protect time around important commitments.' },
      { icon: Users, title: 'Meetings & interviews', description: 'Bring career, freelance and personal events into one view.' },
      { icon: RotateCcw, title: 'Recurring routines', description: 'Plan weekly reviews, payments and regular commitments.' },
    ],
    Goals: [
      { icon: Target, title: '90-day outcomes', description: 'Choose a few measurable results and attach weekly actions.', badge: 'PLANNED' },
      { icon: Compass, title: '10-year direction', description: 'Keep long-term direction visible without pretending to predict it.' },
      { icon: Flag, title: 'Milestones', description: 'Break outcomes into checkpoints and review evidence.' },
      { icon: MessageSquareText, title: 'Decision journal', description: 'Record assumptions, options and review dates.' },
    ],
    Tasks: [
      { icon: ListChecks, title: 'Priority board', description: 'See what is next, in progress, blocked or completed.' },
      { icon: FolderKanban, title: 'Project spaces', description: 'Group tasks, files, notes and milestones by project.' },
      { icon: CalendarDays, title: 'Deadline planning', description: 'Connect due dates to available time and realistic effort.' },
      { icon: Workflow, title: 'Dependencies', description: 'Understand what must happen before another task can move.' },
    ],
    Habits: [
      { icon: Activity, title: 'Habit calendar', description: 'Review consistency without punishing missed days.', badge: 'PLANNED' },
      { icon: Flame, title: 'Flexible streaks', description: 'Build a restart-friendly rhythm with rest days.' },
      { icon: Sun, title: 'Morning routine', description: 'Create a small start-of-day sequence that works.' },
      { icon: Moon, title: 'Evening reset', description: 'Close open loops and make tomorrow easier.' },
    ],
    Settings: [
      { icon: Settings, title: 'Workspace preferences', description: 'Personalise the appearance, date format and timezone.' },
      { icon: ShieldCheck, title: 'Privacy centre', description: 'Manage sessions, data export and connected applications.' },
      { icon: Github, title: 'Integrations', description: 'Connect external accounts using authorised access.' },
      { icon: SlidersHorizontal, title: 'Appearance & motion', description: 'Choose theme, 3D mode and reduced-motion preferences.' },
    ],
  };
  const data = tiles[page] ?? tiles.Tasks;
  return <div className="page-content module-page"><PageIntro page={page} action={<button className="primary-button" onClick={onQuickAdd}><Plus size={15}/> Quick add</button>}/><div className="module-meta-strip"><span><i className="live-dot"/> WORKSPACE PREVIEW</span><span>LOCAL DEMO DATA</span><span>CONNECTED MODULES WILL SYNC THROUGH YOUR API</span></div><div className="feature-grid">{data.map((item) => <FeatureTile key={item.title} {...item}/>)}</div><div className="panel module-next-step"><div className="next-icon"><Sparkles size={18}/></div><div><b>Designed to work as one system</b><p>When connected to the backend, this workspace will share activity, goals and records with the rest of OnePercent OS.</p></div><button className="text-button" onClick={() => window.dispatchEvent(new CustomEvent('onepercent:quick-add'))}>Create an item <ArrowUpRight size={14}/></button></div></div>;
}

type QuickKind = 'task' | 'idea' | 'expense' | 'income';

function useDialog(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { onClose(); return; }
      if (e.key !== 'Tab' || !ref.current) return;
      const f = ref.current.querySelectorAll<HTMLElement>('button, input, select, textarea, [tabindex]:not([tabindex="-1"])');
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); previous?.focus?.(); };
  }, [open, onClose]);
  return ref;
}

function QuickAddModal({ open, onClose, defaultKind = 'task' }: { open: boolean; onClose: () => void; defaultKind?: QuickKind }) {
  const { addTask, addInbox, addTransaction } = useAppStore.getState();
  const [kind, setKind] = useState<QuickKind>('task');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<string>('Food');
  const ref = useDialog(open, onClose);
  const money = kind === 'expense' || kind === 'income';
  // eslint-disable-next-line react-hooks/set-state-in-effect -- resets local form state when the dialog opens/closes
  useEffect(() => { if (!open) { setTitle(''); setAmount(''); } else setKind(defaultKind); }, [open, defaultKind]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- resets local form state when the dialog opens/closes
  useEffect(() => { setCategory(kind === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0]); }, [kind]);
  const minor = rupeesToMinor(amount);
  const valid = title.trim() && (!money || minor > 0);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    if (kind === 'task') addTask({ title: title.trim() });
    else if (money) addTransaction({ title: title.trim(), amountMinor: minor, kind: kind as 'income' | 'expense', category });
    else addInbox(title.trim(), 'Idea');
    onClose();
  };
  return <AnimatePresence>{open && <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <motion.div ref={ref} role="dialog" aria-modal="true" aria-label="Quick capture" className="quick-modal panel" initial={{ opacity: 0, y: 18, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12, scale: 0.98 }}>
      <form onSubmit={submit}>
        <div className="modal-head"><div><div className="eyebrow small">QUICK CAPTURE</div><h3>Add to your system</h3></div><button type="button" className="icon-button" onClick={onClose} aria-label="Close"><X size={17}/></button></div>
        <div className="capture-type-grid">{([['task','Task',ListChecks],['idea','Idea',Lightbulb],['expense','Expense',Wallet],['income','Income',TrendingUp]] as const).map(([value, label, Icon]) => <button type="button" key={value} className={kind === value ? 'selected' : ''} aria-pressed={kind === value} onClick={() => setKind(value)}><Icon size={15}/>{label}</button>)}</div>
        <label className="form-label">{kind === 'task' ? 'What needs to get done?' : kind === 'idea' ? 'What do you want to remember?' : 'Transaction name'}<input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder={kind === 'task' ? 'e.g. Finish Java collections revision' : kind === 'idea' ? 'e.g. Build a personal knowledge graph' : 'e.g. Freelance payment'} maxLength={120}/></label>
        {money && <>
          <label className="form-label">Amount in INR<input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00"/></label>
          <label className="form-label">Category<select value={category} onChange={(e) => setCategory(e.target.value)}>{(kind === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map((c) => <option key={c}>{c}</option>)}</select></label>
        </>}
        <div className="modal-actions"><span>Saved in this browser</span><button type="submit" className="primary-button" disabled={!valid}>Add to OnePercent <ArrowUpRight size={14}/></button></div>
      </form>
    </motion.div></motion.div>}</AnimatePresence>;
}

function CommandModal({ open, onClose, onNavigate }: { open: boolean; onClose: () => void; onNavigate: (page: string) => void }) {
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const ref = useDialog(open, onClose);
  const results = useMemo(() => navGroups.flatMap((g) => g.items).filter((i) => i.label.toLowerCase().includes(query.toLowerCase())).slice(0, 8), [query]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- resets local form state when the dialog opens/closes
  useEffect(() => { if (!open) setQuery(''); }, [open]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- resets local form state when the dialog opens/closes
  useEffect(() => setCursor(0), [query]);
  const go = (id: string) => { onNavigate(id); onClose(); };
  return <AnimatePresence>{open && <motion.div className="modal-backdrop command-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <motion.div ref={ref} role="dialog" aria-modal="true" aria-label="Command palette" className="command-modal panel" initial={{ opacity: 0, y: -12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8 }}>
      <div className="command-search"><Search size={18}/><input autoFocus aria-label="Search pages" placeholder="Search pages and tools..." value={query} onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setCursor((c) => Math.min(c + 1, results.length - 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setCursor((c) => Math.max(c - 1, 0)); }
          if (e.key === 'Enter' && results[cursor]) go(results[cursor].id);
        }}/><kbd>ESC</kbd></div>
      <div className="command-results"><span className="command-label">JUMP TO</span>{results.map((item, i) => { const Icon = item.icon; return <button key={item.id} className={i === cursor ? 'is-active' : ''} onMouseEnter={() => setCursor(i)} onClick={() => go(item.id)}><Icon size={16}/><span>{item.label}</span><ArrowUpRight size={13}/></button>; })}{!results.length && <div className="empty-command">No matching workspace found.</div>}</div>
      <div className="command-foot"><span><kbd>↑</kbd><kbd>↓</kbd> to navigate</span><span><kbd>↵</kbd> to open</span><span>ONEPERCENT SEARCH</span></div>
    </motion.div></motion.div>}</AnimatePresence>;
}

/** Notifications come from real state (overdue tasks, habits left, journal) — nothing is invented. */
function useNotifications() {
  const tasks = useAppStore((s) => s.tasks);
  const habits = useAppStore((s) => s.habits);
  const now = useNow(60_000);
  const today = dayKey(now);
  return useMemo(() => {
    const list: { id: string; tone: string; title: string; text: string; page: string; icon: LucideIcon }[] = [];
    const overdue = tasks.filter((t) => !t.done && t.due && t.due < today);
    if (overdue.length) list.push({ id: 'overdue', tone: 'coral', title: `${overdue.length} overdue task${overdue.length > 1 ? 's' : ''}`, text: overdue.slice(0, 2).map((t) => t.title).join(' · '), page: 'Tasks', icon: AlarmClock });
    const dueToday = tasks.filter((t) => !t.done && t.due === today);
    if (dueToday.length) list.push({ id: 'today', tone: 'gold', title: `${dueToday.length} task${dueToday.length > 1 ? 's' : ''} due today`, text: dueToday.slice(0, 2).map((t) => t.title).join(' · '), page: 'Tasks', icon: CalendarCheck });
    const left = habits.filter((h) => !h.log.includes(today));
    if (left.length && now.getHours() >= 17) list.push({ id: 'habits', tone: 'teal', title: `${left.length} ritual${left.length > 1 ? 's' : ''} left today`, text: left.map((h) => h.name).join(' · '), page: 'Habits', icon: Activity });
    return list;
  }, [tasks, habits, today, now]);
}

function NotificationDrawer({ open, onClose, onNavigate }: { open: boolean; onClose: () => void; onNavigate: (page: string) => void }) {
  const items = useNotifications();
  const ref = useDialog(open, onClose);
  return <AnimatePresence>{open && <><motion.div className="drawer-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}/>
    <motion.aside ref={ref} role="dialog" aria-modal="true" aria-label="Notifications" className="notification-drawer" initial={{ x: 390 }} animate={{ x: 0 }} exit={{ x: 390 }} transition={{ type: 'spring', damping: 28, stiffness: 260 }}>
      <div className="drawer-head"><div><div className="eyebrow small">STAY IN THE LOOP</div><h3>Notifications</h3></div><button className="icon-button" onClick={onClose} aria-label="Close"><X size={17}/></button></div>
      {items.map((n) => { const Icon = n.icon; return <button key={n.id} className="notification-entry" onClick={() => { onNavigate(n.page); onClose(); }}><span className={`notification-symbol ${n.tone === 'coral' ? 'gold' : n.tone}`}><Icon size={16}/></span><div><b>{n.title}</b><p>{n.text}</p></div></button>; })}
      <div className="drawer-empty"><Bell size={16}/> {items.length ? "That's everything for now." : "You're all caught up."}</div>
    </motion.aside></>}</AnimatePresence>;
}

function MobileDock({ active, onNavigate, onMore }: { active: string; onNavigate: (page: string) => void; onMore: () => void }) {
  const items = [
    { id: 'Today', label: 'Today', icon: LayoutDashboard },
    { id: 'Tasks', label: 'Tasks', icon: ListChecks },
    { id: 'Focus', label: 'Focus', icon: Timer },
    { id: 'Money', label: 'Money', icon: Wallet },
  ];
  return <nav className="mobile-dock" aria-label="Mobile navigation">
    {items.map((item) => { const Icon = item.icon; return <button key={item.id} className={active === item.id ? 'active' : ''} onClick={() => onNavigate(item.id)}><Icon size={17}/><span>{item.label}</span></button>; })}
    <button onClick={onMore}><Grid2X2 size={17}/><span>More</span></button>
  </nav>;
}

const PAGES: Record<string, () => ReactNode> = { Focus: () => <FocusPage/>, Inbox: () => <InboxPage/>, Journal: () => <JournalPage/>, Money: () => <MoneyPage/>, Tasks: () => <TasksPage/>, Habits: () => <HabitsPage/> };

/** Drives the focus timer from a wall-clock deadline, so it stays correct across tabs and reloads. */
function useTimerEngine() {
  const endsAt = useAppStore((s) => s.timer.endsAt);
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => {
    const base = 'ONEPERCENT OS — Personal Operating System';
    if (!endsAt) { document.title = base; return; }
    const tick = () => {
      const remaining = Math.ceil((endsAt - Date.now()) / 1000);
      if (remaining <= 0) {
        const session = useAppStore.getState().completeTimer();
        setToast(session ? `Focus session logged · ${Math.round(session.durationSec / 60)} min` : 'Break finished — ready to focus');
        if ('Notification' in window && Notification.permission === 'granted' && document.visibilityState !== 'visible') {
          new Notification('ONEPERCENT OS', { body: session ? 'Focus session complete. Take a short break.' : 'Break over. Ready for the next block?' });
        }
        return;
      }
      document.title = `${formatClock(remaining)} · Focus — ONEPERCENT`;
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => { window.clearInterval(id); document.title = base; };
  }, [endsAt]);
  useEffect(() => { if (!toast) return; const id = window.setTimeout(() => setToast(null), 3500); return () => window.clearTimeout(id); }, [toast]);
  return toast;
}

function LoginPage({ onLogin }: { onLogin: (email: string, password: string) => Promise<void> }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await onLogin(email, password);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Sign-in failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return <main className="login-shell">
    <div className="login-decoration login-decoration-one"/>
    <div className="login-decoration login-decoration-two"/>
    <section className="login-card panel">
      <div className="login-brand"><span className="brand-mark"><span>1</span><i/></span><span>ONEPERCENT <i>PRIVATE WORKSPACE</i></span></div>
      <div className="login-kicker"><span className="eyebrow-line"/> YOUR SPACE, KEPT PRIVATE</div>
      <h1>Welcome<br/><em>back.</em></h1>
      <p className="login-description">Sign in to open your personal workspace.</p>
      <form className="login-form" onSubmit={(event) => void submit(event)}>
        <label>Email address<input autoComplete="username" type="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com"/></label>
        <label>Password<input autoComplete="current-password" type="password" required maxLength={1024} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Your password"/></label>
        {error && <div className="login-error" role="alert">{error}</div>}
        <button className="primary-button login-submit" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'} <ArrowRight size={15}/></button>
      </form>
      <div className="login-foot"><ShieldCheck size={14}/> Single-user access · Encrypted session</div>
    </section>
    <div className="login-caption">ONEPERCENT OS <i>✳</i> BUILT FOR YOUR NEXT 1%</div>
  </main>;
}

export default function App() {
  const [activePage, setActivePage] = useState('Today');
  const [commandOpen, setCommandOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickKind, setQuickKind] = useState<QuickKind>('task');
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const dark = usePrefs((s) => s.dark);
  const setDark = usePrefs((s) => s.setDark);
  const collapsed = usePrefs((s) => s.collapsed);
  const setCollapsed = usePrefs((s) => s.setCollapsed);
  const toast = useTimerEngine();
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(apiEnabled ? 'loading' : 'local');
  const [syncError, setSyncError] = useState('');
  const [apiLoaded, setApiLoaded] = useState(!apiEnabled);
  const [authStatus, setAuthStatus] = useState<'checking' | 'authenticated' | 'unauthenticated'>(apiEnabled ? 'checking' : 'authenticated');
  const retrySync = useRef<() => void>(() => {});

  useEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light'; }, [dark]);

  useEffect(() => {
    if (!apiEnabled) return;
    let active = true;

    void checkSession().then(async (authenticated) => {
      if (!active) return;
      if (!authenticated) {
        setAuthStatus('unauthenticated');
        return;
      }
      const workspace = await loadWorkspace();
      if (!active) return;
      useAppStore.setState(workspace);
      setApiLoaded(true);
      setSyncStatus('connected');
      setSyncError('');
      setAuthStatus('authenticated');
    }).catch((error: unknown) => {
      if (!active) return;
      setSyncStatus('error');
      setSyncError(error instanceof Error ? error.message : 'Workspace could not be loaded.');
    });

    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!apiEnabled || authStatus !== 'authenticated' || !apiLoaded) return;
    let active = true;
    let queue = Promise.resolve();
    let version = 0;
    let saveTimeout = 0;

    const saveCurrentWorkspace = () => {
      const state = useAppStore.getState();
      const snapshot = {
        tasks: state.tasks,
        habits: state.habits,
        inbox: state.inbox,
        transactions: state.transactions,
        sessions: state.sessions,
        notes: state.notes,
        timer: state.timer,
        isSample: state.isSample,
      };
      const requestVersion = ++version;
      setSyncStatus('saving');
      queue = queue.catch(() => {}).then(() => saveWorkspace(snapshot)).then(() => {
        if (active && requestVersion === version) {
          setSyncStatus('connected');
          setSyncError('');
        }
      }).catch((error: unknown) => {
        if (active && requestVersion === version) {
          if (error instanceof UnauthorizedError) {
            setApiLoaded(false);
            setAuthStatus('unauthenticated');
            return;
          }
          setSyncStatus('error');
          setSyncError(error instanceof Error ? error.message : 'Workspace could not be saved.');
        }
      });
    };
    retrySync.current = saveCurrentWorkspace;

    const unsubscribe = useAppStore.subscribe(() => {
      window.clearTimeout(saveTimeout);
      saveTimeout = window.setTimeout(saveCurrentWorkspace, 350);
    });

    return () => {
      active = false;
      window.clearTimeout(saveTimeout);
      unsubscribe();
      retrySync.current = () => {};
    };
  }, [authStatus, apiLoaded]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); setCommandOpen(true); }
      if (mod && e.key.toLowerCase() === 'j') { e.preventDefault(); setQuickOpen(true); }
    };
    const onQuick = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      setQuickKind(detail === 'expense' || detail === 'income' || detail === 'idea' || detail === 'task' ? detail : 'task');
      setQuickOpen(true);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('onepercent:quick-add', onQuick);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('onepercent:quick-add', onQuick); };
  }, []);

  const closeCommand = useCallback(() => setCommandOpen(false), []);
  const closeQuick = useCallback(() => setQuickOpen(false), []);
  const closeNotifications = useCallback(() => setNotificationsOpen(false), []);
  const navigate = useCallback((page: string) => { setActivePage(page); window.scrollTo({ top: 0 }); }, []);
  const handleLogin = useCallback(async (email: string, password: string) => {
    await login(email, password);
    const workspace = await loadWorkspace();
    useAppStore.setState(workspace);
    setApiLoaded(true);
    setSyncStatus('connected');
    setSyncError('');
    setAuthStatus('authenticated');
  }, []);
  const handleLogout = useCallback(async () => {
    try {
      await logout();
      setApiLoaded(false);
      setAuthStatus('unauthenticated');
      setSyncStatus('loading');
    } catch (error) {
      setSyncStatus('error');
      setSyncError(error instanceof Error ? error.message : 'Could not sign out.');
    }
  }, []);

  if (apiEnabled && authStatus === 'unauthenticated') {
    return <div className={`app-shell ${dark ? 'theme-dark' : 'theme-light'}`}><LoginPage onLogin={handleLogin}/></div>;
  }

  if (apiEnabled && !apiLoaded) {
    return <div className={`app-shell ${dark ? 'theme-dark' : 'theme-light'}`}>
      <main className="connection-state">
        <section className="connection-card panel" role={syncStatus === 'error' ? 'alert' : 'status'}>
          <span className="eyebrow">WORKSPACE CONNECTION</span>
          <h1>{syncStatus === 'error' ? 'Could not connect to your workspace' : 'Loading your workspace…'}</h1>
          <p>{syncStatus === 'error' ? syncError : 'Connecting to the API and loading your saved data.'}</p>
          {syncStatus === 'error' && <button className="primary-button" onClick={() => window.location.reload()}>Try again</button>}
        </section>
      </main>
    </div>;
  }

  return <div className={`app-shell ${dark ? 'theme-dark' : 'theme-light'}`}>
    <a className="skip-link" href="#main">Skip to content</a>
    <div className="ambient-background"><div className="ambient-blob blob-one"/><div className="ambient-blob blob-two"/><div className="ambient-grid"/></div>
    <Sidebar active={activePage} onNavigate={navigate} collapsed={collapsed} setCollapsed={setCollapsed}/>
    <main className="main-shell" id="main">
      <Topbar title={activePage} onCommand={() => setCommandOpen(true)} onQuickAdd={() => setQuickOpen(true)} onNotifications={() => setNotificationsOpen(true)} onLogout={() => void handleLogout()} dark={dark} setDark={setDark} syncStatus={syncStatus}/>
      {syncStatus === 'error' && <div className="sync-error" role="alert"><span>Could not save your latest changes: {syncError}</span><button className="text-button" onClick={() => retrySync.current()}>Retry sync</button></div>}
      <AnimatePresence mode="wait">
        <motion.div key={activePage} className="route-view" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }} transition={{ duration: 0.22, ease: 'easeOut' }}>
          {activePage === 'Today' ? <Dashboard onNavigate={navigate} onQuickAdd={() => setQuickOpen(true)}/> : PAGES[activePage] ? PAGES[activePage]() : <GenericModule page={activePage} onQuickAdd={() => setQuickOpen(true)}/>}
        </motion.div>
      </AnimatePresence>
      <footer className="app-footer"><span>ONEPERCENT OS <i>✳</i> PERSONAL OPERATING SYSTEM</span><span>BUILD BETTER DAYS. MAKE BETTER DECISIONS.</span></footer>
    </main>
    <MobileDock active={activePage} onNavigate={navigate} onMore={() => setCommandOpen(true)}/>
    <QuickAddModal open={quickOpen} defaultKind={quickKind} onClose={closeQuick}/>
    <CommandModal open={commandOpen} onClose={closeCommand} onNavigate={navigate}/>
    <NotificationDrawer open={notificationsOpen} onClose={closeNotifications} onNavigate={navigate}/>
    <div className="toast-region" role="status" aria-live="polite">{toast && <div className="toast">{toast}</div>}</div>
  </div>;
}
