const $ = (id) => document.getElementById(id);

const MEDIA_LABEL = {
  image: 'صورة',
  video: 'فيديو',
  audio: 'رسالة صوتية',
  sticker: 'ملصق',
  document: 'ملف',
  location: 'موقع',
  contact: 'جهة اتصال'
};

const AVATAR_COLORS = 8;
const SENDER_COLORS = 8;

const state = {
  jid: new URLSearchParams(location.search).get('jid') || '',
  chats: [],
  listQuery: '',
  data: null,
  query: '',
  toastTimer: null,
  firstRender: true,
  reportOpen: true,
  summary: null,
  summaryLoading: false,
  summaryError: ''
};

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function fmtNumber(n) {
  return Number(n || 0).toLocaleString('en-US');
}

function fmtFullDateTime(ts) {
  if (!ts) return '—';
  return new Intl.DateTimeFormat('ar-SY-u-nu-latn', { dateStyle: 'full', timeStyle: 'short' }).format(new Date(ts));
}

function fmtClock(ts) {
  if (!ts) return '';
  return new Intl.DateTimeFormat('ar-SY-u-nu-latn', { timeStyle: 'short' }).format(new Date(ts));
}

function fmtDay(ts) {
  if (!ts) return '';
  return new Intl.DateTimeFormat('ar-SY-u-nu-latn', { dateStyle: 'full' }).format(new Date(ts));
}

function fmtListTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const now = new Date();
  const sameDay = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
  if (sameDay) return fmtClock(ts);
  return new Intl.DateTimeFormat('ar-SY-u-nu-latn', { day: 'numeric', month: 'numeric' }).format(d);
}

function jidShort(jid) {
  return String(jid || '')
    .split('@')[0]
    .split(':')[0];
}

function hashClass(text, prefix) {
  let h = 0;
  for (const ch of String(text || '')) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return `${prefix}${h % AVATAR_COLORS}`;
}

function initialOf(name) {
  const s = String(name || '').trim();
  if (!s) return '#';
  return [...s][0].toUpperCase();
}

function toast(message) {
  const el = $('toast');
  el.textContent = message;
  el.hidden = false;
  if (state.toastTimer) clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    el.hidden = true;
  }, 2400);
}

function renderChatList() {
  const list = $('chat-list');
  const countEl = $('wa-chats-count');
  const q = state.listQuery.trim().toLowerCase();
  const chats = state.chats.filter((c) => {
    if (!q) return true;
    const hay = `${c.name || ''} ${c.last_text || ''} ${c.last_sender || ''}`.toLowerCase();
    return hay.includes(q);
  });
  countEl.textContent = state.chats.length ? `${fmtNumber(state.chats.length)} مجموعة` : 'لا توجد محادثات';
  if (!state.chats.length) {
    list.innerHTML = '<div class="empty">لا توجد رسائل محفوظة بعد. اربط واتساب واترك التطبيق يعمل؛ ستظهر هنا كل مجموعة تصل منها رسائل.</div>';
    return;
  }
  if (!chats.length) {
    list.innerHTML = '<div class="empty">لا توجد محادثة مطابقة للبحث.</div>';
    return;
  }
  list.innerHTML = chats
    .map((c) => {
      const name = c.name || c.jid;
      const preview = String(c.last_text || '').replace(/\s+/g, ' ').trim();
      const sender = c.last_sender ? `${c.last_sender}: ` : '';
      const active = c.jid === state.jid ? ' active' : '';
      return (
        `<button class="wa-chat-item${active}" data-chat-jid="${esc(c.jid)}" title="${esc(name)}">` +
        `<span class="wa-avatar ${hashClass(name, 'av-')}">${esc(initialOf(name))}</span>` +
        `<span class="wa-chat-item-body">` +
        `<span class="wa-chat-item-top">` +
        `<span class="wa-chat-item-name">${esc(name)}</span>` +
        `<span class="wa-chat-item-time">${esc(fmtListTime(c.last_message_at))}</span>` +
        `</span>` +
        `<span class="wa-chat-item-bottom">` +
        `<span class="wa-chat-item-preview">${esc(preview ? sender + preview : 'لا يوجد نص محفوظ')}</span>` +
        `<span class="wa-chat-count">${fmtNumber(c.message_count)}</span>` +
        `</span>` +
        `</span></button>`
      );
    })
    .join('');
}

