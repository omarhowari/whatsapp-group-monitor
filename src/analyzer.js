import { formatClock, formatDateTime } from './time.js';

export function normalizeForMatch(text) {
  return String(text || '')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2069\u061C\uFEFF]/g, ' ')
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u0640\u06D6-\u06ED]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const PROBLEM_RULES = [
  {
    key: 'tech',
    title: 'مشاكل تقنية أو أعطال',
    pattern:
      '(عطل|عطلان|عطلانه|خربان|خربانه|خراب|خرب|خربت|تلفان|تلفانه|تلف|مش شغال|مش شغاله|مو شغال|مو شغاله|ما شغال|ما شغاله|ما عم يشتغل|ما عم تشتغل|ما بيشتغل|ما يشتغل|ما عم يزبط|ما زبط|مو زابط|مش زابط|لا يعمل|ما يعمل|متوقف|توقف|ما عم يفتح|ما بيفتح|ما عم ينفتح|ما عم يعمل|ما عم يحمل|ما عم ينزل|ما عم يطلع|واقف|واقفه|طافي|فاصل|تفصل|يفصل|تقطع|يتقطع|ما في كهربا|ما في كهرباء|انقطاع الكهرباء|انقطاع الكهربا|ما في نت|ما في انترنت|النت ضعيف|النت فاصل|النت مقطوع|مقطوع|ما عم يوصل|ما عم يوصلنا|تعطل|تعطلت|السيرفر طاح|السيرفر وقع|بطيء|بطيئه|بطي|تعليق|error|crash|bug|باغ|باسورد|كلمه السر|ما عم يدخل|ما بيدخل|ما عم يسجل دخول|شاشه سودا|ما في اشاره)',
    suggestion:
      'توثيق العطل بدقة (متى بدأ، ما الذي تغيّر قبله، هل يتكرر)، تعيين مسؤول واحد للمتابعة، وتجربة الحلول الأساسية: إعادة التشغيل، تحديث التطبيق، والتأكد من الاتصال، ثم مشاركة النتيجة في المجموعة.'
  },
  {
    key: 'delay',
    title: 'تأخير أو انقطاع في المتابعة',
    pattern:
      '(تأخر|تاخر|تأخير|تاخير|متأخر|متاخر|متأخره|متاخره|متأخرين|متاخرين|تأخرنا|تاخرنا|تأخرت|تاخرت|تأخرتم|تاخرتم|لسا ما|لساتنا ننتظر|ما وصل|ما وصلني|ما وصلت|ما وصلنا|ما استلمنا|ما استلمت|لم يصل|لم تصل|ما لحق|ما لحقت|ما لحقنا|تأجيل|تاجيل|مؤجل|مؤجله|اجلنا|أجلنا|انقطع|انقطاع|ما في متابعه|ما في حد|ما حدا متابع|محد عم|عالق|معلق|ما تقدم|ما تقدمو|ما في تقدم|توقفنا|ننتظر|نستنى|مستني|مستنيين|استنى|ضاع الوقت|موعد فات|فات الموعد|بعدنا ما)',
    suggestion:
      'الاتفاق على موعد نهائي واضح لكل بند، وكتابة اسم المسؤول عن كل مهمة في المجموعة، واستخدام تذكير قبل الموعد، وتقسيم المهام المتعثرة إلى خطوات أصغر.'
  },
  {
    key: 'money',
    title: 'مشاكل مالية أو دفع',
    pattern:
      '(دفع|الدفع|دفعت|دفعنا|دفعات|ما دفع|ما دفعت|ما دفعوا|ما دفعنا|مش دافع|مش دافعين|فلوس|مصاري|مبلغ|مبالغ|فاتوره|فواتير|تسعير|اسعار|سعر|غالي|غاليه|غالي كتير|غلي|زياده السعر|رفعوا السعر|رفع السعر|زياده|راتب|رواتب|كلفه|تكلفه|تكاليف|ديون|دين|مستحقات|تحويل|تحويلات|مصاريف|ميزانيه|كشف حساب|ضريبه|ما في فلوس|ما في مصاري|بدنا فلوس|ناقصنا فلوس|لازم ندفع|استرداد|تعويض|خصم)',
    suggestion:
      'جمع المبلغ المطلوب وموعد الاستحقاق في رسالة واحدة واضحة، تحديد جهة واحدة للتحصيل أو الدفع، وتوثيق كل عملية برقم مرجعي وتاريخ.'
  },
  {
    key: 'supply',
    title: 'نقص مواد أو مشاكل توريد',
    pattern:
      '(ناقص|ناقصنا|نقص|نفد|نفدت|(خلصت|خلص) (المواد|البضاعه|المخزون|الكميه|الكميات)|غير متوفر|غير متوفره|مو متوفر|مش متوفر|مو موجود|مش موجود|ما في مواد|ما في بضاعه|بدنا مواد|نحتاج مواد|نحتاج|توريد|مخزون|بضاعه|طلبية|طلبيات|ما وصل الطلب|تأخر الطلب|ما لقينا|ما حصلنا|ما توفر|ما عم يتوفر|بديل|مورد|شحنه|كميات)',
    suggestion:
      'إعداد قائمة بالنواقص وتحديد الكميات المطلوبة، الاتفاق مع مورّد بديل احتياطي، وتحديد تاريخ تسليم جديد ومتابعته يومياً حتى الإغلاق.'
  },
  {
    key: 'conflict',
    title: 'خلافات أو توتر في النقاش',
    pattern:
      '(خلاف|خلافات|خلاف بين|مشاكل بين|مشكله مع|زعل|زعلان|زعلانه|زعلانين|زعلت|زعلنا|خناقه|خناق|مشاده|جدال|نقاش حاد|رفض|رفضوا|رفضنا|اعتراض|ممنوع|تجاوز|اهانه|سب|شتم|تهديد|هجوم|ظلم|غير مقبول|مو مقبول|مش مقبول|ما اتفقنا|اختلفنا|مو متفقين|مش متفقين|لا اوافق|اتهام|تخاصم|استفزاز|تجاهل متعمد|شكوى|اشتكي|اشتكوا)',
    suggestion:
      'تلخيص نقاط الاتفاق والاختلاف في رسالة محايدة، تهدئة النقاش بطرح الحلول بدل الاتهامات، والاتفاق على جلسة قصيرة أو تصويت واضح لحسم القرار.'
  },
  {
    key: 'clarity',
    title: 'طلبات تحتاج توضيحاً أو متابعة',
    pattern:
      '(غير واضح|مو واضح|مش واضح|ما واضح|ما فهمت|ما فهمنا|غير مفهوم|غير مفهومه|معلومات ناقصه|بدنا توضيح|محتاج توضيح|محتاجين توضيح|بدنا نعرف|محتاجين نعرف|ما عرفنا|ما منعرف|ما بعرف|ما حد عارف|ما حدا عارف|حدا بيعرف|ما في معلومات|ما في تفاصيل|ما حدا رد|ما حد رد|ما حدي رد|محد رد|ما حدا جاوب|ما حد جاوب|ما في رد|ما في جواب|مين مسؤول|مين المسؤول|شو المطلوب|كيف بدنا|ملخبط|مبهم|بدون تفاصيل|ناقص توضيح|مو مفهوم)',
    suggestion:
      'تثبيت (Pin) رسالة تلخّص القرار والمطلوب من كل طرف، وتحديد من يجيب على الأسئلة المعلّقة خلال مدة قصيرة، وطلب توضيح محدد بدل الأسئلة العامة.'
  },
  {
    key: 'safety',
    title: 'مخاطر أو مشاكل سلامة',
    pattern:
      '(خطر|خطير|خطيره|حادث|اصابه|سلامه|حريق|سرقه|تسريب|اختراق|احتيال|نصب|طوارئ|انقاذ|اسعاف|مخاطر)',
    suggestion:
      'التعامل مع الأمر فوراً كأولوية، التحقق من المعلومات من مصدر موثوق، تحذير باقي الأعضاء برسالة واضحة، وتوثيق الحادث لمنع تكراره.'
  },
  {
    key: 'general',
    title: 'مشاكل وصعوبات عامة',
    pattern:
      '(مشكله|مشاكل|مشكل|صعوبه|صعوبات|صعب|صعبه|معضله|عقبه|عقبات|تحديات|عائق|مأزق|مازق|ورطه|مش قادر|مو قادر|ما قدرنا|مش قادرين|مو قادرين|محتاج مساعده|محتاجين مساعده|بدنا مساعده|ما في حل|تعبنا|تعبان|تعبانه|مضغوط|ضغط|ضاغط|ما عم|مو عم|مش عم|ما في|مو في|مش في|ما حدا|ما حد|محد|ما رح|مش رح|مو رح|مو زابط|مش زابط|ما زابط|مو راضي|مش راضي|ما راضي|مو عاجب|مش عاجب|ما عاجب|متضايق|مضايق|منزعج|منرفز|مو منيح|مش منيح|ما منيح|مو حلو|مش حلو|ما حلو|ما في امل|ما في طريقه|ما في خيار|ما في بديل|وقفت|واقفين|تعطلنا)',
    suggestion:
      'تحديد المشكلة الأساسية بعبارة واحدة، التفريق بين الأعراض والأسباب، توزيع الحلول على خطوات قابلة للقياس مع مسؤول وموعد لكل خطوة، ومراجعة التقدم في الرسالة التالية.'
  }
];

