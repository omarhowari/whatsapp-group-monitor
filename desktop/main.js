import { app, BrowserWindow, ipcMain, shell, clipboard, Menu, Notification } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import { DEFAULT_REPO, checkForUpdate } from '../src/updater.js';
import { downloadFile, extractZip, resolveUpdateRoot, writeUpdaterScript, spawnUpdater } from './update-installer.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const SMOKE = process.argv.includes('--smoke') || process.env.WGM_SMOKE === '1';
const UPDATE_REPO = process.env.WGM_UPDATE_REPO || DEFAULT_REPO;

app.setName('WhatsAppGroupMonitor');
app.setAppUserModelId('com.wgmonitor.desktop');

const waState = { status: 'starting', account: '', error: '' };
let qrDataUrl = null;
let win = null;
let mods = null;
let baseDir = '';
let updateState = null;
let updateInstall = { version: '', status: 'idle', percent: 0, error: '' };
let updateInstallDir = '';
let updateDownloadPromise = null;
const chatWindows = new Map();

const PERIOD_LABEL = {
  hourly: 'كل ساعة',
  daily: 'يومي',
  monthly: 'شهري',
  yesterday: 'يوم أمس',
  last7: 'آخر 7 أيام',
  last30: 'آخر 30 يوماً',
  lastmonth: 'الشهر الماضي',
  custom: 'فترة مخصصة'
};

function broadcast(payload) {
  for (const w of BrowserWindow.getAllWindows()) {
    if (!w.isDestroyed()) w.webContents.send('wgm:event', payload);
  }
}

async function setupRuntime() {
  const base = app.isPackaged ? app.getPath('userData') : PROJECT_ROOT;
  baseDir = base;
  const dataDir = path.join(base, 'data');
  const authDir = path.join(base, 'auth');
  const reportsDir = path.join(base, 'reports');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(authDir, { recursive: true });
  fs.mkdirSync(reportsDir, { recursive: true });
  process.env.WGM_DATA_DIR = dataDir;
  process.env.WGM_AUTH_DIR = authDir;
  process.env.WGM_REPORTS_DIR = reportsDir;

  const configPath = path.join(base, 'config.json');
  if (!fs.existsSync(configPath)) {
    const tpl = app.isPackaged
      ? [path.join(process.resourcesPath, 'config.default.json'), path.join(process.resourcesPath, 'config.json')].find((p) =>
          fs.existsSync(p)
        )
      : path.join(PROJECT_ROOT, 'config.json');
    fs.copyFileSync(tpl, configPath);
  }
  process.env.WGM_CONFIG = configPath;

  const [pathsMod, dbMod, configMod, timeMod, reporterMod, schedulerMod, waMod] = await Promise.all([
    import('../src/paths.js'),
    import('../src/db.js'),
    import('../src/config.js'),
    import('../src/time.js'),
    import('../src/reporter.js'),
    import('../src/scheduler.js'),
    import('../src/whatsapp.js')
  ]);
  timeMod.applyTimezone(configMod.loadConfig().timezone);
  dbMod.getDb();
  mods = { paths: pathsMod, db: dbMod, config: configMod, time: timeMod, reporter: reporterMod, scheduler: schedulerMod, wa: waMod };
}

function getStats() {
  const conn = mods.db.getDb();
  const dayStart = mods.time.startOfDay(new Date()).getTime();
  const total = conn.prepare('SELECT COUNT(*) AS c FROM messages').get().c;
  const today = conn.prepare('SELECT COUNT(*) AS c FROM messages WHERE timestamp >= ?').get(dayStart).c;
  const reports = conn.prepare('SELECT COUNT(*) AS c FROM reports').get().c;
  const groups = conn.prepare('SELECT COUNT(DISTINCT group_jid) AS c FROM messages').get().c;
  return { totalMessages: total, todayMessages: today, reportCount: reports, groupsWithMessages: groups };
}

function listReportRows(limit = 40) {
  return mods.db
    .getDb()
    .prepare('SELECT id, period, range_start, range_end, created_at, file_path FROM reports ORDER BY id DESC LIMIT ?')
    .all(limit)
    .map((r) => ({ ...r, periodLabel: PERIOD_LABEL[r.period] || r.period }));
}