async function loadChats() {
  try {
    const res = await window.wgmChat.listChats();
    state.chats = Array.isArray(res) ? res.filter((c) => c && c.jid && Number(c.message_count) > 0) : [];
  } catch {
    state.chats = [];
  }
  renderChatList();
}

function renderInfo(messages) {
  const box = $('chat-info');
  const senders = new Set();
  let media = 0;
  let first = 0;
  let last = 0;
  for (const m of messages) {
    senders.add(m.from_me ? 'me' : m.sender_jid || m.sender_name || 'unknown');
    if (m.media_type) media++;
    if (!first || m.timestamp < first) first = m.timestamp;
    if (!last || m.timestamp > last) last = m.timestamp;
  }
  const stats = [
    { label: 'رسالة محفوظة', value: fmtNumber(messages.length) },
    { label: 'مشارك', value: fmtNumber(senders.size) },
    { label: 'مرفق', value: fmtNumber(media) },
    { label: 'أول رسالة', value: first ? fmtFullDateTime(first) : '—' },
    { label: 'آخر رسالة', value: last ? fmtFullDateTime(last) : '—' }
  ];
  box.innerHTML = stats
    .map((s) => `<div class="chat-stat"><span class="chat-stat-value">${esc(s.value)}</span><span class="chat-stat-label">${esc(s.label)}</span></div>`)
    .join('');
}

function filterMessages(messages) {
  const q = state.query.trim().toLowerCase();
  if (!q) return messages;
  return messages.filter((m) => {
    const sender = m.from_me ? 'أنا أنت' : `${m.sender_name || ''} ${jidShort(m.sender_jid)}`.toLowerCase();
    return String(m.text || '').toLowerCase().includes(q) || sender.includes(q);
  });
}

function renderBubble(m) {
  const sender = m.from_me ? 'أنت' : m.sender_name || (m.sender_jid ? jidShort(m.sender_jid) : 'عضو');
  const number = m.from_me ? 'أرسلتها أنت' : jidShort(m.sender_jid) ? `الرقم: ${jidShort(m.sender_jid)}` : 'الرقم: غير متوفر';
  const isAudio = m.media_type === 'audio';
  const rawText = String(m.text || '');
  const spoken = isAudio ? rawText.replace(/^[رسالة صوتية]s*/, '') : rawText;
  const label = isAudio && spoken ? '🎙️ تفريغ رسالة صوتية' : MEDIA_LABEL[m.media_type] || m.media_type || '';
  const media = m.media_type ? `<span class="chat-media">${esc(label)}</span>` : '';
  const title = `المرسل: ${sender} · ${number} · الوقت: ${fmtFullDateTime(m.timestamp)}`;
  const senderHtml = m.from_me
    ? ''
    : `<span class="chat-sender ${hashClass(sender, 'sender-')}">${esc(sender)}</span>`;
  const textHtml = spoken ? `<p class="chat-text">${esc(spoken)}</p>` : '';
  return (
    `<div class="chat-row${m.from_me ? ' me' : ''}">` +
    `<div class="chat-bubble" title="${esc(title)}">` +
    senderHtml +
    textHtml +
    media +
    `<span class="chat-time">${esc(fmtClock(m.timestamp))}</span>` +
    `</div></div>`
  );
}

function renderHeader() {
  const data = state.data;
  const name = data?.name || state.jid;
  const all = data?.messages || [];
  const messages = filterMessages(all);
  $('chat-name').textContent = name;
  const subtitle = state.query.trim()
    ? `عرض ${fmtNumber(messages.length)} من أصل ${fmtNumber(all.length)} رسالة`
    : `مجموعة واتساب · ${fmtNumber(all.length)} رسالة محفوظة`;
  $('chat-subtitle').textContent = subtitle;
  document.title = `${name} — المحادثات`;
  const av = $('chat-avatar');
  av.className = `wa-avatar wa-avatar-lg ${hashClass(name, 'av-')}`;
  av.textContent = initialOf(name);
}

