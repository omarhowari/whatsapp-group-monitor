import { DatabaseSync } from 'node:sqlite';
import { DB_PATH, ensureDirs } from './paths.js';

let db = null;

export function getDb() {
  if (db) return db;
  ensureDirs();
  db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA busy_timeout = 5000;');
  db.exec('PRAGMA synchronous = NORMAL;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      group_jid TEXT NOT NULL,
      group_name TEXT,
      sender_jid TEXT,
      sender_name TEXT,
      text TEXT NOT NULL,
      media_type TEXT,
      timestamp INTEGER NOT NULL,
      from_me INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_messages_time ON messages(timestamp);
    CREATE INDEX IF NOT EXISTS idx_messages_group_time ON messages(group_jid, timestamp);

    CREATE TABLE IF NOT EXISTS groups (
      jid TEXT PRIMARY KEY,
      name TEXT,
      last_seen INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      period TEXT NOT NULL,
      group_jid TEXT,
      range_start INTEGER NOT NULL,
      range_end INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      content TEXT NOT NULL,
      file_path TEXT
    );

    CREATE TABLE IF NOT EXISTS schedule_state (
      key TEXT PRIMARY KEY,
      value TEXT
    );
  `);
  return db;
}

export function closeDb() {
  if (db) {
    try {
      db.close();
    } catch {
      /* ignore */
    }
    db = null;
  }
}

export function saveMessage(msg) {
  const conn = getDb();
  const res = conn.prepare(`
    INSERT OR IGNORE INTO messages
      (id, group_jid, group_name, sender_jid, sender_name, text, media_type, timestamp, from_me)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    msg.id,
    msg.groupJid,
    msg.groupName || null,
    msg.senderJid || null,
    msg.senderName || null,
    msg.text,
    msg.mediaType || null,
    msg.timestamp,
    msg.fromMe ? 1 : 0
  );
  return res.changes > 0;
}

export function upsertGroup(jid, name, lastSeen = Date.now()) {
  getDb().prepare(`
    INSERT INTO groups (jid, name, last_seen) VALUES (?, ?, ?)
    ON CONFLICT(jid) DO UPDATE SET
      name = COALESCE(excluded.name, groups.name),
      last_seen = CASE WHEN excluded.last_seen > groups.last_seen THEN excluded.last_seen ELSE groups.last_seen END
  `).run(jid, name || null, lastSeen);
}

export function listGroups() {
  return getDb().prepare(`
    SELECT g.jid, COALESCE(g.name, (SELECT m.group_name FROM messages m WHERE m.group_jid = g.jid AND m.group_name IS NOT NULL LIMIT 1), g.jid) AS name,
           (SELECT COUNT(*) FROM messages m WHERE m.group_jid = g.jid) AS message_count,
           (SELECT MAX(timestamp) FROM messages m WHERE m.group_jid = g.jid) AS last_message_at
    FROM groups g
    UNION
    SELECT m.group_jid AS jid, COALESCE(MAX(m.group_name), m.group_jid) AS name, COUNT(*) AS message_count, MAX(m.timestamp) AS last_message_at
    FROM messages m
    WHERE m.group_jid NOT IN (SELECT jid FROM groups)
    GROUP BY m.group_jid
    ORDER BY message_count DESC
  `).all();
}

export function getGroupNameMap() {
  const map = new Map();
  for (const row of listGroups()) {
    map.set(row.jid, row.name || row.jid);
  }
  return map;
}

export function listConversations() {
  return getDb().prepare(`
    SELECT m.group_jid AS jid,
           COALESCE((SELECT g.name FROM groups g WHERE g.jid = m.group_jid AND g.name IS NOT NULL AND g.name <> ''),
                    MAX(m.group_name), m.group_jid) AS name,
           COUNT(*) AS message_count,
           MAX(m.timestamp) AS last_message_at,
           MIN(m.timestamp) AS first_message_at,
           SUM(CASE WHEN m.media_type IS NOT NULL AND m.media_type <> '' THEN 1 ELSE 0 END) AS media_count,
           (SELECT COUNT(DISTINCT COALESCE(NULLIF(x.sender_jid, ''), NULLIF(x.sender_name, ''), 'unknown'))
              FROM messages x WHERE x.group_jid = m.group_jid) AS senders_count,
           (SELECT x.text FROM messages x WHERE x.group_jid = m.group_jid ORDER BY x.timestamp DESC, x.rowid DESC LIMIT 1) AS last_text,
           (SELECT x.sender_name FROM messages x WHERE x.group_jid = m.group_jid ORDER BY x.timestamp DESC, x.rowid DESC LIMIT 1) AS last_sender
    FROM messages m
    GROUP BY m.group_jid
    ORDER BY last_message_at DESC
  `).all();
}

export function getConversationMessages(jid, limit = 300) {
  if (!jid) return [];
  const max = Math.min(1000, Math.max(1, Number(limit) || 300));
  const rows = getDb().prepare(`
    SELECT id, group_jid, group_name, sender_jid, sender_name, text, media_type, timestamp, from_me
    FROM messages WHERE group_jid = ?
    ORDER BY timestamp DESC, rowid DESC LIMIT ?
  `).all(String(jid), max);
  return rows.reverse();
}

export function getMessages({ start, end, groupJids }) {
  if (Array.isArray(groupJids) && groupJids.length === 0) return [];
  const conn = getDb();
  const params = [start, end];
  let sql = `SELECT * FROM messages WHERE timestamp >= ? AND timestamp < ?`;
  if (Array.isArray(groupJids)) {
    sql += ` AND group_jid IN (${groupJids.map(() => '?').join(',')})`;
    params.push(...groupJids);
  }
  sql += ' ORDER BY timestamp ASC';
  return conn.prepare(sql).all(...params);
}

export function insertReport({ period, groupJid = null, rangeStart, rangeEnd, content, filePath }) {
  const res = getDb().prepare(`
    INSERT INTO reports (period, group_jid, range_start, range_end, created_at, content, file_path)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(period, groupJid, rangeStart, rangeEnd, Date.now(), content, filePath || null);
  return Number(res.lastInsertRowid);
}

export function getScheduleState(key) {
  const row = getDb().prepare('SELECT value FROM schedule_state WHERE key = ?').get(key);
  return row ? row.value : undefined;
}

export function setScheduleState(key, value) {
  getDb().prepare(`
    INSERT INTO schedule_state (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(key, String(value));
}
