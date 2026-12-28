package com.wgmonitor.app;

import android.content.Context;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStreamWriter;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.Locale;
import java.util.Map;

public final class Reporter {
  private Reporter() {}

  private static final Object DUE_LOCK = new Object();

  public static class ReportResult {
    public long reportId;
    public String period;
    public String markdown;
    public String filePath;
    public int messageCount;
    public int groupCount;
    public int totalGroups;
    public Analyzer.Result analysis;
    public SchedulePlanner.Window window;
  }

  private static String attachmentPhrase(int n) {
    if (n == 1) return "منها مرفق واحد";
    if (n == 2) return "منها مرفقان";
    if (n >= 3 && n <= 10) return "منها " + n + " مرفقات";
    return "منها " + n + " مرفقاً";
  }

  private static List<String> splitList(String value) {
    List<String> out = new ArrayList<String>();
    if (value == null) return out;
    String[] parts = value.split("[\\n,،]+");
    for (String p : parts) {
      String t = p.trim();
      if (!t.isEmpty()) out.add(t);
    }
    return out;
  }

  private static boolean matchesPattern(Db.Group group, String pattern) {
    String p = pattern == null ? "" : pattern.trim().toLowerCase(Locale.ROOT);
    if (p.isEmpty()) return false;
    String jid = group.jid == null ? "" : group.jid.toLowerCase(Locale.ROOT);
    String name = group.name == null ? "" : group.name.toLowerCase(Locale.ROOT);
    return jid.equals(p) || name.contains(p);
  }

  private static boolean matchesAny(Db.Group group, List<String> patterns) {
    for (String p : patterns) {
      if (matchesPattern(group, p)) return true;
    }
    return false;
  }

  private static String joinNames(List<Analyzer.CountItem> items) {
    StringBuilder sb = new StringBuilder();
    for (int i = 0; i < items.size(); i++) {
      if (i > 0) sb.append("، ");
      sb.append(items.get(i).name).append(" (").append(items.get(i).count).append(")");
    }
    return sb.toString();
  }

  private static String joinHours(List<Analyzer.HourItem> items) {
    StringBuilder sb = new StringBuilder();
    for (int i = 0; i < items.size(); i++) {
      if (i > 0) sb.append("، ");
      sb.append(SchedulePlanner.pad2(items.get(i).hour)).append(":00 (").append(items.get(i).count).append(")");
    }
    return sb.toString();
  }

  private static String joinStrings(List<String> items, String sep) {
    StringBuilder sb = new StringBuilder();
    for (int i = 0; i < items.size(); i++) {
      if (i > 0) sb.append(sep);
      sb.append(items.get(i));
    }
    return sb.toString();
  }

