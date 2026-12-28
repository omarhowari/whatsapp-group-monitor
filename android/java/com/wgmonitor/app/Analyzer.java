package com.wgmonitor.app;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Calendar;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashSet;
import java.util.Locale;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

public final class Analyzer {
  private Analyzer() {}

  private static final int FLAGS = Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE;

  private static final String[] RULE_TITLES = {
    "مشاكل تقنية أو أعطال",
    "تأخير أو انقطاع في المتابعة",
    "مشاكل مالية أو دفع",
    "نقص مواد أو مشاكل توريد",
    "خلافات أو توتر في النقاش",
    "طلبات تحتاج توضيحاً أو متابعة",
    "مخاطر أو مشاكل سلامة",
    "مشاكل وصعوبات عامة"
  };

  private static final String[] RULE_REGEX = {
    "(عطل|عطلان|عطلانه|خربان|خربانه|خراب|خرب|خربت|تلفان|تلفانه|تلف|مش شغال|مش شغاله|مو شغال|مو شغاله|ما شغال|ما شغاله|ما عم يشتغل|ما عم تشتغل|ما بيشتغل|ما يشتغل|ما عم يزبط|ما زبط|مو زابط|مش زابط|لا يعمل|ما يعمل|متوقف|توقف|ما عم يفتح|ما بيفتح|ما عم ينفتح|ما عم يعمل|ما عم يحمل|ما عم ينزل|ما عم يطلع|واقف|واقفه|طافي|فاصل|تفصل|يفصل|تقطع|يتقطع|ما في كهربا|ما في كهرباء|انقطاع الكهرباء|انقطاع الكهربا|ما في نت|ما في انترنت|ما في إنترنت|النت ضعيف|النت فاصل|النت مقطوع|مقطوع|ما عم يوصل|ما عم يوصلنا|تعطل|تعطلت|السيرفر طاح|السيرفر وقع|بطيء|بطيئه|بطي|تعليق|error|crash|bug|باغ|باسورد|كلمه السر|ما عم يدخل|ما بيدخل|ما عم يسجل دخول|شاشه سودا|ما في اشاره)",
    "(تأخر|تاخر|تأخير|تاخير|متأخر|متاخر|متأخره|متاخره|متأخرين|متاخرين|تأخرنا|تاخرنا|تأخرت|تاخرت|تأخرتم|تاخرتم|لسا ما|لساتنا ننتظر|ما وصل|ما وصلني|ما وصلت|ما وصلنا|ما استلمنا|ما استلمت|لم يصل|لم تصل|ما لحق|ما لحقت|ما لحقنا|تأجيل|تاجيل|مؤجل|مؤجله|اجلنا|أجلنا|انقطع|انقطاع|ما في متابعه|ما في متابعة|ما في حد|ما حدا متابع|محد عم|عالق|معلق|ما تقدم|ما تقدمو|ما في تقدم|توقفنا|ننتظر|نستنى|مستني|مستنيين|استنى|ضاع الوقت|موعد فات|فات الموعد|بعدنا ما)",
    "(دفع|الدفع|دفعت|دفعنا|دفعات|ما دفع|ما دفعت|ما دفعوا|ما دفعنا|مش دافع|مش دافعين|فلوس|مصاري|مبلغ|مبالغ|فاتوره|فاتورة|فواتير|تسعير|أسعار|اسعار|سعر|غالي|غاليه|غالية|غالي كتير|غلي|زياده السعر|زيادة السعر|رفعوا السعر|رفع السعر|زياده|زيادة|راتب|رواتب|كلفه|كلفة|تكلفه|تكلفة|تكاليف|ديون|دين|مستحقات|تحويل|تحويلات|مصاريف|ميزانيه|ميزانية|كشف حساب|ضريبه|ضريبة|ما في فلوس|ما في مصاري|بدنا فلوس|ناقصنا فلوس|لازم ندفع|استرداد|تعويض|خصم)",
    "(ناقص|ناقصنا|نقص|نفد|نفدت|(خلصت|خلص) (المواد|البضاعه|البضاعة|المخزون|الكميه|الكمية|الكميات)|غير متوفر|غير متوفرة|غير متوفره|مو متوفر|مش متوفر|مو موجود|مش موجود|ما في مواد|ما في بضاعة|ما في بضاعه|بدنا مواد|نحتاج مواد|نحتاج|توريد|مخزون|بضاعة|بضاعه|طلبية|طلبيات|ما وصل الطلب|تأخر الطلب|ما لقينا|ما حصلنا|ما توفر|ما عم يتوفر|بديل|مورد|شحنه|شحنة|كميات)",
    "(خلاف|خلافات|خلاف بين|مشاكل بين|مشكله مع|مشكلة مع|زعل|زعلان|زعلانه|زعلانة|زعلانين|زعلت|زعلنا|خناقه|خناقة|خناق|مشاده|مشادة|جدال|نقاش حاد|رفض|رفضوا|رفضنا|اعتراض|ممنوع|تجاوز|اهانه|إهانة|سب|شتم|تهديد|هجوم|ظلم|غير مقبول|مو مقبول|مش مقبول|ما اتفقنا|اختلفنا|مو متفقين|مش متفقين|لا اوافق|اتهام|تخاصم|استفزاز|تجاهل متعمد|شكوى|اشتكي|اشتكوا)",
    "(غير واضح|مو واضح|مش واضح|ما واضح|ما فهمت|ما فهمنا|غير مفهوم|غير مفهومة|غير مفهومه|معلومات ناقصة|معلومات ناقصه|بدنا توضيح|محتاج توضيح|محتاجين توضيح|بدنا نعرف|محتاجين نعرف|ما عرفنا|ما منعرف|ما بعرف|ما حد عارف|ما حدا عارف|حدا بيعرف|ما في معلومات|ما في تفاصيل|ما حدا رد|ما حد رد|ما حدى رد|محد رد|ما حدا جاوب|ما حد جاوب|ما في رد|ما في جواب|مين مسؤول|مين المسؤول|شو المطلوب|كيف بدنا|ملخبط|مبهم|بدون تفاصيل|ناقص توضيح|مو مفهوم)",
    "(خطر|خطير|خطيرة|خطيره|حادث|إصابة|اصابة|سلامة|سلامه|حريق|سرقة|سرقه|تسريب|اختراق|احتيال|نصب|طوارئ|انقاذ|اسعاف|مخاطر)",
    "(مشكلة|مشكله|مشاكل|مشكل|صعوبة|صعوبه|صعوبات|صعب|صعبة|صعبه|معضلة|معضله|عقبة|عقبه|عقبات|تحديات|عائق|مأزق|مازق|ورطة|ورطه|مش قادر|مو قادر|ما قدرنا|مش قادرين|مو قادرين|محتاج مساعدة|محتاج مساعده|محتاجين مساعدة|محتاجين مساعده|بدنا مساعدة|بدنا مساعده|ما في حل|تعبنا|تعبان|تعبانه|مضغوط|ضغط|ضاغط|ما عم|مو عم|مش عم|ما في|مو في|مش في|ما حدا|ما حد|محد|ما رح|مش رح|مو رح|مو زابط|مش زابط|ما زابط|مو راضي|مش راضي|ما راضي|مو عاجب|مش عاجب|ما عاجب|متضايق|مضايق|منزعج|منرفز|مو منيح|مش منيح|ما منيح|مو حلو|مش حلو|ما حلو|ما في امل|ما في طريقة|ما في طريقه|ما في خيار|ما في بديل|وقفت|واقفين|تعطلنا)"
  };

