import { formatClock, formatDateTime } from './time.js';

const PROBLEM_RULES = [
  {
    key: 'tech',
    title: 'مشاكل تقنية أو أعطال',
    pattern: /(عطل|عطلان|خربان|خراب|مش شغال|مو شغال|ما شغال|ما عم يشتغل|ما بيشتغل|ما يشتغل|لا يعمل|متوقف|توقف|ما في كهربا|ما في كهرباء|انقطاع الكهرباء|انقطاع الكهربا|ما في نت|ما في إنترنت|ما في انترنت|النت مقطوع|مقطوع|السيرفر طاح|السيرفر وقع|بطيء|بطيئة|تعليق|error|crash|bug|باغ)/iu,
    suggestion:
      'توثيق العطل بدقة (متى بدأ، ما الذي تغيّر قبله، هل يتكرر)، تعيين مسؤول واحد للمتابعة، وتجربة الحلول الأساسية: إعادة التشغيل، تحديث التطبيق، والتأكد من الاتصال، ثم مشاركة النتيجة في المجموعة.'
  },
  {
    key: 'delay',
    title: 'تأخير أو انقطاع في المتابعة',
    pattern: /(تأخر|تأخير|متأخر|متأخرة|لسا ما|ما وصل|ما وصلني|ما وصلت|ما وصلنا|لم يصل|لم تصل|تأجيل|مؤجل|مؤجلة|انقطع|انقطاع|ما في متابعة|ما حدا متابع|عالق|معلق|ما تقدم|ما تقدمو|توقفنا|ننتظر)/iu,
    suggestion:
      'الاتفاق على موعد نهائي واضح لكل بند، وكتابة اسم المسؤول عن كل مهمة في المجموعة، واستخدام تذكير قبل الموعد، وتقسيم المهام المتعثرة إلى خطوات أصغر.'
  },
  {
    key: 'money',
    title: 'مشاكل مالية أو دفع',
    pattern: /(دفع|الدفع|دفعت|دفعات|فلوس|مصاري|مبلغ|مبالغ|فاتورة|فواتير|تسعير|أسعار|اسعار|سعر|راتب|رواتب|كلفة|تكلفة|تكاليف|ديون|دين|مستحقات|تحويل|تحويلات|مصاريف|ميزانية|ميزانيه|ضريبة|ضريبه)/iu,
    suggestion:
      'جمع المبلغ المطلوب وموعد الاستحقاق في رسالة واحدة واضحة، تحديد جهة واحدة للتحصيل أو الدفع، وتوثيق كل عملية برقم مرجعي وتاريخ.'
  },
  {
    key: 'supply',
    title: 'نقص مواد أو مشاكل توريد',
    pattern: /(ناقص|نقص|نفد|غير متوفر|غير متوفرة|مو متوفر|مش متوفر|ما في مواد|ما في بضاعة|ما في بضاعه|توريد|مخزون|بضاعة|بضاعه|طلبية)/iu,
    suggestion:
      'إعداد قائمة بالنواقص وتحديد الكميات المطلوبة، الاتفاق مع مورّد بديل احتياطي، وتحديد تاريخ تسليم جديد ومتابعته يومياً حتى الإغلاق.'
  },
  {
    key: 'conflict',
    title: 'خلافات أو توتر في النقاش',
    pattern: /(خلاف|خلافات|زعل|زعلان|زعلانة|مشادة|جدال|نقاش حاد|رفض|اعتراض|ممنوع|تجاوز|إهانة|اهانة|ظلم|غير مقبول|مو مقبول|مش مقبول|ما اتفقنا|رفضوا|رفضنا)/iu,
    suggestion:
      'تلخيص نقاط الاتفاق والاختلاف في رسالة محايدة، تهدئة النقاش بطرح الحلول بدل الاتهامات، والاتفاق على جلسة قصيرة أو تصويت واضح لحسم القرار.'
  },
  {
    key: 'clarity',
    title: 'طلبات تحتاج توضيحاً أو متابعة',
    pattern: /(غير واضح|مو واضح|مش واضح|ما فهمت|ما فهمنا|غير مفهوم|غير مفهومة|معلومات ناقصة|معلومات ناقصه|بدنا توضيح|محتاج توضيح|محتاجين توضيح|ما في معلومات|ما حدا رد|ما حد رد|ما حدى رد|محد رد|ما في رد|ما في جواب|ما حد جاوب|ما حدا جاوب)/iu,
    suggestion:
      'تثبيت (Pin) رسالة تلخّص القرار والمطلوب من كل طرف، وتحديد من يجيب على الأسئلة المعلّقة خلال مدة قصيرة، وطلب توضيح محدد بدل الأسئلة العامة.'
  },
  {
    key: 'safety',
    title: 'مخاطر أو مشاكل سلامة',
    pattern: /(خطر|خطير|خطيرة|حادث|إصابة|اصابة|سلامة|حريق|سرقة|سرقه|تسريب|اختراق|احتيال|نصب|طوارئ)/iu,
    suggestion:
      'التعامل مع الأمر فوراً كأولوية، التحقق من المعلومات من مصدر موثوق، تحذير باقي الأعضاء برسالة واضحة، وتوثيق الحادث لمنع تكراره.'
  },
  {
    key: 'general',
    title: 'مشاكل وصعوبات عامة',
    pattern: /(مشكلة|مشكله|مشاكل|صعوبة|صعوبه|صعوبات|معضلة|معضله|عقبة|عقبه|تحديات|عائق|مأزق|مازق|ورطة|ورطه)/iu,
    suggestion:
      'تحديد المشكلة الأساسية بعبارة واحدة، التفريق بين الأعراض والأسباب، توزيع الحلول على خطوات قابلة للقياس مع مسؤول وموعد لكل خطوة، ومراجعة التقدم في الرسالة التالية.'
  }
];