function getStatePayload() {
  const cfg = mods.config.loadConfig();
  return {
    wa: { ...waState },
    qr: qrDataUrl,
    stats: getStats(),
    groups: mods.db.listGroups(),
    conversations: mods.db.listConversations(),
    reports: listReportRows(),
    config: cfg,
    paths: {
      baseDir,
      reportsDir: process.env.WGM_REPORTS_DIR,
      dataDir: process.env.WGM_DATA_DIR,
      configPath: process.env.WGM_CONFIG
    },
    version: app.getVersion(),
    repo: UPDATE_REPO,
    update: updateState,
    updateInstall: updateInstallPayload(),
    platform: process.platform
  };
}

function updateInstallPayload() {
  return { version: updateInstall.version, status: updateInstall.status, percent: updateInstall.percent, error: updateInstall.error };
}

function setUpdateInstall(patch) {
  updateInstall = { ...updateInstall, ...patch };
  broadcast({ type: 'update-install', state: updateInstallPayload() });
  return updateInstallPayload();
}

function startUpdateDownload(info) {
  if (!info?.hasUpdate || !info?.downloadUrl) return Promise.resolve({ ok: false, error: 'لا يوجد تحديث متاح' });
  if (!/^https:\/\/github\.com\/[^\s]+$/i.test(info.downloadUrl)) {
    return Promise.resolve({ ok: false, error: 'رابط التحديث غير صالح' });
  }
  const latest = info.latest;
  if (updateInstall.version === latest && ['downloading', 'extracting', 'ready', 'installing'].includes(updateInstall.status)) {
    return updateDownloadPromise || Promise.resolve({ ok: true, status: updateInstall.status });
  }
  updateInstall = { version: latest, status: 'downloading', percent: 0, error: '' };
  updateInstallDir = '';
  broadcast({ type: 'update-install', state: updateInstallPayload() });

  const job = (async () => {
    const tmpRoot = path.join(os.tmpdir(), 'wgm-update', latest);
    const zipPath = path.join(tmpRoot, 'WhatsAppGroupMonitor-win.zip');
    const appDir = path.join(tmpRoot, 'app');
    try {
      try {
        fs.rmSync(tmpRoot, { recursive: true, force: true });
      } catch {
        /* تجاهل */
      }
      await downloadFile(info.downloadUrl, zipPath, {
        onProgress: ({ percent }) => {
          if (updateInstall.status === 'downloading') {
            setUpdateInstall({ percent: percent == null ? updateInstall.percent : percent });
          }
        }
      });
      setUpdateInstall({ status: 'extracting', percent: 100 });
      extractZip(zipPath, appDir);
      const root = resolveUpdateRoot(appDir);
      if (!root) throw new Error('ملف التحديث غير مكتمل (لم يُعثر على ملفات التطبيق)');
      updateInstallDir = root;
      setUpdateInstall({ status: 'ready', percent: 100, error: '' });
      return { ok: true, status: 'ready' };
    } catch (err) {
      updateInstallDir = '';
      const message = err?.message || String(err);
      setUpdateInstall({ status: 'error', error: message });
      return { ok: false, error: message };
    } finally {
      updateDownloadPromise = null;
    }
  })();
  updateDownloadPromise = job;
  return job;
}

function applyUpdate() {
  if (!app.isPackaged) return { ok: false, error: 'التحديث التلقائي متاح فقط للنسخة المثبتة' };
  if (updateInstall.status !== 'ready' || !updateInstallDir) return { ok: false, error: 'التحديث لم يُجهَّز بعد' };
  const targetDir = path.dirname(process.execPath);
  try {
    const probe = path.join(targetDir, '.wgm-update-test');
    fs.writeFileSync(probe, '');
    fs.rmSync(probe, { force: true });
  } catch {
    return { ok: false, error: 'لا توجد صلاحية لتعديل مجلد التطبيق' };
  }
  const scriptPath = path.join(os.tmpdir(), 'wgm-update', `apply-${updateInstall.version}.ps1`);
  try {
    writeUpdaterScript(scriptPath, { pid: process.pid, sourceDir: updateInstallDir, targetDir, exePath: process.execPath });
  } catch (err) {
    return { ok: false, error: err?.message || String(err) };
  }
  setUpdateInstall({ status: 'installing' });
  spawnUpdater(scriptPath);
  setTimeout(() => {
    try {
      mods?.db?.closeDb();
    } catch {
      /* تجاهل */
    }
    app.quit();
    setTimeout(() => app.exit(0), 1500);
  }, 500);
  return { ok: true };
}