  private static final String[] RULE_SUGGESTIONS = {
    "توثيق العطل بدقة (متى بدأ، ما الذي تغيّر قبله، هل يتكرر)، تعيين مسؤول واحد للمتابعة، وتجربة الحلول الأساسية: إعادة التشغيل، تحديث التطبيق، والتأكد من الاتصال، ثم مشاركة النتيجة في المجموعة.",
    "الاتفاق على موعد نهائي واضح لكل بند، وكتابة اسم المسؤول عن كل مهمة في المجموعة، واستخدام تذكير قبل الموعد، وتقسيم المهام المتعثرة إلى خطوات أصغر.",
    "جمع المبلغ المطلوب وموعد الاستحقاق في رسالة واحدة واضحة، تحديد جهة واحدة للتحصيل أو الدفع، وتوثيق كل عملية برقم مرجعي وتاريخ.",
    "إعداد قائمة بالنواقص وتحديد الكميات المطلوبة، الاتفاق مع مورّد بديل احتياطي، وتحديد تاريخ تسليم جديد ومتابعته يومياً حتى الإغلاق.",
    "تلخيص نقاط الاتفاق والاختلاف في رسالة محايدة، تهدئة النقاش بطرح الحلول بدل الاتهامات، والاتفاق على جلسة قصيرة أو تصويت واضح لحسم القرار.",
    "تثبيت (Pin) رسالة تلخّص القرار والمطلوب من كل طرف، وتحديد من يجيب على الأسئلة المعلّقة خلال مدة قصيرة، وطلب توضيح محدد بدل الأسئلة العامة.",
    "التعامل مع الأمر فوراً كأولوية، التحقق من المعلومات من مصدر موثوق، تحذير باقي الأعضاء برسالة واضحة، وتوثيق الحادث لمنع تكراره.",
    "تحديد المشكلة الأساسية بعبارة واحدة، التفريق بين الأعراض والأسباب، توزيع الحلول على خطوات قابلة للقياس مع مسؤول وموعد لكل خطوة، ومراجعة التقدم في الرسالة التالية."
  };

