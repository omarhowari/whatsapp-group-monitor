package com.wgmonitor.app;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

public final class GroupNoticeFilter {
  private GroupNoticeFilter() {}

  private static final Set<String> SELF_NAMES = new HashSet<String>(Arrays.asList(
      "انت", "انتي", "انتو", "انتوا", "انا", "نحن", "you", "u", "me"
  ));

  public static String norm(String s) {
    if (s == null) return "";
    String t = s.replaceAll("[\u200B-\u200F\u202A-\u202E\u2060-\u2069\u061C\uFEFF\uFE0E\uFE0F]", "");
    t = t.replaceAll("[\u0610-\u061A\u064B-\u065F\u0670\u0640\u06D6-\u06ED]", "");
    t = t.replace('\u0622', '\u0627').replace('\u0623', '\u0627').replace('\u0625', '\u0627').replace('\u0671', '\u0627');
    t = t.replace('\u0649', '\u064A').replace('\u0629', '\u0647').replace('\u0624', '\u0648').replace('\u0626', '\u064A');
    t = t.toLowerCase(Locale.ROOT);
    t = t.replaceAll("[^\\p{L}\\p{N}]+", " ").trim();
    return t.replaceAll(" +", " ");
  }

  public static boolean isSelf(String name) {
    String n = norm(name);
    return n.isEmpty() || SELF_NAMES.contains(n);
  }

  public static boolean similarName(String a, String b) {
    String x = norm(a);
    String y = norm(b);
    if (x.isEmpty() || y.isEmpty()) return false;
    if (x.equals(y)) return true;
    if (Math.min(x.length(), y.length()) < 3) return false;
    return x.contains(y) || y.contains(x);
  }

  public static List<String[]> filterGroupMessages(List<String[]> items, String title, boolean strict) {
    List<String[]> out = new ArrayList<String[]>();
    if (items == null) return out;
    String t = norm(title);
    if (strict && t.isEmpty()) return out;
    for (String[] pair : items) {
      if (pair == null || pair.length < 2) continue;
      String sender = norm(pair[0]);
      if (sender.isEmpty()) continue;
      if (isSelf(pair[0])) continue;
      if (sender.equals(t)) continue;
      if (strict && similarName(pair[0], title)) continue;
      out.add(pair);
    }
    return out;
  }

  public static boolean isLikelyIndividual(String conversationName, List<String> senders) {
    String conv = norm(conversationName);
    if (conv.isEmpty()) return false;
    Set<String> unique = new LinkedHashSet<String>();
    if (senders != null) {
      for (String s : senders) {
        String n = norm(s);
        if (n.isEmpty() || isSelf(s)) continue;
        unique.add(n);
      }
    }
    if (unique.size() != 1) return false;
    String only = unique.iterator().next();
    return only.equals(conv);
  }

  public static List<String[]> parseLines(List<String> lines) {
    List<String[]> out = new ArrayList<String[]>();
    if (lines == null) return out;
    String sender = null;
    StringBuilder body = new StringBuilder();
    for (String line : lines) {
      if (line == null) continue;
      String[] pair = splitPrefix(line);
      if (pair != null) {
        if (sender != null && body.length() > 0) out.add(new String[] { sender, body.toString().trim() });
        sender = pair[0];
        body = new StringBuilder(pair[1]);
      } else if (sender != null) {
        if (body.length() > 0) body.append('\n');
        body.append(line);
      }
    }
    if (sender != null) {
      String b = body.toString().trim();
      if (b.isEmpty()) b = "📎 مرفق";
      out.add(new String[] { sender, b });
    }
    return out;
  }

  public static String[] splitPrefix(String line) {
    if (line == null) return null;
    String s = line.trim();
    if (s.isEmpty()) return null;
    int colon = -1;
    for (int i = 0; i < s.length(); i++) {
      char c = s.charAt(i);
      if (c == ':' || c == '：') {
        colon = i;
        break;
      }
    }
    if (colon <= 0 || colon > 40) return null;
    String sender = s.substring(0, colon).trim();
    String body = s.substring(colon + 1).trim();
    if (sender.isEmpty()) return null;
    return new String[] { sender, body };
  }

  public static String detectMediaType(String text) {
    if (text == null) return null;
    String t = text.toLowerCase(Locale.ROOT);
    if (t.contains("رسالة صوتية") || t.contains("تسجيل صوتي") || t.contains("مقطع صوتي")
        || t.contains("voice message") || t.contains("🎤") || t.contains("🎙")) return "audio";
    if (t.contains("صورة") || t.contains("photo") || t.contains("📷") || t.contains("🖼")) return "image";
    if (t.contains("فيديو") || t.contains("video") || t.contains("🎥")) return "video";
    if (t.contains("ملف") || t.contains("document") || t.contains("📎")) return "document";
    return null;
  }
}
