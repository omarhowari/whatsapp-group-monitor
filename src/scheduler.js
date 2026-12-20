import { getScheduleState, setScheduleState } from './db.js';
import { generateReport } from './reporter.js';
import { PERIOD_NAMES, localDateKey, localHourKey, localMonthKey, parseHHMM } from './time.js';
import { loadConfig } from './config.js';

const TICK_MS = 30_000;

function monthEffectiveDay(day, now) {
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  return Math.min(Math.max(1, Number(day) || 1), daysInMonth);
}

export function evaluateSchedule(schedule, lastKey, now = new Date(), { initial = false } = {}) {
  const period = schedule?.period;
  if (period !== 'hourly' && period !== 'daily' && period !== 'monthly') return null;

  let key;
  let reached;

  if (period === 'hourly') {
    key = localHourKey(now);
    reached = true;
  } else if (period === 'daily') {
    key = localDateKey(now);
    const { totalMinutes } = parseHHMM(schedule.time, '21:00');
    reached = now.getHours() * 60 + now.getMinutes() >= totalMinutes;
  } else {
    key = localMonthKey(now);
    const effectiveDay = monthEffectiveDay(schedule.day, now);
    const { totalMinutes } = parseHHMM(schedule.time, '09:00');
    const nowMin = now.getHours() * 60 + now.getMinutes();
    reached =
      now.getDate() > effectiveDay || (now.getDate() === effectiveDay && nowMin >= totalMinutes);
  }

  if (!reached) return null;
  if (lastKey === key) return null;
  if (initial && lastKey === undefined) return { action: 'baseline', key };
  return { action: 'due', key };
}

export function scheduleId(schedule) {
  return schedule.id || `${schedule.period}-${schedule.time || ''}-${schedule.day || ''}`;
}

export function startScheduler({ onReport } = {}) {
  let timer = null;
  let firstTick = true;
  let busy = false;
  const log = (...parts) => console.log('[المجدول]', ...parts);

  async function tick() {
    if (busy) return;
    busy = true;
    try {
      const now = new Date();
      const cfg = loadConfig();
      for (const schedule of cfg.schedules || []) {
        if (!schedule || schedule.enabled === false) continue;
        const id = scheduleId(schedule);
        const stateKey = `last:${id}`;
        const lastKey = getScheduleState(stateKey);
        const verdict = evaluateSchedule(schedule, lastKey, now, { initial: firstTick });
        if (!verdict) continue;

        if (verdict.action === 'baseline') {
          setScheduleState(stateKey, verdict.key);
          log(`تم تفعيل الجدولة "${id}" (${PERIOD_NAMES[schedule.period]}) — سيبدأ التوليد التلقائي من الموعد القادم.`);
          continue;
        }

        log(`حان موعد التقرير "${id}" (${PERIOD_NAMES[schedule.period]}) — جارٍ التوليد...`);
        try {
          const result = await generateReport({
            period: schedule.period,
            scheduled: true,
            groupFilter: schedule.group || null,
            cfg
          });
          setScheduleState(stateKey, verdict.key);
          log(`تم إنشاء التقرير: ${result.filePath} (${result.messageCount} رسالة من ${result.groupCount} مجموعة)`);
          if (onReport) onReport(result);
        } catch (err) {
          setScheduleState(stateKey, verdict.key);
          console.error(`[المجدول] فشل توليد التقرير "${id}": ${err?.message || err}`);
        }
      }
    } finally {
      busy = false;
      firstTick = false;
    }
  }

  tick();
  timer = setInterval(tick, TICK_MS);
  return {
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
    }
  };
}