  private static final Pattern[] RULE_PATTERNS = new Pattern[RULE_REGEX.length];

  private static final Pattern POSITIVE_ONLY = Pattern.compile(
      "^(ما في مشكله|مو مشكله|مش مشكله|ولا يهم|عادي|ما في شي|ما في اشي|ما صار شي|كل شي تمام|كلو تمام|الحمد لله|شكرا|مشكور|يسلمو|يعطيك العافيه|تسلم|ممتاز|رائع|مبروك|الله يبارك|تمام|اوكي|ماشي|موافق|جاهز|كله جاهز)[\\s!.,،؟?]*$",
      FLAGS);

  private static final Pattern SMALL_TALK = Pattern.compile(
      "^(مرحبا|اهلا|هلا|صباح الخير|مساء الخير|السلام عليكم|وعليكم السلام|شكرا|مشكور|يسلمو|يعطيك العافيه|تسلم|تمام|اوكي|ماشي|طيب|حسنا|موافق|مبروك|الله يبارك)[\\s!.,،؟?]*$",
      FLAGS);

  private static final Pattern DECISION = Pattern.compile(
      "(اتفقنا|قررنا|القرار|سنقوم|رح نعمل|لازم|بدنا|المطلوب|تم |خلصنا|الحل|زبط|ضبط|موعد|اجتماع|نحدد|نعمل)",
      FLAGS);

  private static final Pattern MEDIA_ONLY = Pattern.compile("^(\\[[^\\]]+\\]|📎.*|🎙.*|🎤.*)$");

  public static String normalizeForMatch(String text) {
    if (text == null) return "";
    String t = text.replaceAll("[\\u200B-\\u200F\\u202A-\\u202E\\u2060-\\u2069\\u061C\\uFEFF]", " ");
    t = t.replaceAll("[\\u0610-\\u061A\\u064B-\\u065F\\u0670\\u0640\\u06D6-\\u06ED]", "");
    t = t.replace('أ', 'ا').replace('إ', 'ا').replace('آ', 'ا').replace('ٱ', 'ا');
    t = t.replace('ى', 'ي').replace('ة', 'ه').replace('ؤ', 'و').replace('ئ', 'ي');
    t = t.toLowerCase(Locale.ROOT);
    return t.replaceAll("\\s+", " ").trim();
  }