for (const rule of PROBLEM_RULES) {
  rule.re = new RegExp(normalizeForMatch(rule.pattern), 'iu');
}

const POSITIVE_ONLY_RE =
  /^(ما في مشكله|مو مشكله|مش مشكله|ولا يهم|عادي|ما في شي|ما في اشي|ما صار شي|كل شي تمام|كلو تمام|الحمد لله|شكرا|مشكور|يسلمو|يعطيك العافيه|تسلم|ممتاز|رائع|مبروك|الله يبارك|تمام|اوكي|ماشي|موافق|جاهز|كله جاهز)[\s!.,،؟?]*$/iu;

const SMALL_TALK_RE =
  /^(مرحبا|اهلا|هلا|صباح الخير|مساء الخير|السلام عليكم|وعليكم السلام|شكرا|مشكور|يسلمو|يعطيك العافيه|تسلم|تمام|اوكي|ماشي|طيب|حسنا|موافق|مبروك|الله يبارك)[\s!.,،؟?]*$/iu;

const DECISION_RE =
  /(اتفقنا|قررنا|القرار|سنقوم|رح نعمل|لازم|بدنا|المطلوب|تم |خلصنا|الحل|زبط|ضبط|موعد|اجتماع|نحدد|نعمل)/iu;

const MEDIA_ONLY_RE = /^(\[[^\]]+\]|📎.*|🎙.*|🎤.*)$/u;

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
  return /[؟?]/.test(String(text || ''));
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
  'بدنا', 'بدي', 'بدك', 'بدكم', 'بدكن', 'رح', 'صار', 'صارت', 'مشان', 'لازم', 'موجود', 'الي', 'علي',
  'أمس', 'امس', 'الخير', 'صباح', 'مساء', 'شباب', 'جميعاً', 'بالجميع', 'ممكن', 'بعدين', 'بكرة', 'هلا',
  'مرحبا', 'اهلا', 'أهلا',
  'the', 'and', 'you', 'for', 'that', 'this', 'with', 'have', 'from', 'was', 'are', 'but', 'not', 'they',
  'what', 'when', 'will', 'your', 'can', 'all', 'has', 'had', 'them', 'there', 'their', 'about', 'into',
  'ok', 'okay', 'yes', 'no'
]);

