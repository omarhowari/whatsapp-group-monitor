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
    "(عطل|عطلان|خربان|خراب|مش شغال|مو شغال|ما شغال|ما عم يشتغل|ما بيشتغل|ما يشتغل|لا يعمل|متوقف|توقف|ما في كهربا|ما في كهرباء|انقطاع الكهرباء|انقطاع الكهربا|ما في نت|ما في إنترنت|ما في انترنت|النت مقطوع|مقطوع|السيرفر طاح|السيرفر وقع|بطيء|بطيئة|تعليق|error|crash|bug|باغ)",
    "(تأخر|تأخير|متأخر|متأخرة|لسا ما|ما وصل|ما وصلني|ما وصلت|ما وصلنا|لم يصل|لم تصل|تأجيل|مؤجل|مؤجلة|انقطع|انقطاع|ما في متابعة|ما حدا متابع|عالق|معلق|ما تقدم|ما تقدمو|توقفنا|ننتظر)",
    "(دفع|الدفع|دفعت|دفعات|فلوس|مصاري|مبلغ|مبالغ|فاتورة|فواتير|تسعير|أسعار|اسعار|سعر|راتب|رواتب|كلفة|تكلفة|تكاليف|ديون|دين|مستحقات|تحويل|تحويلات|مصاريف|ميزانية|ميزانيه|ضريبة|ضريبه)",
    "(ناقص|نقص|نفد|غير متوفر|غير متوفرة|مو متوفر|مش متوفر|ما في مواد|ما في بضاعة|ما في بضاعه|توريد|مخزون|بضاعة|بضاعه|طلبية)",
    "(خلاف|خلافات|زعل|زعلان|زعلانة|مشادة|جدال|نقاش حاد|رفض|اعتراض|ممنوع|تجاوز|إهانة|اهانة|ظلم|غير مقبول|مو مقبول|مش مقبول|ما اتفقنا|رفضوا|رفضنا)",
    "(غير واضح|مو واضح|مش واضح|ما فهمت|ما فهمنا|غير مفهوم|غير مفهومة|معلومات ناقصة|معلومات ناقصه|بدنا توضيح|محتاج توضيح|محتاجين توضيح|ما في معلومات|ما حدا رد|ما حد رد|ما حدى رد|محد رد|ما في رد|ما في جواب|ما حد جاوب|ما حدا جاوب)",
    "(خطر|خطير|خطيرة|حادث|إصابة|اصابة|سلامة|حريق|سرقة|سرقه|تسريب|اختراق|احتيال|نصب|طوارئ)",
    "(مشكلة|مشكله|مشاكل|صعوبة|صعوبه|صعوبات|معضلة|معضله|عقبة|عقبه|تحديات|عائق|مأزق|مازق|ورطة|ورطه)"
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

  static {
    for (int i = 0; i < RULE_REGEX.length; i++) {
      RULE_PATTERNS[i] = Pattern.compile(RULE_REGEX[i], FLAGS);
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
      "can", "all", "has", "had", "them", "there", "their", "about", "into", "ok", "okay", "yes", "no"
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
      for (int i = 0; i < ruleCount; i++) {
        if (RULE_PATTERNS[i].matcher(text).find()) buckets.get(i).add(m);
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
      p.details = "رُصدت "
          + arCount(matches.size(), "رسالة واحدة مرتبطة", "رسالتان مرتبطتان", "رسائل مرتبطة", "رسالة مرتبطة")
          + " بهذا الموضوع خلال الفترة.";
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

      int qCount = result.openQuestions.size();
      if (qCount > 0) {
        summary.append(" هناك ")
            .append(arCount(qCount, "سؤال واحد", "سؤالان", "أسئلة", "سؤالاً"))
            .append((qCount == 1 || qCount == 2) ? " يحتاج" : " تحتاج")
            .append(" متابعة أو رداً.");
      }
    }
    result.summary = summary.toString();
    result.topics = extractTopics(messages, 6);
    return result;
  }
}