  static {
    for (int i = 0; i < RULE_REGEX.length; i++) {
      RULE_PATTERNS[i] = Pattern.compile(normalizeForMatch(RULE_REGEX[i]), FLAGS);
    }
  }

  public static class Msg {
    public String id;
    public String groupJid;
    public String groupName;
    public String senderName;
    public String text;
    public String mediaType;
    public long timestamp;
    public boolean fromMe;
  }

  public static class Problem {
    public String title;
    public String details;
    public String suggestion;
    public int count;
    public List<String> quotes = new ArrayList<String>();
  }

  public static class CountItem {
    public String name;
    public int count;

    CountItem(String name, int count) {
      this.name = name;
      this.count = count;
    }
  }

  public static class HourItem {
    public int hour;
    public int count;

    HourItem(int hour, int count) {
      this.hour = hour;
      this.count = count;
    }
  }

  public static class Stats {
    public int total;
    public int participants;
    public int mediaCount;
    public int fromMeCount;
    public List<CountItem> topSenders = new ArrayList<CountItem>();
    public List<CountItem> topGroups = new ArrayList<CountItem>();
    public List<HourItem> topHours = new ArrayList<HourItem>();
    public long firstAt;
    public long lastAt;
    public boolean hasMessages;
  }

  public static class Result {
    public String provider = "heuristic";
    public String model;
    public String summary = "";
    public String llmError;
    public List<String> topics = new ArrayList<String>();
    public List<Problem> problems = new ArrayList<Problem>();
    public List<String> openQuestions = new ArrayList<String>();
    public List<String> highlights = new ArrayList<String>();
    public Stats stats = new Stats();
  }

  private static final Set<String> STOPWORDS = new HashSet<String>(Arrays.asList(
      "من", "في", "على", "عن", "إلى", "الى", "مع", "هذا", "هذه", "ذلك", "تلك", "التي", "الذي", "الذين",
      "كان", "كانت", "يكون", "تكون", "ما", "لا", "لم", "لن", "إن", "ان", "أن", "أو", "او", "يا", "كل",
      "بعد", "قبل", "عند", "حتى", "ثم", "بس", "عم", "شو", "كيف", "ليش", "ليه", "وين", "متى", "هو", "هي",
      "هم", "أنا", "انا", "نحن", "أنت", "انت", "كنت", "هيك", "هاد", "هادا", "هاي", "هيدي", "كمان",
      "برضو", "يعني", "شي", "شغلة", "شيء", "اليوم", "امبارح", "بكرا", "تمام", "اوكي", "الله", "والله",
      "عليه", "عليها", "عليهن", "فيه", "فيها", "منه", "منها", "له", "لها", "بها", "ولا", "وما", "وفي",
      "ومن", "لو", "إذا", "اذا", "لأن", "لان", "قد", "بعض", "غير", "بين", "خلال", "حول", "دون", "سوى",
      "لدى", "منذ", "أي", "اي", "أين", "لماذا", "ماذا", "مين", "هنا", "هناك", "كثير", "كتير", "أكثر",
      "اكثر", "أقل", "اقل", "جدا", "أيضا", "ايضا", "كذلك", "كدة", "هكذا", "اللي", "يلي", "مثل", "مثلا",
      "عشان", "لأنو", "لانو", "لأنه", "لانه", "أكيد", "اكيد", "طبعا", "the", "and", "you", "for", "that",
      "this", "with", "have", "from", "was", "are", "but", "not", "they", "what", "when", "will", "your",
      "can", "all", "has", "had", "them", "there", "their", "about", "into", "ok", "okay", "yes", "no",
      "أمس", "امس", "الخير", "صباح", "مساء", "شباب", "جميعاً", "بالجميع", "ممكن", "بعدين", "بكرة", "هلا",
      "مرحبا", "اهلا", "أهلا", "بدنا", "بدي", "بدك", "بدكم", "بدكن", "رح", "صار", "صارت", "مشان", "لازم",
      "موجود", "الي", "علي"
  ));