  static String renderMarkdown(String period, Analyzer.Result analysis, SchedulePlanner.Window window, int groupCount, String groupFilter, long now) {
    List<String> lines = new ArrayList<String>();
    String title = (groupFilter != null && !groupFilter.trim().isEmpty()) ? "تقرير واتساب — " + groupFilter : "تقرير واتساب";
    lines.add("# " + title + " (" + SchedulePlanner.periodName(period) + ")");
    lines.add("");
    lines.add("- **الفترة:** " + window.label + " — من " + SchedulePlanner.formatDateTime(window.start) + " إلى " + SchedulePlanner.formatDateTime(window.end));
    lines.add("- **تاريخ التوليد:** " + SchedulePlanner.formatDateTime(now));
    lines.add("- **طريقة التحليل:** " + ("llm".equals(analysis.provider) ? "ذكاء اصطناعي (" + analysis.model + ")" : "تحليل بالكلمات المفتاحية"));
    if (analysis.llmError != null && !analysis.llmError.isEmpty()) {
      lines.add("- **ملاحظة:** تعذر التحليل بالذكاء الاصطناعي (" + analysis.llmError + ")، وتم الاعتماد على التحليل المحلي.");
    }
    lines.add("");
    lines.add("## الملخص");
    lines.add("");
    lines.add(analysis.summary == null ? "" : analysis.summary);
    lines.add("");
    lines.add("## الأرقام الأساسية");
    lines.add("");
    Analyzer.Stats stats = analysis.stats;
    lines.add("- إجمالي الرسائل: **" + stats.total + "**" + (stats.mediaCount > 0 ? " (" + attachmentPhrase(stats.mediaCount) + ")" : ""));
    lines.add("- عدد المشاركين: **" + stats.participants + "**");
    lines.add("- عدد المجموعات المشمولة: **" + groupCount + "**");
    if (!stats.topSenders.isEmpty()) {
      lines.add("- أكثر الأعضاء تفاعلاً: " + joinNames(stats.topSenders));
    }
    if (stats.topGroups.size() > 1) {
      lines.add("- المجموعات الأكثر نشاطاً: " + joinNames(stats.topGroups));
    }
    if (!stats.topHours.isEmpty()) {
      lines.add("- أكثر ساعات النشاط: " + joinHours(stats.topHours));
    }
    lines.add("");
    lines.add("## المشاكل والصعوبات ومقترحات الحلول");
    lines.add("");
    if (analysis.problems.isEmpty()) {
      lines.add("لم تُرصد مشاكل أو صعوبات واضحة خلال هذه الفترة.");
      lines.add("");
    } else {
      for (int i = 0; i < analysis.problems.size(); i++) {
        Analyzer.Problem p = analysis.problems.get(i);
        lines.add("### " + (i + 1) + ") " + p.title);
        if (p.details != null && !p.details.isEmpty()) lines.add("- **التفاصيل:** " + p.details);
        if (p.quotes != null && !p.quotes.isEmpty()) {
          lines.add("- **مقتطفات من النقاش:**");
          for (String q : p.quotes) lines.add("  > " + q);
        }
        lines.add("- **الاقتراح:** " + p.suggestion);
        lines.add("");
      }
    }
    lines.add("## أسئلة وتحتاج متابعة");
    lines.add("");
    if (analysis.openQuestions.isEmpty()) {
      lines.add("لا توجد أسئلة معلّقة بارزة.");
    } else {
      for (String q : analysis.openQuestions) lines.add("- " + q);
    }
    lines.add("");
    if (analysis.highlights != null && !analysis.highlights.isEmpty()) {
      lines.add("## أبرز الأحداث والقرارات");
      lines.add("");
      for (String h : analysis.highlights) lines.add("- " + h);
      lines.add("");
    }
    lines.add("---");
    lines.add("_تم إنشاء هذا التقرير تلقائياً بواسطة مراقب مجموعات واتساب._");
    return joinStrings(lines, "\n");
  }

  private static String safeFileSlug(String value) {
    String v = value == null ? "" : value;
    String slug = v.replaceAll("[^\\p{L}\\p{N}]+", "-").replaceAll("^-+|-+$", "");
    if (slug.length() > 40) slug = slug.substring(0, 40);
    return slug.isEmpty() ? "groups" : slug;
  }

  private static String saveMarkdownFile(Context ctx, String period, String label, String markdown) {
    try {
      File base = ctx.getExternalFilesDir(null);
      if (base == null) base = ctx.getFilesDir();
      File dir = new File(base, "reports");
      if (!dir.exists()) dir.mkdirs();
      String fileName = period + "-" + SchedulePlanner.fileStamp(System.currentTimeMillis()) + "-" + safeFileSlug(label) + ".md";
      File file = new File(dir, fileName);
      FileOutputStream fos = new FileOutputStream(file);
      OutputStreamWriter w = new OutputStreamWriter(fos, StandardCharsets.UTF_8);
      try {
        w.write(markdown);
      } finally {
        w.close();
      }
      return file.getAbsolutePath();
    } catch (Exception e) {
      return null;
    }
  }

