const HOUR_MS = 3600_000;

export const PERIOD_NAMES = {
  hourly: 'كل ساعة',
  daily: 'يومي',
  monthly: 'شهري'
};

export function applyTimezone(tz) {
  if (tz) process.env.TZ = tz;
}

function pad(n) {
  return String(n).padStart(2, '0');
}

export function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function addDays(date, n) {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

export function startOfMonth(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(1);
  return d;
}

export function addMonths(date, n) {
  const d = startOfMonth(date);
  d.setMonth(d.getMonth() + n);
  return d;
}

export function scheduledWindow(period, now = new Date()) {
  if (period === 'hourly') {
    const end = new Date(now);
    end.setMinutes(0, 0, 0);
    return { start: end.getTime() - HOUR_MS, end: end.getTime(), label: 'الساعة الماضية' };
  }
  if (period === 'daily') {
    const end = startOfDay(now);
    const start = addDays(end, -1);
    return { start: start.getTime(), end: end.getTime(), label: 'يوم أمس' };
  }
  if (period === 'monthly') {
    const end = startOfMonth(now);
    const start = addMonths(end, -1);
    return { start: start.getTime(), end: end.getTime(), label: 'الشهر الماضي' };
  }
  throw new Error(`فترة غير معروفة: ${period}`);
}

export function manualWindow(period, now = new Date()) {
  if (period === 'hourly') {
    return { start: now.getTime() - HOUR_MS, end: now.getTime(), label: 'آخر ساعة' };
  }
  if (period === 'daily') {
    return { start: startOfDay(now).getTime(), end: now.getTime(), label: 'اليوم حتى الآن' };
  }
  if (period === 'monthly') {
    return { start: startOfMonth(now).getTime(), end: now.getTime(), label: 'هذا الشهر حتى الآن' };
  }
  throw new Error(`فترة غير معروفة: ${period}`);
}

export function formatDateTime(ms) {
  return new Intl.DateTimeFormat('ar-SY-u-nu-latn', {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(new Date(ms));
}

export function formatDate(ms) {
  return new Intl.DateTimeFormat('ar-SY-u-nu-latn', { dateStyle: 'medium' }).format(new Date(ms));
}

export function formatClock(ms) {
  return new Intl.DateTimeFormat('ar-SY-u-nu-latn', {
    hour: '2-digit',
    minute: '2-digit'
  }).format(new Date(ms));
}

export function fileStamp(ms = Date.now()) {
  const d = new Date(ms);
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
}

export function localDateKey(date = new Date()) {
  const d = new Date(date);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function localHourKey(date = new Date()) {
  const d = new Date(date);
  return `${localDateKey(d)}T${pad(d.getHours())}`;
}

export function localMonthKey(date = new Date()) {
  const d = new Date(date);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function parseHHMM(value, fallback = '09:00') {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(value || ''));
  if (!m) return parseHHMM(fallback);
  const hours = Math.min(23, Math.max(0, Number(m[1])));
  const minutes = Math.min(59, Math.max(0, Number(m[2])));
  return { hours, minutes, totalMinutes: hours * 60 + minutes };
}