async function checkUpdates(manual) {
  try {
    const info = await checkForUpdate(app.getVersion(), UPDATE_REPO, { timeoutMs: 15000 });
    updateState = { ...info, error: '', checkedAt: Date.now() };
    broadcast({ type: 'update-checked', update: updateState, manual: !!manual });
    if (info.hasUpdate) {
      if (!SMOKE) {
        try {
          if (Notification.isSupported()) {
            new Notification({
              title: 'يتوفر تحديث جديد',
              body: `الإصدار الجديد v${info.latest} متاح الآن (لديك v${info.current})`,
              icon: path.join(__dirname, 'assets', 'icon.png')
            }).show();
          }
        } catch {
          /* تجاهل */
        }
      }
      broadcast({ type: 'update-available', update: updateState });
      if (app.isPackaged && !SMOKE) startUpdateDownload(updateState).catch(() => {});
    }
    return { ok: true, update: updateState };
  } catch (err) {
    const message = err?.message || String(err);
    return { ok: false, error: message, update: updateState };
  }
}

function openExternalGithub(target) {
  const url = String(target || '');
  if (!/^https:\/\/github\.com\/[^\s]+$/i.test(url)) return { ok: false };
  shell.openExternal(url);
  return { ok: true };
}

async function onWhatsAppEvent(ev) {
  if (!ev || typeof ev !== 'object') return;
  if (ev.type === 'status') {
    waState.status = ev.status;
    if (ev.status === 'connecting') {
      qrDataUrl = null;
      waState.error = '';
    } else if (ev.status === 'open') {
      qrDataUrl = null;
      waState.error = '';
      waState.account = ev.account || '';
    } else if (ev.status === 'loggedOut') {
      qrDataUrl = null;
      waState.account = '';
    }
    broadcast({ type: 'wa-status', wa: { ...waState } });
  } else if (ev.type === 'qr') {
    try {
      qrDataUrl = await QRCode.toDataURL(ev.qr, {
        width: 340,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: { dark: '#0B3C31', light: '#FFFFFF' }
      });
    } catch {
      qrDataUrl = null;
    }
    broadcast({ type: 'wa-qr', qr: qrDataUrl });
  } else if (ev.type === 'pairing-code') {
    broadcast({ type: 'wa-pairing', code: ev.code });
  } else if (ev.type === 'groups') {
    broadcast({ type: 'groups-updated' });
  } else if (ev.type === 'message') {
    broadcast({ type: 'messages-updated' });
  } else if (ev.type === 'error') {
    waState.error = ev.message || '';
    broadcast({ type: 'wa-status', wa: { ...waState } });
  }
}

function toList(value) {
  const items = Array.isArray(value) ? value : String(value ?? '').split(/[\n,،]+/);
  return items.map((v) => String(v ?? '').trim()).filter(Boolean);
}

function normHHMM(value, fallback) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(value || '').trim());
  if (!m) return fallback;
  const h = Math.min(23, Math.max(0, Number(m[1])));
  const min = Math.min(59, Math.max(0, Number(m[2])));
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

function clampNum(value, lo, hi, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(hi, Math.max(lo, Math.round(n)));
}

