package com.wgmonitor.app;

import java.util.Calendar;

public final class SchedulePlanner {
  private SchedulePlanner() {}

  public static final String[] PERIODS = { "hourly", "daily", "monthly" };

  public static class Window {
    public long start;
    public long end;
    public String label;
  }

  public static class Verdict {
    public String action;
    public String key;
  }

  public static String pad2(int n) {
    return n < 10 ? "0" + n : String.valueOf(n);
  }

  public static String periodName(String period) {
    if ("hourly".equals(period)) return "كل ساعة";
    if ("daily".equals(period)) return "يومي";
    if ("monthly".equals(period)) return "شهري";
    if ("yesterday".equals(period)) return "يوم أمس";
    if ("last7".equals(period)) return "آخر 7 أيام";
    if ("last30".equals(period)) return "آخر 30 يوماً";
    if ("lastmonth".equals(period)) return "الشهر الماضي";
    if ("custom".equals(period)) return "فترة مخصصة";
    return period == null ? "" : period;
  }

  public static int parseHHMM(String value, String fallback) {
    int[] parsed = tryParseHHMM(value);
    if (parsed == null) parsed = tryParseHHMM(fallback);
    if (parsed == null) parsed = new int[] { 9, 0 };
    return parsed[0] * 60 + parsed[1];
  }

  public static String normHHMM(String value, String fallback) {
    int[] parsed = tryParseHHMM(value);
    if (parsed == null) parsed = tryParseHHMM(fallback);
    if (parsed == null) parsed = new int[] { 9, 0 };
    return pad2(parsed[0]) + ":" + pad2(parsed[1]);
  }

  private static int[] tryParseHHMM(String value) {
    if (value == null) return null;
    String v = value.trim();
    int idx = v.indexOf(':');
    if (idx <= 0 || idx != v.lastIndexOf(':') || idx == v.length() - 1) return null;
    String hs = v.substring(0, idx);
    String ms = v.substring(idx + 1);
    if (hs.length() > 2 || ms.length() != 2) return null;
    try {
      int h = Integer.parseInt(hs);
      int m = Integer.parseInt(ms);
      if (h < 0 || h > 23 || m < 0 || m > 59) return null;
      return new int[] { h, m };
    } catch (NumberFormatException e) {
      return null;
    }
  }

  private static Calendar startOfDay(Calendar c) {
    Calendar d = (Calendar) c.clone();
    d.set(Calendar.HOUR_OF_DAY, 0);
    d.set(Calendar.MINUTE, 0);
    d.set(Calendar.SECOND, 0);
    d.set(Calendar.MILLISECOND, 0);
    return d;
  }

  private static Calendar startOfMonth(Calendar c) {
    Calendar d = startOfDay(c);
    d.set(Calendar.DAY_OF_MONTH, 1);
    return d;
  }

  public static String localDateKey(Calendar c) {
    return c.get(Calendar.YEAR) + "-" + pad2(c.get(Calendar.MONTH) + 1) + "-" + pad2(c.get(Calendar.DAY_OF_MONTH));
  }

  public static String localHourKey(Calendar c) {
    return localDateKey(c) + "T" + pad2(c.get(Calendar.HOUR_OF_DAY));
  }

  public static String localMonthKey(Calendar c) {
    return c.get(Calendar.YEAR) + "-" + pad2(c.get(Calendar.MONTH) + 1);
  }

  public static Window scheduledWindow(String period, Calendar now) {
    Window w = new Window();
    if ("hourly".equals(period)) {
      Calendar c = (Calendar) now.clone();
      c.set(Calendar.MINUTE, 0);
      c.set(Calendar.SECOND, 0);
      c.set(Calendar.MILLISECOND, 0);
      w.end = c.getTimeInMillis();
      w.start = w.end - 3600000L;
      w.label = "الساعة الماضية";
      return w;
    }
    if ("daily".equals(period)) {
      Calendar end = startOfDay(now);
      w.end = end.getTimeInMillis();
      end.add(Calendar.DAY_OF_MONTH, -1);
      w.start = end.getTimeInMillis();
      w.label = "يوم أمس";
      return w;
    }
    if ("monthly".equals(period)) {
      Calendar end = startOfMonth(now);
      w.end = end.getTimeInMillis();
      end.add(Calendar.MONTH, -1);
      w.start = end.getTimeInMillis();
      w.label = "الشهر الماضي";
      return w;
    }
    throw new IllegalArgumentException("فترة غير معروفة: " + period);
  }

