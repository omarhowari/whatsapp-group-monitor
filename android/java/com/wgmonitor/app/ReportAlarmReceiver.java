package com.wgmonitor.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class ReportAlarmReceiver extends BroadcastReceiver {
  private static final long INTERVAL_MS = 15L * 60L * 1000L;

  public static void schedule(Context ctx) {
    try {
      Context app = ctx.getApplicationContext();
      AlarmManager am = (AlarmManager) app.getSystemService(Context.ALARM_SERVICE);
      if (am == null) return;
      Intent intent = new Intent(app, ReportAlarmReceiver.class);
      PendingIntent pi = PendingIntent.getBroadcast(app, 0, intent,
          PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
      am.setInexactRepeating(AlarmManager.RTC_WAKEUP, System.currentTimeMillis() + 60L * 1000L, INTERVAL_MS, pi);
    } catch (Exception ignored) {}
  }

  @Override
  public void onReceive(final Context context, Intent intent) {
    final PendingResult result = goAsync();
    final Context app = context.getApplicationContext();
    new Thread(new Runnable() {
      public void run() {
        try {
          Reporter.checkDue(app);
        } catch (Exception ignored) {
        } finally {
          try {
            result.finish();
          } catch (Exception ignored) {}
        }
      }
    }).start();
  }
}