  public static List<String> extractTopics(List<Msg> messages, int limit) {
    Map<String, Integer> counts = new LinkedHashMap<String, Integer>();
    if (messages != null) {
      for (Msg m : messages) {
        if (m == null || m.text == null) continue;
        String text = m.text.replaceAll("[\u064B-\u065F\u0670]", "");
        String[] words = text.split("[^\\p{L}\\p{N}]+");
        for (String raw : words) {
          String w = raw.trim();
          if (w.length() < 3) continue;
          boolean digits = true;
          for (int i = 0; i < w.length(); i++) {
            if (!Character.isDigit(w.charAt(i))) { digits = false; break; }
          }
          if (digits) continue;
          if (STOPWORDS.contains(w.toLowerCase(Locale.ROOT))) continue;
          Integer c = counts.get(w);
          counts.put(w, c == null ? 1 : c + 1);
        }
      }
    }
    List<Map.Entry<String, Integer>> all = new ArrayList<Map.Entry<String, Integer>>(counts.entrySet());
    Collections.sort(all, new Comparator<Map.Entry<String, Integer>>() {
      public int compare(Map.Entry<String, Integer> a, Map.Entry<String, Integer> b) {
        if (b.getValue() != a.getValue()) return b.getValue() - a.getValue();
        return a.getKey().compareTo(b.getKey());
      }
    });
    List<String> repeated = new ArrayList<String>();
    for (Map.Entry<String, Integer> e : all) {
      if (e.getValue() >= 2) repeated.add(e.getKey() + " (" + e.getValue() + ")");
    }
    List<String> out = new ArrayList<String>();
    if (!repeated.isEmpty()) {
      for (int i = 0; i < repeated.size() && i < limit; i++) out.add(repeated.get(i));
    } else {
      for (int i = 0; i < all.size() && i < limit; i++) out.add(all.get(i).getKey());
    }
    return out;
  }

  private static String arCount(int n, String one, String two, String few, String many) {
    if (n == 1) return one;
    if (n == 2) return two;
    if (n >= 3 && n <= 10) return n + " " + few;
    return n + " " + many;
  }

  public static String snippet(String text, int max) {
    String clean = text == null ? "" : text.replaceAll("\\s+", " ").trim();
    if (clean.length() <= max) return clean;
    String cut = clean.substring(0, max - 1);
    return cut.trim() + "…";
  }

  public static String formatQuote(Msg m) {
    String sender = (m.senderName != null && !m.senderName.trim().isEmpty()) ? m.senderName : "عضو";
    return "«" + snippet(m.text, 160) + "» — " + sender + " (" + SchedulePlanner.formatClock(m.timestamp) + ")";
  }

  public static boolean isQuestion(String text) {
    return text != null && (text.indexOf('؟') >= 0 || text.indexOf('?') >= 0);
  }

  private static String groupOf(Msg m, Map<String, String> groupNames) {
    if (m.groupName != null && !m.groupName.isEmpty()) return m.groupName;
    if (groupNames != null && m.groupJid != null) {
      String n = groupNames.get(m.groupJid);
      if (n != null && !n.isEmpty()) return n;
    }
    return m.groupJid == null ? "" : m.groupJid;
  }