function sanitizeConfig(incoming, current) {
  const inc = incoming || {};
  const schedules = [];
  for (const s of Array.isArray(inc.schedules) ? inc.schedules : current.schedules) {
    if (!s || !['hourly', 'daily', 'monthly'].includes(s.period)) continue;
    const item = { id: String(s.id || `${s.period}-${s.time || ''}`), period: s.period, enabled: !!s.enabled };
    if (s.period !== 'hourly') item.time = normHHMM(s.time, s.period === 'daily' ? '21:00' : '09:00');
    if (s.period === 'monthly') item.day = Math.min(31, Math.max(1, Math.round(Number(s.day) || 1)));
    if (s.group && String(s.group).trim()) item.group = String(s.group).trim();
    schedules.push(item);
  }
  const llmIn = inc.analysis?.llm || {};
  const llmCur = current.analysis.llm || {};
  const trIn = inc.analysis?.transcription || {};
  const trCur = current.analysis.transcription || {};
  return {
    timezone: String(inc.timezone || current.timezone || 'Asia/Damascus').trim() || 'Asia/Damascus',
    phone: String(inc.phone ?? current.phone ?? '').replace(/[^\d]/g, ''),
    groups: {
      mode: inc.groups?.mode === 'include' ? 'include' : 'all',
      include: toList(inc.groups?.include),
      exclude: toList(inc.groups?.exclude)
    },
    schedules: schedules.length ? schedules : current.schedules,
    analysis: {
      maxMessagesPerReport: clampNum(inc.analysis?.maxMessagesPerReport, 50, 2000, current.analysis.maxMessagesPerReport || 400),
      maxLlmChars: clampNum(inc.analysis?.maxLlmChars, 2000, 100000, current.analysis.maxLlmChars || 24000),
      llm: {
        enabled: llmIn.enabled !== undefined ? !!llmIn.enabled : !!llmCur.enabled,
        baseUrl: String(llmIn.baseUrl ?? llmCur.baseUrl ?? '').trim(),
        apiKey: String(llmIn.apiKey ?? llmCur.apiKey ?? '').trim(),
        model: String(llmIn.model ?? llmCur.model ?? '').trim()
      },
      transcription: {
        enabled: trIn.enabled !== undefined ? !!trIn.enabled : trCur.enabled !== false,
        baseUrl: String(trIn.baseUrl ?? trCur.baseUrl ?? '').trim(),
        apiKey: String(trIn.apiKey ?? trCur.apiKey ?? '').trim(),
        model: String(trIn.model ?? trCur.model ?? 'whisper-1').trim() || 'whisper-1'
      }
    }
  };
}

function openChatWindow(jid) {
  if (!jid || !jid.endsWith('@g.us')) return { ok: false };
  const existing = chatWindows.get(jid);
  if (existing && !existing.isDestroyed()) {
    if (existing.isMinimized()) existing.restore();
    existing.show();
    existing.focus();
    return { ok: true };
  }
  const conv = mods.db.listConversations().find((c) => c.jid === jid);
  const child = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 900,
    minHeight: 560,
    show: false,
    backgroundColor: '#D3D3D3',
    title: conv?.name ? `${conv.name} — المحادثات` : 'المحادثات',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload-chat.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false
    }
  });
  child.once('ready-to-show', () => {
    if (!SMOKE) child.show();
  });
  child.on('closed', () => {
    chatWindows.delete(jid);
  });
  chatWindows.set(jid, child);
  child.loadFile(path.join(__dirname, 'renderer', 'chat.html'), { query: { jid } });
  return { ok: true };
}

function readChatPayload(jid) {
  const target = String(jid || '');
  if (!target || !target.endsWith('@g.us')) return null;
  const summary = mods.db.listConversations().find((c) => c.jid === target) || null;
  const messages = mods.db.getConversationMessages(target, 1000);
  return {
    jid: target,
    name: summary?.name || messages[0]?.group_name || target,
    summary,
    messages
  };
}

