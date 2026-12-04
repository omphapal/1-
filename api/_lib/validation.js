export function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const isStringOrNull = (value) => typeof value === 'string' || value === null;

export function isAppData(value) {
  if (!isRecord(value)
    || !['tasks', 'habits', 'inbox', 'transactions', 'sessions', 'notes'].every((key) => Array.isArray(value[key]))
    || typeof value.isSample !== 'boolean'
    || !isRecord(value.timer)) return false;

  const { timer } = value;
  if (!['focus', 'short', 'long'].includes(timer.mode)
    || !Number.isSafeInteger(timer.durationSec) || timer.durationSec <= 0
    || !Number.isSafeInteger(timer.remainingSec) || timer.remainingSec < 0
    || !(timer.endsAt === null || Number.isFinite(timer.endsAt))) return false;

  return value.tasks.every((task) => isRecord(task)
      && typeof task.id === 'string' && typeof task.title === 'string'
      && typeof task.project === 'string' && ['High', 'Medium', 'Low'].includes(task.priority)
      && isStringOrNull(task.due) && isStringOrNull(task.time)
      && typeof task.done === 'boolean' && typeof task.createdAt === 'string'
      && isStringOrNull(task.completedAt))
    && value.habits.every((habit) => isRecord(habit)
      && typeof habit.id === 'string' && typeof habit.name === 'string'
      && ['Health', 'Money', 'Skills', 'People', 'Meaning'].includes(habit.area)
      && Number.isSafeInteger(habit.minutes) && habit.minutes >= 0
      && Array.isArray(habit.log) && habit.log.every((day) => typeof day === 'string')
      && typeof habit.createdAt === 'string')
    && value.inbox.every((item) => isRecord(item)
      && typeof item.id === 'string' && typeof item.title === 'string'
      && ['Idea', 'Link', 'Reminder', 'Note'].includes(item.type)
      && typeof item.createdAt === 'string' && typeof item.important === 'boolean'
      && typeof item.archived === 'boolean')
    && value.transactions.every((transaction) => isRecord(transaction)
      && typeof transaction.id === 'string' && typeof transaction.title === 'string'
      && typeof transaction.category === 'string'
      && Number.isSafeInteger(transaction.amountMinor) && transaction.amountMinor >= 0
      && ['income', 'expense'].includes(transaction.kind)
      && typeof transaction.date === 'string' && typeof transaction.createdAt === 'string')
    && value.sessions.every((session) => isRecord(session)
      && typeof session.id === 'string' && typeof session.label === 'string'
      && typeof session.startedAt === 'string'
      && Number.isSafeInteger(session.durationSec) && session.durationSec > 0)
    && value.notes.every((note) => isRecord(note)
      && typeof note.id === 'string' && typeof note.title === 'string'
      && typeof note.content === 'string' && typeof note.createdAt === 'string'
      && typeof note.updatedAt === 'string');
}
