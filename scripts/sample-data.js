import { startOfDay } from '../src/time.js';

function timeBetween(now, i, n) {
  const dayStart = startOfDay(new Date(now)).getTime();
  const start = Math.max(dayStart + 1000, now - 45 * 60 * 1000);
  const end = now - 1000;
  if (end <= start) return now - 1000;
  return Math.round(start + ((end - start) * i) / Math.max(1, n - 1));
}

export function buildSampleMessages(now = Date.now()) {
  const g1 = { jid: '120363000001@g.us', name: 'فريق المشروع' };
  const g2 = { jid: '120363000002@g.us', name: 'العائلة' };

  const raw = [
    [g1, 'أحمد', 'صباح الخير شباب، في مشكلة بالتطبيق ما عم يشتغل عندي من الصبح'],
    [g1, 'سارة', 'أنا كمان عندي خطأ في صفحة الطلبات، شفتوا الرسالة؟'],
    [g1, 'محمد', 'المشكلة من السيرفر، السيرفر وقع أمس وما رجع شغل'],
    [g1, 'أحمد', 'طيب متى رح يتصلح؟ ممكن حدا يتابع مع الدعم؟'],
    [g1, 'سارة', 'الدعم ما حدا رد علينا من أمس'],
    [g1, 'محمد', 'كمان الفاتورة تبع الشهر الماضي لسا ما وصلت والدفع متأخر، لازم ندفع قبل نهاية الأسبوع'],
    [g1, 'ليلى', 'في مواد ناقصة بالمخزون عندنا والتوريد متأخر أسبوع'],
    [g1, 'سارة', 'بدنا توضيح من الإدارة عن الميزانية'],
    [g1, 'محمد', 'صار خلاف بسيط مع المورّد بسبب التأخير'],
    [g1, 'أحمد', 'خلونا نحدد اجتماع بكرة الساعة 11؟'],
    [g1, 'ليلى', 'موافق، أنا جاهزة'],
    [g1, 'أحمد', '[صورة]', 'image'],
    [g2, 'خالد', 'مساء الخير، مين جاي على الغدا اليوم؟'],
    [g2, 'أم محمد', 'أنا جاية إن شاء الله'],
    [g2, 'خالد', 'تمام، بدنا نجيب شي معنا؟'],
    [g2, 'أم محمد', 'لا تسوا شي، كله جاهز'],
    [g2, 'ليلى', 'مبروك النجاح يا خالد!'],
    [g2, 'خالد', 'الله يبارك فيكي']
  ];

  const messages = raw.map(([group, sender, text, mediaType], i) => ({
    id: `demo-${String(i + 1).padStart(3, '0')}`,
    groupJid: group.jid,
    groupName: group.name,
    senderJid: `9639000${String(10000 + i)}@s.whatsapp.net`,
    senderName: sender,
    text,
    mediaType: mediaType || null,
    timestamp: timeBetween(now, i, raw.length),
    fromMe: false
  }));

  return { groups: [g1, g2], messages };
}

export function seedSampleData({ saveMessage, upsertGroup }, now = Date.now()) {
  const { groups, messages } = buildSampleMessages(now);
  for (const g of groups) upsertGroup(g.jid, g.name, now);
  let inserted = 0;
  for (const m of messages) {
    if (saveMessage(m)) inserted++;
  }
  return { groups: groups.length, inserted };
}