const MEDIA_LABELS = {
  image: 'صورة',
  video: 'فيديو',
  audio: 'تسجيل صوتي',
  sticker: 'ملصق',
  document: 'ملف',
  location: 'موقع',
  contact: 'جهة اتصال'
};

export function mediaLabel(type) {
  return MEDIA_LABELS[type] || '';
}

function arCount(n, forms) {
  if (n === 1) return forms.one;
  if (n === 2) return forms.two;
  if (n >= 3 && n <= 10) return `${n} ${forms.few}`;
  return `${n} ${forms.many}`;
}

const MSG_FORMS = { one: 'رسالة واحدة', two: 'رسالتان', few: 'رسائل', many: 'رسالة' };
const MSG_LINKED = { one: 'رسالة واحدة مرتبطة', two: 'رسالتان مرتبطتان', few: 'رسائل مرتبطة', many: 'رسالة مرتبطة' };
const MEMBER_FORMS = { one: 'عضو واحد', two: 'عضوان', few: 'أعضاء', many: 'عضواً' };
const QUESTION_FORMS = { one: 'سؤال واحد', two: 'سؤالان', few: 'أسئلة', many: 'سؤالاً' };

function snippet(text, max = 160) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return clean.slice(0, max - 1).trimEnd() + '…';
}

function formatQuote(msg) {
  const sender = msg.sender_name || msg.sender_jid || 'عضو';
  return `«${snippet(msg.text)}» — ${sender} (${formatClock(msg.timestamp)})`;
}

function isQuestion(text) {
  return /[؟?]/.test(text);
}

