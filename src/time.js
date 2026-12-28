const HOUR_MS = 3600_000;

export const PERIOD_NAMES = {
  hourly: 'كل ساعة',
  daily: 'يومي',
  monthly: 'شهري',
  yesterday: 'يوم أمس',
  last7: 'آخر 7 أيام',
  last30: 'آخر 30 يوماً',
  lastmonth: 'الشهر الماضي',
  custom: 'فترة مخصصة'
};

function parseDateBoundary(value, endOfDay = false) {
  const s = String(value || '').trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (Number.isNaN(d.getTime())) return null;
  if (endOfDay) d.setDate(d.getDate() + 1);
  else d.setHours(0, 0, 0, 0);
  return d.getTime();
}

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

export function manualWindow(period, now = new Date(), opts = {}) {
  if (period === 'hourly') {
    return { start: now.getTime() - HOUR_MS, end: now.getTime(), label: 'آخر ساعة' };
  }
  if (period === 'daily') {
    return { start: startOfDay(now).getTime(), end: now.getTime(), label: 'اليوم حتى الآن' };
  }
  if (period === 'monthly') {
    return { start: startOfMonth(now).getTime(), end: now.getTime(), label: 'هذا الشهر حتى الآن' };
  }
  if (period === 'yesterday') {
    const end = startOfDay(now);
    return { start: addDays(end, -1).getTime(), end: end.getTime(), label: 'يوم أمس' };
  }
  if (period === 'last7' || period === 'last30') {
    const days = period === 'last7' ? 7 : 30;
    const end = startOfDay(now);
    return {
      start: addDays(end, -days).getTime(),
      end: end.getTime(),
      label: period === 'last7' ? 'آخر 7 أيام قبل اليوم' : 'آخر 30 يوماً قبل اليوم'
    };
  }
  if (period === 'lastmonth') {
    const end = startOfMonth(now);
    return { start: addMonths(end, -1).getTime(), end: end.getTime(), label: 'الشهر الماضي' };
  }
  if (period === 'custom') {
    const start = parseDateBoundary(opts.from, false);
    const end = parseDateBoundary(opts.to, true);
    if (start == null || end == null) throw new Error('يرجى تحديد تاريخ البداية والنهاية بصيغة صحيحة (YYYY-MM-DD)');
    if (start >= end) throw new Error('تاريخ البداية يجب أن يكون قبل تاريخ النهاية أو مساوياً له');
    const fromLabel = String(opts.from).trim();
    const toLabel = String(opts.to).trim();
    return { start, end, label: fromLabel === toLabel ? fromLabel : `من ${fromLabel} إلى ${toLabel}` };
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
