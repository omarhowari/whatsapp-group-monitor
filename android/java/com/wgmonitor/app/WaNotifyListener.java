package com.wgmonitor.app;

import android.app.Notification;
import android.app.Person;
import android.content.ComponentName;
import android.content.Context;
import android.os.Build;
import android.os.Bundle;
import android.os.Parcelable;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class WaNotifyListener extends NotificationListenerService {
  private static final ExecutorService SAVE_EXEC = Executors.newSingleThreadExecutor();
  private static final ExecutorService DUE_EXEC = Executors.newSingleThreadExecutor();

  @Override
  public void onNotificationPosted(StatusBarNotification sbn) {
    try {
      if (sbn == null || sbn.getNotification() == null) return;
      String pkg = sbn.getPackageName();
      if (!"com.whatsapp".equals(pkg) && !"com.whatsapp.w4b".equals(pkg)) return;
      Notification n = sbn.getNotification();
      if ((n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;
      if ((n.flags & Notification.FLAG_ONGOING_EVENT) != 0) return;
      final Bundle extras = n.extras;
      if (extras == null) return;

      boolean hasGroupFlag = extras.containsKey("android.isGroupConversation");
      boolean isGroupFlag = hasGroupFlag && extras.getBoolean("android.isGroupConversation", false);
      if (hasGroupFlag && !isGroupFlag) return;

      CharSequence convTitle = extras.getCharSequence(Notification.EXTRA_CONVERSATION_TITLE);
      final String convTitleStr = trimToNull(convTitle != null ? convTitle.toString() : null);
      CharSequence titleExtra = extras.getCharSequence(Notification.EXTRA_TITLE);
      final String titleExtraStr = trimToNull(titleExtra != null ? titleExtra.toString() : null);
      final String group = convTitleStr != null ? convTitleStr : titleExtraStr;
      if (group == null) return;

      final List<String[]> parsed = extractMessages(extras, group, !isGroupFlag);
      if (parsed.isEmpty()) return;

      long postTime = sbn.getPostTime();
      final long ts = postTime > 0 ? postTime : System.currentTimeMillis();
      final String jid = "group:" + group;
      final Context app = getApplicationContext();

      SAVE_EXEC.execute(new Runnable() {
        public void run() {
          try {
            Db db = Db.get(app);
            db.upsertGroup(jid, group, ts);
            boolean anyInserted = false;
            for (String[] pair : parsed) {
              Analyzer.Msg m = buildMessage(jid, group, pair[0], pair[1], ts);
              if (db.saveMessage(toDbMessage(m))) anyInserted = true;
            }
            if (anyInserted) {
              DUE_EXEC.execute(new Runnable() {
                public void run() {
                  try {
                    Reporter.checkDue(app);
                  } catch (Exception ignored) {}
                }
              });
            }
          } catch (Exception ignored) {}
        }
      });
    } catch (Exception ignored) {}
  }

  private static Analyzer.Msg buildMessage(String jid, String group, String sender, String text, long ts) {
    Analyzer.Msg m = new Analyzer.Msg();
    m.id = sha1(jid + "|" + sender + "|" + text + "|" + (ts / 60000L));
    m.groupJid = jid;
    m.groupName = group;
    m.senderName = sender;
    m.text = text;
    m.mediaType = GroupNoticeFilter.detectMediaType(text);
    m.timestamp = ts;
    m.fromMe = false;
    return m;
  }

  private static Db.Message toDbMessage(Analyzer.Msg m) {
    Db.Message d = new Db.Message();
    d.id = m.id;
    d.groupJid = m.groupJid;
    d.groupName = m.groupName;
    d.senderName = m.senderName;
    d.text = m.text;
    d.mediaType = m.mediaType;
    d.timestamp = m.timestamp;
    d.fromMe = m.fromMe;
    return d;
  }

  @Override
  public void onListenerDisconnected() {
    try {
      requestRebind(new ComponentName(this, WaNotifyListener.class));
    } catch (Exception ignored) {}
  }

  private static String trimToNull(String s) {
    if (s == null) return null;
    String t = s.trim();
    return t.isEmpty() ? null : t;
  }

  private static List<String[]> extractMessages(Bundle extras, String title, boolean strict) {
    List<String[]> style = extractMessagingStyle(extras);
    if (!style.isEmpty()) return filterGroupMessages(style, title, strict);
    List<String> lines = new ArrayList<String>();
    CharSequence big = extras.getCharSequence(Notification.EXTRA_BIG_TEXT);
    if (big != null && big.toString().trim().length() > 0) {
      addLines(lines, big.toString());
    } else {
      CharSequence text = extras.getCharSequence(Notification.EXTRA_TEXT);
      if (text != null && text.toString().trim().length() > 0) addLines(lines, text.toString());
    }
    List<String[]> out = parseLines(lines);
    if (out.isEmpty()) {
      CharSequence[] textLines = extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES);
      if (textLines != null && textLines.length > 0) {
        List<String> alt = new ArrayList<String>();
        for (CharSequence cs : textLines) {
          if (cs != null && cs.toString().trim().length() > 0) addLines(alt, cs.toString());
        }
        out = parseLines(alt);
      }
    }
    return filterGroupMessages(out, title, strict);
  }

  @SuppressWarnings("deprecation")
  private static List<String[]> extractMessagingStyle(Bundle extras) {
    List<String[]> out = new ArrayList<String[]>();
    Parcelable[] raw;
    try {
      raw = extras.getParcelableArray(Notification.EXTRA_MESSAGES);
    } catch (Exception e) {
      return out;
    }
    if (raw == null) return out;
    for (Parcelable p : raw) {
      if (!(p instanceof Bundle)) continue;
      Bundle mb = (Bundle) p;
      CharSequence textCs = mb.getCharSequence("text");
      if (textCs == null) continue;
      String text = textCs.toString().trim();
      if (text.isEmpty()) continue;
      String sender = null;
      try {
        if (Build.VERSION.SDK_INT >= 28) {
          Object sp = mb.getParcelable("sender_person");
          if (sp instanceof Person) {
            CharSequence nm = ((Person) sp).getName();
            if (nm != null) sender = nm.toString();
          }
        }
        if (sender == null || sender.trim().isEmpty()) {
          CharSequence sc = mb.getCharSequence("sender");
          if (sc != null) sender = sc.toString();
        }
      } catch (Exception ignored) {}
      if (sender == null || sender.trim().isEmpty()) continue;
      out.add(new String[] { sender.trim(), text });
    }
    return out;
  }

  static List<String[]> filterGroupMessages(List<String[]> items, String title, boolean strict) {
    return GroupNoticeFilter.filterGroupMessages(items, title, strict);
  }

  private static void addLines(List<String> out, String block) {
    String[] parts = block.split("\\r?\\n");
    for (String p : parts) {
      String t = p.trim();
      if (!t.isEmpty()) out.add(t);
    }
  }

  static List<String[]> parseLines(List<String> lines) {
    return GroupNoticeFilter.parseLines(lines);
  }

  static String[] splitPrefix(String line) {
    return GroupNoticeFilter.splitPrefix(line);
  }

  private static String sha1(String s) {
    try {
      java.security.MessageDigest md = java.security.MessageDigest.getInstance("SHA-1");
      byte[] bytes = md.digest(s.getBytes(StandardCharsets.UTF_8));
      StringBuilder sb = new StringBuilder();
      for (byte b : bytes) {
        int v = b & 0xff;
        sb.append(Character.forDigit((v >> 4) & 0xF, 16));
        sb.append(Character.forDigit(v & 0xF, 16));
      }
      return sb.toString();
    } catch (Exception e) {
      return String.valueOf(s.hashCode());
    }
  }
}
