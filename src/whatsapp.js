import {
  makeWASocket,
  useMultiFileAuthState,
  fetchLatestBaileysVersion,
  DisconnectReason,
  Browsers,
  downloadMediaMessage
} from '@whiskeysockets/baileys';
import fs from 'node:fs';
import pino from 'pino';
import qrcode from 'qrcode-terminal';
import { AUTH_DIR, ensureDirs } from './paths.js';
import { loadConfig } from './config.js';
import { getGroupNameMap, pruneMessagesOutsideGroups, saveMessage, upsertGroup } from './db.js';
import { resolveTranscription, transcribeAudioBuffer } from './transcribe.js';

let reconnectTimer = null;
let refreshTimer = null;
let currentSock = null;
let shuttingDown = false;
let lastOnEvent = null;
const groupCache = new Map();

const MEDIA_FALLBACK = {
  image: '[صورة]',
  video: '[فيديو]',
  audio: '[رسالة صوتية]',
  sticker: '[ملصق]',
  document: '[ملف]',
  location: '[موقع]',
  contact: '[جهة اتصال]'
};

const SKIP_KEYS = [
  'protocolMessage',
  'reactionMessage',
  'pollUpdateMessage',
  'senderKeyDistributionMessage',
  'messageContextInfo'
];

function unwrapMessage(message) {
  let m = message;
  for (let i = 0; i < 6 && m; i++) {
    if (m.ephemeralMessage?.message) {
      m = m.ephemeralMessage.message;
    } else if (m.viewOnceMessage?.message) {
      m = m.viewOnceMessage.message;
    } else if (m.viewOnceMessageV2?.message) {
      m = m.viewOnceMessageV2.message;
    } else if (m.viewOnceMessageV2Extension?.message) {
      m = m.viewOnceMessageV2Extension.message;
    } else if (m.documentWithCaptionMessage?.message) {
      m = m.documentWithCaptionMessage.message;
    } else {
      break;
    }
  }
  return m;
}

export function extractContent(message) {
  const m = unwrapMessage(message);
  if (!m) return { text: '', mediaType: null };
  if (SKIP_KEYS.some((k) => m[k])) return { text: '', mediaType: null };

  let mediaType = null;
  if (m.imageMessage) mediaType = 'image';
  else if (m.videoMessage) mediaType = 'video';
  else if (m.audioMessage) mediaType = 'audio';
  else if (m.stickerMessage) mediaType = 'sticker';
  else if (m.documentMessage) mediaType = 'document';
  else if (m.locationMessage) mediaType = 'location';
  else if (m.contactMessage) mediaType = 'contact';

  const caption =
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    m.documentMessage?.caption ||
    '';

  const text = String(caption).trim() || (mediaType ? MEDIA_FALLBACK[mediaType] : '');
  return { text, mediaType };
}

function jidShort(jid) {
  return String(jid || '')
    .split('@')[0]
    .split(':')[0];
}

function emit(onEvent, event) {
  try {
    onEvent(event);
  } catch {
    /* لا نسمح لخطأ في المستمع بإيقاف الاتصال */
  }
}

function defaultOnEvent(ev) {
  switch (ev.type) {
    case 'qr':
      console.log('\nامسح رمز QR التالي من تطبيق واتساب: الأجهزة المرتبطة > ربط جهاز:');
      qrcode.generate(ev.qr, { small: true });
      break;
    case 'pairing-code':
      console.log('\n================ كود الربط ================');
      console.log(`كود الربط: ${ev.code}`);
      console.log('من الهاتف: واتساب > الأجهزة المرتبطة > ربط جهاز > الربط برقم الهاتف، ثم أدخل الكود.');
      console.log('==========================================\n');
      break;
    case 'status':
      if (ev.status === 'open') {
        console.log(`[واتساب] تم الاتصال بنجاح${ev.account ? ` — الحساب: ${ev.account}` : ''}`);
      } else if (ev.status === 'close') {
        console.warn(`[واتساب] انقطع الاتصال${ev.statusCode ? ` (رمز ${ev.statusCode})` : ''} — إعادة المحاولة بعد 5 ثوانٍ...`);
      } else if (ev.status === 'loggedOut') {
        console.error('[واتساب] تم تسجيل الخروج من هذا الجهاز. احذف مجلد auth ثم أعد التشغيل للربط من جديد.');
        process.exitCode = 1;
        setTimeout(() => process.exit(1), 200);
      }
      break;
    case 'groups':
      console.log(`[واتساب] المجموعات المتاحة: ${ev.count}${ev.updated ? ` (تم تحديث ${ev.updated} اسماً)` : ''}`);
      break;
    case 'error':
      console.warn('[واتساب]', ev.message);
      break;
    default:
      break;
  }
}