function registerIpc() {
  ipcMain.handle('app:get-state', () => getStatePayload());

  ipcMain.handle('app:check-update', () => checkUpdates(true));

  ipcMain.handle('app:open-update', (_e, target) => openExternalGithub(target));

  ipcMain.handle('app:download-update', () => startUpdateDownload(updateState));

  ipcMain.handle('app:install-update', () => applyUpdate());

  ipcMain.handle('app:open-repo', () => {
    shell.openExternal(`https://github.com/${UPDATE_REPO}`);
    return true;
  });

  ipcMain.handle('config:save', (_e, incoming) => {
    const current = mods.config.loadConfig();
    const merged = sanitizeConfig(incoming, current);
    fs.writeFileSync(process.env.WGM_CONFIG, JSON.stringify(merged, null, 2), 'utf8');
    return { ok: true, config: mods.config.loadConfig() };
  });

  ipcMain.handle('report:generate', async (_e, opts) => {
    const allowed = ['hourly', 'daily', 'monthly', 'yesterday', 'last7', 'last30', 'lastmonth', 'custom'];
    const period = allowed.includes(opts?.period) ? opts.period : 'daily';
    const groupFilter = opts?.groupFilter ? String(opts.groupFilter) : null;
    const result = await mods.reporter.generateReport({
      period,
      scheduled: false,
      groupFilter,
      from: opts?.from || null,
      to: opts?.to || null,
      cfg: mods.config.loadConfig()
    });
    broadcast({ type: 'reports-updated' });
    return {
      reportId: result.reportId,
      markdown: result.markdown,
      filePath: result.filePath,
      messageCount: result.messageCount,
      groupCount: result.groupCount
    };
  });

  ipcMain.handle('report:get', (_e, id) => {
    const row = mods.db.getDb().prepare('SELECT * FROM reports WHERE id = ?').get(Number(id));
    return row || null;
  });

  ipcMain.handle('chats:get', (_e, jid) => mods.db.getConversationMessages(String(jid || ''), 300));

  ipcMain.handle('chats:open-window', (_e, jid) => openChatWindow(String(jid || '')));

  ipcMain.handle('chats:list', () => mods.db.listConversations().filter((c) => Number(c.message_count) > 0));

  ipcMain.handle('chat:get', (_e, jid) => readChatPayload(jid));

  ipcMain.handle('chat:summarize', async (_e, jid) => {
    const target = String(jid || '');
    if (!target || !target.endsWith('@g.us')) return { ok: false, error: 'مجموعة غير صالحة' };
    try {
      const conv = mods.db.listConversations().find((c) => c.jid === target);
      return await mods.reporter.generateGroupSummary({
        jid: target,
        name: conv?.name || '',
        limit: 500,
        cfg: mods.config.loadConfig()
      });
    } catch (err) {
      return { ok: false, error: String(err?.message || err) };
    }
  });

  ipcMain.handle('report:open-folder', async () => {
    await shell.openPath(process.env.WGM_REPORTS_DIR);
    return true;
  });

  ipcMain.handle('report:open-file', async (_e, filePath) => {
    const target = path.resolve(String(filePath || ''));
    const reportsRoot = path.resolve(process.env.WGM_REPORTS_DIR);
    if (!target.startsWith(reportsRoot + path.sep) || !fs.existsSync(target)) return { ok: false };
    await shell.openPath(target);
    return { ok: true };
  });

  ipcMain.handle('app:open-data-folder', async () => {
    await shell.openPath(baseDir);
    return true;
  });

  ipcMain.handle('app:copy', (_e, text) => {
    clipboard.writeText(String(text ?? ''));
    return true;
  });

  ipcMain.handle('whatsapp:logout', async () => {
    try {
      waState.status = 'connecting';
      waState.error = '';
      qrDataUrl = null;
      broadcast({ type: 'wa-status', wa: { ...waState } });
      await mods.wa.resetWhatsApp({ deleteAuth: true });
      return { ok: true };
    } catch (err) {
      waState.status = 'error';
      waState.error = err?.message || String(err);
      broadcast({ type: 'wa-status', wa: { ...waState } });
      return { ok: false, error: waState.error };
    }
  });

  ipcMain.handle('whatsapp:reconnect', async () => {
    try {
      waState.status = 'connecting';
      waState.error = '';
      qrDataUrl = null;
      broadcast({ type: 'wa-status', wa: { ...waState } });
      await mods.wa.resetWhatsApp({ deleteAuth: false });
      return { ok: true };
    } catch (err) {
      waState.status = 'error';
      waState.error = err?.message || String(err);
      broadcast({ type: 'wa-status', wa: { ...waState } });
      return { ok: false, error: waState.error };
    }
  });
}

function startServices() {
  mods.scheduler.startScheduler({
    onReport: (result) => {
      broadcast({ type: 'reports-updated' });
      broadcast({
        type: 'report-created',
        period: result.period,
        filePath: result.filePath,
        messageCount: result.messageCount
      });
    }
  });
  mods.wa.connectToWhatsApp({ onEvent: onWhatsAppEvent }).catch((err) => {
    waState.status = 'error';
    waState.error = err?.message || String(err);
    broadcast({ type: 'wa-status', wa: { ...waState } });
  });
}