function render() {
  const data = state.data;
  if (!data) return;
  const all = data.messages || [];
  const messages = filterMessages(all);
  renderHeader();
  renderInfo(all);

  const box = $('chat-messages');
  if (!all.length) {
    box.innerHTML = '<div class="empty">لا توجد رسائل محفوظة في هذه المحادثة.</div>';
    return;
  }
  if (!messages.length) {
    box.innerHTML = '<div class="empty">لا توجد رسائل مطابقة للبحث.</div>';
    return;
  }
  const rows = [];
  let lastDay = '';
  for (const m of messages) {
    const day = fmtDay(m.timestamp);
    if (day !== lastDay) {
      lastDay = day;
      rows.push(`<div class="chat-day">${esc(day)}</div>`);
    }
    rows.push(renderBubble(m));
  }
  box.innerHTML = rows.join('');

  if (state.firstRender || state.query.trim()) {
    box.scrollTop = state.firstRender ? box.scrollHeight : 0;
  } else {
    const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 120;
    if (nearBottom) box.scrollTop = box.scrollHeight;
  }
  state.firstRender = false;
}

function setReportOpen(open) {
  state.reportOpen = !!open;
  const panel = $('chat-report');
  if (panel) panel.hidden = !state.reportOpen;
  const toggle = $('btn-toggle-report');
  if (toggle) {
    toggle.textContent = state.reportOpen ? 'إخفاء الملخص' : 'الملخص والتقرير';
    toggle.setAttribute('aria-pressed', String(state.reportOpen));
  }
}