const STOPWORDS = new Set([
  'من', 'في', 'على', 'عن', 'إلى', 'الى', 'مع', 'هذا', 'هذه', 'ذلك', 'تلك', 'التي', 'الذي', 'الذين',
  'كان', 'كانت', 'يكون', 'تكون', 'ما', 'لا', 'لم', 'لن', 'إن', 'ان', 'أن', 'أو', 'او', 'يا', 'كل', 'بعد',
  'قبل', 'عند', 'حتى', 'ثم', 'بس', 'عم', 'شو', 'كيف', 'ليش', 'ليه', 'وين', 'متى', 'هو', 'هي', 'هم',
  'أنا', 'انا', 'نحن', 'أنت', 'انت', 'كنت', 'هيك', 'هاد', 'هادا', 'هاي', 'هيدي', 'كمان', 'برضو',
  'يعني', 'شي', 'شغلة', 'شيء', 'اليوم', 'امبارح', 'بكرا', 'تمام', 'اوكي', 'الله', 'والله', 'عليه',
  'عليها', 'عليهن', 'فيه', 'فيها', 'منه', 'منها', 'له', 'لها', 'بها', 'ولا', 'وما', 'وفي', 'ومن', 'لو',
  'إذا', 'اذا', 'لأن', 'لان', 'قد', 'بعض', 'غير', 'بين', 'خلال', 'حول', 'دون', 'سوى', 'لدى', 'منذ',
  'أي', 'اي', 'أين', 'كيف', 'لماذا', 'ماذا', 'مين', 'هنا', 'هناك', 'دائماً', 'دائما', 'كثير', 'كتير',
  'أكثر', 'اكثر', 'أقل', 'اقل', 'جدا', 'جداً', 'أيضا', 'ايضا', 'كذلك', 'كدة', 'هكذا', 'اللي', 'اللّي',
  'يلي', 'مثل', 'مثلا', 'مثلاً', 'عشان', 'لأنو', 'لانو', 'لأنه', 'لانه', 'أكيد', 'اكيد', 'طبعا', 'طبعاً',
  'the', 'and', 'you', 'for', 'that', 'this', 'with', 'have', 'from', 'was', 'are', 'but', 'not', 'they',
  'what', 'when', 'will', 'your', 'can', 'all', 'has', 'had', 'them', 'there', 'their', 'about', 'into',
  'ok', 'okay', 'yes', 'no'
]);

export function extractTopics(messages, limit = 6) {
  const counts = new Map();
  for (const m of messages || []) {
    const text = String(m?.text || '').replace(/[\u064B-\u065F\u0670]/g, '');
    const words = text.split(/[^\p{L}\p{N}]+/u);
    for (const raw of words) {
      const w = raw.trim();
      if (w.length < 3) continue;
      if (/^\d+$/.test(w)) continue;
      const key = w.toLowerCase();
      if (STOPWORDS.has(key)) continue;
      counts.set(w, (counts.get(w) || 0) + 1);
    }
  }
  const all = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const repeated = all.filter(([, c]) => c >= 2);
  const picked = repeated.length ? repeated : all;
  return picked.slice(0, limit).map(([w, c]) => (repeated.length ? `${w} (${c})` : w));
}

function computeStats(messages, groupNames) {
  const senders = new Map();
  const groups = new Map();
  const hours = new Map();
  let mediaCount = 0;
  let fromMeCount = 0;

  for (const m of messages) {
    const sender = m.sender_name || m.sender_jid || 'غير معروف';
    senders.set(sender, (senders.get(sender) || 0) + 1);
    const group = m.group_name || groupNames.get(m.group_jid) || m.group_jid;
    groups.set(group, (groups.get(group) || 0) + 1);
    const hour = new Date(m.timestamp).getHours();
    hours.set(hour, (hours.get(hour) || 0) + 1);
    if (m.media_type) mediaCount++;
    if (m.from_me) fromMeCount++;
  }

  const top = (map, n) => [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);

  return {
    total: messages.length,
    participants: senders.size,
    mediaCount,
    fromMeCount,
    topSenders: top(senders, 5).map(([name, count]) => ({ name, count })),
    topGroups: top(groups, 6).map(([name, count]) => ({ name, count })),
    topHours: top(hours, 3).map(([hour, count]) => ({ hour, count })),
    firstAt: messages.length ? messages[0].timestamp : null,
    lastAt: messages.length ? messages[messages.length - 1].timestamp : null
  };
}