  public static Window manualWindow(String period, Calendar now) {
    Window w = new Window();
    if ("hourly".equals(period)) {
      w.end = now.getTimeInMillis();
      w.start = w.end - 3600000L;
      w.label = "آخر ساعة";
      return w;
    }
    if ("daily".equals(period)) {
      w.start = startOfDay(now).getTimeInMillis();
      w.end = now.getTimeInMillis();
      w.label = "اليوم حتى الآن";
      return w;
    }
    if ("monthly".equals(period)) {
      w.start = startOfMonth(now).getTimeInMillis();
      w.end = now.getTimeInMillis();
      w.label = "هذا الشهر حتى الآن";
      return w;
    }
    if ("yesterday".equals(period)) {
      Calendar end = startOfDay(now);
      w.end = end.getTimeInMillis();
      end.add(Calendar.DAY_OF_MONTH, -1);
      w.start = end.getTimeInMillis();
      w.label = "يوم أمس";
      return w;
    }
    if ("last7".equals(period) || "last30".equals(period)) {
      int days = "last7".equals(period) ? 7 : 30;
      Calendar end = startOfDay(now);
      w.end = end.getTimeInMillis();
      end.add(Calendar.DAY_OF_MONTH, -days);
      w.start = end.getTimeInMillis();
      w.label = "last7".equals(period) ? "آخر 7 أيام قبل اليوم" : "آخر 30 يوماً قبل اليوم";
      return w;
    }
    if ("lastmonth".equals(period)) {
      Calendar end = startOfMonth(now);
      w.end = end.getTimeInMillis();
      end.add(Calendar.MONTH, -1);
      w.start = end.getTimeInMillis();
      w.label = "الشهر الماضي";
      return w;
    }
    throw new IllegalArgumentException("فترة غير معروفة: " + period);
  }

  public static int monthEffectiveDay(int day, Calendar now) {
    int max = now.getActualMaximum(Calendar.DAY_OF_MONTH);
    int d = day < 1 ? 1 : day;
    return Math.min(d, max);
  }

  public static Verdict evaluate(String period, String time, int day, String lastKey, Calendar now, boolean initial) {
    if (!"hourly".equals(period) && !"daily".equals(period) && !"monthly".equals(period)) return null;
    String key;
    boolean reached;
    if ("hourly".equals(period)) {
      key = localHourKey(now);
      reached = true;
    } else if ("daily".equals(period)) {
      key = localDateKey(now);
      int totalMinutes = parseHHMM(time, "21:00");
      reached = now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE) >= totalMinutes;
    } else {
      key = localMonthKey(now);
      int effectiveDay = monthEffectiveDay(day, now);
      int totalMinutes = parseHHMM(time, "09:00");
      int nowMin = now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE);
      int dom = now.get(Calendar.DAY_OF_MONTH);
      reached = dom > effectiveDay || (dom == effectiveDay && nowMin >= totalMinutes);
    }
    if (!reached) return null;
    if (lastKey != null && lastKey.equals(key)) return null;
    Verdict v = new Verdict();
    v.key = key;
    v.action = (initial && lastKey == null) ? "baseline" : "due";
    return v;
  }

  public static String fileStamp(long ms) {
    Calendar c = Calendar.getInstance();
    c.setTimeInMillis(ms);
    return c.get(Calendar.YEAR) + pad2(c.get(Calendar.MONTH) + 1) + pad2(c.get(Calendar.DAY_OF_MONTH)) + "-"
        + pad2(c.get(Calendar.HOUR_OF_DAY)) + pad2(c.get(Calendar.MINUTE));
  }

  public static String formatDate(long ms) {
    Calendar c = Calendar.getInstance();
    c.setTimeInMillis(ms);
    return c.get(Calendar.DAY_OF_MONTH) + "/" + (c.get(Calendar.MONTH) + 1) + "/" + c.get(Calendar.YEAR);
  }

  public static String formatClock(long ms) {
    Calendar c = Calendar.getInstance();
    c.setTimeInMillis(ms);
    int hour = c.get(Calendar.HOUR_OF_DAY);
    int h12 = hour % 12;
    if (h12 == 0) h12 = 12;
    return h12 + ":" + pad2(c.get(Calendar.MINUTE)) + " " + (hour < 12 ? "ص" : "م");
  }

  public static String formatDateTime(long ms) {
    return formatDate(ms) + "، " + formatClock(ms);
  }
}