function renderSummary() {
  const box = $('chat-summary');
  const btn = $('btn-summary');
  if (!box) return;
  if (btn) {
    btn.disabled = state.summaryLoading;
    btn.textContent = state.summaryLoading ? 'جارٍ التلخيص…' : state.summary ? 'إعادة تلخيص' : 'تلخيص المحادثة';
  }
  if (state.summaryLoading) {
    box.hidden = false;
    box.innerHTML = `<div class="chat-summary-head"><h2>ملخص المحادثة</h2></div><p class="chat-summary-loading">جارٍ قراءة الرسائل وتلخيص المحادثة…</p>`;
    return;
  }
  if (state.summaryError) {
    box.hidden = false;
    box.innerHTML =
      `<div class="chat-summary-head"><h2>ملخص المحادثة</h2></div>` +
      `<p class="chat-summary-error">${esc(state.summaryError)}</p>`;
    return;
  }
  const res = state.summary;
  if (!res) {
    box.hidden = true;
    box.innerHTML = '';
    return;
  }
  if (!res.ok) {
    box.hidden = false;
    box.innerHTML =
      `<div class="chat-summary-head"><h2>ملخص المحادثة</h2></div>` +
      `<p class="chat-summary-error">${esc(res.error || 'تعذر توليد الملخص.')}</p>`;
    return;
  }
  const a = res.analysis || {};
  const provider = a.provider === 'llm'
    ? `<span class="chat-summary-badge llm">ذكاء اصطناعي${a.model ? ` · ${esc(a.model)}` : ''}</span>`
    : '<span class="chat-summary-badge">تحليل محلي</span>';
  const topics = Array.isArray(a.topics) && a.topics.length
    ? `<div class="chat-summary-topics"><span class="chat-summary-label">الموضوعات الأبرز:</span>${a.topics
        .map((t) => `<span class="chat-summary-topic">${esc(t)}</span>`)
        .join('')}</div>`
    : '';
  const stats = a.stats || {};
  const statsLine =
    `<div class="chat-summary-stats">` +
    `<span><strong>${fmtNumber(stats.total ?? res.messageCount)}</strong> رسالة</span>` +
    `<span><strong>${fmtNumber(stats.participants ?? 0)}</strong> مشارك</span>` +
    `<span><strong>${fmtNumber(stats.mediaCount ?? 0)}</strong> مرفق</span>` +
    `<span>${esc(res.windowLabel || '')}</span>` +
    `</div>`;
  const highlights = Array.isArray(a.highlights) && a.highlights.length
    ? `<div class="chat-summary-block"><h3>أبرز النقاط والقرارات</h3><ul>${a.highlights
        .map((h) => `<li>${esc(h)}</li>`)
        .join('')}</ul></div>`
    : '';
  const problems = Array.isArray(a.problems) && a.problems.length
    ? `<div class="chat-summary-block"><h3>المشاكل والصعوبات</h3>${a.problems
        .map((pr) => {
          const quotes = Array.isArray(pr.quotes) && pr.quotes.length
            ? `<div class="chat-summary-quotes">${pr.quotes.map((q) => `<blockquote>${esc(q)}</blockquote>`).join('')}</div>`
            : '';
          return (
            `<div class="chat-summary-problem">` +
            `<strong>${esc(pr.title || 'موضوع')}</strong>` +
            (pr.details ? `<p>${esc(pr.details)}</p>` : '') +
            quotes +
            (pr.suggestion ? `<p class="chat-summary-suggestion">الاقتراح: ${esc(pr.suggestion)}</p>` : '') +
            `</div>`
          );
        })
        .join('')}</div>`
    : '';
  const questions = Array.isArray(a.openQuestions) && a.openQuestions.length
    ? `<div class="chat-summary-block"><h3>أسئلة وطلبات تحتاج متابعة</h3><ul>${a.openQuestions
        .map((q) => `<li>${esc(q)}</li>`)
        .join('')}</ul></div>`
    : '';
  const note = a.llmError
    ? `<p class="chat-summary-note">تعذر التحليل بالذكاء الاصطناعي (${esc(a.llmError)})، وتم استخدام التحليل المحلي.</p>`
    : '';
  box.hidden = false;
  box.innerHTML =
    `<div class="chat-summary-head">` +
    `<div class="chat-summary-title"><h2>ملخص المحادثة</h2>${provider}</div>` +
    `<button id="btn-copy-summary" class="btn btn-ghost btn-small">نسخ الملخص</button>` +
    `</div>` +
    `<p class="chat-summary-text">${esc(a.summary || '')}</p>` +
    topics +
    statsLine +
    note +
    highlights +
    problems +
    questions;
}

async function loadSummary(force) {
  if (state.summaryLoading || !state.jid) return;
  if (!force && state.summary && state.summary.ok) return;
  const jid = state.jid;
  state.summaryLoading = true;
  state.summaryError = '';
  renderSummary();
  let res = null;
  let errMsg = '';
  try {
    res = await window.wgmChat.summarize(jid);
  } catch (err) {
    errMsg = `تعذر توليد الملخص: ${err?.message || err}`;
  }
  if (state.jid !== jid) return;
  state.summaryLoading = false;
  if (errMsg) {
    state.summaryError = errMsg;
  } else {
    state.summary = res || { ok: false, error: 'تعذر توليد الملخص.' };
    if (force && state.summary.ok) toast('تم تحديث الملخص');
  }
  renderSummary();
}

function summaryText() {
  const res = state.summary;
  if (!res || !res.ok) return '';
  const a = res.analysis || {};
  const lines = [`ملخص محادثة: ${state.data?.name || res.name || state.jid}`, ''];
  if (a.summary) lines.push(a.summary, '');
  if (Array.isArray(a.topics) && a.topics.length) lines.push(`الموضوعات الأبرز: ${a.topics.join('، ')}`, '');
  if (Array.isArray(a.highlights) && a.highlights.length) {
    lines.push('أبرز النقاط والقرارات:');
    for (const h of a.highlights) lines.push(`- ${h}`);
    lines.push('');
  }
  if (Array.isArray(a.problems) && a.problems.length) {
    lines.push('المشاكل والصعوبات:');
    for (const p of a.problems) {
      lines.push(`- ${p.title}${p.details ? `: ${p.details}` : ''}${p.suggestion ? ` — الاقتراح: ${p.suggestion}` : ''}`);
    }
    lines.push('');
  }
  if (Array.isArray(a.openQuestions) && a.openQuestions.length) {
    lines.push('أسئلة وطلبات تحتاج متابعة:');
    for (const q of a.openQuestions) lines.push(`- ${q}`);
  }
  return lines.join('\n').trim();
}