  public static ReportResult generate(Context ctx, String period, boolean scheduled, String groupFilter) throws Exception {
    boolean scheduledPeriod = "hourly".equals(period) || "daily".equals(period) || "monthly".equals(period);
    boolean manualPast = "yesterday".equals(period) || "last7".equals(period) || "last30".equals(period) || "lastmonth".equals(period);
    if (!scheduledPeriod && !manualPast) {
      throw new IllegalArgumentException("فترة غير صالحة: " + period + " (المسموح: hourly, daily, monthly, yesterday, last7, last30, lastmonth)");
    }
    if (scheduled && !scheduledPeriod) {
      throw new IllegalArgumentException("الفترات السابقة متاحة للتقارير اليدوية فقط");
    }
    Context app = ctx.getApplicationContext();
    Db db = Db.get(app);
    Prefs prefs = Prefs.get(app);
    Calendar now = Calendar.getInstance();
    SchedulePlanner.Window window = scheduled ? SchedulePlanner.scheduledWindow(period, now) : SchedulePlanner.manualWindow(period, now);

    List<Db.Group> allGroups = db.listGroups();
    List<Db.Group> matched = new ArrayList<Db.Group>();
    String mode = prefs.groupsMode();
    List<String> include = splitList(prefs.groupsInclude());
    List<String> exclude = splitList(prefs.groupsExclude());
    String filter = (groupFilter == null) ? null : groupFilter.trim();
    if (filter != null && filter.isEmpty()) filter = null;

    for (Db.Group g : allGroups) {
      if ("include".equals(mode)) {
        if (include.isEmpty()) continue;
        if (!matchesAny(g, include)) continue;
      }
      if (!exclude.isEmpty() && matchesAny(g, exclude)) continue;
      if (filter != null && !matchesPattern(g, filter)) continue;
      matched.add(g);
    }

    List<String> jids = new ArrayList<String>();
    for (Db.Group g : matched) jids.add(g.jid);
    Map<String, String> groupNames = db.groupNameMap();
    List<Db.Message> dbMessages = jids.isEmpty() ? new ArrayList<Db.Message>() : db.getMessages(window.start, window.end, jids);

    List<Analyzer.Msg> messages = new ArrayList<Analyzer.Msg>();
    for (Db.Message dm : dbMessages) {
      Analyzer.Msg m = new Analyzer.Msg();
      m.id = dm.id;
      m.groupJid = dm.groupJid;
      m.groupName = dm.groupName;
      m.senderName = dm.senderName;
      m.text = dm.text;
      m.mediaType = dm.mediaType;
      m.timestamp = dm.timestamp;
      m.fromMe = dm.fromMe;
      messages.add(m);
    }

    Analyzer.Result analysis;
    if (messages.isEmpty()) {
      analysis = Analyzer.emptyResult(window.label);
    } else {
      Analyzer.Result llmResult = null;
      String llmError = null;
      try {
        llmResult = LlmClient.analyze(messages, window.label, window.start, window.end, groupNames,
            prefs.llmEnabled(), prefs.llmBaseUrl(), prefs.llmApiKey(), prefs.llmModel());
      } catch (Exception e) {
        llmError = e.getMessage() != null ? e.getMessage() : e.toString();
      }
      if (llmResult != null) {
        Analyzer.Result local = Analyzer.heuristic(messages, window.label, groupNames);
        analysis = mergeWithHeuristic(llmResult, local);
        analysis.stats = Analyzer.computeStats(messages, groupNames);
      } else {
        analysis = Analyzer.heuristic(messages, window.label, groupNames);
        analysis.llmError = llmError;
      }
    }

    String markdown = renderMarkdown(period, analysis, window, matched.size(), filter, now.getTimeInMillis());
    String label = filter != null ? filter : (matched.size() == 1 && matched.get(0).name != null ? matched.get(0).name : "groups");
    String filePath = saveMarkdownFile(app, period, label, markdown);
    String groupJid = (filter != null && matched.size() == 1) ? matched.get(0).jid : null;
    long id = db.insertReport(period, groupJid, window.start, window.end, markdown, filePath);

    ReportResult res = new ReportResult();
    res.reportId = id;
    res.period = period;
    res.markdown = markdown;
    res.filePath = filePath;
    res.messageCount = messages.size();
    res.groupCount = matched.size();
    res.totalGroups = allGroups.size();
    res.analysis = analysis;
    res.window = window;
    return res;
  }

