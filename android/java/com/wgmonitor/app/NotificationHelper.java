package com.wgmonitor.app;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;

public final class NotificationHelper {
  private NotificationHelper() {}

  public static final String CHANNEL_ID = "reports";
  public static final String CHANNEL_UPDATES = "updates";

  public static void ensureChannel(Context ctx) {
    if (Build.VERSION.SDK_INT < 26) return;
    try {
      NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
      if (nm == null) return;
      if (nm.getNotificationChannel(CHANNEL_ID) == null) {
        NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "تقارير واتساب", NotificationManager.IMPORTANCE_DEFAULT);
        ch.setDescription("إشعارات عند جاهزية التقارير الدورية");
        nm.createNotificationChannel(ch);
      }
      if (nm.getNotificationChannel(CHANNEL_UPDATES) == null) {
        NotificationChannel up = new NotificationChannel(CHANNEL_UPDATES, "تحديثات التطبيق", NotificationManager.IMPORTANCE_DEFAULT);
        up.setDescription("إشعارات عند توفر إصدار جديد من التطبيق");
        nm.createNotificationChannel(up);
      }
    } catch (Exception ignored) {}
  }

  private static boolean canPost(Context ctx) {
    if (Build.VERSION.SDK_INT >= 33) {
      return ctx.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
    }
    return true;
  }

  public static void notifyReport(Context ctx, String period, long reportId, int messageCount, int groupCount) {
    try {
      if (!canPost(ctx)) return;
      ensureChannel(ctx);
      NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
      if (nm == null) return;

      Intent intent = new Intent(ctx, MainActivity.class);
      intent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
      intent.putExtra("open_tab", "reports");
      intent.putExtra("open_report", reportId);
      int reqCode = (int) (1000 + (reportId % 100000));
      PendingIntent pi = PendingIntent.getActivity(ctx, reqCode, intent,
          PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

      String title = "تقرير " + SchedulePlanner.periodName(period) + " جاهز";
      String text = messageCount + " رسالة من " + groupCount + " مجموعة — اضغط للاطلاع";

      Notification.Builder b = Build.VERSION.SDK_INT >= 26
          ? new Notification.Builder(ctx, CHANNEL_ID)
          : new Notification.Builder(ctx);
      b.setSmallIcon(android.R.drawable.ic_dialog_info)
          .setContentTitle(title)
          .setContentText(text)
          .setStyle(new Notification.BigTextStyle().bigText(text))
          .setAutoCancel(true)
          .setContentIntent(pi)
          .setColor(0xFF0E6B53);
      nm.notify(reqCode, b.build());
    } catch (Exception ignored) {}
  }

  public static void notifyUpdate(Context ctx, String latest, String downloadUrl) {
    try {
      if (!canPost(ctx)) return;
      ensureChannel(ctx);
      NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
      if (nm == null) return;

      String url = downloadUrl == null ? "" : downloadUrl;
      if (!url.startsWith("https://github.com/")) url = UpdateChecker.LATEST_APK_URL;

      Intent intent = new Intent(ctx, MainActivity.class);
      intent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
      PendingIntent pi = PendingIntent.getActivity(ctx, 2001, intent,
          PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

      String title = "يتوفر تحديث جديد";
      String text = "الإصدار v" + latest + " متاح الآن — اضغط لفتح التطبيق وتحديثه مباشرة";

      Notification.Builder b = Build.VERSION.SDK_INT >= 26
          ? new Notification.Builder(ctx, CHANNEL_UPDATES)
          : new Notification.Builder(ctx);
      b.setSmallIcon(android.R.drawable.stat_sys_download_done)
          .setContentTitle(title)
          .setContentText(text)
          .setStyle(new Notification.BigTextStyle().bigText(text))
          .setAutoCancel(true)
          .setContentIntent(pi)
          .setColor(0xFF0E6B53);
      nm.notify(2001, b.build());
    } catch (Exception ignored) {}
  }
}