function heuristicAnalysis({ messages, windowLabel, groupNames }) {
  const stats = computeStats(messages, groupNames);

  const buckets = new Map();
  for (const rule of PROBLEM_RULES) buckets.set(rule.key, { rule, matches: [] });
  const questionMsgs = [];

  for (const m of messages) {
    for (const rule of PROBLEM_RULES) {
      if (rule.pattern.test(m.text)) buckets.get(rule.key).matches.push(m);
    }
    if (isQuestion(m.text)) questionMsgs.push(m);
  }

  const problems = [...buckets.values()]
    .filter((b) => b.matches.length > 0)
    .map((b) => ({
      title: b.rule.title,
      count: b.matches.length,
      details: `رُصدت ${arCount(b.matches.length, MSG_LINKED)} بهذا الموضوع خلال الفترة.`,
      suggestion: b.rule.suggestion,
      quotes: b.matches.slice(-3).reverse().map(formatQuote)
    }))
    .sort((a, b) => b.count - a.count);

  const openQuestions = questionMsgs.slice(-8).reverse().map(formatQuote);

  const sentences = [];
  if (stats.total === 0) {
    sentences.push(`لا توجد رسائل مسجلة خلال ${windowLabel}.`);
  } else {
    sentences.push(
      `شهدت ${stats.topGroups.length > 1 ? 'المجموعات المتابَعة' : 'المجموعة'} ${arCount(stats.total, MSG_FORMS)} من ${arCount(stats.participants, MEMBER_FORMS)} خلال ${windowLabel}.`
    );
    const named = problems.filter((p) => p.title !== 'مشاكل وصعوبات عامة');
    const topProblems = (named.length ? named : problems).slice(0, 3);
    if (topProblems.length) {
      sentences.push(
        `أبرز المواضيع التي قد تمثل مشاكل أو صعوبات: ${topProblems.map((p) => `${p.title} (${p.count})`).join('، ')}.`
      );
    } else {
      sentences.push('لم تُرصد كلمات دالة على مشاكل واضحة؛ يبدو النقاش عاماً.');
    }
    if (openQuestions.length) {
      sentences.push(`هناك ${arCount(openQuestions.length, QUESTION_FORMS)} ${openQuestions.length === 2 || openQuestions.length === 1 ? 'يحتاج' : 'تحتاج'} متابعة أو رداً.`);
    }
  }

  return {
    provider: 'heuristic',
    summary: sentences.join(' '),
    topics: extractTopics(messages),
    problems,
    openQuestions,
    highlights: [],
    stats
  };
}

const LLM_SYSTEM_PROMPT = `أنت محلل محترف لمحادثات مجموعات واتساب. ستتلقى قائمة رسائل خلال فترة زمنية محددة.
مهمتك:
1) تلخيص ما دار في المجموعة في 2-4 جمل بالعربية.
2) استخراج المشاكل والصعوبات الحقيقية التي طُرحت (وليس كل رسالة سلبية)، مع اقتراح عملي مختصر لحل كل مشكلة.
3) رصد الأسئلة أو الطلبات التي لم تُحسم.
4) إبراز أبرز الأحداث أو القرارات.
أعد الإجابة بصيغة JSON فقط بهذا الشكل:
{"summary":"...","topics":["..."],"problems":[{"title":"...","details":"...","suggestion":"..."}],"open_questions":["..."],"highlights":["..."]}
لا تختلق معلومات غير موجودة في الرسائل. اكتب كل النصوص بالعربية الفصحى المبسطة. إن لم توجد مشاكل فأعد مصفوفة فارغة.`;

function parseJsonLoose(raw) {
  let text = String(raw || '').trim();
  text = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) throw new Error('استجابة النموذج لا تحتوي JSON صالحاً');
  return JSON.parse(text.slice(start, end + 1));
}

function asString(value, fallback = '') {
  if (value == null) return fallback;
  const s = String(value).trim();
  return s || fallback;
}

function asStringList(value) {
  if (!Array.isArray(value)) return [];
  return value.map((v) => asString(v)).filter(Boolean);
}