export function extractTopics(messages, limit = 6) {
  const counts = new Map();
  for (const m of messages || []) {
    const text = String(m?.text || '').replace(/[\u0610-\u061A\u064B-\u065F\u0670]/g, '');
    const words = text.split(/[^\p{L}\p{N}]+/u);
    for (const raw of words) {
      const w = raw.trim();
      if (w.length < 3) continue;
      if (/^\d+$/.test(w)) continue;
      const key = normalizeForMatch(w);
      if (!key || STOPWORDS.has(w.toLowerCase()) || STOPWORDS.has(key)) continue;
      const display = w.replace(/^[وف]ال/, 'ال');
      const canonical = display.length >= 3 ? display : w;
      counts.set(canonical, (counts.get(canonical) || 0) + 1);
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

function pickKeyMessages(messages, limit = 6) {
  const seen = new Set();
  const scored = [];
  for (const m of messages || []) {
    const raw = String(m?.text || '').trim();
    if (!raw) continue;
    const norm = normalizeForMatch(raw);
    if (norm.length < 6) continue;
    if (MEDIA_ONLY_RE.test(raw) || MEDIA_ONLY_RE.test(norm)) continue;
    if (POSITIVE_ONLY_RE.test(norm) || SMALL_TALK_RE.test(norm)) continue;
    if (norm.length <= 30 && /^(مرحبا|اهلا|هلا|صباح الخير|مساء الخير|السلام عليكم)/.test(norm)) continue;
    let score = 0;
    for (const rule of PROBLEM_RULES) {
      if (rule.re.test(norm)) score += rule.key === 'general' ? 1.5 : 3;
    }
    if (isQuestion(raw)) score += 1.5;
    if (DECISION_RE.test(norm)) score += 2;
    if (/\d/.test(raw)) score += 0.5;
    if (norm.length >= 15 && norm.length <= 240) score += 1;
    if (score <= 0.5) continue;
    const key = norm.slice(0, 90);
    if (seen.has(key)) continue;
    seen.add(key);
    scored.push({ m, score });
  }
  scored.sort((a, b) => b.score - a.score || b.m.timestamp - a.m.timestamp);
  return scored.slice(0, limit).map((x) => x.m);
}

function heuristicAnalysis({ messages, windowLabel, groupNames }) {
  const stats = computeStats(messages, groupNames);

  const buckets = new Map();
  for (const rule of PROBLEM_RULES) buckets.set(rule.key, { rule, matches: [] });
  const questionMsgs = [];

  for (const m of messages) {
    const norm = normalizeForMatch(m.text);
    const skipProblems = POSITIVE_ONLY_RE.test(norm);
    if (!skipProblems) {
      for (const rule of PROBLEM_RULES) {
        if (rule.re.test(norm)) buckets.get(rule.key).matches.push(m);
      }
    }
    if (isQuestion(m.text)) questionMsgs.push(m);
  }

  const problems = [...buckets.values()]
    .filter((b) => b.matches.length > 0)
    .map((b) => {
      const senderCounts = new Map();
      for (const m of b.matches) {
        const s = m.sender_name || m.sender_jid || 'عضو';
        senderCounts.set(s, (senderCounts.get(s) || 0) + 1);
      }
      const topSenders = [...senderCounts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([name]) => name);
      const details =
        `رُصدت ${arCount(b.matches.length, MSG_LINKED)} بهذا الموضوع خلال الفترة.` +
        (topSenders.length ? ` أبرز المشاركين فيه: ${topSenders.join('، ')}.` : '');
      return {
        title: b.rule.title,
        count: b.matches.length,
        details,
        suggestion: b.rule.suggestion,
        quotes: b.matches.slice(-3).reverse().map(formatQuote)
      };
    })
    .sort((a, b) => b.count - a.count);

  const openQuestions = questionMsgs.slice(-8).reverse().map(formatQuote);
  const topics = extractTopics(messages);
  const keyMessages = pickKeyMessages(messages, 6);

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
    if (keyMessages.length) {
      const quotes = keyMessages.slice(0, 3).map(formatQuote).join('؛ ');
      sentences.push(`أبرز ما ذُكر في الرسائل: ${quotes}.`);
    }
    if (topics.length) {
      const cleanTopics = topics.slice(0, 4).map((t) => t.replace(/\s*\(\d+\)\s*$/, ''));
      sentences.push(`المواضيع الأكثر تكراراً: ${cleanTopics.join('، ')}.`);
    }
    if (openQuestions.length) {
      sentences.push(`هناك ${arCount(openQuestions.length, QUESTION_FORMS)} ${openQuestions.length === 2 || openQuestions.length === 1 ? 'يحتاج' : 'تحتاج'} متابعة أو رداً.`);
    }
  }

  return {
    provider: 'heuristic',
    summary: sentences.join(' '),
    topics,
    problems,
    openQuestions,
    highlights: keyMessages.slice(0, 5).map(formatQuote),
    stats
  };
}

const LLM_SYSTEM_PROMPT = `أنت محلل محترف لمحادثات مجموعات واتساب. ستتلقى قائمة رسائل خلال فترة زمنية محددة.
مهمتك:
1) تلخيص ما دار في المجموعة في 2-4 جمل بالعربية، بحيث يفهم القارئ مضمون النقاش والمواضيع المطروحة والقرارات.
2) استخراج المشاكل والصعوبات الحقيقية التي طُرحت (وليس كل رسالة سلبية)، حتى لو كانت مكتوبة باللهجة العامية أو بشكل غير مباشر، مع اقتراح عملي مختصر لحل كل مشكلة.
3) رصد الأسئلة أو الطلبات التي لم تُحسم.
4) إبراز أبرز الأحداث أو القرارات.
ملاحظة: الرسائل الصوتية المفرغة تظهر بصيغة "[رسالة صوتية] النص"، اعتبرها رسائل عادية وفهم محتواها.
أعد الإجابة بصيغة JSON فقط بهذا الشكل:
{"summary":"...","topics":["..."],"problems":[{"title":"...","details":"...","suggestion":"...","quotes":["..."]}],"open_questions":["..."],"highlights":["..."]}
لا تختلق معلومات غير موجودة في الرسائل. اكتب كل النصوص بالعربية الفصحى المبسطة. إن لم توجد مشاكل حقيقية فأعد مصفوفة فارغة.`;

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

function resolveLlm(cfg) {
  const llm = cfg?.analysis?.llm || {};
  const enabled = llm.enabled !== false;
  const baseUrl = String(llm.baseUrl || 'https://api.openai.com/v1').trim().replace(/\/+$/, '');
  const apiKey = String(llm.apiKey || '').trim();
  const model = String(llm.model || '').trim();
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(baseUrl);
  return { configured: enabled && !!baseUrl && !!model && (!!apiKey || isLocal), baseUrl, apiKey, model };
}

function llmContent(data) {
  const message = data?.choices?.[0]?.message;
  const content = message?.content;
  if (Array.isArray(content)) {
    return content.map((part) => (typeof part === 'string' ? part : part?.text || '')).join('');
  }
  return content ? String(content) : '';
}

async function llmAnalysis({ messages, windowLabel, windowStart, windowEnd, groupNames, cfg }) {
  const conf = resolveLlm(cfg);
  if (!conf.configured) return null;

  const maxMessages = cfg.analysis?.maxMessagesPerReport || 400;
  const maxChars = cfg.analysis?.maxLlmChars || 24000;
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

  const request = async (withFormat) => {
    const headers = { 'Content-Type': 'application/json' };
    if (conf.apiKey) headers.Authorization = `Bearer ${conf.apiKey}`;
    const payload = {
      model: conf.model,
      temperature: 0.2,
      messages: [
        { role: 'system', content: LLM_SYSTEM_PROMPT },
        { role: 'user', content: userContent }
      ]
    };
    if (withFormat) payload.response_format = { type: 'json_object' };
    return fetch(`${conf.baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(90_000)
    });
  };

  let res = await request(true);
  if (!res.ok && (res.status === 400 || res.status === 422)) {
    res = await request(false);
  }

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status} ${body.slice(0, 200)}`);
  }

  const data = await res.json();
  const parsed = parseJsonLoose(llmContent(data));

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
    model: conf.model,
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

  let heuristicCache = null;
  const getHeuristic = () => {
    if (!heuristicCache) heuristicCache = heuristicAnalysis({ messages, windowLabel, groupNames });
    return heuristicCache;
  };

  let llmError = null;
  try {
    const viaLlm = await llmAnalysis({ messages, windowLabel, windowStart, windowEnd, groupNames, cfg });
    if (viaLlm) {
      const local = getHeuristic();
      const merged = { ...viaLlm };
      if (!merged.problems.length) merged.problems = local.problems;
      if (!merged.openQuestions.length) merged.openQuestions = local.openQuestions;
      if (!merged.highlights.length) merged.highlights = local.highlights;
      if (!merged.topics?.length) merged.topics = local.topics;
      if (!merged.summary || merged.summary.length < 20) merged.summary = local.summary;
      return { ...merged, stats, llmError: null };
    }
  } catch (err) {
    llmError = err?.message || String(err);
    console.warn(`[تحذير] فشل التحليل بالذكاء الاصطناعي (${llmError}) — سيتم استخدام التحليل بالكلمات المفتاحية.`);
  }

  return { ...getHeuristic(), stats, llmError };
}
