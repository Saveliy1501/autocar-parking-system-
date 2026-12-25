// Работа с датами: отображение в часовом поясе пользователя и в UTC.
export const userTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

export function utcOffsetLabel(date = new Date()) {
  const minutes = -date.getTimezoneOffset();
  const sign = minutes >= 0 ? '+' : '-';
  const abs = Math.abs(minutes);
  return `UTC${sign}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`;
}

const fmt = (timeZone, withSeconds) =>
  new Intl.DateTimeFormat('ru-RU', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    ...(withSeconds ? { second: '2-digit' } : {}),
  });

export function formatLocal(value, withSeconds = false) {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : fmt(userTimeZone(), withSeconds).format(d);
}

export function formatUtc(value, withSeconds = false) {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : fmt('UTC', withSeconds).format(d);
}

export function formatDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('ru-RU', { timeZone: userTimeZone() });
}

export const formatLongDate = (d = new Date()) =>
  d.toLocaleDateString('ru-RU', { timeZone: userTimeZone(), weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

// Значение для <input type="date"> (YYYY-MM-DD).
export const toDateInput = (value) => (value ? new Date(value).toISOString().slice(0, 10) : '');

export const formatMoney = (n) =>
  `${Number(n || 0).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} BYN`;

export function formatDuration(ms) {
  if (ms <= 0) return '00:00';
  const total = Math.floor(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