async function llmAnalysis({ messages, windowLabel, windowStart, windowEnd, groupNames, cfg }) {
  const llm = cfg.analysis?.llm;
  if (!llm?.enabled || !llm.apiKey || !llm.model) return null;

  const maxMessages = cfg.analysis.maxMessagesPerReport || 400;
  const maxChars = cfg.analysis.maxLlmChars || 24000;
  const selected = messages.slice(-maxMessages);

  const lines = [];
  let chars = 0;
  for (let i = selected.length - 1; i >= 0; i--) {
    const m = selected[i];
    const group = m.group_name || groupNames.get(m.group_jid) || '';
    const sender = m.sender_name || m.sender_jid || 'عضو';
    const prefix = group ? `${group} | ${sender}` : sender;
    const line = `[${formatDateTime(m.timestamp)}] ${prefix}: ${snippet(m.text, 500)}`;
    if (chars + line.length > maxChars && lines.length > 0) break;
    lines.unshift(line);
    chars += line.length + 1;
  }

  const groupList = [...new Set(selected.map((m) => m.group_name || groupNames.get(m.group_jid) || m.group_jid))];
  const userContent = [
    `الفترة: ${windowLabel} (${formatDateTime(windowStart)} — ${formatDateTime(windowEnd)})`,
    `المجموعات: ${groupList.join('، ')}`,
    `عدد الرسائل: ${messages.length}${selected.length < messages.length ? ` (تم إرسال آخر ${selected.length} رسالة للنموذج)` : ''}`,
    '--- بداية الرسائل ---',
    ...lines,
    '--- نهاية الرسائل ---'
  ].join('\n');

  const baseUrl = String(llm.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${llm.apiKey}`
    },
    body: JSON.stringify({
      model: llm.model,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: LLM_SYSTEM_PROMPT },
        { role: 'user', content: userContent }
      ]
    }),
    signal: AbortSignal.timeout(90_000)
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status} ${body.slice(0, 200)}`);
  }

  const data = await res.json();
  const parsed = parseJsonLoose(data.choices?.[0]?.message?.content);

  const problems = (Array.isArray(parsed.problems) ? parsed.problems : [])
    .map((p) => ({
      title: asString(p?.title, 'مشكلة غير معنونة'),
      details: asString(p?.details),
      suggestion: asString(p?.suggestion, 'مناقشة الموضوع في المجموعة وتحديد مسؤول وموعد للحل.'),
      quotes: asStringList(p?.quotes)
    }))
    .filter((p) => p.title || p.details);

  const topics = asStringList(parsed.topics);
  return {
    provider: 'llm',
    model: llm.model,
    summary: asString(parsed.summary, 'تعذر استخراج ملخص من النموذج.'),
    topics: topics.length ? topics : extractTopics(messages),
    problems,
    openQuestions: asStringList(parsed.open_questions),
    highlights: asStringList(parsed.highlights)
  };
}

export async function analyzeMessages({ messages, windowLabel, windowStart, windowEnd, groupNames, cfg }) {
  const stats = computeStats(messages, groupNames);

  if (messages.length === 0) {
    return {
      provider: 'heuristic',
      summary: `لا توجد رسائل مسجلة خلال ${windowLabel}.`,
      topics: [],
      problems: [],
      openQuestions: [],
      highlights: [],
      stats
    };
  }

  let llmError = null;
  try {
    const viaLlm = await llmAnalysis({ messages, windowLabel, windowStart, windowEnd, groupNames, cfg });
    if (viaLlm) {
      return { ...viaLlm, stats, llmError: null };
    }
  } catch (err) {
    llmError = err?.message || String(err);
    console.warn(`[تحذير] فشل التحليل بالذكاء الاصطناعي (${llmError}) — سيتم استخدام التحليل بالكلمات المفتاحية.`);
  }

  const heuristic = heuristicAnalysis({ messages, windowLabel, groupNames });
  return { ...heuristic, stats, llmError };
}