function createWindow() {
  win = new BrowserWindow({
    width: 1200,
    height: 830,
    minWidth: 980,
    minHeight: 640,
    show: false,
    backgroundColor: '#D3D3D3',
    title: 'مراقب مجموعات واتساب',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false
    }
  });
  Menu.setApplicationMenu(null);
  win.once('ready-to-show', () => {
    if (!SMOKE) {
      win.show();
      win.maximize();
    }
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  return win;
}

async function runSmoke() {
  const outDir = app.isPackaged ? path.join(app.getPath('userData'), 'smoke') : path.join(PROJECT_ROOT, '.smoke');
  fs.mkdirSync(outDir, { recursive: true });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await wait(1500);

  let state = getStatePayload();
  for (let i = 0; i < 24; i++) {
    if (state.qr || state.wa.status === 'open') break;
    await wait(500);
    state = getStatePayload();
  }
  await wait(900);

  const saveShot = async (name) => {
    const img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(outDir, name), img.toPNG());
  };

  await saveShot('desktop-home.png');
  const dom = await win.webContents.executeJavaScript(`(() => ({
    title: document.title,
    lang: document.documentElement.lang,
    dir: document.documentElement.dir,
    tabs: [...document.querySelectorAll('[data-tab]')].map(b => b.textContent.trim()),
    statusText: (document.getElementById('conn-status')?.textContent || '').trim(),
    qrVisible: !!document.querySelector('#qr-img:not([hidden])') && (document.querySelector('#qr-img')?.src || '').startsWith('data:image'),
    views: [...document.querySelectorAll('.view')].map(v => v.id)
  }))()`);

  const gen = await win.webContents.executeJavaScript(`window.wgm.generateReport({ period: 'daily' }).then(r => ({ ok: !!r.reportId, len: (r.markdown || '').length, filePath: r.filePath })).catch(e => ({ ok: false, error: String(e) }))`);
  await wait(900);
  await win.webContents.executeJavaScript(`document.querySelector('[data-tab="reports"]').click()`);
  await wait(900);
  const reportsDom = await win.webContents.executeJavaScript(`(() => {
    const latest = document.querySelector('#reports-list button');
    if (latest) latest.click();
    return new Promise(res => setTimeout(() => res({
      listCount: document.querySelectorAll('#reports-list .report-item').length,
      viewerText: (document.getElementById('report-view')?.innerText || '').slice(0, 120),
      viewerVisible: !document.getElementById('report-view')?.hidden
    }), 900));
  })()`);
  await saveShot('desktop-reports.png');

  await win.webContents.executeJavaScript(`document.querySelector('[data-tab="chats"]').click()`);
  await wait(700);
  const chatsDom = await win.webContents.executeJavaScript(`(() => ({
    viewVisible: document.getElementById('view-chats')?.classList.contains('active') || false,
    hasList: !!document.getElementById('chats-list'),
    inlinePaneGone: !document.getElementById('chat-messages'),
    summaryText: (document.getElementById('chats-summary')?.textContent || '').trim(),
    chips: document.querySelectorAll('#chats-list .conv-chip').length,
    emptyText: (document.querySelector('#chats-list .empty')?.textContent || '').slice(0, 40),
    items: document.querySelectorAll('#chats-list [data-conv-jid]').length,
    title: ''
  }))()`);
  await saveShot('desktop-chats.png');

  const chatWinDom = { opened: false, bubbles: 0, sidebarItems: 0, reportVisible: false, title: '', stats: 0 };
  if (chatsDom.items > 0) {
    await win.webContents.executeJavaScript(`document.querySelector('#chats-list [data-conv-jid]').click()`);
    let chatWin = null;
    for (let i = 0; i < 30 && !chatWin; i++) {
      await wait(250);
      chatWin = BrowserWindow.getAllWindows().find((w) => w !== win && !w.isDestroyed() && w.webContents.getURL().includes('chat.html'));
    }
    if (chatWin) {
      for (let i = 0; i < 30; i++) {
        await wait(250);
        const ready = await chatWin.webContents
          .executeJavaScript(`document.querySelectorAll('#chat-messages .chat-bubble').length > 0 || !!document.querySelector('#chat-messages .empty')`)
          .catch(() => false);
        if (ready) break;
      }
      await wait(400);
      const info = await chatWin.webContents
        .executeJavaScript(`(() => ({
          opened: true,
          bubbles: document.querySelectorAll('#chat-messages .chat-bubble').length,
          sidebarItems: document.querySelectorAll('#chat-list [data-chat-jid]').length,
          reportVisible: !document.getElementById('chat-report')?.hidden && !document.getElementById('chat-summary')?.hidden,
          stats: document.querySelectorAll('#chat-info .chat-stat').length,
          title: (document.getElementById('chat-name')?.textContent || '').trim()
        }))()`)
        .catch((err) => ({ opened: false, error: String(err) }));
      Object.assign(chatWinDom, info);
      const shot = await chatWin.webContents.capturePage();
      fs.writeFileSync(path.join(outDir, 'desktop-chat-window.png'), shot.toPNG());
      if (chatWinDom.opened && chatWinDom.sidebarItems > 1) {
        const switched = await chatWin.webContents
          .executeJavaScript(`(async () => {
            const other = [...document.querySelectorAll('#chat-list [data-chat-jid]')].find((el) => !el.classList.contains('active'));
            if (!other) return { ok: false };
            const before = document.getElementById('chat-name')?.textContent || '';
            other.click();
            for (let i = 0; i < 20; i++) {
              await new Promise((r) => setTimeout(r, 150));
              const now = document.getElementById('chat-name')?.textContent || '';
              if (now && now !== before && document.querySelectorAll('#chat-messages .chat-bubble').length > 0) {
                return { ok: true, title: now, bubbles: document.querySelectorAll('#chat-messages .chat-bubble').length };
              }
            }
            return { ok: false };
          })()`)
          .catch(() => ({ ok: false }));
        chatWinDom.switched = switched.ok;
        chatWinDom.switchedTitle = switched.title || '';
      }
      chatWin.close();
      await wait(300);
    }
  }

  await win.webContents.executeJavaScript(`document.querySelector('[data-tab="settings"]').click()`);
  await wait(700);
  const settingsDom = await win.webContents.executeJavaScript(`(() => ({
    inputs: document.querySelectorAll('#view-settings input, #view-settings select, #view-settings textarea').length,
    timezone: document.getElementById('timezone')?.value || '',
    llmModel: document.getElementById('llm-model')?.value ?? null,
    updateButton: !!document.getElementById('btn-check-update'),
    appVersion: document.getElementById('app-version')?.textContent || ''
  }))()`);
  await saveShot('desktop-settings.png');

  const checks = {
    titleIsArabic: dom.title.includes('مراقب'),
    rtl: dom.dir === 'rtl' && dom.lang === 'ar',
    fiveTabs: dom.tabs.length === 5,
    qrOrConnected: dom.qrVisible || dom.statusText.includes('متصل'),
    reportGenerated: !!gen.ok && gen.len > 100,
    reportsViewer: reportsDom.listCount >= 1 && reportsDom.viewerVisible,
    chatsSummary: chatsDom.viewVisible && chatsDom.hasList && chatsDom.inlinePaneGone,
    chatWindow: chatsDom.items === 0 || (chatWinDom.opened && chatWinDom.bubbles > 0 && chatWinDom.sidebarItems > 0 && chatWinDom.reportVisible && chatWinDom.stats >= 4 && (chatWinDom.sidebarItems < 2 || chatWinDom.switched)),
    settingsForm: settingsDom.inputs >= 12 && settingsDom.timezone.length > 0,
    updateUi: settingsDom.updateButton && settingsDom.appVersion.includes('.')
  };
  const failed = Object.entries(checks).filter(([, v]) => !v).map(([k]) => k);
  fs.writeFileSync(path.join(outDir, 'smoke-result.json'), JSON.stringify({ dom, gen, reportsDom, chatsDom, chatWinDom, settingsDom, checks, failed }, null, 2));
  console.log('SMOKE_DOM', JSON.stringify({ dom, gen, reportsDom, chatsDom, chatWinDom, settingsDom, checks }));
  if (failed.length) {
    console.error('SMOKE_FAIL', failed.join(','));
    app.exit(1);
  } else {
    console.log('SMOKE_OK');
    app.exit(0);
  }
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
    }
  });

  app.whenReady().then(async () => {
    try {
      await setupRuntime();
      registerIpc();
      const w = createWindow();
      startServices();
      if (SMOKE) {
        w.webContents.once('did-finish-load', () => {
          runSmoke().catch((err) => {
            console.error('SMOKE_FAIL', err?.stack || err);
            app.exit(1);
          });
        });
      } else {
        setTimeout(() => {
          checkUpdates(false).catch(() => {});
        }, 4000);
        setInterval(() => {
          checkUpdates(false).catch(() => {});
        }, 6 * 60 * 60 * 1000);
      }
    } catch (err) {
      console.error('DESKTOP START ERROR:', err?.stack || err);
      app.exit(1);
    }
  });

  app.on('window-all-closed', () => {
    try {
      mods?.db?.closeDb();
    } catch {
      /* تجاهل */
    }
    app.quit();
  });
}