  public static Stats computeStats(List<Msg> messages, Map<String, String> groupNames) {
    Stats stats = new Stats();
    stats.total = messages.size();
    stats.hasMessages = !messages.isEmpty();
    if (messages.isEmpty()) return stats;

    Map<String, Integer> senders = new LinkedHashMap<String, Integer>();
    Map<String, Integer> groups = new LinkedHashMap<String, Integer>();
    Map<Integer, Integer> hours = new LinkedHashMap<Integer, Integer>();
    Calendar cal = Calendar.getInstance();

    for (Msg m : messages) {
      String sender = (m.senderName != null && !m.senderName.trim().isEmpty()) ? m.senderName : "غير معروف";
      Integer sc = senders.get(sender);
      senders.put(sender, sc == null ? 1 : sc + 1);

      String group = groupOf(m, groupNames);
      Integer gc = groups.get(group);
      groups.put(group, gc == null ? 1 : gc + 1);

      cal.setTimeInMillis(m.timestamp);
      int hour = cal.get(Calendar.HOUR_OF_DAY);
      Integer hc = hours.get(hour);
      hours.put(hour, hc == null ? 1 : hc + 1);

      if (m.mediaType != null && !m.mediaType.isEmpty()) stats.mediaCount++;
      if (m.fromMe) stats.fromMeCount++;
    }

    stats.participants = senders.size();
    stats.firstAt = messages.get(0).timestamp;
    stats.lastAt = messages.get(messages.size() - 1).timestamp;

    List<Map.Entry<String, Integer>> senderEntries = new ArrayList<Map.Entry<String, Integer>>(senders.entrySet());
    Collections.sort(senderEntries, new Comparator<Map.Entry<String, Integer>>() {
      public int compare(Map.Entry<String, Integer> a, Map.Entry<String, Integer> b) {
        return b.getValue() - a.getValue();
      }
    });
    for (int i = 0; i < senderEntries.size() && i < 5; i++) {
      stats.topSenders.add(new CountItem(senderEntries.get(i).getKey(), senderEntries.get(i).getValue()));
    }

    List<Map.Entry<String, Integer>> groupEntries = new ArrayList<Map.Entry<String, Integer>>(groups.entrySet());
    Collections.sort(groupEntries, new Comparator<Map.Entry<String, Integer>>() {
      public int compare(Map.Entry<String, Integer> a, Map.Entry<String, Integer> b) {
        return b.getValue() - a.getValue();
      }
    });
    for (int i = 0; i < groupEntries.size() && i < 6; i++) {
      stats.topGroups.add(new CountItem(groupEntries.get(i).getKey(), groupEntries.get(i).getValue()));
    }

    List<Map.Entry<Integer, Integer>> hourEntries = new ArrayList<Map.Entry<Integer, Integer>>(hours.entrySet());
    Collections.sort(hourEntries, new Comparator<Map.Entry<Integer, Integer>>() {
      public int compare(Map.Entry<Integer, Integer> a, Map.Entry<Integer, Integer> b) {
        return b.getValue() - a.getValue();
      }
    });
    for (int i = 0; i < hourEntries.size() && i < 3; i++) {
      stats.topHours.add(new HourItem(hourEntries.get(i).getKey(), hourEntries.get(i).getValue()));
    }
    return stats;
  }

  public static Result emptyResult(String windowLabel) {
    Result r = new Result();
    r.provider = "heuristic";
    r.summary = "لا توجد رسائل مسجلة خلال " + windowLabel + ".";
    r.stats = new Stats();
    return r;
  }

  private static class ScoredMsg {
    Msg msg;
    double score;

    ScoredMsg(Msg msg, double score) {
      this.msg = msg;
      this.score = score;
    }
  }

