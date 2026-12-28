import fs from 'node:fs';
import path from 'node:path';
import { listGroups, getMessages, getConversationMessages, insertReport } from './db.js';
import { PERIOD_NAMES, scheduledWindow, manualWindow, formatDateTime, fileStamp } from './time.js';
import { analyzeMessages } from './analyzer.js';
import { REPORTS_DIR, ensureDirs } from './paths.js';
import { loadConfig } from './config.js';

function matchesPattern(group, pattern) {
  const p = String(pattern || '').trim().toLowerCase();
  if (!p) return false;
  return group.jid.toLowerCase() === p || String(group.name || '').toLowerCase().includes(p);
}

export function resolveGroups(cfg, groupFilter = null) {
  const all = listGroups();
  const { mode = 'all', include = [], exclude = [] } = cfg.groups || {};
  const includeList = (include || []).filter((x) => String(x || '').trim());
  const excludeList = (exclude || []).filter((x) => String(x || '').trim());

  let matched = all;
  if (mode === 'include') {
    matched = includeList.length ? matched.filter((g) => includeList.some((p) => matchesPattern(g, p))) : [];
  }
  if (excludeList.length) {
    matched = matched.filter((g) => !excludeList.some((p) => matchesPattern(g, p)));
  }
  if (groupFilter) {
    matched = matched.filter((g) => matchesPattern(g, groupFilter));
  }
  return { matched, totalGroups: all.length };
}

function safeFileSlug(value) {
  const slug = String(value || '')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return slug || 'groups';
}

function attachmentPhrase(n) {
  if (n === 1) return 'منها مرفق واحد';
  if (n === 2) return 'منها مرفقان';
  if (n >= 3 && n <= 10) return `منها ${n} مرفقات`;
  return `منها ${n} مرفقاً`;
}

function renderMarkdown({ period, analysis, window, groupCount, groupFilter }) {
  const { stats, summary, problems, openQuestions, highlights, provider, model, llmError } = analysis;
  const lines = [];
  const title = groupFilter ? `تقرير واتساب — ${groupFilter}` : 'تقرير واتساب';
  lines.push(`# ${title} (${PERIOD_NAMES[period] || period})`);
  lines.push('');
  lines.push(`- **الفترة:** ${window.label} — من ${formatDateTime(window.start)} إلى ${formatDateTime(window.end)}`);
  lines.push(`- **تاريخ التوليد:** ${formatDateTime(Date.now())}`);
  lines.push(`- **طريقة التحليل:** ${provider === 'llm' ? `ذكاء اصطناعي (${model})` : 'تحليل بالكلمات المفتاحية'}`);
  if (llmError) {
    lines.push(`- **ملاحظة:** تعذر التحليل بالذكاء الاصطناعي (${llmError})، وتم الاعتماد على التحليل المحلي.`);
  }
  lines.push('');
  lines.push('## الملخص');
  lines.push('');
  lines.push(summary);
  lines.push('');
  lines.push('## الأرقام الأساسية');
  lines.push('');
  lines.push(`- إجمالي الرسائل: **${stats.total}**${stats.mediaCount ? ` (${attachmentPhrase(stats.mediaCount)})` : ''}`);
  lines.push(`- عدد المشاركين: **${stats.participants}**`);
  lines.push(`- عدد المجموعات المشمولة: **${groupCount}**`);
  if (stats.topSenders.length) {
    lines.push(`- أكثر الأعضاء تفاعلاً: ${stats.topSenders.map((s) => `${s.name} (${s.count})`).join('، ')}`);
  }
  if (stats.topGroups.length > 1) {
    lines.push(`- المجموعات الأكثر نشاطاً: ${stats.topGroups.map((g) => `${g.name} (${g.count})`).join('، ')}`);
  }
  if (stats.topHours.length) {
    lines.push(
      `- أكثر ساعات النشاط: ${stats.topHours.map((h) => `${String(h.hour).padStart(2, '0')}:00 (${h.count})`).join('، ')}`
    );
  }
  lines.push('');
  lines.push('## المشاكل والصعوبات ومقترحات الحلول');
  lines.push('');
  if (!problems.length) {
    lines.push('لم تُرصد مشاكل أو صعوبات واضحة خلال هذه الفترة.');
    lines.push('');
  } else {
    problems.forEach((p, i) => {
      lines.push(`### ${i + 1}) ${p.title}`);
      if (p.details) lines.push(`- **التفاصيل:** ${p.details}`);
      if (p.quotes?.length) {
        lines.push('- **مقتطفات من النقاش:**');
        for (const q of p.quotes) lines.push(`  > ${q}`);
      }
      lines.push(`- **الاقتراح:** ${p.suggestion}`);
      lines.push('');
    });
  }
  lines.push('## أسئلة وتحتاج متابعة');
  lines.push('');
  if (!openQuestions.length) {
    lines.push('لا توجد أسئلة معلّقة بارزة.');
  } else {
    for (const q of openQuestions) lines.push(`- ${q}`);
  }
  lines.push('');
  if (highlights?.length) {
    lines.push('## أبرز الأحداث والقرارات');
    lines.push('');
    for (const h of highlights) lines.push(`- ${h}`);
    lines.push('');
  }
  lines.push('---');
  lines.push('_تم إنشاء هذا التقرير تلقائياً بواسطة مراقب مجموعات واتساب._');
  return lines.join('\n');
}

