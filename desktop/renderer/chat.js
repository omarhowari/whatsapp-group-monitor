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

const state = {
  jid: new URLSearchParams(location.search).get('jid') || '',
  data: null,
  query: '',
  toastTimer: null,
  firstRender: true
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

function jidShort(jid) {
  return String(jid || '')
    .split('@')[0]
    .split(':')[0];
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
    const sender = m.from_me ? 'أنا' : `${m.sender_name || ''} ${jidShort(m.sender_jid)}`.toLowerCase();
    return String(m.text || '').toLowerCase().includes(q) || sender.includes(q);
  });
}

function renderBubble(m) {
  const sender = m.from_me ? 'أنا' : m.sender_name || (m.sender_jid ? jidShort(m.sender_jid) : 'عضو');
  const number = m.from_me ? 'أرسلتها أنت' : jidShort(m.sender_jid) ? `الرقم: ${jidShort(m.sender_jid)}` : 'الرقم: غير متوفر';
  const media = m.media_type ? `<span class="chat-media">${esc(MEDIA_LABEL[m.media_type] || m.media_type)}</span>` : '';
  const detailChips = [
    `<span class="chat-detail-chip">المرسل: ${esc(sender)}</span>`,
    `<span class="chat-detail-chip">${esc(number)}</span>`,
    `<span class="chat-detail-chip">الوقت: ${esc(fmtFullDateTime(m.timestamp))}</span>`,
    m.media_type ? `<span class="chat-detail-chip">النوع: ${esc(MEDIA_LABEL[m.media_type] || m.media_type)}</span>` : '<span class="chat-detail-chip">النوع: نص</span>'
  ].join('');
  return (
    `<div class="chat-row${m.from_me ? ' me' : ''}">` +
    `<div class="chat-bubble detail">` +
    `<div class="chat-head"><span class="chat-sender">${esc(sender)}</span><span class="chat-time">${esc(fmtClock(m.timestamp))}</span></div>` +
    `<p class="chat-text">${esc(m.text)}</p>` +
    media +
    `<div class="chat-detail-row">${detailChips}</div>` +
    `</div></div>`
  );
}

function render() {
  const data = state.data;
  if (!data) return;
  const all = data.messages || [];
  const messages = filterMessages(all);
  $('chat-name').textContent = data.name || data.jid;
  $('chat-subtitle').textContent = state.query.trim()
    ? `عرض ${fmtNumber(messages.length)} من أصل ${fmtNumber(all.length)} رسالة`
    : `تفاصيل الرسائل المحفوظة · ${fmtNumber(all.length)} رسالة`;
  document.title = `${data.name || 'محادثة'} — التفاصيل`;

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

async function load(silent) {
  try {
    const data = await window.wgmChat.getChat(state.jid);
    if (!data) {
      $('chat-subtitle').textContent = 'تعذر العثور على هذه المحادثة.';
      $('chat-messages').innerHTML = '<div class="empty">المحادثة غير موجودة أو لا توجد رسائل محفوظة لها.</div>';
      return;
    }
    state.data = data;
    render();
    if (!silent) toast('تم تحديث الرسائل');
  } catch (err) {
    $('chat-messages').innerHTML = `<div class="empty">تعذر تحميل الرسائل: ${esc(err?.message || err)}</div>`;
  }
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
  $('btn-refresh').addEventListener('click', () => load(false));
  $('btn-copy-all').addEventListener('click', copyAll);
  $('chat-search').addEventListener('input', (e) => {
    state.query = e.target.value || '';
    render();
  });
  window.wgmChat.onEvent((ev) => {
    if (ev?.type === 'messages-updated' || ev?.type === 'groups-updated') load(true);
  });
}

bind();
load(false);