function loadGroupCache() {
  for (const [jid, name] of getGroupNameMap()) {
    if (name && name !== jid) groupCache.set(jid, name);
  }
}

async function ensureGroupName(sock, jid) {
  const cached = groupCache.get(jid);
  if (cached) return cached;
  try {
    const meta = await sock.groupMetadata(jid);
    const name = meta?.subject || jid;
    groupCache.set(jid, name);
    upsertGroup(jid, name);
    return name;
  } catch {
    return groupCache.get(jid) || null;
  }
}

async function refreshGroups(sock, onEvent) {
  const groups = await sock.groupFetchAllParticipating();
  const entries = Object.entries(groups || {});
  let updated = 0;
  for (const [jid, meta] of entries) {
    const name = meta?.subject || jid;
    if (groupCache.get(jid) !== name) {
      groupCache.set(jid, name);
      updated++;
    }
    upsertGroup(jid, name);
  }
  const pruned = pruneMessagesOutsideGroups();
  if (pruned > 0 && onEvent) emit(onEvent, { type: 'message' });
  emit(onEvent, { type: 'groups', count: entries.length, updated });
}

async function storeWAMessage(sock, msg, { historical = false } = {}) {
  const jid = msg?.key?.remoteJid;
  if (!jid || !jid.endsWith('@g.us')) return false;
  if (!msg.message || !msg.key?.id) return false;

  let { text, mediaType } = extractContent(msg.message);
  if (!text) return false;

  if (mediaType === 'audio' && !historical) {
    const cfg = loadConfig();
    if (resolveTranscription(cfg).configured) {
      try {
        const inner = unwrapMessage(msg.message);
        const mime = inner?.audioMessage?.mimetype || 'audio/ogg';
        const buffer = await downloadMediaMessage(msg, 'buffer', {}, { logger: pino({ level: 'silent' }) });
        const transcript = await transcribeAudioBuffer(buffer, { mimeType: mime, cfg });
        if (transcript) text = `[رسالة صوتية] ${transcript}`;
      } catch (err) {
        if (process.env.WGM_VERBOSE) console.warn('[واتساب] تعذر تفريغ رسالة صوتية:', err?.message || err);
      }
    }
  }

  const rawTs = Number(msg.messageTimestamp) || Math.floor(Date.now() / 1000);
  const timestamp = rawTs < 1e12 ? rawTs * 1000 : rawTs;
  const senderJid = msg.key.participant || '';
  const senderName = msg.pushName || (senderJid ? jidShort(senderJid) : msg.key.fromMe ? 'أنا' : 'عضو');
  const groupName = await ensureGroupName(sock, jid);
  if (!groupName) return false;

  const inserted = saveMessage({
    id: msg.key.id,
    groupJid: jid,
    groupName,
    senderJid,
    senderName,
    text,
    mediaType,
    timestamp,
    fromMe: !!msg.key.fromMe
  });

  if (inserted && !historical && process.env.WGM_VERBOSE) {
    console.log(`[رسالة] ${groupName || jid} — ${senderName}: ${text.replace(/\s+/g, ' ').slice(0, 80)}`);
  }
  return inserted;
}