  private static List<Msg> pickKeyMessages(List<Msg> messages, int limit) {
    List<ScoredMsg> scored = new ArrayList<ScoredMsg>();
    Set<String> seen = new HashSet<String>();
    if (messages != null) {
      for (Msg m : messages) {
        String raw = m == null || m.text == null ? "" : m.text.trim();
        if (raw.isEmpty()) continue;
        String norm = normalizeForMatch(raw);
        if (norm.length() < 6) continue;
        if (MEDIA_ONLY.matcher(raw).matches() || MEDIA_ONLY.matcher(norm).matches()) continue;
        if (POSITIVE_ONLY.matcher(norm).matches() || SMALL_TALK.matcher(norm).matches()) continue;
        if (norm.length() <= 30 && norm.matches("^(مرحبا|اهلا|هلا|صباح الخير|مساء الخير|السلام عليكم).*")) continue;
        double score = 0;
        for (int i = 0; i < RULE_PATTERNS.length; i++) {
          if (RULE_PATTERNS[i].matcher(norm).find()) {
            score += (i == RULE_PATTERNS.length - 1) ? 1.5 : 3.0;
          }
        }
        if (isQuestion(raw)) score += 1.5;
        if (DECISION.matcher(norm).find()) score += 2;
        if (raw.matches(".*\\d.*")) score += 0.5;
        if (norm.length() >= 15 && norm.length() <= 240) score += 1;
        if (score <= 0.5) continue;
        String key = norm.length() > 90 ? norm.substring(0, 90) : norm;
        if (!seen.add(key)) continue;
        scored.add(new ScoredMsg(m, score));
      }
    }
    Collections.sort(scored, new Comparator<ScoredMsg>() {
      public int compare(ScoredMsg a, ScoredMsg b) {
        if (a.score != b.score) return b.score > a.score ? 1 : -1;
        if (a.msg.timestamp == b.msg.timestamp) return 0;
        return b.msg.timestamp > a.msg.timestamp ? 1 : -1;
      }
    });
    List<Msg> out = new ArrayList<Msg>();
    for (int i = 0; i < scored.size() && i < limit; i++) out.add(scored.get(i).msg);
    return out;
  }

