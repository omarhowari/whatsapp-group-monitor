package com.wgmonitor.app;

public final class Version {
  private Version() {}

  public static String normalize(String value) {
    if (value == null) return "";
    String v = value.trim();
    if (v.startsWith("v") || v.startsWith("V")) v = v.substring(1);
    int cut = v.length();
    int dash = v.indexOf('-');
    int plus = v.indexOf('+');
    if (dash >= 0 && dash < cut) cut = dash;
    if (plus >= 0 && plus < cut) cut = plus;
    return v.substring(0, cut).trim();
  }

  private static int part(String[] parts, int i) {
    if (i >= parts.length) return 0;
    try {
      return Integer.parseInt(parts[i].trim());
    } catch (NumberFormatException e) {
      return 0;
    }
  }

  public static int compare(String a, String b) {
    String[] pa = normalize(a).split("\\.");
    String[] pb = normalize(b).split("\\.");
    int len = Math.max(pa.length, pb.length);
    for (int i = 0; i < len; i++) {
      int x = part(pa, i);
      int y = part(pb, i);
      if (x > y) return 1;
      if (x < y) return -1;
    }
    return 0;
  }

  public static boolean isNewer(String current, String latestTag) {
    String l = normalize(latestTag);
    if (l.isEmpty()) return false;
    String c = normalize(current);
    if (c.isEmpty()) return true;
    return compare(l, c) > 0;
  }
}