export async function connectToWhatsApp(options = {}) {
  if (options.onEvent) lastOnEvent = options.onEvent;
  const onEvent = options.onEvent || defaultOnEvent;
  const isDefault = onEvent === defaultOnEvent;

  ensureDirs();
  loadGroupCache();
  const cfg = loadConfig();

  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  emit(onEvent, { type: 'status', status: 'connecting' });

  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  let version;
  try {
    ({ version } = await fetchLatestBaileysVersion());
  } catch {
    version = undefined;
  }

  const sock = makeWASocket({
    ...(version ? { version } : {}),
    auth: state,
    logger: pino({ level: process.env.WGM_LOG_LEVEL || 'silent' }),
    printQRInTerminal: false,
    browser: Browsers.ubuntu('Chrome'),
    markOnlineOnConnect: false,
    syncFullHistory: false
  });
  currentSock = sock;

  const phone = String(process.env.WHATSAPP_PHONE || cfg.phone || '').replace(/\D/g, '');
  if (!state.creds?.registered && phone) {
    setTimeout(async () => {
      try {
        const code = await sock.requestPairingCode(phone);
        emit(onEvent, { type: 'pairing-code', code });
      } catch (err) {
        emit(onEvent, { type: 'error', message: `تعذر طلب كود الربط: ${err?.message || err}` });
      }
    }, 3000);
  }

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', (update) => {
    if (shuttingDown || sock !== currentSock) return;
    const { connection, lastDisconnect, qr } = update || {};

    if (qr && !phone) {
      emit(onEvent, { type: 'qr', qr });
    }

    if (connection === 'open') {
      emit(onEvent, { type: 'status', status: 'open', account: sock.user?.name || '' });
      refreshGroups(sock, onEvent).catch((err) =>
        emit(onEvent, { type: 'error', message: `تعذر تحميل قائمة المجموعات: ${err?.message || err}` })
      );
      if (refreshTimer) clearInterval(refreshTimer);
      refreshTimer = setInterval(() => {
        refreshGroups(sock, onEvent).catch(() => {});
      }, 6 * 3600 * 1000);
      refreshTimer.unref?.();
    }

    if (connection === 'close') {
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      if (statusCode === DisconnectReason.loggedOut) {
        emit(onEvent, { type: 'status', status: 'loggedOut' });
        if (isDefault) setTimeout(() => process.exit(1), 200);
        return;
      }
      emit(onEvent, { type: 'status', status: 'close', statusCode });
      if (reconnectTimer) return;
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        connectToWhatsApp({ onEvent: lastOnEvent || undefined }).catch((err) => {
          emit(onEvent, { type: 'error', message: `فشلت إعادة الاتصال: ${err?.message || err}` });
        });
      }, 5000);
    }
  });

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify' && type !== 'append') return;
    for (const msg of messages || []) {
      try {
        if (await storeWAMessage(sock, msg)) emit(onEvent, { type: 'message' });
      } catch (err) {
        if (process.env.WGM_VERBOSE) console.error('[واتساب] خطأ في حفظ رسالة:', err?.message || err);
      }
    }
  });

  sock.ev.on('messaging-history.set', async ({ messages }) => {
    for (const msg of messages || []) {
      try {
        await storeWAMessage(sock, msg, { historical: true });
      } catch {
        /* تجاهل رسائل التاريخ غير الصالحة */
      }
    }
  });

  const applyGroupUpdate = (group) => {
    if (group?.id && group?.subject) {
      groupCache.set(group.id, group.subject);
      upsertGroup(group.id, group.subject);
    }
  };
  sock.ev.on('groups.update', (updates) => {
    for (const g of updates || []) applyGroupUpdate(g);
  });
  sock.ev.on('groups.upsert', (groups) => {
    for (const g of groups || []) applyGroupUpdate(g);
  });

  return sock;
}

export async function resetWhatsApp({ deleteAuth = false } = {}) {
  shuttingDown = true;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (refreshTimer) {
    clearInterval(refreshTimer);
    refreshTimer = null;
  }
  const sock = currentSock;
  currentSock = null;
  if (sock) {
    try {
      sock.ev.removeAllListeners();
    } catch {
      /* تجاهل */
    }
    try {
      sock.end?.(undefined);
    } catch {
      /* تجاهل */
    }
    try {
      sock.ws?.close?.();
    } catch {
      /* تجاهل */
    }
  }
  if (deleteAuth) {
    try {
      fs.rmSync(AUTH_DIR, { recursive: true, force: true });
    } catch {
      /* تجاهل */
    }
  }
  await new Promise((r) => setTimeout(r, 500));
  shuttingDown = false;
  return connectToWhatsApp({ onEvent: lastOnEvent || undefined });
}