  public static Analyzer.Result summarizeGroup(Context ctx, String jid) throws Exception {
    if (jid == null || jid.trim().isEmpty()) return null;
    Context app = ctx.getApplicationContext();
    Db db = Db.get(app);
    Prefs prefs = Prefs.get(app);
    List<Db.Message> rows = db.getGroupMessages(jid, 500);
    if (rows.isEmpty()) return null;

    Map<String, String> groupNames = db.groupNameMap();
    List<Analyzer.Msg> messages = new ArrayList<Analyzer.Msg>();
    for (Db.Message dm : rows) {
      Analyzer.Msg m = new Analyzer.Msg();
      m.id = dm.id;
      m.groupJid = dm.groupJid;
      m.groupName = dm.groupName;
      m.senderName = dm.senderName;
      m.text = dm.text;
      m.mediaType = dm.mediaType;
      m.timestamp = dm.timestamp;
      m.fromMe = dm.fromMe;
      messages.add(m);
    }
    long start = messages.get(0).timestamp;
    long end = messages.get(messages.size() - 1).timestamp;
    String label = "آخر " + messages.size() + " رسالة";

    Analyzer.Result llmResult = null;
    String llmError = null;
    try {
      llmResult = LlmClient.analyze(messages, label, start, end, groupNames,
          prefs.llmEnabled(), prefs.llmBaseUrl(), prefs.llmApiKey(), prefs.llmModel());
    } catch (Exception e) {
      llmError = e.getMessage() != null ? e.getMessage() : e.toString();
    }
    if (llmResult != null) {
      Analyzer.Result local = Analyzer.heuristic(messages, label, groupNames);
      llmResult = mergeWithHeuristic(llmResult, local);
      llmResult.stats = Analyzer.computeStats(messages, groupNames);
      if (llmResult.topics == null || llmResult.topics.isEmpty()) llmResult.topics = Analyzer.extractTopics(messages, 6);
      return llmResult;
    }
    Analyzer.Result res = Analyzer.heuristic(messages, label, groupNames);
    res.llmError = llmError;
    return res;
  }

  private static Analyzer.Result mergeWithHeuristic(Analyzer.Result llm, Analyzer.Result local) {
    if (llm.problems == null || llm.problems.isEmpty()) llm.problems = local.problems;
    if (llm.openQuestions == null || llm.openQuestions.isEmpty()) llm.openQuestions = local.openQuestions;
    if (llm.highlights == null || llm.highlights.isEmpty()) llm.highlights = local.highlights;
    if (llm.topics == null || llm.topics.isEmpty()) llm.topics = local.topics;
    if (llm.summary == null || llm.summary.trim().length() < 20) llm.summary = local.summary;
    return llm;
  }

  public static void checkDue(Context ctx) {
    synchronized (DUE_LOCK) {
      Context app = ctx.getApplicationContext();
      Prefs prefs = Prefs.get(app);
      boolean initial = prefs.getState("scheduler.initialized") == null;
      Calendar now = Calendar.getInstance();
      checkOne(app, prefs, "hourly", prefs.hourlyEnabled(), null, 1, initial, now);
      checkOne(app, prefs, "daily", prefs.dailyEnabled(), prefs.dailyTime(), 1, initial, now);
      checkOne(app, prefs, "monthly", prefs.monthlyEnabled(), prefs.monthlyTime(), prefs.monthlyDay(), initial, now);
      prefs.setState("scheduler.initialized", "1");
    }
  }

  private static void checkOne(Context app, Prefs prefs, String period, boolean enabled, String time, int day, boolean initial, Calendar now) {
    if (!enabled) return;
    String stateKey = "last:" + period;
    String lastKey = prefs.getState(stateKey);
    SchedulePlanner.Verdict v = SchedulePlanner.evaluate(period, time, day, lastKey, now, initial);
    if (v == null) return;
    if ("baseline".equals(v.action)) {
      prefs.setState(stateKey, v.key);
      return;
    }
    try {
      ReportResult res = generate(app, period, true, null);
      prefs.setState(stateKey, v.key);
      NotificationHelper.notifyReport(app, period, res.reportId, res.messageCount, res.groupCount);
    } catch (Exception e) {
      prefs.setState(stateKey, v.key);
    }
  }
}
