#!/usr/bin/env node
import path from 'node:path';
import { ROOT } from './paths.js';
import { loadConfig } from './config.js';
import { applyTimezone, formatDateTime } from './time.js';
import { getDb, closeDb, listGroups } from './db.js';

try {
  if (typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(path.join(ROOT, '.env'));
  }
} catch {
  /* لا يوجد ملف .env — نتابع بالإعدادات الافتراضية */
}

const args = process.argv.slice(2);
const cmd = args[0] || 'start';

function printHelp() {
  console.log(`مراقب مجموعات واتساب

الاستخدام:
  node src/index.js [start]                 تشغيل المراقب (ربط واتساب + حفظ الرسائل + التقارير المجدولة)
  node src/index.js report [الفترة] [--group "اسم"] [--from YYYY-MM-DD --to YYYY-MM-DD]   توليد تقرير فوري وحفظه
      الفترات: hourly (آخر ساعة) | daily (اليوم حتى الآن) | monthly (هذا الشهر حتى الآن)
               yesterday (يوم أمس) | last7 (آخر 7 أيام قبل اليوم) | last30 (آخر 30 يوماً قبل اليوم) | lastmonth (الشهر الماضي) | custom (فترة مخصصة مع --from و--to)
  node src/index.js groups                  عرض المجموعات المحفوظة وعدد رسائلها
  node src/index.js --help

الإعدادات:
  config.json   المنطقة الزمنية، المجموعات المشمولة/المستثناة، مواعيد التقارير، إعدادات الذكاء الاصطناعي
  .env          متغيرات اختيارية: WHATSAPP_PHONE، LLM_BASE_URL، LLM_API_KEY، LLM_MODEL، TRANSCRIBE_BASE_URL، TRANSCRIBE_API_KEY، TRANSCRIBE_MODEL، WGM_VERBOSE`);
}

async function main() {
  if (cmd === '--help' || cmd === '-h' || cmd === 'help') {
    printHelp();
    return;
  }

  const cfg = loadConfig();
  applyTimezone(cfg.timezone);
  getDb();

  if (cmd === 'report') {
    const period = args[1] && !args[1].startsWith('--') ? args[1] : 'daily';
    const groupIdx = args.indexOf('--group');
    const groupEq = args.find((a) => a.startsWith('--group='));
    const groupFilter = groupIdx !== -1 ? args[groupIdx + 1] : groupEq ? groupEq.slice('--group='.length) : null;
    const fromEq = args.find((a) => a.startsWith('--from='));
    const toEq = args.find((a) => a.startsWith('--to='));
    const fromIdx = args.indexOf('--from');
    const toIdx = args.indexOf('--to');
    const from = fromEq ? fromEq.slice('--from='.length) : fromIdx !== -1 ? args[fromIdx + 1] : null;
    const to = toEq ? toEq.slice('--to='.length) : toIdx !== -1 ? args[toIdx + 1] : null;

    const { generateReport } = await import('./reporter.js');
    const result = await generateReport({ period, scheduled: false, groupFilter: groupFilter || null, from, to, cfg });
    console.log(result.markdown);
    console.log(`\nتم حفظ التقرير في: ${result.filePath}`);
    closeDb();
    return;
  }

  if (cmd === 'groups') {
    const groups = listGroups();
    if (!groups.length) {
      console.log('لا توجد مجموعات محفوظة بعد. شغّل التطبيق (npm start) واربط واتساب أولاً.');
      closeDb();
      return;
    }
    console.log(`المجموعات المحفوظة (${groups.length}):`);
    for (const g of groups) {
      console.log(`- ${g.name || g.jid}`);
      console.log(`    المعرّف: ${g.jid}`);
      console.log(
        `    الرسائل: ${g.message_count}${g.last_message_at ? ` — آخر رسالة: ${formatDateTime(g.last_message_at)}` : ''}`
      );
    }
    closeDb();
    return;
  }

  if (cmd === 'start' || cmd === 'run' || cmd === 'monitor') {
    const [{ connectToWhatsApp }, { startScheduler }] = await Promise.all([
      import('./whatsapp.js'),
      import('./scheduler.js')
    ]);

    console.log('=== مراقب مجموعات واتساب ===');
    console.log(`المنطقة الزمنية: ${cfg.timezone}`);
    const enabled = (cfg.schedules || []).filter((s) => s && s.enabled !== false);
    if (enabled.length) {
      const desc = enabled.map((s) => {
        if (s.period === 'hourly') return `${s.id || 'hourly'}: كل ساعة`;
        if (s.period === 'daily') return `${s.id || 'daily'}: يومياً الساعة ${s.time || '21:00'}`;
        return `${s.id || 'monthly'}: شهرياً يوم ${s.day || 1} الساعة ${s.time || '09:00'}`;
      });
      console.log(`التقارير المجدولة: ${desc.join(' | ')}`);
    } else {
      console.log('لا توجد تقارير مجدولة مفعّلة — فعّلها من config.json أو استخدم: npm run report');
    }

    startScheduler();
    await connectToWhatsApp();

    const shutdown = () => {
      console.log('\nإيقاف التطبيق...');
      closeDb();
      process.exit(0);
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
    return;
  }

  console.error(`أمر غير معروف: ${cmd}`);
  printHelp();
  process.exitCode = 1;
}

main().catch((err) => {
  console.error('خطأ:', err?.message || err);
  closeDb();
  process.exit(1);
});
