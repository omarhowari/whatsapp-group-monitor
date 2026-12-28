import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wgm-test-'));
process.env.WGM_DATA_DIR = path.join(tmp, 'data');
process.env.WGM_AUTH_DIR = path.join(tmp, 'auth');
process.env.WGM_REPORTS_DIR = path.join(tmp, 'reports');
process.env.WGM_CONFIG = path.join(tmp, 'config.json');

const { applyTimezone, manualWindow, localDateKey } = await import('../src/time.js');
const { getDb, saveMessage, upsertGroup, closeDb, listGroups, pruneMessagesOutsideGroups } = await import('../src/db.js');
const { loadConfig } = await import('../src/config.js');
const { seedSampleData } = await import('./sample-data.js');
const { generateReport, generateGroupSummary } = await import('../src/reporter.js');
const { evaluateSchedule } = await import('../src/scheduler.js');
const { extractContent } = await import('../src/whatsapp.js');
const { normalizeVersion, compareVersions, isNewerVersion, parseRelease, checkForUpdate, DESKTOP_ASSET, ANDROID_ASSET } = await import('../src/updater.js');
const { resolveTranscription, transcribeAudioBuffer } = await import('../src/transcribe.js');

let passed = 0;
function check(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  ✔ ${name}`);
  } catch (err) {
    console.error(`  ✘ ${name}\n    ${err.stack || err.message}`);
    process.exitCode = 1;
  }
}

const cfg = loadConfig();
applyTimezone(cfg.timezone);
getDb();

console.log('1) تخزين الرسائل');
const seeded = seedSampleData({ saveMessage, upsertGroup });
check('تم إدخال 18 رسالة تجريبية', () => assert.equal(seeded.inserted, 18));
const groups = listGroups();
check('تم حفظ مجموعتين', () => assert.equal(groups.length, 2));
check('المجموعة الأكثر نشاطاً هي فريق المشروع (12 رسالة)', () => {
  assert.equal(groups[0].name, 'فريق المشروع');
  assert.equal(groups[0].message_count, 12);
});
check('إعادة الإدخال لا تكرر الرسائل (INSERT OR IGNORE)', () => {
  const again = seedSampleData({ saveMessage, upsertGroup });
  assert.equal(again.inserted, 0);
});
check('تُحذف رسائل المحادثات خارج قائمة المجموعات', () => {
  saveMessage({
    id: 'stray-1',
    groupJid: '120363000000000000@g.us',
    groupName: null,
    senderJid: null,
    senderName: 'عضو',
    text: '@',
    mediaType: null,
    timestamp: Date.now(),
    fromMe: false
  });
  assert.equal(pruneMessagesOutsideGroups(), 1);
  assert.equal(listGroups().length, 2);
});

console.log('2) توليد تقرير يومي شامل');
const daily = await generateReport({ period: 'daily', scheduled: false, cfg });
check('يشمل 18 رسالة من مجموعتين', () => {
  assert.equal(daily.messageCount, 18);
  assert.equal(daily.groupCount, 2);
});
check('التحليل محلي بدون مفاتيح LLM', () => assert.equal(daily.analysis.provider, 'heuristic'));
check('اكتُشفت المشاكل الأساسية', () => {
  const titles = daily.analysis.problems.map((p) => p.title);
  for (const expected of [
    'مشاكل تقنية أو أعطال',
    'تأخير أو انقطاع في المتابعة',
    'مشاكل مالية أو دفع',
    'نقص مواد أو مشاكل توريد',
    'خلافات أو توتر في النقاش',
    'طلبات تحتاج توضيحاً أو متابعة'
  ]) {
    assert.ok(titles.includes(expected), `عنوان مفقود: ${expected}`);
  }
  assert.ok(daily.analysis.problems.every((p) => p.suggestion && p.suggestion.length > 10));
});
check('الأسئلة المعلّقة مُلتقطة', () => assert.ok(daily.analysis.openQuestions.length >= 3));
check('الملخص المحلي يستخرج مقتطفات فعلية من النقاش', () => {
  assert.ok(daily.analysis.summary.includes('أبرز ما ذُكر في الرسائل'));
  assert.ok(daily.analysis.summary.includes('الفاتورة'));
});
check('النقاط البارزة مستخرجة محلياً', () => assert.ok(daily.analysis.highlights.length >= 3));
check('الأرقام: 18 رسالة ومرفق واحد و5 مشاركين على الأقل', () => {
  assert.equal(daily.analysis.stats.total, 18);
  assert.equal(daily.analysis.stats.mediaCount, 1);
  assert.ok(daily.analysis.stats.participants >= 5);
});
check('بنية Markdown كاملة', () => {
  const md = daily.markdown;
  for (const section of ['# تقرير واتساب', '## الملخص', '## الأرقام الأساسية', '## المشاكل والصعوبات ومقترحات الحلول', '## أسئلة وتحتاج متابعة', '**الاقتراح:**', 'مقتطفات من النقاش']) {
    assert.ok(md.includes(section), `قسم مفقود: ${section}`);
  }
});
check('حُفظ ملف التقرير وسُجّل في قاعدة البيانات', () => {
  assert.ok(fs.existsSync(daily.filePath));
  assert.equal(fs.readFileSync(daily.filePath, 'utf8'), daily.markdown);
  const row = getDb().prepare('SELECT * FROM reports WHERE id = ?').get(daily.reportId);
  assert.ok(row);
  assert.equal(row.period, 'daily');
});

console.log('3) تصفية المجموعات');
const g1 = await generateReport({ period: 'daily', scheduled: false, groupFilter: 'فريق المشروع', cfg });
check('تصفية باسم مجموعة تعطي 12 رسالة', () => {
  assert.equal(g1.messageCount, 12);
  assert.equal(g1.groupCount, 1);
  assert.ok(g1.markdown.includes('فريق المشروع'));
  assert.ok(g1.analysis.problems.length > 0);
});
const g2 = await generateReport({ period: 'daily', scheduled: false, groupFilter: 'العائلة', cfg });
check('مجموعة العائلة: 6 رسائل بلا مشاكل', () => {
  assert.equal(g2.messageCount, 6);
  assert.equal(g2.analysis.problems.length, 0);
  assert.ok(g2.markdown.includes('لم تُرصد مشاكل'));
});
const incCfg = { ...cfg, groups: { mode: 'include', include: ['العائلة'], exclude: [] } };
const inc = await generateReport({ period: 'daily', scheduled: false, cfg: incCfg });
check('وضع include يقتصر على المجموعة المحددة', () => assert.equal(inc.messageCount, 6));
const excCfg = { ...cfg, groups: { mode: 'all', include: [], exclude: ['فريق'] } };
const exc = await generateReport({ period: 'daily', scheduled: false, cfg: excCfg });
check('قائمة exclude تستبعد المجموعة المطابقة', () => assert.equal(exc.messageCount, 6));

console.log('4) ملخص محادثة مجموعة محددة');
const gs = await generateGroupSummary({ jid: groups[0].jid, name: groups[0].name, cfg });
check('ملخص المحادثة يرجع ملخصاً وموضوعات لرسائل المجموعة', () => {
  assert.equal(gs.ok, true);
  assert.equal(gs.messageCount, 12);
  assert.equal(gs.name, 'فريق المشروع');
  assert.ok(gs.analysis.summary.length > 20);
  assert.ok(Array.isArray(gs.analysis.topics) && gs.analysis.topics.length > 0);
  assert.ok(gs.analysis.problems.length > 0);
  assert.ok(gs.analysis.highlights.length > 0);
  assert.ok(gs.analysis.summary.includes('أبرز ما ذُكر في الرسائل'));
});
const gsEmpty = await generateGroupSummary({ jid: '120363999999999999@g.us', cfg });
check('ملخص مجموعة بلا رسائل يعيد رسالة واضحة', () => {
  assert.equal(gsEmpty.ok, false);
  assert.ok(gsEmpty.error.includes('لا توجد رسائل'));
});

console.log('4) الفترات المجدولة والفورية');
const hourly = await generateReport({ period: 'hourly', scheduled: false, cfg });
check('تقرير آخر ساعة يحتوي الرسائل الحديثة', () => assert.ok(hourly.messageCount > 0));
const hourlyS = await generateReport({ period: 'hourly', scheduled: true, cfg });
check('تقرير الساعة المجدولة يغطي الساعة الماضية', () => {
  assert.equal(hourlyS.window.end % 3600000, 0);
  assert.equal(hourlyS.window.end - hourlyS.window.start, 3600000);
});
const monthly = await generateReport({ period: 'monthly', scheduled: false, cfg });
check('التقرير الشهري اليدوي يغطي الشهر حتى الآن', () => assert.equal(monthly.messageCount, 18));
const monthlyS = await generateReport({ period: 'monthly', scheduled: true, cfg });
check('نافذة الشهر المجدولة تغطي الشهر الماضي كاملاً', () => {
  const s = new Date(monthlyS.window.start);
  const e = new Date(monthlyS.window.end);
  assert.equal(s.getDate(), 1);
  assert.equal(e.getDate(), 1);
  assert.equal(s.getHours(), 0);
  assert.equal(e.getHours(), 0);
  const days = (e - s) / 86400000;
  assert.ok(days === 28 || days === 29 || days === 30 || days === 31, `عدد أيام غير متوقع: ${days}`);
  assert.equal(e.getMonth(), new Date(monthlyS.window.end).getMonth());
});

console.log('5) منطق الجدولة');
const D = (y, m, d, h, min) => new Date(y, m - 1, d, h, min, 0, 0);
check('كل ساعة: تسجيل خط الأساس ثم الاستحقاق عند تغيّر الساعة', () => {
  const s = { period: 'hourly' };
  assert.deepEqual(evaluateSchedule(s, undefined, D(2026, 12, 20, 10, 5), { initial: true }), { action: 'baseline', key: '2026-12-20T10' });
  assert.equal(evaluateSchedule(s, '2026-12-20T10', D(2026, 12, 20, 10, 35)), null);
  assert.deepEqual(evaluateSchedule(s, '2026-12-20T10', D(2026, 12, 20, 11, 0)), { action: 'due', key: '2026-12-20T11' });
});
check('يومي: البدء قبل الموعد لا يمنع تقرير اليوم', () => {
  const s = { period: 'daily', time: '21:00' };
  assert.equal(evaluateSchedule(s, undefined, D(2026, 12, 20, 20, 0), { initial: true }), null);
  assert.deepEqual(evaluateSchedule(s, undefined, D(2026, 12, 20, 21, 0), { initial: false }), { action: 'due', key: '2026-12-20' });
  assert.equal(evaluateSchedule(s, '2026-12-20', D(2026, 12, 20, 21, 30)), null);
  assert.deepEqual(evaluateSchedule(s, '2026-12-20', D(2026, 12, 21, 21, 0)), { action: 'due', key: '2026-12-21' });
});
check('يومي: البدء بعد الموعد يسجّل خط أساس بلا تقرير فوري', () => {
  const s = { period: 'daily', time: '21:00' };
  assert.deepEqual(evaluateSchedule(s, undefined, D(2026, 12, 20, 22, 0), { initial: true }), { action: 'baseline', key: '2026-12-20' });
});
check('شهري: يعمل على يوم 1 وفي شهر أقصر يأخذ آخر يوم', () => {
  const s = { period: 'monthly', day: 1, time: '09:00' };
  assert.equal(evaluateSchedule(s, undefined, D(2026, 12, 1, 8, 30), { initial: true }), null);
  assert.deepEqual(evaluateSchedule(s, '2026-11', D(2026, 12, 1, 9, 0)), { action: 'due', key: '2026-12' });
  assert.equal(evaluateSchedule(s, '2026-12', D(2026, 12, 5, 10, 0)), null);
  assert.deepEqual(evaluateSchedule(s, '2026-12', D(2027, 1, 1, 9, 5)), { action: 'due', key: '2027-01' });
  const s31 = { period: 'monthly', day: 31, time: '09:00' };
  assert.deepEqual(evaluateSchedule(s31, '2026-01', D(2026, 2, 28, 9, 0)), { action: 'due', key: '2026-02' });
  assert.equal(evaluateSchedule(s31, '2026-01', D(2026, 2, 27, 9, 0)), null);
});
check('جدولة معطّلة أو فترة غير معروفة لا تفعل شيئاً', () => {
  assert.equal(evaluateSchedule({ period: 'weekly' }, undefined, new Date(), { initial: true }), null);
});

console.log('6) استخراج نصوص رسائل واتساب');
check('نص عادي وممتد', () => {
  assert.equal(extractContent({ conversation: 'مرحبا' }).text, 'مرحبا');
  assert.equal(extractContent({ extendedTextMessage: { text: 'مرحبا' } }).text, 'مرحبا');
});
check('تعليق صورة ووسائط بلا تعليق', () => {
  assert.deepEqual(extractContent({ imageMessage: { caption: 'صورة المنتج' } }), { text: 'صورة المنتج', mediaType: 'image' });
  assert.deepEqual(extractContent({ audioMessage: {} }), { text: '[رسالة صوتية]', mediaType: 'audio' });
  assert.deepEqual(extractContent({ documentMessage: {} }), { text: '[ملف]', mediaType: 'document' });
});
check('فك تغليف ephemeral وviewOnce', () => {
  assert.equal(extractContent({ ephemeralMessage: { message: { extendedTextMessage: { text: 'مخفي' } } } }).text, 'مخفي');
  assert.equal(extractContent({ viewOnceMessageV2: { message: { imageMessage: { caption: 'مرة واحدة' } } } }).text, 'مرة واحدة');
});
check('تجاهل التفاعلات وبروتوكول الرسائل', () => {
  assert.equal(extractContent({ reactionMessage: { text: '👍' } }).text, '');
  assert.equal(extractContent({ protocolMessage: {} }).text, '');
  assert.equal(extractContent(null).text, '');
});

console.log('7) الرجوع للتحليل المحلي عند فشل LLM');
const brokenCfg = {
  ...cfg,
  analysis: { ...cfg.analysis, llm: { enabled: true, baseUrl: 'http://127.0.0.1:9/v1', apiKey: 'test', model: 'test-model' } }
};
const fallback = await generateReport({ period: 'daily', scheduled: false, cfg: brokenCfg });
check('فشل الاتصال بالنموذج يعطي تقريراً محلياً مع ملاحظة', () => {
  assert.equal(fallback.analysis.provider, 'heuristic');
  assert.ok(fallback.analysis.llmError);
  assert.ok(fallback.markdown.includes('تعذر التحليل بالذكاء الاصطناعي'));
  assert.ok(fallback.analysis.problems.length > 0);
});

console.log('8) فحص التحديثات من GitHub');
check('تطبيع أرقام الإصدارات', () => {
  assert.equal(normalizeVersion('v1.2.3'), '1.2.3');
  assert.equal(normalizeVersion(' 1.2.3-beta.1 '), '1.2.3');
  assert.equal(normalizeVersion(null), '');
});
check('مقارنة الإصدارات', () => {
  assert.equal(compareVersions('1.0.0', '1.0.0'), 0);
  assert.equal(compareVersions('1.0.1', '1.0.0'), 1);
  assert.equal(compareVersions('1.2', '1.10.0'), -1);
  assert.equal(compareVersions('2', '1.9.9'), 1);
});
check('كشف وجود إصدار أحدث', () => {
  assert.equal(isNewerVersion('1.0.0', 'v1.0.1'), true);
  assert.equal(isNewerVersion('1.0.0', 'v1.0.0'), false);
  assert.equal(isNewerVersion('1.2.0', 'v1.1.9'), false);
  assert.equal(isNewerVersion('1.0.0', ''), false);
});
check('تحليل استجابة الإصدار وروابط التحميل', () => {
  const rel = {
    tag_name: 'v1.4.0',
    html_url: 'https://github.com/omarhowari/whatsapp-group-monitor/releases/tag/v1.4.0',
    body: 'تحسينات',
    published_at: '2026-12-20T10:00:00Z',
    assets: [
      { name: DESKTOP_ASSET, browser_download_url: 'https://github.com/o/r/releases/download/v1.4.0/WhatsAppGroupMonitor-win.zip' },
      { name: ANDROID_ASSET, browser_download_url: 'https://github.com/o/r/releases/download/v1.4.0/WGMonitor.apk' }
    ]
  };
  const info = parseRelease(rel, '1.0.0');
  assert.equal(info.hasUpdate, true);
  assert.equal(info.latest, '1.4.0');
  assert.ok(info.downloadUrl.endsWith('WhatsAppGroupMonitor-win.zip'));
  assert.ok(info.androidDownloadUrl.endsWith('WGMonitor.apk'));
  assert.equal(info.notes, 'تحسينات');
  const same = parseRelease({ tag_name: 'v1.0.0', html_url: 'https://github.com/x', assets: [] }, '1.0.0');
  assert.equal(same.hasUpdate, false);
  assert.equal(same.downloadUrl, 'https://github.com/x');
});
let fetchInfo = null;
try {
  fetchInfo = await checkForUpdate('1.0.0', 'o/r', {
    fetchImpl: async (url) => ({
      ok: true,
      status: 200,
      json: async () => ({ tag_name: 'v1.1.0', html_url: 'https://github.com/o/r/releases/tag/v1.1.0', assets: [] })
    })
  });
} catch (err) {
  process.exitCode = 1;
  console.error('  ✘ فحص التحديث عبر fetch وهمي\n    ' + (err.stack || err.message));
}
check('استدعاء GitHub API عبر fetch', () => {
  assert.ok(fetchInfo);
  assert.equal(fetchInfo.hasUpdate, true);
  assert.equal(fetchInfo.latest, '1.1.0');
});


console.log('9) التقارير عن فترات سابقة وتفريغ الصوتيات');
const yWin = manualWindow('yesterday', new Date(2026, 11, 23, 12, 0));
check('نافذة يوم أمس تغطي اليوم السابق كاملاً', () => {
  assert.equal(yWin.start, new Date(2026, 11, 22, 0, 0).getTime());
  assert.equal(yWin.end, new Date(2026, 11, 23, 0, 0).getTime());
});
const pastDay = new Date();
pastDay.setDate(pastDay.getDate() - 2);
const pastTs = new Date(pastDay.getFullYear(), pastDay.getMonth(), pastDay.getDate(), 14, 0).getTime();
const pastKey = localDateKey(pastDay);
upsertGroup('120363000009@g.us', 'فريق المتابعة', pastTs);
saveMessage({
  id: 'past-1', groupJid: '120363000009@g.us', groupName: 'فريق المتابعة', senderJid: '9639001@s.whatsapp.net',
  senderName: 'رامي', text: 'في مشكلة بالتوريد والمواد ناقصة وما في حل', mediaType: null, timestamp: pastTs, fromMe: false
});
saveMessage({
  id: 'past-2', groupJid: '120363000009@g.us', groupName: 'فريق المتابعة', senderJid: '9639002@s.whatsapp.net',
  senderName: 'هبة', text: 'بدنا توضيح من الإدارة متى ستصل المواد؟', mediaType: null, timestamp: pastTs + 60000, fromMe: false
});
saveMessage({
  id: 'past-3', groupJid: '120363000009@g.us', groupName: 'فريق المتابعة', senderJid: '9639001@s.whatsapp.net',
  senderName: 'رامي', text: '[رسالة صوتية] تأكدنا من المورد وسيصل الطلب غداً', mediaType: 'audio', timestamp: pastTs + 120000, fromMe: false
});
const pastReport = await generateReport({ period: 'custom', scheduled: false, from: pastKey, to: pastKey, groupFilter: 'فريق المتابعة', cfg });
check('تقرير فترة مخصصة في يوم سابق يشمل رسائل ذلك اليوم فقط', () => {
  assert.equal(pastReport.messageCount, 3);
  assert.equal(pastReport.groupCount, 1);
  assert.equal(pastReport.window.label, pastKey);
  assert.ok(pastReport.analysis.problems.length > 0);
  assert.ok(pastReport.markdown.includes('## المشاكل والصعوبات ومقترحات الحلول'));
  assert.ok(pastReport.markdown.includes('فريق المتابعة'));
});
const weekReport = await generateReport({ period: 'last7', scheduled: false, groupFilter: 'فريق المتابعة', cfg });
check('تقرير آخر 7 أيام قبل اليوم يلتقط الرسائل السابقة', () => assert.equal(weekReport.messageCount, 3));
const yesterdayReport = await generateReport({ period: 'yesterday', scheduled: false, groupFilter: 'فريق المتابعة', cfg });
check('تقرير يوم أمس يعيد صفراً إذا لم تكن هناك رسائل بالأمس', () => assert.equal(yesterdayReport.messageCount, 0));
let customErr = null;
try { await generateReport({ period: 'custom', scheduled: false, from: '2026-12-10', to: '2026-12-01', cfg }); } catch (e) { customErr = e; }
check('فترة مخصصة مقلوبة تعطي خطأ واضحاً', () => assert.ok(customErr && customErr.message.includes('تاريخ البداية')));

check('إعدادات التفريغ غير جاهزة بلا مفتاح', () => {
  const conf = resolveTranscription({ analysis: { llm: { enabled: true, baseUrl: '', apiKey: '', model: '' }, transcription: { enabled: true, model: 'whisper-1' } } });
  assert.equal(conf.configured, false);
});
check('إعدادات التفريغ تستعير مفتاح LLM عند غياب مفتاح خاص', () => {
  const conf = resolveTranscription({ analysis: { llm: { enabled: true, baseUrl: 'http://x/v1', apiKey: 'k', model: 'm' }, transcription: { enabled: true, model: 'whisper-1' } } });
  assert.equal(conf.configured, true);
  assert.equal(conf.baseUrl, 'http://x/v1');
});
let transcribeReq = null;
const transcript = await transcribeAudioBuffer(Buffer.from('ogg-data'), {
  mimeType: 'audio/ogg',
  cfg: { analysis: { llm: { baseUrl: 'http://stt/v1', apiKey: 'secret', model: '' }, transcription: { enabled: true, model: 'whisper-1' } } },
  fetchImpl: async (url, init) => {
    transcribeReq = { url, init };
    return { ok: true, json: async () => ({ text: '  مرحبا من الصوت  ' }) };
  }
});
check('تفريغ الصوت يرسل الملف إلى /audio/transcriptions ويعيد النص', () => {
  assert.equal(transcript, 'مرحبا من الصوت');
  assert.equal(transcribeReq.url, 'http://stt/v1/audio/transcriptions');
  assert.equal(transcribeReq.init.headers.Authorization, 'Bearer secret');
  assert.ok(transcribeReq.init.body instanceof FormData);
});
let transcribeFail = null;
try {
  await transcribeAudioBuffer(Buffer.from('x'), {
    cfg: { analysis: { llm: { baseUrl: 'http://stt/v1', apiKey: 'k' }, transcription: { enabled: true, model: 'w' } } },
    fetchImpl: async () => ({ ok: false, status: 401, text: async () => 'bad key' })
  });
} catch (e) { transcribeFail = e; }
check('فشل خدمة التفريغ يرفع خطأ واضحاً', () => assert.ok(transcribeFail && transcribeFail.message.includes('HTTP 401')));

closeDb();
fs.rmSync(tmp, { recursive: true, force: true });

if (process.exitCode) {
  console.error('\nفشل بعض الاختبارات.');
} else {
  console.log(`\nكل الاختبارات نجحت (${passed} فحصاً).`);
}
