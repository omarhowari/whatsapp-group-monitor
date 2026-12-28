package com.wgmonitor.app;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public class AndroidLogicTest {
  private static int passed = 0;
  private static int failed = 0;

  private static void check(String name, boolean cond) {
    if (cond) {
      passed++;
    } else {
      failed++;
      System.out.println("  FAIL: " + name);
    }
  }

  private static Calendar D(int y, int m, int d, int h, int min) {
    Calendar c = Calendar.getInstance();
    c.clear();
    c.set(y, m - 1, d, h, min, 0);
    return c;
  }

  private static long ms(Calendar c) {
    return c.getTimeInMillis();
  }

  public static void main(String[] args) {
    testSchedulePlanner();
    testAnalyzer();
    testVersion();
    testGroupNoticeFilter();
    System.out.println("ANDROID LOGIC TESTS: " + passed + " passed, " + failed + " failed");
    if (failed > 0) System.exit(1);
  }

  private static void testVersion() {
    check("version normalize strips v and suffix", "1.2.3".equals(Version.normalize(" v1.2.3-beta+5 ")));
    check("version normalize null", "".equals(Version.normalize(null)));
    check("version compare equal", Version.compare("1.0.0", "1.0.0") == 0);
    check("version compare newer", Version.compare("1.0.1", "1.0.0") > 0);
    check("version compare shorter", Version.compare("1.2", "1.2.0") == 0);
    check("version compare numeric not lexical", Version.compare("1.10.0", "1.9.0") > 0);
    check("version isNewer tag", Version.isNewer("1.0.0", "v1.0.1"));
    check("version isNewer same", !Version.isNewer("1.0.0", "v1.0.0"));
    check("version isNewer older latest", !Version.isNewer("1.2.0", "v1.1.9"));
    check("version isNewer empty latest", !Version.isNewer("1.0.0", ""));
    check("version isNewer empty current", Version.isNewer("", "v1.0.0"));
  }

  private static void testSchedulePlanner() {
    check("normHHMM trims valid time", "07:30".equals(SchedulePlanner.normHHMM(" 7:30 ", "21:00")));
    check("normHHMM falls back on invalid", "21:00".equals(SchedulePlanner.normHHMM("25:99", "21:00")));
    check("normHHMM pads minutes", "09:05".equals(SchedulePlanner.normHHMM("9:05", "21:00")));
    check("parseHHMM valid", SchedulePlanner.parseHHMM("23:59", "21:00") == 1439);
    check("parseHHMM fallback", SchedulePlanner.parseHHMM("bad", "21:00") == 1260);

    Calendar now = D(2026, 12, 20, 10, 30);
    SchedulePlanner.Window hw = SchedulePlanner.scheduledWindow("hourly", now);
    Calendar hEnd = Calendar.getInstance();
    hEnd.setTimeInMillis(hw.end);
    check("scheduled hourly end aligned to top of hour", hEnd.get(Calendar.HOUR_OF_DAY) == 10 && hEnd.get(Calendar.MINUTE) == 0 && hEnd.get(Calendar.DAY_OF_MONTH) == 20);
    check("scheduled hourly length is 1 hour", hw.end - hw.start == 3600000L);

    SchedulePlanner.Window mhw = SchedulePlanner.manualWindow("hourly", now);
    check("manual hourly ends now", mhw.end == ms(now));
    check("manual hourly length is 1 hour", mhw.end - mhw.start == 3600000L);

    Calendar now21 = D(2026, 12, 20, 21, 30);
    SchedulePlanner.Window dw = SchedulePlanner.scheduledWindow("daily", now21);
    Calendar dwStart = Calendar.getInstance();
    dwStart.setTimeInMillis(dw.start);
    Calendar dwEnd = Calendar.getInstance();
    dwEnd.setTimeInMillis(dw.end);
    check("scheduled daily covers yesterday", dwStart.get(Calendar.DAY_OF_MONTH) == 19 && dwStart.get(Calendar.HOUR_OF_DAY) == 0 && dwStart.get(Calendar.MINUTE) == 0);
    check("scheduled daily ends today midnight", dwEnd.get(Calendar.DAY_OF_MONTH) == 20 && dwEnd.get(Calendar.HOUR_OF_DAY) == 0);

    SchedulePlanner.Window mdw = SchedulePlanner.manualWindow("daily", now21);
    check("manual daily starts today midnight", mdw.start == ms(D(2026, 12, 20, 0, 0)));
    check("manual daily ends now", mdw.end == ms(now21));

    SchedulePlanner.Window mw = SchedulePlanner.scheduledWindow("monthly", D(2026, 1, 15, 12, 0));
    check("scheduled monthly covers previous month", mw.start == ms(D(2025, 12, 1, 0, 0)) && mw.end == ms(D(2026, 1, 1, 0, 0)));
    SchedulePlanner.Window mmw = SchedulePlanner.manualWindow("monthly", D(2026, 3, 14, 8, 0));
    check("manual monthly starts month beginning", mmw.start == ms(D(2026, 3, 1, 0, 0)));
    check("manual monthly ends now", mmw.end == ms(D(2026, 3, 14, 8, 0)));

    Calendar nowPast = D(2026, 12, 20, 10, 30);
    SchedulePlanner.Window yw = SchedulePlanner.manualWindow("yesterday", nowPast);
    check("manual yesterday window is full previous day", yw.start == ms(D(2026, 12, 19, 0, 0)) && yw.end == ms(D(2026, 12, 20, 0, 0)));
    SchedulePlanner.Window w7 = SchedulePlanner.manualWindow("last7", nowPast);
    check("manual last7 covers 7 full days before today", w7.start == ms(D(2026, 12, 13, 0, 0)) && w7.end == ms(D(2026, 12, 20, 0, 0)));
    SchedulePlanner.Window w30 = SchedulePlanner.manualWindow("last30", nowPast);
    check("manual last30 covers 30 full days before today", w30.end == ms(D(2026, 12, 20, 0, 0)) && (w30.end - w30.start) == 30L * 86400000L);
    SchedulePlanner.Window lm = SchedulePlanner.manualWindow("lastmonth", D(2026, 3, 14, 8, 0));
    check("manual lastmonth covers previous full month", lm.start == ms(D(2026, 2, 1, 0, 0)) && lm.end == ms(D(2026, 3, 1, 0, 0)));
    check("periodName labels past periods", "يوم أمس".equals(SchedulePlanner.periodName("yesterday")) && "الشهر الماضي".equals(SchedulePlanner.periodName("lastmonth")));

    SchedulePlanner.Verdict v = SchedulePlanner.evaluate("hourly", null, 1, null, D(2026, 12, 20, 10, 5), true);
    check("hourly initial becomes baseline", v != null && "baseline".equals(v.action) && "2026-12-20T10".equals(v.key));
    check("hourly same hour skipped", SchedulePlanner.evaluate("hourly", null, 1, "2026-12-20T10", D(2026, 12, 20, 10, 35), false) == null);
    v = SchedulePlanner.evaluate("hourly", null, 1, "2026-12-20T10", D(2026, 12, 20, 11, 0), false);
    check("hourly next hour due", v != null && "due".equals(v.action) && "2026-12-20T11".equals(v.key));

    check("daily before time not due", SchedulePlanner.evaluate("daily", "21:00", 1, null, D(2026, 12, 20, 20, 0), true) == null);
    v = SchedulePlanner.evaluate("daily", "21:00", 1, null, D(2026, 12, 20, 21, 0), false);
    check("daily at time due", v != null && "due".equals(v.action) && "2026-12-20".equals(v.key));
    v = SchedulePlanner.evaluate("daily", "21:00", 1, null, D(2026, 12, 20, 22, 0), true);
    check("daily initial after time becomes baseline", v != null && "baseline".equals(v.action) && "2026-12-20".equals(v.key));
    check("daily same day skipped", SchedulePlanner.evaluate("daily", "21:00", 1, "2026-12-20", D(2026, 12, 20, 21, 30), false) == null);
    v = SchedulePlanner.evaluate("daily", "21:00", 1, "2026-12-20", D(2026, 12, 21, 21, 0), false);
    check("daily next day due", v != null && "due".equals(v.action) && "2026-12-21".equals(v.key));

    check("monthly day 1 before time not due", SchedulePlanner.evaluate("monthly", "09:00", 1, null, D(2026, 12, 1, 8, 30), true) == null);
    v = SchedulePlanner.evaluate("monthly", "09:00", 1, "2026-11", D(2026, 12, 1, 9, 0), false);
    check("monthly day 1 at time due", v != null && "due".equals(v.action) && "2026-12".equals(v.key));
    check("monthly same month skipped", SchedulePlanner.evaluate("monthly", "09:00", 1, "2026-12", D(2026, 12, 5, 10, 0), false) == null);
    v = SchedulePlanner.evaluate("monthly", "09:00", 1, "2026-12", D(2027, 1, 1, 9, 5), false);
    check("monthly next month due", v != null && "due".equals(v.action) && "2027-01".equals(v.key));
    check("monthly day 31 before end of short month not due", SchedulePlanner.evaluate("monthly", "09:00", 31, "2026-01", D(2026, 2, 27, 9, 0), false) == null);
    v = SchedulePlanner.evaluate("monthly", "09:00", 31, "2026-01", D(2026, 2, 28, 9, 0), false);
    check("monthly day 31 clamps to Feb 28", v != null && "due".equals(v.action) && "2026-02".equals(v.key));
    check("monthEffectiveDay Feb clamp", SchedulePlanner.monthEffectiveDay(31, D(2026, 2, 10, 0, 0)) == 28);
    check("monthEffectiveDay April clamp", SchedulePlanner.monthEffectiveDay(31, D(2026, 4, 10, 0, 0)) == 30);
    check("monthEffectiveDay min 1", SchedulePlanner.monthEffectiveDay(0, D(2026, 4, 10, 0, 0)) == 1);
    check("unknown period ignored", SchedulePlanner.evaluate("weekly", null, 1, null, D(2026, 12, 20, 10, 0), true) == null);

    check("formatDate", "20/12/2026".equals(SchedulePlanner.formatDate(ms(D(2026, 12, 20, 21, 5)))));
    check("formatClock evening", "9:05 م".equals(SchedulePlanner.formatClock(ms(D(2026, 12, 20, 21, 5)))));
    check("formatClock morning", "9:05 ص".equals(SchedulePlanner.formatClock(ms(D(2026, 12, 20, 9, 5)))));
    check("fileStamp", "20261220-1030".equals(SchedulePlanner.fileStamp(ms(D(2026, 12, 20, 10, 30)))));
  }

  private static Analyzer.Msg m(String sender, String group, String text, String media, long ts) {
    Analyzer.Msg msg = new Analyzer.Msg();
    msg.id = "id-" + ts + "-" + sender;
    msg.groupJid = "notify:" + group;
    msg.groupName = group;
    msg.senderName = sender;
    msg.text = text;
    msg.mediaType = media;
    msg.timestamp = ts;
    msg.fromMe = false;
    return msg;
  }

  private static void testAnalyzer() {
    long base = ms(D(2026, 12, 20, 10, 0));
    String team = "فريق المشروع";
    List<Analyzer.Msg> msgs = new ArrayList<Analyzer.Msg>();
    msgs.add(m("أحمد", team, "الإنترنت مقطوع وما في كهرباء منذ الصباح", null, base));
    msgs.add(m("سارة", team, "التقرير الشهري متأخر وما وصلنا أي شيء", null, base + 60000));
    msgs.add(m("محمد", team, "الفاتورة المالية والدفع تأخر، متى موعد التحويل؟", null, base + 120000));
    msgs.add(m("ليلى", team, "البضاعة ناقصة من المخزون ولم يصل التوريد", null, base + 180000));
    msgs.add(m("عمر", team, "صار خلاف كبير ورفض في النقاش", null, base + 240000));
    msgs.add(m("أحمد", team, "المعلومات غير واضحة ونحتاج توضيح", null, base + 300000));
    msgs.add(m("سارة", team, "يوجد خطر حريق وتسريب في المستودع", null, base + 360000));
    msgs.add(m("محمد", team, "عندنا مشاكل وصعوبات في العمل", "image", base + 420000));
    msgs.add(m("ليلى", team, "متى موعد الاجتماع القادم؟", null, base + 480000));
    msgs.add(m("عمر", "العائلة", "من المسؤول عن المتابعة؟", null, base + 540000));

    Map<String, String> groupNames = new LinkedHashMap<String, String>();
    groupNames.put("notify:" + team, team);
    groupNames.put("notify:العائلة", "العائلة");

    Analyzer.Result res = Analyzer.heuristic(msgs, "آخر ساعة", groupNames);
    check("provider is heuristic", "heuristic".equals(res.provider));
    check("total is 10", res.stats.total == 10);
    check("participants is 5", res.stats.participants == 5);
    check("media count is 1", res.stats.mediaCount == 1);
    check("two groups", res.stats.topGroups.size() == 2);
    check("top senders capped at 5", res.stats.topSenders.size() == 5);

    String[] expected = {
      "مشاكل تقنية أو أعطال",
      "تأخير أو انقطاع في المتابعة",
      "مشاكل مالية أو دفع",
      "نقص مواد أو مشاكل توريد",
      "خلافات أو توتر في النقاش",
      "طلبات تحتاج توضيحاً أو متابعة",
      "مخاطر أو مشاكل سلامة",
      "مشاكل وصعوبات عامة"
    };
    List<String> titles = new ArrayList<String>();
    for (Analyzer.Problem p : res.problems) titles.add(p.title);
    boolean allFound = true;
    for (String t : expected) {
      if (!titles.contains(t)) {
        allFound = false;
        System.out.println("  missing rule title index " + java.util.Arrays.asList(expected).indexOf(t));
      }
    }
    check("all 8 problem rules detected", allFound && res.problems.size() == expected.length);

    boolean sortedDesc = true;
    for (int i = 1; i < res.problems.size(); i++) {
      if (res.problems.get(i - 1).count < res.problems.get(i).count) sortedDesc = false;
    }
    check("problems sorted by count desc", sortedDesc);

    boolean problemsOk = true;
    for (Analyzer.Problem p : res.problems) {
      if (p.suggestion == null || p.suggestion.length() < 10) problemsOk = false;
      if (p.details == null || p.details.isEmpty()) problemsOk = false;
      if (p.quotes.isEmpty() || p.quotes.size() > 3) problemsOk = false;
      for (String q : p.quotes) {
        if (!q.startsWith("«") || !q.contains("» — ")) problemsOk = false;
      }
    }
    check("problem details, quotes and suggestions valid", problemsOk);

    check("open questions collected", res.openQuestions.size() >= 3 && res.openQuestions.size() <= 8);
    check("summary non-empty", res.summary != null && res.summary.length() > 20);
    check("summary mentions groups plural", res.summary.contains("المجموعات المتابَعة"));
    check("summary mentions problems", res.summary.contains("أبرز المواضيع"));
    check("open questions in summary", res.summary.contains("أسئلة") || res.summary.contains("سؤال"));
    check("summary includes extracted message quotes", res.summary.contains("أبرز ما ذُكر في الرسائل"));
    check("highlights extracted locally", !res.highlights.isEmpty());
    Analyzer.Result dialect = Analyzer.heuristic(java.util.Arrays.asList(
        m("أحمد", team, "ما عم يزبط عندنا الشغل وما في نت", null, base)), "آخر ساعة", groupNames);
    check("dialect problems detected", !dialect.problems.isEmpty());

    Analyzer.Result empty = Analyzer.emptyResult("يوم أمس");
    check("empty result has heuristic provider", "heuristic".equals(empty.provider));
    check("empty result stats zero", empty.stats.total == 0);
    check("empty result summary mentions window", empty.summary.contains("يوم أمس"));

    List<Analyzer.Msg> quiet = new ArrayList<Analyzer.Msg>();
    quiet.add(m("أحمد", team, "مرحبا بالجميع", null, base));
    Analyzer.Result quietRes = Analyzer.heuristic(quiet, "آخر ساعة", groupNames);
    check("neutral chat has no problems", quietRes.problems.isEmpty());
    check("neutral chat summary says so", quietRes.summary.contains("لم تُرصد كلمات دالة"));
    check("neutral chat no open questions", quietRes.openQuestions.isEmpty());
    check("single group summary wording", quietRes.summary.contains("شهدت المجموعة"));
    check("one message singular wording", quietRes.summary.contains("رسالة واحدة"));
    check("one member singular wording", quietRes.summary.contains("عضو واحد"));

    Analyzer.Result oneProblem = Analyzer.heuristic(java.util.Arrays.asList(
        m("أحمد", team, "صار خلاف كبير", null, base)), "آخر ساعة", groupNames);
    check("single rule detected", oneProblem.problems.size() == 1 && "خلافات أو توتر في النقاش".equals(oneProblem.problems.get(0).title));
    check("single match details wording", oneProblem.problems.get(0).details.contains("رُصدت رسالة واحدة مرتبطة"));

    check("snippet collapses whitespace", "a b".equals(Analyzer.snippet("  a   b  ", 10)));
    String cut = Analyzer.snippet("abcdefgh", 4);
    check("snippet truncates with ellipsis", cut.length() <= 4 && cut.endsWith("…"));
    check("isQuestion detects Arabic mark", Analyzer.isQuestion("هل هذا صحيح؟"));
    check("isQuestion detects ascii mark", Analyzer.isQuestion("is it ok?"));
    check("isQuestion false on statement", !Analyzer.isQuestion("تم الإنجاز"));

    List<Analyzer.Msg> topicMsgs = new ArrayList<Analyzer.Msg>();
    topicMsgs.add(m("أحمد", team, "تم تجهيز الميزانية للمشروع الجديد", null, base));
    topicMsgs.add(m("سارة", team, "الميزانية تحتاج مراجعة قبل المشروع", null, base + 60000));
    topicMsgs.add(m("عمر", team, "المشروع يسير بشكل جيد", null, base + 120000));
    topicMsgs.add(m("ليلى", team, "سأراجع الميزانية اليوم", null, base + 180000));
    List<String> topics = Analyzer.extractTopics(topicMsgs, 3);
    check("extractTopics returns repeated keywords", topics.size() >= 2 && topics.get(0).startsWith("الميزانية"));
    check("extractTopics formats repeated count", topics.get(0).contains("(") && topics.get(0).contains(")"));
    check("heuristic includes topics", !Analyzer.heuristic(topicMsgs, "آخر 4 رسائل", groupNames).topics.isEmpty());
  }

  private static void testGroupNoticeFilter() {
    check("norm strips bidi and diacritics", "فريق المشروع".equals(GroupNoticeFilter.norm("‏فَرِيقُ المشروع‎")));
    check("norm folds alef and ta marbuta", "احمد".equals(GroupNoticeFilter.norm("أَحْمَد")));
    check("isSelf catches Arabic and English self names", GroupNoticeFilter.isSelf("أنت") && GroupNoticeFilter.isSelf(" You ") && GroupNoticeFilter.isSelf("أنا"));
    check("similarName detects decorated contact name", GroupNoticeFilter.similarName("أحمد", "‏أحمد‎"));
    check("similarName rejects unrelated names", !GroupNoticeFilter.similarName("أحمد", "فريق المشروع"));

    List<String[]> individualStyle = new ArrayList<String[]>();
    individualStyle.add(new String[] { "أحمد", "مرحبا" });
    check("individual messaging-style notification filtered when sender equals title",
        GroupNoticeFilter.filterGroupMessages(individualStyle, "أحمد", true).isEmpty());
    check("individual style with bidi titles filtered",
        GroupNoticeFilter.filterGroupMessages(individualStyle, "‏أحمد‎", true).isEmpty());

    List<String[]> groupStyle = new ArrayList<String[]>();
    groupStyle.add(new String[] { "أحمد", "تم تجهيز التقرير" });
    groupStyle.add(new String[] { "‏سارة‎", "شكراً" });
    groupStyle.add(new String[] { "أنت", "رسالة خاصة" });
    List<String[]> kept = GroupNoticeFilter.filterGroupMessages(groupStyle, "فريق المشروع", true);
    check("group messages keep other members and drop self", kept.size() == 2);

    List<String[]> fallback = GroupNoticeFilter.parseLines(java.util.Arrays.asList("أحمد: مرحبا", "سارة: كيف الحال؟"));
    check("parseLines parses sender prefixes", fallback.size() == 2 && "سارة".equals(fallback.get(1)[0]));
    check("splitPrefix ignores overly long prefix", GroupNoticeFilter.splitPrefix("هذا نص طويل جدا جدا جدا جدا جدا جدا بدون مرسل واضح: ثم نص") == null);

    List<String> singleSender = new ArrayList<String>();
    singleSender.add("أحمد");
    check("DB cleanup detects leaked individual chat", GroupNoticeFilter.isLikelyIndividual("أحمد", singleSender));
    singleSender.add("سارة");
    check("DB cleanup keeps real group with multiple senders", !GroupNoticeFilter.isLikelyIndividual("فريق المشروع", singleSender));
    List<String> oneOther = new ArrayList<String>();
    oneOther.add("أحمد");
    check("DB cleanup keeps group where one sender differs from group name", !GroupNoticeFilter.isLikelyIndividual("فريق المشروع", oneOther));
    check("detectMediaType finds Arabic voice note", "audio".equals(GroupNoticeFilter.detectMediaType("🎤 رسالة صوتية")));
  }
}