  public static Result heuristic(List<Msg> messages, String windowLabel, Map<String, String> groupNames) {
    Result result = new Result();
    result.provider = "heuristic";
    Stats stats = computeStats(messages, groupNames);
    result.stats = stats;

    int ruleCount = RULE_PATTERNS.length;
    List<List<Msg>> buckets = new ArrayList<List<Msg>>(ruleCount);
    for (int i = 0; i < ruleCount; i++) buckets.add(new ArrayList<Msg>());
    List<Msg> questionMsgs = new ArrayList<Msg>();

    for (Msg m : messages) {
      String text = m.text == null ? "" : m.text;
      String norm = normalizeForMatch(text);
      if (!POSITIVE_ONLY.matcher(norm).matches()) {
        for (int i = 0; i < ruleCount; i++) {
          if (RULE_PATTERNS[i].matcher(norm).find()) buckets.get(i).add(m);
        }
      }
      if (isQuestion(text)) questionMsgs.add(m);
    }

    List<Problem> problems = new ArrayList<Problem>();
    for (int i = 0; i < ruleCount; i++) {
      List<Msg> matches = buckets.get(i);
      if (matches.isEmpty()) continue;
      Problem p = new Problem();
      p.title = RULE_TITLES[i];
      p.count = matches.size();
      Map<String, Integer> senderCounts = new LinkedHashMap<String, Integer>();
      for (Msg mm : matches) {
        String s = (mm.senderName != null && !mm.senderName.trim().isEmpty()) ? mm.senderName : "عضو";
        Integer c = senderCounts.get(s);
        senderCounts.put(s, c == null ? 1 : c + 1);
      }
      List<Map.Entry<String, Integer>> senderEntries = new ArrayList<Map.Entry<String, Integer>>(senderCounts.entrySet());
      Collections.sort(senderEntries, new Comparator<Map.Entry<String, Integer>>() {
        public int compare(Map.Entry<String, Integer> a, Map.Entry<String, Integer> b) {
          return b.getValue() - a.getValue();
        }
      });
      StringBuilder details = new StringBuilder();
      details.append("رُصدت ")
          .append(arCount(matches.size(), "رسالة واحدة مرتبطة", "رسالتان مرتبطتان", "رسائل مرتبطة", "رسالة مرتبطة"))
          .append(" بهذا الموضوع خلال الفترة.");
      if (!senderEntries.isEmpty()) {
        details.append(" أبرز المشاركين فيه: ");
        for (int j = 0; j < senderEntries.size() && j < 3; j++) {
          if (j > 0) details.append("، ");
          details.append(senderEntries.get(j).getKey());
        }
        details.append(".");
      }
      p.details = details.toString();
      p.suggestion = RULE_SUGGESTIONS[i];
      for (int j = matches.size() - 1; j >= 0 && p.quotes.size() < 3; j--) {
        p.quotes.add(formatQuote(matches.get(j)));
      }
      problems.add(p);
    }
    Collections.sort(problems, new Comparator<Problem>() {
      public int compare(Problem a, Problem b) {
        return b.count - a.count;
      }
    });
    result.problems = problems;

    for (int i = questionMsgs.size() - 1; i >= 0 && result.openQuestions.size() < 8; i--) {
      result.openQuestions.add(formatQuote(questionMsgs.get(i)));
    }

    List<Msg> keyMessages = pickKeyMessages(messages, 6);
    List<String> topicList = extractTopics(messages, 6);
    result.topics = topicList;
    for (int i = 0; i < keyMessages.size() && i < 5; i++) {
      result.highlights.add(formatQuote(keyMessages.get(i)));
    }

    StringBuilder summary = new StringBuilder();
    if (stats.total == 0) {
      summary.append("لا توجد رسائل مسجلة خلال ").append(windowLabel).append(".");
    } else {
      summary.append("شهدت ")
          .append(stats.topGroups.size() > 1 ? "المجموعات المتابَعة" : "المجموعة")
          .append(" ")
          .append(arCount(stats.total, "رسالة واحدة", "رسالتان", "رسائل", "رسالة"))
          .append(" من ")
          .append(arCount(stats.participants, "عضو واحد", "عضوان", "أعضاء", "عضواً"))
          .append(" خلال ")
          .append(windowLabel)
          .append(".");

      List<Problem> named = new ArrayList<Problem>();
      for (Problem p : problems) {
        if (!"مشاكل وصعوبات عامة".equals(p.title)) named.add(p);
      }
      List<Problem> top = named.isEmpty() ? problems : named;
      if (!top.isEmpty()) {
        summary.append(" أبرز المواضيع التي قد تمثل مشاكل أو صعوبات: ");
        for (int i = 0; i < top.size() && i < 3; i++) {
          if (i > 0) summary.append("، ");
          summary.append(top.get(i).title).append(" (").append(top.get(i).count).append(")");
        }
        summary.append(".");
      } else {
        summary.append(" لم تُرصد كلمات دالة على مشاكل واضحة؛ يبدو النقاش عاماً.");
      }

      if (!keyMessages.isEmpty()) {
        summary.append(" أبرز ما ذُكر في الرسائل: ");
        for (int i = 0; i < keyMessages.size() && i < 3; i++) {
          if (i > 0) summary.append("؛ ");
          summary.append(formatQuote(keyMessages.get(i)));
        }
        summary.append(".");
      }
      if (!topicList.isEmpty()) {
        summary.append(" المواضيع الأكثر تكراراً: ");
        for (int i = 0; i < topicList.size() && i < 4; i++) {
          if (i > 0) summary.append("، ");
          summary.append(topicList.get(i).replaceAll("\\s*\\(\\d+\\)\\s*$", ""));
        }
        summary.append(".");
      }

      int qCount = result.openQuestions.size();
      if (qCount > 0) {
        summary.append(" هناك ")
            .append(arCount(qCount, "سؤال واحد", "سؤالان", "أسئلة", "سؤالاً"))
            .append((qCount == 1 || qCount == 2) ? " يحتاج" : " تحتاج")
            .append(" متابعة أو رداً.");
      }
    }
    result.summary = summary.toString();
    return result;
  }
}