async function load(showToast, forceSummary, loadSummarize) {
  if (!state.jid) return;
  const jid = state.jid;
  try {
    const data = await window.wgmChat.getChat(jid);
    if (state.jid !== jid) return;
    if (!data) {
      $('chat-subtitle').textContent = 'تعذر العثور على هذه المحادثة.';
      $('chat-messages').innerHTML = '<div class="empty">المحادثة غير موجودة أو لا توجد رسائل محفوظة لها.</div>';
      return;
    }
    state.data = data;
    render();
    if (loadSummarize !== false) loadSummary(!!forceSummary);
    if (showToast) toast('تم تحديث الرسائل');
  } catch (err) {
    if (state.jid !== jid) return;
    $('chat-messages').innerHTML = `<div class="empty">تعذر تحميل الرسائل: ${esc(err?.message || err)}</div>`;
  }
}

function switchChat(jid) {
  if (!jid || jid === state.jid) return;
  state.jid = jid;
  state.data = null;
  state.query = '';
  state.firstRender = true;
  state.summary = null;
  state.summaryError = '';
  state.summaryLoading = false;
  $('chat-search').value = '';
  $('chat-messages').innerHTML = '<div class="empty">جارٍ تحميل الرسائل…</div>';
  $('chat-name').textContent = 'المحادثة';
  $('chat-subtitle').textContent = 'جارٍ تحميل الرسائل…';
  $('chat-info').innerHTML = '';
  $('chat-summary').hidden = true;
  $('chat-summary').innerHTML = '';
  try {
    history.replaceState(null, '', `?jid=${encodeURIComponent(jid)}`);
  } catch {}
  renderChatList();
  load(false, false, true);
}

function copyAll() {
  const messages = filterMessages(state.data?.messages || []);
  if (!messages.length) return;
  const lines = messages.map((m) => {
    const sender = m.from_me ? 'أنا' : m.sender_name || jidShort(m.sender_jid) || 'عضو';
    return `[${fmtFullDateTime(m.timestamp)}] ${sender}: ${m.text || ''}`;
  });
  const title = `محادثة: ${state.data?.name || state.jid}\n\n`;
  window.wgmChat.copyText(title + lines.join('\n'));
  toast('تم نسخ الرسائل');
}

function bind() {
  $('btn-refresh').addEventListener('click', () => {
    loadChats();
    load(true, true, true);
  });
  $('btn-summary').addEventListener('click', () => loadSummary(true));
  $('btn-copy-all').addEventListener('click', copyAll);
  $('btn-toggle-report').addEventListener('click', () => setReportOpen(!state.reportOpen));
  $('btn-close-report').addEventListener('click', () => setReportOpen(false));
  $('chat-summary').addEventListener('click', (e) => {
    if (e.target && e.target.id === 'btn-copy-summary') {
      const text = summaryText();
      if (text) {
        window.wgmChat.copyText(text);
        toast('تم نسخ الملخص');
      }
    }
  });
  $('chat-list').addEventListener('click', (e) => {
    const item = e.target.closest('[data-chat-jid]');
    if (item) switchChat(item.getAttribute('data-chat-jid'));
  });
  $('chat-list-search').addEventListener('input', (e) => {
    state.listQuery = e.target.value || '';
    renderChatList();
  });
  $('chat-search').addEventListener('input', (e) => {
    state.query = e.target.value || '';
    render();
  });
  window.wgmChat.onEvent((ev) => {
    if (ev?.type === 'messages-updated' || ev?.type === 'groups-updated') {
      loadChats();
      load(false, false, false);
      if (!state.summary && !state.summaryLoading) loadSummary(false);
    }
  });
}

bind();
setReportOpen(true);
loadChats();
load(false, false, true);
