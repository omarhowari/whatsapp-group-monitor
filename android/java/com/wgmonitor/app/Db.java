package com.wgmonitor.app;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public class Db extends SQLiteOpenHelper {
  private static Db instance;

  public static synchronized Db get(Context ctx) {
    if (instance == null) instance = new Db(ctx.getApplicationContext());
    return instance;
  }

  private Db(Context ctx) {
    super(ctx, "wgm.db", null, 3);
  }

  @Override
  public void onOpen(SQLiteDatabase db) {
    super.onOpen(db);
    try {
      cleanupLikelyIndividualChats(db);
    } catch (Exception ignored) {}
  }

  @Override
  public void onCreate(SQLiteDatabase db) {
    db.execSQL("CREATE TABLE IF NOT EXISTS messages ("
        + "id TEXT PRIMARY KEY,"
        + "group_jid TEXT NOT NULL,"
        + "group_name TEXT,"
        + "sender_jid TEXT,"
        + "sender_name TEXT,"
        + "text TEXT NOT NULL,"
        + "media_type TEXT,"
        + "timestamp INTEGER NOT NULL,"
        + "from_me INTEGER NOT NULL DEFAULT 0)");
    db.execSQL("CREATE INDEX IF NOT EXISTS idx_messages_time ON messages(timestamp)");
    db.execSQL("CREATE INDEX IF NOT EXISTS idx_messages_group_time ON messages(group_jid, timestamp)");
    db.execSQL("CREATE TABLE IF NOT EXISTS groups ("
        + "jid TEXT PRIMARY KEY,"
        + "name TEXT,"
        + "last_seen INTEGER NOT NULL DEFAULT 0)");
    db.execSQL("CREATE TABLE IF NOT EXISTS reports ("
        + "id INTEGER PRIMARY KEY AUTOINCREMENT,"
        + "period TEXT NOT NULL,"
        + "group_jid TEXT,"
        + "range_start INTEGER NOT NULL,"
        + "range_end INTEGER NOT NULL,"
        + "created_at INTEGER NOT NULL,"
        + "content TEXT NOT NULL,"
        + "file_path TEXT)");
  }

  @Override
  public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {
    if (oldVersion < 2) {
      // Legacy builds stored individual chats as groups from notifications; start clean.
      db.execSQL("DELETE FROM messages");
      db.execSQL("DELETE FROM groups");
    }
    if (oldVersion < 3) {
      cleanupLikelyIndividualChats(db);
    }
  }

  public static int cleanupLikelyIndividualChats(SQLiteDatabase db) {
    int removed = 0;
    Map<String, String> conversations = new LinkedHashMap<String, String>();
    Cursor c = db.rawQuery(
        "SELECT m.group_jid, COALESCE(NULLIF((SELECT g.name FROM groups g WHERE g.jid = m.group_jid AND g.name IS NOT NULL AND g.name <> ''), ''), MAX(m.group_name), m.group_jid) "
            + "FROM messages m GROUP BY m.group_jid",
        null);
    try {
      while (c.moveToNext()) {
        String jid = c.getString(0);
        if (jid == null || !jid.startsWith("group:")) continue;
        conversations.put(jid, c.getString(1));
      }
    } finally {
      c.close();
    }
    for (Map.Entry<String, String> e : conversations.entrySet()) {
      String jid = e.getKey();
      List<String> senders = new ArrayList<String>();
      Cursor s = db.rawQuery(
          "SELECT DISTINCT sender_name FROM messages WHERE group_jid = ? AND sender_name IS NOT NULL AND TRIM(sender_name) <> ''",
          new String[] { jid });
      try {
        while (s.moveToNext()) senders.add(s.getString(0));
      } finally {
        s.close();
      }
      if (GroupNoticeFilter.isLikelyIndividual(e.getValue(), senders)) {
        db.delete("messages", "group_jid = ?", new String[] { jid });
        db.delete("groups", "jid = ?", new String[] { jid });
        removed++;
      }
    }
    db.execSQL("DELETE FROM groups WHERE jid NOT IN (SELECT DISTINCT group_jid FROM messages)");
    return removed;
  }

  public static class Message {
    public String id;
    public String groupJid;
    public String groupName;
    public String senderJid;
    public String senderName;
    public String text;
    public String mediaType;
    public long timestamp;
    public boolean fromMe;
  }

  public static class Group {
    public String jid;
    public String name;
    public int messageCount;
    public long lastMessageAt;
    public String lastText;
    public String lastSender;
  }

  public static class ReportRow {
    public long id;
    public String period;
    public String groupJid;
    public long rangeStart;
    public long rangeEnd;
    public long createdAt;
    public String content;
    public String filePath;
  }

  public static class Stats {
    public int totalMessages;
    public int todayMessages;
    public int reportCount;
    public int groupsWithMessages;
  }

  public boolean saveMessage(Message m) {
    ContentValues cv = new ContentValues();
    cv.put("id", m.id);
    cv.put("group_jid", m.groupJid);
    cv.put("group_name", m.groupName);
    cv.put("sender_jid", m.senderJid);
    cv.put("sender_name", m.senderName);
    cv.put("text", m.text);
    cv.put("media_type", m.mediaType);
    cv.put("timestamp", m.timestamp);
    cv.put("from_me", m.fromMe ? 1 : 0);
    long rowId = getWritableDatabase().insertWithOnConflict("messages", null, cv, SQLiteDatabase.CONFLICT_IGNORE);
    return rowId != -1;
  }

  public void upsertGroup(String jid, String name, long lastSeen) {
    SQLiteDatabase db = getWritableDatabase();
    ContentValues cv = new ContentValues();
    cv.put("jid", jid);
    cv.put("name", (name == null || name.isEmpty()) ? jid : name);
    cv.put("last_seen", lastSeen);
    long rowId = db.insertWithOnConflict("groups", null, cv, SQLiteDatabase.CONFLICT_IGNORE);
    if (rowId == -1) {
      if (name != null && !name.isEmpty()) {
        db.execSQL("UPDATE groups SET name = ?, last_seen = CASE WHEN ? > last_seen THEN ? ELSE last_seen END WHERE jid = ?",
            new Object[] { name, lastSeen, lastSeen, jid });
      } else {
        db.execSQL("UPDATE groups SET last_seen = CASE WHEN ? > last_seen THEN ? ELSE last_seen END WHERE jid = ?",
            new Object[] { lastSeen, lastSeen, jid });
      }
    }
  }

  public List<Group> listGroups() {
    SQLiteDatabase db = getReadableDatabase();
    Map<String, Group> byJid = new LinkedHashMap<String, Group>();

    Cursor g = db.rawQuery(
        "SELECT g.jid, COALESCE(NULLIF(g.name, ''), (SELECT m.group_name FROM messages m WHERE m.group_jid = g.jid AND m.group_name IS NOT NULL LIMIT 1), g.jid) AS name, "
            + "(SELECT COUNT(*) FROM messages m WHERE m.group_jid = g.jid) AS cnt, "
            + "(SELECT MAX(timestamp) FROM messages m WHERE m.group_jid = g.jid) AS last_at FROM groups g",
        null);
    try {
      while (g.moveToNext()) {
        Group grp = new Group();
        grp.jid = g.getString(0);
        grp.name = g.getString(1);
        grp.messageCount = g.getInt(2);
        grp.lastMessageAt = g.isNull(3) ? 0 : g.getLong(3);
        byJid.put(grp.jid, grp);
      }
    } finally {
      g.close();
    }

    Cursor m = db.rawQuery(
        "SELECT group_jid, COALESCE(MAX(group_name), group_jid) AS name, COUNT(*) AS cnt, MAX(timestamp) AS last_at FROM messages GROUP BY group_jid",
        null);
    try {
      while (m.moveToNext()) {
        String jid = m.getString(0);
        if (byJid.containsKey(jid)) {
          Group grp = byJid.get(jid);
          grp.messageCount = m.getInt(2);
          grp.lastMessageAt = m.isNull(3) ? 0 : m.getLong(3);
        } else {
          Group grp = new Group();
          grp.jid = jid;
          grp.name = m.getString(1);
          grp.messageCount = m.getInt(2);
          grp.lastMessageAt = m.isNull(3) ? 0 : m.getLong(3);
          byJid.put(jid, grp);
        }
      }
    } finally {
      m.close();
    }

    List<Group> out = new ArrayList<Group>(byJid.values());
    Collections.sort(out, new Comparator<Group>() {
      public int compare(Group a, Group b) {
        if (b.messageCount != a.messageCount) return b.messageCount - a.messageCount;
        String an = a.name == null ? "" : a.name;
        String bn = b.name == null ? "" : b.name;
        return an.compareToIgnoreCase(bn);
      }
    });
    return out;
  }

  public Map<String, String> groupNameMap() {
    Map<String, String> map = new LinkedHashMap<String, String>();
    for (Group g : listGroups()) {
      map.put(g.jid, (g.name == null || g.name.isEmpty()) ? g.jid : g.name);
    }
    return map;
  }

  public List<Group> listConversations() {
    List<Group> out = new ArrayList<Group>();
    Cursor c = getReadableDatabase().rawQuery(
        "SELECT m.group_jid, "
            + "COALESCE(NULLIF((SELECT g.name FROM groups g WHERE g.jid = m.group_jid), ''), MAX(m.group_name), m.group_jid) AS name, "
            + "COUNT(*) AS cnt, MAX(m.timestamp) AS last_at, "
            + "(SELECT x.text FROM messages x WHERE x.group_jid = m.group_jid ORDER BY x.timestamp DESC, x.rowid DESC LIMIT 1), "
            + "(SELECT x.sender_name FROM messages x WHERE x.group_jid = m.group_jid ORDER BY x.timestamp DESC, x.rowid DESC LIMIT 1) "
            + "FROM messages m GROUP BY m.group_jid ORDER BY last_at DESC",
        null);
    try {
      while (c.moveToNext()) {
        Group g = new Group();
        g.jid = c.getString(0);
        g.name = c.getString(1);
        g.messageCount = c.getInt(2);
        g.lastMessageAt = c.isNull(3) ? 0 : c.getLong(3);
        g.lastText = c.getString(4);
        g.lastSender = c.getString(5);
        out.add(g);
      }
    } finally {
      c.close();
    }
    return out;
  }

  public List<Message> getGroupMessages(String jid, int limit) {
    List<Message> out = new ArrayList<Message>();
    if (jid == null || jid.isEmpty()) return out;
    int max = Math.min(1000, Math.max(1, limit));
    Cursor c = getReadableDatabase().rawQuery(
        "SELECT id, group_jid, group_name, sender_jid, sender_name, text, media_type, timestamp, from_me "
            + "FROM messages WHERE group_jid = ? ORDER BY timestamp DESC, rowid DESC LIMIT ?",
        new String[] { jid, String.valueOf(max) });
    try {
      while (c.moveToNext()) {
        Message m = new Message();
        m.id = c.getString(0);
        m.groupJid = c.getString(1);
        m.groupName = c.getString(2);
        m.senderJid = c.getString(3);
        m.senderName = c.getString(4);
        m.text = c.getString(5);
        m.mediaType = c.getString(6);
        m.timestamp = c.getLong(7);
        m.fromMe = c.getInt(8) != 0;
        out.add(m);
      }
    } finally {
      c.close();
    }
    Collections.reverse(out);
    return out;
  }

  public List<Message> getMessages(long start, long end, List<String> groupJids) {
    List<Message> out = new ArrayList<Message>();
    if (groupJids != null && groupJids.isEmpty()) return out;
    Cursor c = getReadableDatabase().rawQuery(
        "SELECT id, group_jid, group_name, sender_jid, sender_name, text, media_type, timestamp, from_me "
            + "FROM messages WHERE timestamp >= ? AND timestamp < ? ORDER BY timestamp ASC, rowid ASC",
        new String[] { String.valueOf(start), String.valueOf(end) });
    try {
      while (c.moveToNext()) {
        String jid = c.getString(1);
        if (groupJids != null && !groupJids.contains(jid)) continue;
        Message m = new Message();
        m.id = c.getString(0);
        m.groupJid = jid;
        m.groupName = c.getString(2);
        m.senderJid = c.getString(3);
        m.senderName = c.getString(4);
        m.text = c.getString(5);
        m.mediaType = c.getString(6);
        m.timestamp = c.getLong(7);
        m.fromMe = c.getInt(8) != 0;
        out.add(m);
      }
    } finally {
      c.close();
    }
    return out;
  }

  public Stats getStats(long dayStart) {
    Stats s = new Stats();
    SQLiteDatabase db = getReadableDatabase();
    Cursor c = db.rawQuery("SELECT COUNT(*) FROM messages", null);
    try {
      if (c.moveToFirst()) s.totalMessages = c.getInt(0);
    } finally {
      c.close();
    }
    c = db.rawQuery("SELECT COUNT(*) FROM messages WHERE timestamp >= ?", new String[] { String.valueOf(dayStart) });
    try {
      if (c.moveToFirst()) s.todayMessages = c.getInt(0);
    } finally {
      c.close();
    }
    c = db.rawQuery("SELECT COUNT(*) FROM reports", null);
    try {
      if (c.moveToFirst()) s.reportCount = c.getInt(0);
    } finally {
      c.close();
    }
    c = db.rawQuery("SELECT COUNT(DISTINCT group_jid) FROM messages", null);
    try {
      if (c.moveToFirst()) s.groupsWithMessages = c.getInt(0);
    } finally {
      c.close();
    }
    return s;
  }

  public long insertReport(String period, String groupJid, long rangeStart, long rangeEnd, String content, String filePath) {
    ContentValues cv = new ContentValues();
    cv.put("period", period);
    cv.put("group_jid", groupJid);
    cv.put("range_start", rangeStart);
    cv.put("range_end", rangeEnd);
    cv.put("created_at", System.currentTimeMillis());
    cv.put("content", content);
    cv.put("file_path", filePath);
    return getWritableDatabase().insert("reports", null, cv);
  }

  public List<ReportRow> listReports(int limit) {
    List<ReportRow> out = new ArrayList<ReportRow>();
    Cursor c = getReadableDatabase().rawQuery(
        "SELECT id, period, group_jid, range_start, range_end, created_at FROM reports ORDER BY id DESC LIMIT ?",
        new String[] { String.valueOf(limit) });
    try {
      while (c.moveToNext()) {
        ReportRow r = new ReportRow();
        r.id = c.getLong(0);
        r.period = c.getString(1);
        r.groupJid = c.getString(2);
        r.rangeStart = c.getLong(3);
        r.rangeEnd = c.getLong(4);
        r.createdAt = c.getLong(5);
        out.add(r);
      }
    } finally {
      c.close();
    }
    return out;
  }

  public ReportRow getReport(long id) {
    Cursor c = getReadableDatabase().rawQuery("SELECT id, period, group_jid, range_start, range_end, created_at, content, file_path FROM reports WHERE id = ?",
        new String[] { String.valueOf(id) });
    try {
      if (!c.moveToFirst()) return null;
      ReportRow r = new ReportRow();
      r.id = c.getLong(0);
      r.period = c.getString(1);
      r.groupJid = c.getString(2);
      r.rangeStart = c.getLong(3);
      r.rangeEnd = c.getLong(4);
      r.createdAt = c.getLong(5);
      r.content = c.getString(6);
      r.filePath = c.getString(7);
      return r;
    } finally {
      c.close();
    }
  }

  public void clearAll() {
    SQLiteDatabase db = getWritableDatabase();
    db.execSQL("DELETE FROM messages");
    db.execSQL("DELETE FROM groups");
    db.execSQL("DELETE FROM reports");
  }
}