export async function generateReport({ period = 'daily', scheduled = false, groupFilter = null, from = null, to = null, cfg = loadConfig() }) {
  if (!PERIOD_NAMES[period]) {
    throw new Error(`فترة غير صالحة: ${period} (المسموح: hourly, daily, monthly, yesterday, last7, last30, lastmonth, custom)`);
  }
  if (scheduled && !['hourly', 'daily', 'monthly'].includes(period)) {
    throw new Error('الفترات السابقة متاحة للتقارير اليدوية فقط');
  }
  ensureDirs();

  const window = scheduled ? scheduledWindow(period) : manualWindow(period, new Date(), { from, to });
  const { matched, totalGroups } = resolveGroups(cfg, groupFilter);
  const jids = matched.map((g) => g.jid);
  const groupNames = new Map(listGroups().map((g) => [g.jid, g.name || g.jid]));
  const messages = jids.length ? getMessages({ start: window.start, end: window.end, groupJids: jids }) : [];

  const analysis = await analyzeMessages({
    messages,
    windowLabel: window.label,
    windowStart: window.start,
    windowEnd: window.end,
    groupNames,
    cfg
  });

  const markdown = renderMarkdown({
    period,
    analysis,
    window,
    groupCount: matched.length,
    groupFilter
  });

  const label = groupFilter || (matched.length === 1 ? matched[0].name : 'groups');
  const fileName = `${period}-${fileStamp()}-${safeFileSlug(label)}.md`;
  const filePath = path.join(REPORTS_DIR, fileName);
  fs.writeFileSync(filePath, markdown, 'utf8');

  const groupJid = groupFilter && matched.length === 1 ? matched[0].jid : null;
  const reportId = insertReport({
    period,
    groupJid,
    rangeStart: window.start,
    rangeEnd: window.end,
    content: markdown,
    filePath
  });

  return {
    reportId,
    markdown,
    filePath,
    analysis,
    window,
    messageCount: messages.length,
    groupCount: matched.length,
    totalGroups
  };
}

export async function generateGroupSummary({ jid, name = '', limit = 500, cfg = loadConfig() }) {
  const target = String(jid || '').trim();
  if (!target) throw new Error('معرّف المجموعة غير صالح');
  ensureDirs();
  const messages = getConversationMessages(target, Math.min(1000, Math.max(1, Number(limit) || 500)));
  const groupNames = new Map(listGroups().map((g) => [g.jid, g.name || g.jid]));
  const cleanName = String(name || '').trim() || groupNames.get(target) || messages[0]?.group_name || target;
  if (!messages.length) {
    return {
      ok: false,
      jid: target,
      name: cleanName,
      messageCount: 0,
      error: 'لا توجد رسائل محفوظة لهذه المجموعة بعد. اترك التطبيق متصلاً بواتساب ليستقبل الرسائل ثم أعد المحاولة.'
    };
  }
  const windowStart = messages[0].timestamp;
  const windowEnd = messages[messages.length - 1].timestamp;
  const windowLabel = `آخر ${messages.length} رسالة`;
  const analysis = await analyzeMessages({ messages, windowLabel, windowStart, windowEnd, groupNames, cfg });
  return {
    ok: true,
    jid: target,
    name: cleanName,
    messageCount: messages.length,
    windowStart,
    windowEnd,
    windowLabel,
    generatedAt: Date.now(),
    analysis
  };
}
