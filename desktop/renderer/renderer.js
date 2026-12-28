const $ = (id) => document.getElementById(id);

const ui = {
  data: null,
  activeReport: null,
  settingsLoaded: false,
  toastTimer: null,
  updateDismissed: false
};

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

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function fmtDateTime(ts) {
  if (!ts) return '—';
  return new Intl.DateTimeFormat('ar-SY-u-nu-latn', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(ts));
}

function fmtDate(ts) {
  if (!ts) return '—';
  return new Intl.DateTimeFormat('ar-SY-u-nu-latn', { dateStyle: 'medium' }).format(new Date(ts));
}

function fmtNumber(n) {
  return Number(n || 0).toLocaleString('en-US');
}

/* ---------------------------- عارض Markdown آمن ---------------------------- */

function inlineFmt(escaped) {
  return escaped.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
}

function renderMarkdown(md) {
  const lines = String(md || '').split(/\r?\n/);
  const out = [];
  let inList = false;
  const closeList = () => {
    if (inList) {
      out.push('</ul>');
      inList = false;
    }
  };

  for (const raw of lines) {
    const line = raw.replace(/\s+$/, '');
    const trimmed = line.trim();
    if (!trimmed) {
      closeList();
      continue;
    }
    let m;
    if (/^---+$/.test(trimmed)) {
      closeList();
      out.push('<hr/>');
      continue;
    }
    if ((m = /^###\s+(.*)$/.exec(trimmed))) {
      closeList();
      out.push(`<h4>${inlineFmt(esc(m[1]))}</h4>`);
      continue;
    }
    if ((m = /^##\s+(.*)$/.exec(trimmed))) {
      closeList();
      out.push(`<h3>${inlineFmt(esc(m[1]))}</h3>`);
      continue;
    }
    if ((m = /^#\s+(.*)$/.exec(trimmed))) {
      closeList();
      out.push(`<h2 class="md-title">${inlineFmt(esc(m[1]))}</h2>`);
      continue;
    }
    if (trimmed.startsWith('> ')) {
      closeList();
      out.push(`<blockquote>${inlineFmt(esc(trimmed.slice(2)))}</blockquote>`);
      continue;
    }
    if (/^[-*]\s+/.test(trimmed)) {
      if (!inList) {
        out.push('<ul>');
        inList = true;
      }
      out.push(`<li>${inlineFmt(esc(trimmed.replace(/^[-*]\s+/, '')))}</li>`);
      continue;
    }
    closeList();
    const italic = /^_(.+)_$/.exec(trimmed);
    if (italic) {
      out.push(`<p class="muted small">${esc(italic[1])}</p>`);
      continue;
    }
    out.push(`<p>${inlineFmt(esc(line))}</p>`);
  }
  closeList();
  return out.join('\n');
}

/* --------------------------------- عرض --------------------------------- */

function renderConn() {
  const d = ui.data;
  if (!d) return;
  const wa = d.wa || {};
  const st = wa.status;
  const pill = $('conn-status');
  let pillText = 'جارٍ البدء…';
  let pillClass = 'pill pill-wait';

  if (st === 'open') {
    pillText = 'متصل بواتساب';
    pillClass = 'pill pill-ok';
  } else if (st === 'connecting' || st === 'starting') {
    pillText = d.qr ? 'بانتظار مسح الرمز' : 'جارٍ الاتصال…';
    pillClass = 'pill pill-wait';
  } else if (st === 'close') {
    pillText = 'انقطع الاتصال — إعادة المحاولة';
    pillClass = 'pill pill-bad';
  } else if (st === 'loggedOut') {
    pillText = 'تم قطع الربط';
    pillClass = 'pill pill-bad';
  } else if (st === 'error') {
    pillText = 'خطأ في الاتصال';
    pillClass = 'pill pill-bad';
  }
  pill.textContent = pillText;
  pill.className = pillClass;

  const isOpen = st === 'open';
  $('conn-open').hidden = !isOpen;
  if (isOpen) {
    $('conn-account').textContent = wa.account ? `مرتبط بحساب: ${wa.account}` : 'الحساب مرتبط ويستقبل الرسائل الآن';
  }

  const qrBox = $('qr-box');
  const qrImg = $('qr-img');
  const showQr = !isOpen && !!d.qr;
  qrBox.hidden = !showQr;
  if (showQr) {
    if (qrImg.getAttribute('src') !== d.qr) qrImg.src = d.qr;
    qrImg.hidden = false;
  } else {
    qrImg.hidden = true;
    qrImg.removeAttribute('src');
  }

  const detail = $('conn-detail');
  if (isOpen) detail.textContent = 'تُحفظ رسائل المجموعات الجديدة تلقائياً في قاعدة البيانات المحلية.';
  else if (d.qr) detail.textContent = 'بانتظار مسح رمز QR من هاتفك.';
  else if (st === 'loggedOut') detail.textContent = 'تم تسجيل الخروج من هذا الجهاز — اضغط «إعادة الاتصال» لعرض رمز QR جديد.';
  else if (st === 'close') detail.textContent = 'محاولة إعادة الاتصال تلقائياً خلال ثوانٍ…';
  else if (st === 'error') detail.textContent = 'تعذر بدء الاتصال بواتساب — يمكنك إعادة المحاولة.';
  else detail.textContent = 'جارٍ تجهيز رمز QR للربط…';

  const err = $('conn-error');
  err.hidden = !wa.error;
  err.textContent = wa.error || '';

  $('btn-logout').hidden = !(isOpen || d.qr || st === 'close');
  $('btn-reconnect').hidden = !(st === 'loggedOut' || st === 'error' || st === 'close');
}

function renderStats() {
  const d = ui.data;
  if (!d) return;
  $('stat-total').textContent = fmtNumber(d.stats?.totalMessages);
  $('stat-today').textContent = fmtNumber(d.stats?.todayMessages);
  $('stat-groups').textContent = fmtNumber(d.stats?.groupsWithMessages);
  $('stat-reports').textContent = fmtNumber(d.stats?.reportCount);
}

function renderScheduleSummary() {
  const d = ui.data;
  if (!d) return;
  const cfg = d.config || {};
  const items = [];
  for (const s of cfg.schedules || []) {
    let txt;
    if (s.period === 'hourly') txt = 'تقرير كل ساعة — يغطي الساعة الماضية';
    else if (s.period === 'daily') txt = `تقرير يومي الساعة ${s.time || '21:00'} — يغطي يوم أمس`;
    else txt = `تقرير شهري يوم ${s.day || 1} الساعة ${s.time || '09:00'} — يغطي الشهر الماضي`;
    if (s.group) txt += ` (المجموعة: ${s.group})`;
    const on = s.enabled !== false;
    items.push(`<li>${esc(txt)} <span class="badge ${on ? 'ok' : 'off'}">${on ? 'مفعّل' : 'معطّل'}</span></li>`);
  }
  if (cfg.groups?.mode === 'include') {
    items.push(`<li>المجموعات المشمولة: <span class="badge">محددة</span> ${esc((cfg.groups.include || []).join('، ') || 'لا شيء')}</li>`);
  }
  if ((cfg.groups?.exclude || []).length) {
    items.push(`<li>مجموعات مستثناة: ${esc(cfg.groups.exclude.join('، '))}</li>`);
  }
  $('schedule-summary').innerHTML = items.join('') || '<li class="muted">لا توجد جدولات مفعّلة.</li>';
}

function renderGroups() {
  const d = ui.data;
  if (!d) return;
  const groups = d.groups || [];
  const box = $('groups-list');
  if (!groups.length) {
    box.innerHTML = '<div class="empty">لا توجد مجموعات محفوظة بعد — اربط واتساب وانتظر وصول رسائل من المجموعات.</div>';
    return;
  }
  box.innerHTML = groups
    .map((g) => {
      const meta = `${fmtNumber(g.message_count)} رسالة${g.last_message_at ? ` · آخر رسالة ${fmtDateTime(g.last_message_at)}` : ''}`;
      const open = g.message_count > 0 ? `<button class="btn btn-ghost" data-open-chat="${esc(g.jid)}">عرض المحادثة</button>` : '';
      return `<div class="row-item"><span class="name">${esc(g.name || g.jid)}</span><span class="row-end"><span class="meta">${esc(meta)}</span>${open}</span></div>`;
    })
    .join('');
}

/* ------------------------------ المحادثات ------------------------------ */

async function openConversation(jid) {
  if (!jid) return;
  const res = await window.wgm.openChatWindow(jid);
  if (!res?.ok) toast('تعذر فتح نافذة تفاصيل المحادثة');
}

function renderConversations() {
  const d = ui.data;
  if (!d) return;
  const convs = (d.conversations || []).filter((c) => c.message_count > 0);
  const list = $('chats-list');
  const summaryEl = $('chats-summary');
  if (summaryEl) {
    const totalMsgs = convs.reduce((sum, c) => sum + (Number(c.message_count) || 0), 0);
    summaryEl.textContent = convs.length ? `${fmtNumber(convs.length)} مجموعة · ${fmtNumber(totalMsgs)} رسالة محفوظة` : '';
  }
  if (!convs.length) {
    list.innerHTML = '<div class="empty">لا توجد رسائل محفوظة بعد. اربط واتساب واترك التطبيق يعمل؛ ستظهر هنا كل مجموعة تصل منها رسائل.</div>';
    return;
  }
  list.innerHTML = convs
    .map((c) => {
      const preview = String(c.last_text || '').replace(/\s+/g, ' ').trim();
      const sender = c.last_sender ? `${c.last_sender}: ` : '';
      const chips = [
        `${fmtNumber(c.message_count)} رسالة`,
        `${fmtNumber(c.senders_count)} مشارك`,
        c.media_count ? `${fmtNumber(c.media_count)} مرفق` : null,
        `آخر نشاط: ${fmtDateTime(c.last_message_at)}`
      ]
        .filter(Boolean)
        .map((t) => `<span class="conv-chip">${esc(t)}</span>`)
        .join('');
      return (
        `<button class="conv-item" data-conv-jid="${esc(c.jid)}">` +
        `<span class="conv-top"><span class="conv-name">${esc(c.name || c.jid)}</span>` +
        `<span class="conv-open">فتح المحادثة ‹</span></span>` +
        `<span class="conv-stats">${chips}</span>` +
        `<span class="conv-preview">${esc(preview ? sender + preview : 'لا يوجد نص محفوظ')}</span></button>`
      );
    })
    .join('');
}

function renderGroupSelect() {
  const d = ui.data;
  if (!d) return;
  const sel = $('report-group');
  const prev = sel.value;
  const groups = d.groups || [];
  sel.innerHTML =
    '<option value="">كل المجموعات</option>' +
    groups.map((g) => `<option value="${esc(g.name || g.jid)}">${esc(g.name || g.jid)}</option>`).join('');
  if ([...sel.options].some((o) => o.value === prev)) sel.value = prev;
}

function renderReportsSidebar() {
  const d = ui.data;
  if (!d) return;
  const reports = d.reports || [];
  const list = $('reports-list');
  if (!reports.length) {
    list.innerHTML = '<div class="empty">لا توجد تقارير بعد.</div>';
    return;
  }
  list.innerHTML = reports
    .map(
      (r) =>
        `<button class="report-item${ui.activeReport && ui.activeReport.id === r.id ? ' active' : ''}" data-report-id="${r.id}">` +
        `<span class="r-title">تقرير ${esc(r.periodLabel || PERIOD_LABEL[r.period] || r.period)}</span>` +
        `<span class="r-date">${fmtDateTime(r.created_at)}</span></button>`
    )
    .join('');
}

function renderHomeReports() {
  const d = ui.data;
  if (!d) return;
  const reports = (d.reports || []).slice(0, 4);
  const box = $('home-reports');
  if (!reports.length) {
    box.innerHTML = '<div class="empty">لم يُولَّد أي تقرير بعد — يمكنك توليد تقرير من تبويب التقارير.</div>';
    return;
  }
  box.innerHTML = reports
    .map(
      (r) =>
        `<div class="row-item"><span class="name">تقرير ${esc(r.periodLabel || PERIOD_LABEL[r.period] || r.period)} — ${fmtDate(r.created_at)}</span>` +
        `<button class="btn btn-ghost" data-open-report="${r.id}">عرض</button></div>`
    )
    .join('');
}

function renderPaths() {
  const d = ui.data;
  if (!d) return;
  $('settings-paths').textContent = d.paths?.baseDir ? `مجلد البيانات: ${d.paths.baseDir}` : '';
}

function installState() {
  const info = ui.data?.update;
  if (!info || !info.hasUpdate) return null;
  const st = ui.data?.updateInstall;
  return st && st.version === info.latest ? st : { version: info.latest, status: 'idle', percent: 0, error: '' };
}

function updateStatusText(info, st) {
  if (!info || !info.hasUpdate) return '';
  const base = `يتوفر إصدار جديد v${info.latest} (لديك v${info.current}).`;
  if (!st) return base;
  if (st.status === 'downloading') return `جارٍ تنزيل التحديث v${info.latest} تلقائياً… ${st.percent || 0}%`;
  if (st.status === 'extracting') return `جارٍ تجهيز التحديث v${info.latest}…`;
  if (st.status === 'ready') return `التحديث v${info.latest} جاهز — اضغط «إعادة التشغيل والتحديث» لتثبيته فوراً.`;
  if (st.status === 'installing') return 'جارٍ تثبيت التحديث وإعادة تشغيل التطبيق…';
  if (st.status === 'error') return `تعذر تجهيز التحديث: ${st.error || 'خطأ غير معروف'} — أعد المحاولة أو حمّله من صفحة الإصدار.`;
  return base;
}

function renderUpdate() {
  const d = ui.data;
  if (!d) return;
  $('app-version').textContent = d.version ? `v${d.version}` : '—';
  $('update-repo').textContent = d.repo || '';
  const info = d.update;
  const banner = $('update-banner');
  const show = !!(info && info.hasUpdate && !ui.updateDismissed);
  banner.hidden = !show;
  const st = installState();
  const btn = $('btn-download-update');
  if (show) {
    $('update-title').textContent = `يتوفر تحديث جديد — الإصدار v${info.latest}`;
    const firstNote = (info.notes || '').split(/\r?\n/).find((l) => l.trim()) || '';
    let sub = `لديك الإصدار v${info.current}` + (firstNote ? ` · ${firstNote.trim().slice(0, 110)}` : '');
    if (st?.status === 'downloading') sub = `جارٍ تنزيل التحديث تلقائياً… ${st.percent || 0}%`;
    else if (st?.status === 'extracting') sub = 'جارٍ تجهيز التحديث…';
    else if (st?.status === 'ready') sub = 'التحديث جاهز — اضغط «إعادة التشغيل والتحديث» للتثبيت الفوري.';
    else if (st?.status === 'installing') sub = 'جارٍ تثبيت التحديث وإعادة تشغيل التطبيق…';
    else if (st?.status === 'error') sub = `تعذر تجهيز التحديث: ${st.error || 'خطأ غير معروف'}`;
    $('update-sub').textContent = sub;
    if (btn) {
      btn.disabled = ['downloading', 'extracting', 'installing'].includes(st?.status);
      btn.textContent =
        st?.status === 'downloading'
          ? `تنزيل التحديث… ${st.percent || 0}%`
          : st?.status === 'extracting'
            ? 'جارٍ التجهيز…'
            : st?.status === 'installing'
              ? 'جارٍ التثبيت…'
              : st?.status === 'ready'
                ? 'إعادة التشغيل والتحديث'
                : st?.status === 'error'
                  ? 'إعادة محاولة التحديث'
                  : 'تحديث الآن';
    }
  } else if (btn) {
    btn.disabled = false;
    btn.textContent = 'تحديث الآن';
  }
  const status = $('update-status');
  if (status && info && info.hasUpdate) {
    status.textContent = updateStatusText(info, st);
  }
}

async function onCheckUpdate() {
  const btn = $('btn-check-update');
  const status = $('update-status');
  btn.disabled = true;
  status.textContent = 'جارٍ التحقق من وجود تحديث…';
  try {
    const res = await window.wgm.checkUpdate();
    if (!res?.ok) throw new Error(res?.error || 'فشل الاتصال بـ GitHub');
    ui.data.update = res.update;
    if (res.update.hasUpdate) {
      ui.updateDismissed = false;
      if (ui.data.updateInstall && ui.data.updateInstall.version !== res.update.latest) ui.data.updateInstall = null;
    } else {
      status.textContent = `أنت تستخدم أحدث إصدار (v${res.update.current}).`;
    }
    renderUpdate();
  } catch (err) {
    status.textContent = `تعذر التحقق من التحديثات: ${err?.message || err}`;
  }
  btn.disabled = false;
}

function populateSettings() {
  const d = ui.data;
  if (!d) return;
  const cfg = d.config || {};
  const byPeriod = (p) => (cfg.schedules || []).find((s) => s.period === p) || {};
  const hourly = byPeriod('hourly');
  const daily = byPeriod('daily');
  const monthly = byPeriod('monthly');

  $('sch-hourly-enabled').checked = !!hourly.enabled;
  $('sch-daily-enabled').checked = daily.enabled !== false;
  $('sch-daily-time').value = daily.time || '21:00';
  $('sch-monthly-enabled').checked = monthly.enabled !== false;
  $('sch-monthly-day').value = monthly.day || 1;
  $('sch-monthly-time').value = monthly.time || '09:00';

  $('groups-mode').value = cfg.groups?.mode === 'include' ? 'include' : 'all';
  $('groups-include').value = (cfg.groups?.include || []).join('\n');
  $('groups-exclude').value = (cfg.groups?.exclude || []).join('\n');
  $('timezone').value = cfg.timezone || 'Asia/Damascus';

  const llm = cfg.analysis?.llm || {};
  $('llm-enabled').checked = llm.enabled !== false;
  $('llm-base').value = llm.baseUrl || '';
  $('llm-key').value = llm.apiKey || '';
  $('llm-model').value = llm.model || '';

  const tr = cfg.analysis?.transcription || {};
  $('transcribe-enabled').checked = tr.enabled !== false;
  $('transcribe-model').value = tr.model || 'whisper-1';

  ui.settingsLoaded = true;
}

function showTab(name) {
  document.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${name}`));
  if (name === 'settings' && !ui.settingsLoaded) populateSettings();
}

function toast(message) {
  const el = $('toast');
  el.textContent = message;
  el.hidden = false;
  if (ui.toastTimer) clearTimeout(ui.toastTimer);
  ui.toastTimer = setTimeout(() => {
    el.hidden = true;
  }, 2800);
}

async function refresh() {
  const d = await window.wgm.getState();
  ui.data = d;
  renderConn();
  renderStats();
  renderScheduleSummary();
  renderGroups();
  renderConversations();
  renderReportsSidebar();
  renderHomeReports();
  renderGroupSelect();
  renderPaths();
  renderUpdate();
  if (!ui.settingsLoaded) populateSettings();
}

async function loadReport(id) {
  const row = await window.wgm.getReport(id);
  if (!row) return;
  ui.activeReport = row;
  $('report-empty').hidden = true;
  const view = $('report-view');
  view.hidden = false;
  view.innerHTML = renderMarkdown(row.content);
  const pathEl = $('report-path');
  pathEl.hidden = false;
  pathEl.textContent = row.file_path || '';
  $('btn-copy-report').hidden = false;
  $('btn-open-report-file').hidden = !row.file_path;
  renderReportsSidebar();
  $('report-view').scrollIntoView({ block: 'nearest' });
}

function syncReportRange() {
  const custom = $('report-period').value === 'custom';
  $('report-custom-range').hidden = !custom;
  if (custom && !$('report-from').value) {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    const pad = (n) => String(n).padStart(2, '0');
    const val = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    $('report-from').value = val;
    $('report-to').value = val;
  }
}

async function onGenerate() {
  const btn = $('btn-generate');
  const period = $('report-period').value;
  const from = $('report-from').value;
  const to = $('report-to').value;
  if (period === 'custom' && (!from || !to)) {
    $('report-status').textContent = 'يرجى تحديد تاريخ البداية وتاريخ النهاية أولاً.';
    return;
  }
  btn.disabled = true;
  $('report-status').textContent = 'جارٍ تحليل الرسائل وتوليد التقرير…';
  try {
    const res = await window.wgm.generateReport({
      period,
      groupFilter: $('report-group').value || null,
      from: period === 'custom' ? from : null,
      to: period === 'custom' ? to : null
    });
    $('report-status').textContent = `تم توليد التقرير: ${fmtNumber(res.messageCount)} رسالة من ${fmtNumber(res.groupCount)} مجموعة.`;
    await refresh();
    await loadReport(res.reportId);
    toast('تم توليد التقرير بنجاح');
  } catch (err) {
    $('report-status').textContent = `تعذر توليد التقرير: ${err?.message || err}`;
  }
  btn.disabled = false;
}

async function onSaveSettings() {
  const btn = $('btn-save-settings');
  btn.disabled = true;
  try {
    const payload = {
      timezone: $('timezone').value.trim(),
      groups: {
        mode: $('groups-mode').value,
        include: $('groups-include').value,
        exclude: $('groups-exclude').value
      },
      schedules: [
        { id: 'hourly', period: 'hourly', enabled: $('sch-hourly-enabled').checked },
        { id: 'daily-evening', period: 'daily', time: $('sch-daily-time').value || '21:00', enabled: $('sch-daily-enabled').checked },
        {
          id: 'monthly-first',
          period: 'monthly',
          day: Number($('sch-monthly-day').value) || 1,
          time: $('sch-monthly-time').value || '09:00',
          enabled: $('sch-monthly-enabled').checked
        }
      ],
      analysis: {
        llm: {
          enabled: $('llm-enabled').checked,
          baseUrl: $('llm-base').value,
          apiKey: $('llm-key').value,
          model: $('llm-model').value
        },
        transcription: {
          enabled: $('transcribe-enabled').checked,
          model: $('transcribe-model').value || 'whisper-1'
        }
      }
    };
    const res = await window.wgm.saveConfig(payload);
    if (!res?.ok) throw new Error('تعذر الحفظ');
    ui.settingsLoaded = false;
    await refresh();
    toast('تم حفظ الإعدادات');
  } catch (err) {
    toast(`تعذر حفظ الإعدادات: ${err?.message || err}`);
  }
  btn.disabled = false;
}

/* ------------------------------- الأحداث ------------------------------- */

function bindEvents() {
  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => showTab(btn.dataset.tab));
  });

  $('btn-refresh').addEventListener('click', async () => {
    await refresh();
    toast('تم تحديث البيانات');
  });

  $('btn-generate').addEventListener('click', onGenerate);
  $('report-period').addEventListener('change', syncReportRange);
  $('btn-save-settings').addEventListener('click', onSaveSettings);
  $('btn-open-reports-folder').addEventListener('click', () => window.wgm.openReportsFolder());
  $('btn-open-data-folder').addEventListener('click', () => window.wgm.openDataFolder());

  $('reports-list').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-report-id]');
    if (btn) loadReport(Number(btn.dataset.reportId));
  });

  $('home-reports').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-open-report]');
    if (btn) {
      showTab('reports');
      loadReport(Number(btn.dataset.openReport));
    }
  });

  $('chats-list').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-conv-jid]');
    if (btn) openConversation(btn.dataset.convJid);
  });

  $('groups-list').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-open-chat]');
    if (btn) openConversation(btn.dataset.openChat);
  });

  $('btn-copy-report').addEventListener('click', async () => {
    if (!ui.activeReport) return;
    await window.wgm.copyText(ui.activeReport.content || '');
    toast('تم نسخ نص التقرير');
  });

  $('btn-open-report-file').addEventListener('click', async () => {
    if (!ui.activeReport?.file_path) return;
    const res = await window.wgm.openReportFile(ui.activeReport.file_path);
    if (!res?.ok) toast('تعذر فتح الملف');
  });

  $('btn-logout').addEventListener('click', async () => {
    const ok = window.confirm('هل تريد قطع الربط وحذف جلسة واتساب من هذا الجهاز؟ ستحتاج إلى مسح رمز QR جديد للربط.');
    if (!ok) return;
    await window.wgm.logout();
    toast('تم قطع الربط — امسح الرمز الجديد لإعادة الربط');
  });

  $('btn-reconnect').addEventListener('click', async () => {
    toast('جارٍ إعادة الاتصال…');
    await window.wgm.reconnect();
  });

  $('btn-check-update').addEventListener('click', onCheckUpdate);

  $('btn-open-repo').addEventListener('click', () => {
    window.wgm.openRepo();
  });

  $('btn-download-update').addEventListener('click', async () => {
    const info = ui.data?.update;
    if (!info || !info.hasUpdate) return;
    const st = installState();
    if (st?.status === 'ready') {
      const btn = $('btn-download-update');
      btn.disabled = true;
      toast('جارٍ تثبيت التحديث وإعادة تشغيل التطبيق…');
      const res = await window.wgm.installUpdate();
      if (!res?.ok) {
        btn.disabled = false;
        toast(`تعذر تثبيت التحديث: ${res?.error || 'خطأ'}`);
        renderUpdate();
      }
      return;
    }
    if (st && ['downloading', 'extracting', 'installing'].includes(st.status)) return;
    const btn = $('btn-download-update');
    btn.disabled = true;
    const res = await window.wgm.downloadUpdate();
    if (!res?.ok) toast(`تعذر تنزيل التحديث: ${res?.error || 'خطأ'}`);
    renderUpdate();
  });

  $('btn-dismiss-update').addEventListener('click', () => {
    ui.updateDismissed = true;
    renderUpdate();
  });

  window.wgm.onEvent(async (ev) => {
    if (!ev || !ui.data) return;
    if (ev.type === 'wa-status') {
      ui.data.wa = ev.wa;
      if (ev.wa.status === 'connecting' || ev.wa.status === 'open' || ev.wa.status === 'loggedOut') {
        ui.data.qr = null;
      }
      renderConn();
    } else if (ev.type === 'wa-qr') {
      ui.data.qr = ev.qr;
      renderConn();
    } else if (ev.type === 'messages-updated') {
      await refresh();
    } else if (ev.type === 'groups-updated' || ev.type === 'reports-updated') {
      await refresh();
    } else if (ev.type === 'report-created') {
      toast(`تقرير ${PERIOD_LABEL[ev.period] || ev.period} جاهز (${fmtNumber(ev.messageCount)} رسالة)`);
      await refresh();
    } else if (ev.type === 'wa-pairing') {
      toast(`كود الربط: ${ev.code}`);
    } else if (ev.type === 'update-available') {
      ui.data.update = ev.update;
      ui.updateDismissed = false;
      renderUpdate();
      toast(`يتوفر تحديث جديد: الإصدار v${ev.update.latest}`);
    } else if (ev.type === 'update-checked') {
      ui.data.update = ev.update;
      renderUpdate();
    } else if (ev.type === 'update-install') {
      const prev = ui.data.updateInstall?.status;
      ui.data.updateInstall = ev.state;
      renderUpdate();
      if (ev.state?.status === 'ready' && prev !== 'ready') {
        toast(`تم تجهيز التحديث v${ev.state.version} — اضغط «إعادة التشغيل والتحديث»`);
      } else if (ev.state?.status === 'error' && prev !== 'error') {
        toast(`تعذر تجهيز التحديث: ${ev.state.error || 'خطأ'}`);
      }
    }
  });
}

async function init() {
  bindEvents();
  try {
    await refresh();
  } catch (err) {
    console.error('init error', err);
  }
}

init();
