package com.wgmonitor.app;

import android.Manifest;
import android.app.Activity;
import android.app.DownloadManager;
import android.app.AlertDialog;
import android.content.BroadcastReceiver;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.Settings;
import android.text.InputType;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.text.style.RelativeSizeSpan;
import android.text.style.StyleSpan;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Spinner;
import android.widget.TextView;
import android.widget.Toast;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;

public class MainActivity extends Activity {
  private static final int REQ_NOTIF = 41;
  private static final String[] TAB_TITLES = { "الرئيسية", "المحادثات", "المجموعات", "التقارير", "الإعدادات" };
  private static final String[] PERIOD_VALUES = { "hourly", "daily", "yesterday", "last7", "last30", "monthly", "lastmonth" };
  private static final String[] PERIOD_LABELS = {
      "آخر ساعة", "اليوم حتى الآن", "يوم أمس", "آخر 7 أيام (قبل اليوم)",
      "آخر 30 يوماً (قبل اليوم)", "هذا الشهر حتى الآن", "الشهر الماضي"
  };
  private static final String[] MODE_LABELS = { "كل المجموعات", "المجموعات المحددة فقط" };

  private ScrollView scroll;
  private LinearLayout content;
  private final TextView[] tabViews = new TextView[5];
  private int activeTab = 0;
  private long selectedReportId = -1;
  private String activeChatJid = null;
  private String activeSummaryJid = null;
  private Analyzer.Result activeSummary = null;
  private boolean summaryLoading = false;
  private String summaryError = null;
  private int summarySeq = 0;
  private boolean summaryExpanded = true;
  private static final int[] SENDER_COLORS = {
      0xFF0E6B53, 0xFF1F7A8C, 0xFF9A732C, 0xFF7A5EA8,
      0xFFB3541E, 0xFF2F6F9F, 0xFF8C3B5A, 0xFF4F7A28
  };
  private String currentMarkdown = "";
  private UpdateChecker.Info updateInfo;
  private boolean updateChecking = false;
  private long updateDownloadId = -1;
  private boolean updateDownloading = false;
  private BroadcastReceiver updateReceiver;
  private String pendingUpdateUrl = null;
  private String pendingUpdateVersion = null;

  private Spinner spPeriod;
  private Spinner spGroup;
  private List<Db.Group> reportGroups = new ArrayList<Db.Group>();
  private LinearLayout viewerCard;
  private TextView reportTitle;
  private TextView reportPath;
  private TextView reportView;
  private LinearLayout reportActions;
  private LinearLayout savedListBox;

  private CheckBox cbHourly;
  private CheckBox cbDaily;
  private CheckBox cbMonthly;
  private CheckBox cbLlm;
  private EditText etDailyTime;
  private EditText etMonthlyDay;
  private EditText etMonthlyTime;
  private Spinner spMode;
  private EditText etInclude;
  private EditText etExclude;
  private EditText etBaseUrl;
  private EditText etApiKey;
  private EditText etModel;

  @Override
  protected void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    try {
      getWindow().setStatusBarColor(Ui.BG);
      getWindow().setNavigationBarColor(Ui.BG);
    } catch (Exception ignored) {}
    NotificationHelper.ensureChannel(this);
    registerUpdateReceiver();
    buildRoot();
    showTab(0, false);
    handleIntent(getIntent());
    if (Build.VERSION.SDK_INT >= 33
        && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
      try {
        requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, REQ_NOTIF);
      } catch (Exception ignored) {}
    }
    ReportAlarmReceiver.schedule(this);
    startUpdateCheck(false);
    final Context app = getApplicationContext();
    new Thread(new Runnable() {
      public void run() {
        try {
          Reporter.checkDue(app);
        } catch (Exception ignored) {}
      }
    }).start();
  }

  @Override
  protected void onNewIntent(Intent intent) {
    super.onNewIntent(intent);
    setIntent(intent);
    handleIntent(intent);
  }

  @Override
  protected void onResume() {
    super.onResume();
    if (pendingUpdateUrl != null) {
      boolean allowed = true;
      if (Build.VERSION.SDK_INT >= 26) {
        try { allowed = getPackageManager().canRequestPackageInstalls(); } catch (Exception ignored) {}
      }
      if (allowed) {
        String u = pendingUpdateUrl;
        String v = pendingUpdateVersion;
        pendingUpdateUrl = null;
        pendingUpdateVersion = null;
        startApkUpdate(u, v);
      }
    }
    if (activeTab != 4) rebuildContent(activeTab);
  }

  @Override
  protected void onDestroy() {
    try {
      if (updateReceiver != null) unregisterReceiver(updateReceiver);
    } catch (Exception ignored) {}
    super.onDestroy();
  }

  private void registerUpdateReceiver() {
    try {
      updateReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
          try {
            long id = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1);
            if (id < 0 || id != updateDownloadId) return;
            DownloadManager dm = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
            if (dm == null) return;
            boolean ok = false;
            Cursor c = dm.query(new DownloadManager.Query().setFilterById(id));
            if (c != null) {
              try {
                if (c.moveToFirst()) {
                  int idx = c.getColumnIndex(DownloadManager.COLUMN_STATUS);
                  if (idx >= 0) ok = c.getInt(idx) == DownloadManager.STATUS_SUCCESSFUL;
                }
              } catch (Exception ignored) {
              } finally {
                try { c.close(); } catch (Exception ignored) {}
              }
            }
            updateDownloading = false;
            if (ok) {
              Uri uri = dm.getUriForDownloadedFile(id);
              if (uri != null) launchApkInstall(uri);
              else Toast.makeText(MainActivity.this, "تعذر فتح ملف التحديث", Toast.LENGTH_SHORT).show();
            } else {
              Toast.makeText(MainActivity.this, "تعذر تنزيل التحديث، حاول مرة أخرى", Toast.LENGTH_LONG).show();
            }
            if (activeTab == 4) rebuildContent(4);
          } catch (Exception ignored) {}
        }
      };
      IntentFilter filter = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
      if (Build.VERSION.SDK_INT >= 33) registerReceiver(updateReceiver, filter, Context.RECEIVER_EXPORTED);
      else registerReceiver(updateReceiver, filter);
    } catch (Exception ignored) {}
  }

  private void startApkUpdate(String url, String latest) {
    String dl = (url == null || !url.startsWith("https://github.com/")) ? UpdateChecker.LATEST_APK_URL : url;
    if (Build.VERSION.SDK_INT >= 26) {
      boolean allowed = true;
      try { allowed = getPackageManager().canRequestPackageInstalls(); } catch (Exception ignored) {}
      if (!allowed) {
        pendingUpdateUrl = dl;
        pendingUpdateVersion = latest;
        Toast.makeText(this, "اسمح للتطبيق بتثبيت التطبيقات ثم ارجع للتطبيق ليبدأ التحديث", Toast.LENGTH_LONG).show();
        try {
          Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
              Uri.parse("package:" + getPackageName()));
          startActivity(i);
        } catch (Exception e) {
          try {
            startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES));
          } catch (Exception ignored) {}
        }
        return;
      }
    }
    try {
      DownloadManager dm = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
      if (dm == null) {
        openUrl(dl);
        return;
      }
      DownloadManager.Request req = new DownloadManager.Request(Uri.parse(dl));
      String title = "تحديث مراقب مجموعات واتساب" + ((latest != null && !latest.isEmpty()) ? " v" + latest : "");
      req.setTitle(title);
      req.setDescription("جارٍ تنزيل التحديث داخل التطبيق…");
      req.setMimeType("application/vnd.android.package-archive");
      req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
      req.setDestinationInExternalFilesDir(this, Environment.DIRECTORY_DOWNLOADS, "WGMonitor-update.apk");
      updateDownloadId = dm.enqueue(req);
      updateDownloading = true;
      Toast.makeText(this, "جارٍ تنزيل التحديث… سيُفتح المثبّت تلقائياً عند الانتهاء", Toast.LENGTH_LONG).show();
      if (activeTab == 4) rebuildContent(4);
    } catch (Exception e) {
      Toast.makeText(this, "تعذر بدء تنزيل التحديث", Toast.LENGTH_SHORT).show();
    }
  }

  private void launchApkInstall(Uri uri) {
    try {
      Intent i = new Intent(Intent.ACTION_VIEW);
      i.setDataAndType(uri, "application/vnd.android.package-archive");
      i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
      startActivity(i);
    } catch (Exception e) {
      Toast.makeText(this, "تعذر فتح مثبّت الحزمة", Toast.LENGTH_SHORT).show();
    }
  }

  @Override
  public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
    super.onRequestPermissionsResult(requestCode, permissions, grantResults);
    if (requestCode == REQ_NOTIF && activeTab == 0) rebuildContent(0);
  }

  private void handleIntent(Intent intent) {
    if (intent == null) return;
    long reportId = intent.getLongExtra("open_report", -1);
    String tab = intent.getStringExtra("open_tab");
    if (reportId <= 0 && tab == null) return;
    if (reportId > 0) selectedReportId = reportId;
    if ("reports".equals(tab) || reportId > 0) {
      showTab(3, false);
    } else if ("chats".equals(tab)) {
      showTab(1, false);
    } else if ("groups".equals(tab)) {
      showTab(2, false);
    } else if ("home".equals(tab)) {
      showTab(0, false);
    }
    intent.removeExtra("open_report");
    intent.removeExtra("open_tab");
  }

  private LinearLayout.LayoutParams lpMatchTop(int topDp) {
    LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
    lp.topMargin = Ui.dp(this, topDp);
    return lp;
  }

  private void buildRoot() {
    scroll = new ScrollView(this);
    scroll.setBackgroundColor(Ui.BG);
    scroll.setFillViewport(true);
    scroll.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);

    LinearLayout page = new LinearLayout(this);
    page.setOrientation(LinearLayout.VERTICAL);
    page.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
    int pad = Ui.dp(this, 14);
    page.setPadding(pad, pad, pad, Ui.dp(this, 28));

    LinearLayout header = new LinearLayout(this);
    header.setOrientation(LinearLayout.HORIZONTAL);
    header.setGravity(Gravity.CENTER_VERTICAL);
    ImageView icon = new ImageView(this);
    icon.setImageResource(R.mipmap.ic_launcher);
    int iconSize = Ui.dp(this, 42);
    header.addView(icon, new LinearLayout.LayoutParams(iconSize, iconSize));

    LinearLayout titles = new LinearLayout(this);
    titles.setOrientation(LinearLayout.VERTICAL);
    titles.addView(Ui.text(this, "مراقب مجموعات واتساب", 19f, Ui.TEXT, true));
    titles.addView(Ui.text(this, "تحليل المشاكل وتقارير دورية", 12f, Ui.MUTED, false));
    LinearLayout.LayoutParams titlesLp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
    titlesLp.setMargins(Ui.dp(this, 6), 0, Ui.dp(this, 10), 0);
    header.addView(titles, titlesLp);

    Button refresh = Ui.ghostButton(this, "تحديث");
    refresh.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
    refresh.setPadding(Ui.dp(this, 12), Ui.dp(this, 8), Ui.dp(this, 12), Ui.dp(this, 8));
    refresh.setOnClickListener(new View.OnClickListener() {
      public void onClick(View v) {
        rebuildContent(activeTab);
      }
    });
    header.addView(refresh, Ui.wrap());
    page.addView(header, Ui.match());

    LinearLayout tabsBar = new LinearLayout(this);
    tabsBar.setOrientation(LinearLayout.HORIZONTAL);
    tabsBar.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
    tabsBar.setBackground(Ui.rounded(this, 50, 0xB3FFFFFF, 0xCCFFFFFF, 1));
    int tp = Ui.dp(this, 4);
    tabsBar.setPadding(tp, tp, tp, tp);
    for (int i = 0; i < tabViews.length; i++) {
      final int idx = i;
      TextView tv = Ui.text(this, TAB_TITLES[i], 12.5f, Ui.TEXT_SOFT, true);
      tv.setGravity(Gravity.CENTER);
      tv.setPadding(Ui.dp(this, 2), Ui.dp(this, 8), Ui.dp(this, 2), Ui.dp(this, 8));
      tv.setOnClickListener(new View.OnClickListener() {
        public void onClick(View v) {
          showTab(idx, true);
        }
      });
      tabsBar.addView(tv, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
      tabViews[i] = tv;
    }
    page.addView(tabsBar, lpMatchTop(12));

    content = new LinearLayout(this);
    content.setOrientation(LinearLayout.VERTICAL);
    content.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
    page.addView(content, lpMatchTop(12));

    scroll.addView(page, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
    setContentView(scroll);
  }

  private void updateTabs() {
    for (int i = 0; i < tabViews.length; i++) {
      TextView tv = tabViews[i];
      if (tv == null) continue;
      if (i == activeTab) {
        tv.setBackground(Ui.rounded(this, 50, Ui.WHITE, Ui.BORDER, 1));
        tv.setTextColor(Ui.EMERALD);
      } else {
        tv.setBackground(null);
        tv.setTextColor(Ui.TEXT_SOFT);
      }
    }
  }

  private void showTab(int tab, boolean resetScroll) {
    if (tab < 0 || tab >= TAB_TITLES.length) tab = 0;
    activeTab = tab;
    updateTabs();
    rebuildContent(tab);
    if (resetScroll) {
      scroll.post(new Runnable() {
        public void run() {
          scroll.scrollTo(0, 0);
        }
      });
    }
  }

  private void rebuildContent(int tab) {
    if (content == null) return;
    content.removeAllViews();
    if (tab == 0) buildHome();
    else if (tab == 1) buildChats();
    else if (tab == 2) buildGroups();
    else if (tab == 3) buildReports();
    else buildSettings();
  }

  private boolean isNotificationAccessEnabled() {
    try {
      String enabled = Settings.Secure.getString(getContentResolver(), "enabled_notification_listeners");
      if (enabled == null || enabled.isEmpty()) return false;
      String prefix = getPackageName() + "/";
      for (String part : enabled.split(":")) {
        if (part.startsWith(prefix)) return true;
      }
    } catch (Exception ignored) {}
    return false;
  }

  private long todayStart() {
    Calendar c = Calendar.getInstance();
    c.set(Calendar.HOUR_OF_DAY, 0);
    c.set(Calendar.MINUTE, 0);
    c.set(Calendar.SECOND, 0);
    c.set(Calendar.MILLISECOND, 0);
    return c.getTimeInMillis();
  }

  private LinearLayout statCard(String label, String value) {
    LinearLayout c = new LinearLayout(this);
    c.setOrientation(LinearLayout.VERTICAL);
    c.setBackground(Ui.rounded(this, 18, Ui.WHITE, Ui.BORDER, 1));
    int p = Ui.dp(this, 14);
    c.setPadding(p, p, p, p);
    c.addView(Ui.text(this, value, 22f, Ui.EMERALD, true));
    c.addView(Ui.text(this, label, 12f, Ui.MUTED, false), lpMatchTop(2));
    return c;
  }

  private LinearLayout summaryRow(String label, String value, boolean on) {
    LinearLayout row = new LinearLayout(this);
    row.setOrientation(LinearLayout.HORIZONTAL);
    row.setGravity(Gravity.CENTER_VERTICAL);
    row.addView(Ui.text(this, label, 13f, Ui.TEXT_SOFT, false),
        new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
    row.addView(Ui.pill(this, value, on ? Ui.MINT : 0xFFEFEFEC, on ? Ui.EMERALD : Ui.MUTED));
    return row;
  }

  private void buildHome() {
    boolean enabled = isNotificationAccessEnabled();
    if (enabled) {
      LinearLayout panel = new LinearLayout(this);
      panel.setOrientation(LinearLayout.VERTICAL);
      panel.setBackground(Ui.gradient(this, 22, 0xFF0E6B53, 0xFF0B3C31));
      int p = Ui.dp(this, 18);
      panel.setPadding(p, p, p, p);

      LinearLayout row = new LinearLayout(this);
      row.setOrientation(LinearLayout.HORIZONTAL);
      row.setGravity(Gravity.CENTER_VERTICAL);
      TextView check = Ui.text(this, "✓", 15f, Ui.EMERALD, true);
      check.setGravity(Gravity.CENTER);
      int cs = Ui.dp(this, 28);
      check.setBackground(Ui.rounded(this, 50, Ui.WHITE, 0, 0));
      row.addView(check, new LinearLayout.LayoutParams(cs, cs));
      LinearLayout.LayoutParams tlp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
      tlp.setMargins(0, 0, Ui.dp(this, 10), 0);
      row.addView(Ui.text(this, "المراقبة مفعّلة", 16f, Ui.WHITE, true), tlp);
      panel.addView(row);
      panel.addView(Ui.text(this,
          "يستقبل التطبيق إشعارات مجموعات واتساب ويحفظها محلياً على الجهاز، ثم يحللها عند إنشاء التقارير.",
          12.5f, 0xFFD7E6E1, false), lpMatchTop(10));
      content.addView(panel, Ui.match());
    } else {
      LinearLayout card = Ui.card(this);
      card.setBackground(Ui.rounded(this, 22, Ui.GOLD_SOFT, 0, 0));
      card.addView(Ui.text(this, "السماح بقراءة الإشعارات مطلوب", 15.5f, Ui.GOLD_TEXT, true));
      card.addView(Ui.text(this,
          "لمنح الإذن: الإعدادات ← الإشعارات ← الوصول إلى الإشعارات ← فعّل «مراقب مجموعات واتساب»، ثم عُد إلى التطبيق واضغط تحديث.",
          13f, Ui.TEXT_SOFT, false), lpMatchTop(8));
      Button open = Ui.primaryButton(this, "فتح إعدادات الوصول إلى الإشعارات");
      open.setOnClickListener(new View.OnClickListener() {
        public void onClick(View v) {
          try {
            startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));
          } catch (Exception e) {
            Toast.makeText(MainActivity.this, "تعذر فتح الإعدادات: " + e.getMessage(), Toast.LENGTH_SHORT).show();
          }
        }
      });
      card.addView(open, lpMatchTop(12));
      content.addView(card, Ui.match());
    }

    Db.Stats st = Db.get(this).getStats(todayStart());
    int gap = Ui.dp(this, 10);
    LinearLayout grid1 = new LinearLayout(this);
    grid1.setOrientation(LinearLayout.HORIZONTAL);
    grid1.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
    LinearLayout.LayoutParams c1 = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
    c1.setMargins(gap, 0, 0, 0);
    grid1.addView(statCard("إجمالي الرسائل", String.valueOf(st.totalMessages)), c1);
    grid1.addView(statCard("رسائل اليوم", String.valueOf(st.todayMessages)),
        new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
    content.addView(grid1, lpMatchTop(12));

    LinearLayout grid2 = new LinearLayout(this);
    grid2.setOrientation(LinearLayout.HORIZONTAL);
    grid2.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
    LinearLayout.LayoutParams c2 = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
    c2.setMargins(gap, 0, 0, 0);
    grid2.addView(statCard("المجموعات", String.valueOf(st.groupsWithMessages)), c2);
    grid2.addView(statCard("التقارير", String.valueOf(st.reportCount)),
        new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
    content.addView(grid2, lpMatchTop(10));

    Prefs prefs = Prefs.get(this);
    String daily = prefs.dailyEnabled()
        ? "مفعّل — " + SchedulePlanner.normHHMM(prefs.dailyTime(), "21:00") : "متوقف";
    String monthly = prefs.monthlyEnabled()
        ? "يوم " + prefs.monthlyDay() + " — " + SchedulePlanner.normHHMM(prefs.monthlyTime(), "09:00") : "متوقف";
    LinearLayout sch = Ui.card(this);
    sch.addView(Ui.text(this, "الجدول الحالي", 15f, Ui.TEXT, true));
    sch.addView(summaryRow("تقرير كل ساعة", prefs.hourlyEnabled() ? "مفعّل" : "متوقف", prefs.hourlyEnabled()), lpMatchTop(10));
    sch.addView(summaryRow("التقرير اليومي", daily, prefs.dailyEnabled()), lpMatchTop(8));
    sch.addView(summaryRow("التقرير الشهري", monthly, prefs.monthlyEnabled()), lpMatchTop(8));
    sch.addView(Ui.text(this, "تُنشأ التقارير المجدولة تلقائياً في الخلفية ويصلك إشعار عند جاهزيتها.",
        11.5f, Ui.MUTED, false), lpMatchTop(10));
    content.addView(sch, lpMatchTop(12));

    content.addView(buildUpdateSection(), lpMatchTop(12));
  }

  private String appVersionName() {
    try {
      String v = getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
      return v == null ? "" : v;
    } catch (Exception e) {
      return "";
    }
  }

  private void openUrl(String url) {
    if (url == null || url.isEmpty()) return;
    try {
      startActivity(new Intent(Intent.ACTION_VIEW, android.net.Uri.parse(url)));
    } catch (Exception e) {
      Toast.makeText(this, "تعذر فتح الرابط", Toast.LENGTH_SHORT).show();
    }
  }

  private void startUpdateCheck(final boolean manual) {
    if (updateChecking) return;
    updateChecking = true;
    if (activeTab == 0) rebuildContent(0);
    final Context app = getApplicationContext();
    new Thread(new Runnable() {
      public void run() {
        final UpdateChecker.Info info = UpdateChecker.check(app);
        runOnUiThread(new Runnable() {
          public void run() {
            updateChecking = false;
            updateInfo = info;
            if (!manual && info.hasUpdate) {
              Prefs prefs = Prefs.get(MainActivity.this);
              String notified = prefs.getState("update.notified");
              if (!info.latest.equals(notified)) {
                NotificationHelper.notifyUpdate(MainActivity.this, info.latest, info.downloadUrl);
                prefs.setState("update.notified", info.latest);
              }
            }
            if (activeTab == 0) rebuildContent(0);
            if (manual) {
              String msg;
              if (info.hasUpdate) msg = "يتوفر إصدار جديد v" + info.latest;
              else if (info.error != null && !info.error.isEmpty()) msg = "تعذر التحقق من التحديثات: " + info.error;
              else msg = "أنت تستخدم أحدث إصدار (v" + info.current + ")";
              Toast.makeText(MainActivity.this, msg, Toast.LENGTH_LONG).show();
            }
          }
        });
      }
    }).start();
  }

  private View buildUpdateSection() {
    String current = (updateInfo != null && updateInfo.current != null && !updateInfo.current.isEmpty())
        ? updateInfo.current : appVersionName();
    if (updateInfo != null && updateInfo.hasUpdate) {
      LinearLayout panel = new LinearLayout(this);
      panel.setOrientation(LinearLayout.VERTICAL);
      panel.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
      panel.setBackground(Ui.gradient(this, 22, 0xFF0E6B53, 0xFF0B3C31));
      int p = Ui.dp(this, 18);
      panel.setPadding(p, p, p, p);
      panel.addView(Ui.text(this, "يتوفر تحديث جديد", 16f, Ui.WHITE, true));
      panel.addView(Ui.text(this, "الإصدار الجديد: v" + updateInfo.latest + " — لديك: v" + current,
          12.5f, 0xFFD7E6E1, false), lpMatchTop(6));
      if (updateInfo.notes != null && !updateInfo.notes.trim().isEmpty()) {
        panel.addView(Ui.text(this, Analyzer.snippet(updateInfo.notes, 180), 12f, 0xFFD7E6E1, false), lpMatchTop(6));
      }
      final String dl = (updateInfo.downloadUrl == null || updateInfo.downloadUrl.isEmpty())
          ? UpdateChecker.LATEST_APK_URL : updateInfo.downloadUrl;
      final String rel = (updateInfo.releaseUrl == null || updateInfo.releaseUrl.isEmpty())
          ? UpdateChecker.RELEASES_URL : updateInfo.releaseUrl;
      LinearLayout row = new LinearLayout(this);
      row.setOrientation(LinearLayout.HORIZONTAL);
      row.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
      final String latestVer = updateInfo.latest;
      Button download = Ui.ghostButton(this, updateDownloading ? "جارٍ تنزيل التحديث…" : "تحديث الآن");
      download.setEnabled(!updateDownloading);
      download.setOnClickListener(new View.OnClickListener() {
        public void onClick(View v) {
          startApkUpdate(dl, latestVer);
        }
      });
      Button page = Ui.ghostButton(this, "صفحة الإصدار");
      page.setOnClickListener(new View.OnClickListener() {
        public void onClick(View v) {
          openUrl(rel);
        }
      });
      download.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
      page.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
      LinearLayout.LayoutParams b1 = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
      b1.setMargins(Ui.dp(this, 8), 0, 0, 0);
      row.addView(download, b1);
      row.addView(page, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
      panel.addView(row, lpMatchTop(12));
      return panel;
    }
    LinearLayout card = Ui.card(this);
    card.addView(Ui.text(this, "التحديثات", 15f, Ui.TEXT, true));
    String status;
    if (updateChecking) {
      status = "جارٍ التحقق من وجود تحديث…";
    } else if (updateInfo != null && updateInfo.error != null && !updateInfo.error.isEmpty()) {
      status = "تعذر التحقق من التحديثات: " + updateInfo.error;
    } else if (updateInfo != null) {
      status = "أنت تستخدم أحدث إصدار (v" + current + ").";
    } else {
      status = "الإصدار الحالي: v" + current;
    }
    card.addView(Ui.text(this, status, 12.5f, Ui.MUTED, false), lpMatchTop(6));
    if (!updateChecking) {
      Button check = Ui.ghostButton(this, "التحقق من وجود تحديث");
      check.setOnClickListener(new View.OnClickListener() {
        public void onClick(View v) {
          startUpdateCheck(true);
        }
      });
      card.addView(check, lpMatchTop(12));
    }
    return card;
  }

  private int senderColor(String name) {
    if (name == null || name.isEmpty()) return Ui.EMERALD;
    return SENDER_COLORS[Math.floorMod(name.hashCode(), SENDER_COLORS.length)];
  }

  private int avatarColor(String name) {
    int h = name == null ? 0 : Math.floorMod(name.hashCode(), 8);
    return SENDER_COLORS[h];
  }

  private String initialOf(String name) {
    if (name == null) return "#";
    String t = name.trim();
    if (t.isEmpty()) return "#";
    return t.substring(0, 1).toUpperCase();
  }

  private void buildChats() {
    Db db = Db.get(this);
    List<Db.Group> convs = db.listConversations();

    Db.Group current = null;
    if (activeChatJid != null) {
      for (Db.Group g : convs) {
        if (activeChatJid.equals(g.jid)) {
          current = g;
          break;
        }
      }
      if (current == null) activeChatJid = null;
    }

    if (current != null) {
      buildChatThread(db, current);
      return;
    }

    LinearLayout head = new LinearLayout(this);
    head.setOrientation(LinearLayout.HORIZONTAL);
    head.setGravity(Gravity.CENTER_VERTICAL);
    head.addView(Ui.text(this, "المحادثات", 17f, Ui.TEXT, true),
        new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
    head.addView(Ui.pill(this, convs.size() + " محادثة", Ui.EMERALD_SOFT, Ui.EMERALD));
    content.addView(head, Ui.match());

    if (convs.isEmpty()) {
      LinearLayout empty = Ui.card(this);
      empty.addView(Ui.text(this, "لا توجد رسائل محفوظة بعد", 15f, Ui.TEXT, true));
      empty.addView(Ui.text(this,
          "فعّل الوصول إلى الإشعارات واترك التطبيق يعمل؛ ستظهر هنا كل مجموعة تصل منها رسائل مع نص الرسائل.",
          13f, Ui.MUTED, false), lpMatchTop(6));
      content.addView(empty, lpMatchTop(12));
      return;
    }

    content.addView(Ui.text(this, "اضغط على أي محادثة لعرض رسائلها المحفوظة.",
        11.5f, Ui.MUTED, false), lpMatchTop(8));

    for (int i = 0; i < convs.size(); i++) {
      final Db.Group g = convs.get(i);
      LinearLayout card = Ui.card(this);
      LinearLayout row = new LinearLayout(this);
      row.setOrientation(LinearLayout.HORIZONTAL);
      row.setGravity(Gravity.CENTER_VERTICAL);

      String avName = g.name == null || g.name.isEmpty() ? g.jid : g.name;
      TextView av = Ui.text(this, initialOf(avName), 15f, Ui.WHITE, true);
      av.setGravity(Gravity.CENTER);
      av.setBackground(Ui.rounded(this, 50, avatarColor(avName), 0, 0));
      LinearLayout.LayoutParams avLp = new LinearLayout.LayoutParams(Ui.dp(this, 42), Ui.dp(this, 42));
      avLp.setMargins(0, 0, Ui.dp(this, 10), 0);
      row.addView(av, avLp);

      LinearLayout col = new LinearLayout(this);
      col.setOrientation(LinearLayout.VERTICAL);
      col.addView(Ui.text(this, g.name == null || g.name.isEmpty() ? g.jid : g.name, 14.5f, Ui.TEXT, true));
      String preview = g.lastText == null ? "" : g.lastText.replaceAll("\\s+", " ").trim();
      if (preview.length() > 90) preview = preview.substring(0, 90) + "…";
      String sender = g.lastSender == null || g.lastSender.isEmpty() ? "" : g.lastSender + ": ";
      if (!preview.isEmpty()) {
        col.addView(Ui.text(this, sender + preview, 12f, Ui.MUTED, false), lpMatchTop(3));
      }
      col.addView(Ui.text(this, SchedulePlanner.formatDateTime(g.lastMessageAt), 10.5f, Ui.HINT, false), lpMatchTop(3));
      LinearLayout.LayoutParams colLp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
      colLp.setMargins(0, 0, Ui.dp(this, 8), 0);
      row.addView(col, colLp);

      LinearLayout end = new LinearLayout(this);
      end.setOrientation(LinearLayout.VERTICAL);
      end.setGravity(Gravity.CENTER_HORIZONTAL);
      end.addView(Ui.pill(this, g.messageCount + " رسالة", Ui.MINT, Ui.EMERALD));
      end.addView(Ui.text(this, "‹", 20f, Ui.EMERALD, true), lpMatchTop(2));
      row.addView(end);
      card.addView(row, Ui.match());
      card.setOnClickListener(new View.OnClickListener() {
        public void onClick(View v) {
          activeChatJid = g.jid;
          if (activeSummaryJid == null || !activeSummaryJid.equals(g.jid)) {
            activeSummaryJid = g.jid;
            activeSummary = null;
            summaryError = null;
            summaryLoading = false;
          }
          summaryExpanded = true;
          rebuildContent(1);
          scroll.post(new Runnable() {
            public void run() {
              scroll.scrollTo(0, 0);
            }
          });
        }
      });
      content.addView(card, lpMatchTop(10));
    }
  }

  private void buildChatThread(Db db, Db.Group conv) {
    final String jid = conv.jid;
    List<Db.Message> messages = db.getGroupMessages(jid, 300);

    LinearLayout head = new LinearLayout(this);
    head.setOrientation(LinearLayout.HORIZONTAL);
    head.setGravity(Gravity.CENTER_VERTICAL);
    Button back = Ui.ghostButton(this, "‹ المحادثات");
    back.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
    back.setPadding(Ui.dp(this, 10), Ui.dp(this, 7), Ui.dp(this, 10), Ui.dp(this, 7));
    back.setOnClickListener(new View.OnClickListener() {
      public void onClick(View v) {
        activeChatJid = null;
        rebuildContent(1);
      }
    });
    head.addView(back, Ui.wrap());
    LinearLayout titleCol = new LinearLayout(this);
    titleCol.setOrientation(LinearLayout.VERTICAL);
    titleCol.addView(Ui.text(this, conv.name == null || conv.name.isEmpty() ? jid : conv.name, 15f, Ui.TEXT, true));
    titleCol.addView(Ui.text(this, messages.size() + " رسالة محفوظة · آخر رسالة "
        + SchedulePlanner.formatDateTime(conv.lastMessageAt), 11f, Ui.MUTED, false), lpMatchTop(2));
    LinearLayout.LayoutParams titleLp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
    titleLp.setMargins(Ui.dp(this, 8), 0, Ui.dp(this, 4), 0);
    head.addView(titleCol, titleLp);
    content.addView(head, Ui.match());

    HorizontalScrollView chatStrip = new HorizontalScrollView(this);
    chatStrip.setHorizontalScrollBarEnabled(false);
    LinearLayout stripRow = new LinearLayout(this);
    stripRow.setOrientation(LinearLayout.HORIZONTAL);
    List<Db.Group> allChats = db.listConversations();
    for (int ci = 0; ci < allChats.size(); ci++) {
      final Db.Group cg = allChats.get(ci);
      boolean isCurrent = cg.jid != null && cg.jid.equals(jid);
      String cgName = cg.name == null || cg.name.isEmpty() ? cg.jid : cg.name;
      TextView chip = Ui.text(this, cgName + " · " + cg.messageCount, 11.5f,
          isCurrent ? Ui.WHITE : Ui.TEXT_SOFT, isCurrent);
      chip.setSingleLine(true);
      chip.setBackground(Ui.rounded(this, 50, isCurrent ? Ui.EMERALD : Ui.WHITE,
          isCurrent ? Ui.EMERALD : Ui.BORDER, 1));
      chip.setPadding(Ui.dp(this, 12), Ui.dp(this, 6), Ui.dp(this, 12), Ui.dp(this, 6));
      LinearLayout.LayoutParams chipLp = new LinearLayout.LayoutParams(
          ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
      chipLp.setMargins(0, 0, Ui.dp(this, 6), 0);
      chip.setOnClickListener(new View.OnClickListener() {
        public void onClick(View v) {
          if (cg.jid == null || cg.jid.equals(activeChatJid)) return;
          activeChatJid = cg.jid;
          activeSummaryJid = cg.jid;
          activeSummary = null;
          summaryError = null;
          summaryLoading = false;
          summaryExpanded = true;
          rebuildContent(1);
          scroll.post(new Runnable() {
            public void run() {
              scroll.scrollTo(0, 0);
            }
          });
        }
      });
      stripRow.addView(chip, chipLp);
    }
    chatStrip.addView(stripRow);
    content.addView(chatStrip, lpMatchTop(10));

    LinearLayout sumBar = new LinearLayout(this);
    sumBar.setOrientation(LinearLayout.HORIZONTAL);
    sumBar.setGravity(Gravity.CENTER_VERTICAL);
    Button toggleSum = Ui.ghostButton(this, summaryExpanded ? "إخفاء الملخص والتقرير" : "عرض الملخص والتقرير");
    toggleSum.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f);
    toggleSum.setPadding(Ui.dp(this, 12), Ui.dp(this, 7), Ui.dp(this, 12), Ui.dp(this, 7));
    toggleSum.setOnClickListener(new View.OnClickListener() {
      public void onClick(View v) {
        summaryExpanded = !summaryExpanded;
        rebuildContent(1);
      }
    });
    sumBar.addView(toggleSum, Ui.wrap());
    content.addView(sumBar, lpMatchTop(8));

    if (summaryExpanded) {
      if (!messages.isEmpty()) ensureGroupSummary(jid);
      content.addView(buildSummaryCard(conv, messages.size()), lpMatchTop(10));
    }

    LinearLayout thread = new LinearLayout(this);
    thread.setOrientation(LinearLayout.VERTICAL);
    thread.setBackground(Ui.rounded(this, 20, 0xFFEFEAE2, Ui.BORDER, 1));
    int p = Ui.dp(this, 10);
    thread.setPadding(p, p, p, p);

    String lastDay = "";
    for (int i = 0; i < messages.size(); i++) {
      Db.Message m = messages.get(i);
      String day = SchedulePlanner.formatDate(m.timestamp);
      if (!day.equals(lastDay)) {
        lastDay = day;
        TextView dayTv = Ui.text(this, day, 11.5f, Ui.EMERALD_DEEP, true);
        dayTv.setBackground(Ui.rounded(this, 50, 0xFFDDE9E2, 0, 0));
        dayTv.setPadding(Ui.dp(this, 12), Ui.dp(this, 3), Ui.dp(this, 12), Ui.dp(this, 3));
        LinearLayout dayRow = new LinearLayout(this);
        dayRow.setGravity(Gravity.CENTER_HORIZONTAL);
        dayRow.addView(dayTv, Ui.wrap());
        thread.addView(dayRow, lpMatchTop(i == 0 ? 2 : 10));
      }
      thread.addView(chatBubble(m), lpMatchTop(6));
    }
    if (messages.isEmpty()) {
      thread.addView(Ui.text(this, "لا توجد رسائل محفوظة في هذه المحادثة.", 13f, Ui.MUTED, false));
    }

    content.addView(thread, lpMatchTop(12));
    content.addView(Ui.text(this, "تُحفظ الرسائل أثناء عمل التطبيق فقط؛ لا يتم عرض سجل واتساب الكامل.",
        11.5f, Ui.MUTED, false), lpMatchTop(10));
  }

  private void ensureGroupSummary(final String jid) {
    if (jid == null || jid.isEmpty()) return;
    if (jid.equals(activeSummaryJid) && (summaryLoading || activeSummary != null || summaryError != null)) return;
    startGroupSummary(jid);
  }

  private void startGroupSummary(final String jid) {
    if (jid == null || jid.isEmpty()) return;
    activeSummaryJid = jid;
    activeSummary = null;
    summaryError = null;
    summaryLoading = true;
    final int seq = ++summarySeq;
    final Context app = getApplicationContext();
    new Thread(new Runnable() {
      public void run() {
        Analyzer.Result res = null;
        String err = null;
        try {
          res = Reporter.summarizeGroup(app, jid);
          if (res == null) err = "لا توجد رسائل محفوظة في هذه المجموعة بعد. اترك التطبيق يعمل ليستقبل الرسائل ثم أعد المحاولة.";
        } catch (Exception e) {
          err = e.getMessage() != null ? e.getMessage() : e.toString();
        }
        final Analyzer.Result fres = res;
        final String ferr = err;
        runOnUiThread(new Runnable() {
          public void run() {
            if (seq != summarySeq || activeSummaryJid == null || !activeSummaryJid.equals(jid)) return;
            summaryLoading = false;
            activeSummary = fres;
            summaryError = ferr;
            if (activeChatJid != null && activeChatJid.equals(jid) && activeTab == 1) rebuildContent(1);
          }
        });
      }
    }).start();
  }

  private void addSummaryBullets(LinearLayout parent, String title, List<String> items) {
    if (items == null || items.isEmpty()) return;
    parent.addView(Ui.text(this, title, 12.5f, 0xFFF0D48A, true), lpMatchTop(10));
    for (String item : items) {
      if (item == null || item.trim().isEmpty()) continue;
      TextView tv = Ui.text(this, "• " + item, 12.5f, 0xFFEEF8F4, false);
      tv.setLineSpacing(Ui.dp(this, 2), 1f);
      parent.addView(tv, lpMatchTop(4));
    }
  }

  private View buildSummaryCard(final Db.Group conv, final int messageCount) {
    final String jid = conv.jid;
    boolean active = activeSummaryJid != null && activeSummaryJid.equals(jid);
    int p = Ui.dp(this, 16);

    if (active && summaryLoading) {
      LinearLayout card = new LinearLayout(this);
      card.setOrientation(LinearLayout.VERTICAL);
      card.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
      card.setBackground(Ui.gradient(this, 20, 0xFF0E6B53, 0xFF0B3C31));
      card.setPadding(p, p, p, p);
      card.addView(Ui.text(this, "ملخص المحادثة", 15.5f, Ui.WHITE, true));
      card.addView(Ui.text(this, "جارٍ قراءة الرسائل وتلخيص المحادثة…", 12.5f, 0xFFD7E6E1, false), lpMatchTop(6));
      return card;
    }

    if (active && activeSummary != null) {
      final Analyzer.Result a = activeSummary;
      LinearLayout card = new LinearLayout(this);
      card.setOrientation(LinearLayout.VERTICAL);
      card.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
      card.setBackground(Ui.gradient(this, 20, 0xFF0E6B53, 0xFF0B3C31));
      card.setPadding(p, p, p, p);

      LinearLayout headRow = new LinearLayout(this);
      headRow.setOrientation(LinearLayout.HORIZONTAL);
      headRow.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
      headRow.setGravity(Gravity.CENTER_VERTICAL);
      TextView headTitle = Ui.text(this, "ملخص المحادثة", 15.5f, Ui.WHITE, true);
      LinearLayout.LayoutParams titleLp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
      headRow.addView(headTitle, titleLp);
      boolean isLlm = "llm".equals(a.provider);
      String badgeText = isLlm ? ("ذكاء اصطناعي" + (a.model != null && !a.model.isEmpty() ? " · " + a.model : "")) : "تحليل محلي";
      TextView badge = Ui.text(this, badgeText, 10.5f, isLlm ? 0xFF4A3606 : 0xFFE7F5EF, true);
      badge.setBackground(Ui.rounded(this, 50, isLlm ? 0xFFF0D48A : 0x33FFFFFF, 0, 0));
      badge.setPadding(Ui.dp(this, 9), Ui.dp(this, 3), Ui.dp(this, 9), Ui.dp(this, 3));
      headRow.addView(badge, Ui.wrap());
      card.addView(headRow, Ui.match());

      TextView sumTv = Ui.text(this, a.summary == null ? "" : a.summary, 13.5f, 0xFFF2FAF7, false);
      sumTv.setTextIsSelectable(true);
      sumTv.setLineSpacing(Ui.dp(this, 3), 1f);
      card.addView(sumTv, lpMatchTop(9));

      if (a.topics != null && !a.topics.isEmpty()) {
        StringBuilder tb = new StringBuilder("الموضوعات الأبرز: ");
        for (int i = 0; i < a.topics.size(); i++) {
          if (i > 0) tb.append("، ");
          tb.append(a.topics.get(i));
        }
        card.addView(Ui.text(this, tb.toString(), 11.5f, 0xFFCFE5DD, false), lpMatchTop(7));
      }

      Analyzer.Stats st = a.stats;
      if (st != null) {
        int total = st.total > 0 ? st.total : messageCount;
        card.addView(Ui.text(this, total + " رسالة · " + st.participants + " مشارك · " + st.mediaCount + " مرفق",
            11.5f, 0xFFD7E6E1, false), lpMatchTop(6));
      }

      if (a.llmError != null && !a.llmError.isEmpty()) {
        card.addView(Ui.text(this, "تعذر التحليل بالذكاء الاصطناعي (" + a.llmError + ")، وتم استخدام التحليل المحلي.",
            11f, 0xFFD7E6E1, false), lpMatchTop(6));
      }

      addSummaryBullets(card, "أبرز النقاط والقرارات", a.highlights);

      if (a.problems != null && !a.problems.isEmpty()) {
        card.addView(Ui.text(this, "المشاكل والصعوبات", 12.5f, 0xFFF0D48A, true), lpMatchTop(10));
        for (Analyzer.Problem pr : a.problems) {
          LinearLayout pb = new LinearLayout(this);
          pb.setOrientation(LinearLayout.VERTICAL);
          pb.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
          pb.setBackground(Ui.rounded(this, 12, 0x1FFFFFFF, 0x33FFFFFF, 1));
          int pp = Ui.dp(this, 10);
          pb.setPadding(pp, pp, pp, pp);
          pb.addView(Ui.text(this, pr.title == null ? "موضوع" : pr.title, 12.5f, Ui.WHITE, true));
          if (pr.details != null && !pr.details.isEmpty()) {
            pb.addView(Ui.text(this, pr.details, 12f, 0xFFE5F2ED, false), lpMatchTop(3));
          }
          if (pr.quotes != null && !pr.quotes.isEmpty()) {
            pb.addView(Ui.text(this, pr.quotes.get(0), 11.5f, 0xFFE6F2EE, false), lpMatchTop(3));
          }
          if (pr.suggestion != null && !pr.suggestion.isEmpty()) {
            pb.addView(Ui.text(this, "الاقتراح: " + pr.suggestion, 11.5f, 0xFFF7E6B5, false), lpMatchTop(3));
          }
          card.addView(pb, lpMatchTop(6));
        }
      }

      addSummaryBullets(card, "أسئلة وطلبات تحتاج متابعة", a.openQuestions);

      Button retry = Ui.ghostButton(this, "إعادة تلخيص");
      retry.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f);
      retry.setOnClickListener(new View.OnClickListener() {
        public void onClick(View v) {
          startGroupSummary(jid);
          rebuildContent(1);
        }
      });
      card.addView(retry, lpMatchTop(12));
      return card;
    }

    if (active && summaryError != null) {
      LinearLayout card = Ui.card(this);
      card.addView(Ui.text(this, "ملخص المحادثة", 15f, Ui.TEXT, true));
      card.addView(Ui.text(this, summaryError, 12.5f, 0xFFB23A2E, false), lpMatchTop(6));
      Button retry = Ui.ghostButton(this, "إعادة المحاولة");
      retry.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
      retry.setOnClickListener(new View.OnClickListener() {
        public void onClick(View v) {
          startGroupSummary(jid);
          rebuildContent(1);
        }
      });
      card.addView(retry, lpMatchTop(10));
      return card;
    }

    LinearLayout card = Ui.card(this);
    card.addView(Ui.text(this, "ملخص المحادثة", 15f, Ui.TEXT, true));
    if (messageCount <= 0) {
      card.addView(Ui.text(this, "لا توجد رسائل محفوظة في هذه المجموعة بعد. اترك التطبيق يعمل ليستقبل الرسائل ثم أعد المحاولة.",
          12.5f, Ui.MUTED, false), lpMatchTop(6));
    } else {
      card.addView(Ui.text(this, "احصل على ملخص ذكي لرسائل هذه المجموعة: المواضيع والأبرز والأسئلة المعلّقة.",
          12.5f, Ui.MUTED, false), lpMatchTop(6));
      Button btn = Ui.ghostButton(this, "تلخيص المحادثة");
      btn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
      btn.setOnClickListener(new View.OnClickListener() {
        public void onClick(View v) {
          startGroupSummary(jid);
          rebuildContent(1);
        }
      });
      card.addView(btn, lpMatchTop(10));
    }
    return card;
  }

  private View chatBubble(Db.Message m) {
    LinearLayout row = new LinearLayout(this);
    row.setOrientation(LinearLayout.HORIZONTAL);
    row.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
    row.setGravity(m.fromMe ? Gravity.END : Gravity.START);

    LinearLayout bubble = new LinearLayout(this);
    bubble.setOrientation(LinearLayout.VERTICAL);
    bubble.setBackground(Ui.rounded(this, 16, m.fromMe ? 0xFFD9FDD3 : Ui.WHITE,
        m.fromMe ? 0xFFC4E6BA : Ui.BORDER, 1));
    int p = Ui.dp(this, 10);
    bubble.setPadding(p, Ui.dp(this, 7), p, Ui.dp(this, 8));

    LinearLayout meta = new LinearLayout(this);
    meta.setOrientation(LinearLayout.HORIZONTAL);
    meta.setGravity(Gravity.CENTER_VERTICAL);
    String sender = m.fromMe ? "أنت" : (m.senderName == null || m.senderName.isEmpty() ? "عضو" : m.senderName);
    TextView name = Ui.text(this, sender, 11.5f, m.fromMe ? Ui.EMERALD : senderColor(sender), true);
    LinearLayout.LayoutParams nameLp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
    nameLp.setMargins(0, 0, Ui.dp(this, 10), 0);
    meta.addView(name, nameLp);
    meta.addView(Ui.text(this, SchedulePlanner.formatClock(m.timestamp), 10.5f, Ui.MUTED, false));
    bubble.addView(meta);

    TextView body = Ui.text(this, m.text == null ? "" : m.text, 13.5f, Ui.TEXT_SOFT, false);
    body.setTextIsSelectable(true);
    bubble.addView(body, lpMatchTop(3));

    if (m.mediaType != null && !m.mediaType.isEmpty()) {
      TextView media = Ui.text(this, mediaLabel(m.mediaType), 10.5f, Ui.GOLD_TEXT, true);
      media.setBackground(Ui.rounded(this, 50, Ui.GOLD_SOFT, 0, 0));
      media.setPadding(Ui.dp(this, 8), Ui.dp(this, 2), Ui.dp(this, 8), Ui.dp(this, 2));
      bubble.addView(media, lpMatchTop(4));
    }

    LinearLayout.LayoutParams bubbleLp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT,
        ViewGroup.LayoutParams.WRAP_CONTENT);
    row.addView(bubble, bubbleLp);
    return row;
  }

  private String mediaLabel(String type) {
    if ("image".equals(type)) return "صورة";
    if ("video".equals(type)) return "فيديو";
    if ("audio".equals(type)) return "رسالة صوتية";
    if ("sticker".equals(type)) return "ملصق";
    if ("document".equals(type)) return "ملف";
    if ("location".equals(type)) return "موقع";
    if ("contact".equals(type)) return "جهة اتصال";
    return type;
  }

  private void buildGroups() {
    List<Db.Group> groups = Db.get(this).listGroups();
    LinearLayout head = new LinearLayout(this);
    head.setOrientation(LinearLayout.HORIZONTAL);
    head.setGravity(Gravity.CENTER_VERTICAL);
    head.addView(Ui.text(this, "المجموعات", 17f, Ui.TEXT, true),
        new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
    head.addView(Ui.pill(this, groups.size() + " مجموعة", Ui.EMERALD_SOFT, Ui.EMERALD));
    content.addView(head, Ui.match());

    if (groups.isEmpty()) {
      LinearLayout empty = Ui.card(this);
      empty.addView(Ui.text(this, "لا توجد مجموعات بعد", 15f, Ui.TEXT, true));
      empty.addView(Ui.text(this,
          "فعّل الوصول إلى الإشعارات وانتظر وصول رسائل من مجموعات واتساب على هذا الجهاز، وستظهر المجموعات هنا.",
          13f, Ui.MUTED, false), lpMatchTop(6));
      content.addView(empty, lpMatchTop(12));
      return;
    }

    for (int i = 0; i < groups.size(); i++) {
      final Db.Group g = groups.get(i);
      LinearLayout card = Ui.card(this);
      LinearLayout row = new LinearLayout(this);
      row.setOrientation(LinearLayout.HORIZONTAL);
      row.setGravity(Gravity.CENTER_VERTICAL);

      LinearLayout col = new LinearLayout(this);
      col.setOrientation(LinearLayout.VERTICAL);
      col.addView(Ui.text(this, g.name == null || g.name.isEmpty() ? g.jid : g.name, 14.5f, Ui.TEXT, true));
      String seen = g.lastMessageAt > 0 ? "آخر رسالة: " + SchedulePlanner.formatDateTime(g.lastMessageAt) : "لا توجد رسائل";
      col.addView(Ui.text(this, seen, 11.5f, Ui.MUTED, false), lpMatchTop(3));
      col.addView(Ui.text(this, g.jid == null ? "" : g.jid, 10.5f, Ui.HINT, false), lpMatchTop(2));
      LinearLayout.LayoutParams colLp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
      colLp.setMargins(0, 0, Ui.dp(this, 8), 0);
      row.addView(col, colLp);
      LinearLayout end = new LinearLayout(this);
      end.setOrientation(LinearLayout.VERTICAL);
      end.setGravity(Gravity.CENTER_HORIZONTAL);
      end.addView(Ui.pill(this, g.messageCount + " رسالة", Ui.GOLD_SOFT, Ui.GOLD_TEXT));
      if (g.messageCount > 0) end.addView(Ui.text(this, "‹", 20f, Ui.EMERALD, true), lpMatchTop(2));
      row.addView(end);
      card.addView(row, Ui.match());
      if (g.messageCount > 0) {
        card.setOnClickListener(new View.OnClickListener() {
          public void onClick(View v) {
            activeChatJid = g.jid;
            activeSummaryJid = g.jid;
            activeSummary = null;
            summaryError = null;
            summaryLoading = false;
            summaryExpanded = true;
            showTab(1, true);
          }
        });
      }
      content.addView(card, lpMatchTop(10));
    }
  }

  private Spinner styledSpinner(List<String> labels) {
    Spinner sp = new Spinner(this);
    ArrayAdapter<String> ad = new ArrayAdapter<String>(this, android.R.layout.simple_spinner_item, labels);
    ad.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);
    sp.setAdapter(ad);
    sp.setBackground(Ui.rounded(this, 14, Ui.WHITE, Ui.BORDER_INPUT, 1));
    sp.setPadding(Ui.dp(this, 8), Ui.dp(this, 6), Ui.dp(this, 8), Ui.dp(this, 6));
    return sp;
  }

  private void buildReports() {
    Db db = Db.get(this);
    LinearLayout gen = Ui.card(this);
    gen.addView(Ui.text(this, "إنشاء تقرير", 15f, Ui.TEXT, true));

    gen.addView(Ui.text(this, "الفترة", 12.5f, Ui.MUTED, false), lpMatchTop(12));
    List<String> periodLabels = new ArrayList<String>();
    for (String s : PERIOD_LABELS) periodLabels.add(s);
    spPeriod = styledSpinner(periodLabels);
    gen.addView(spPeriod, lpMatchTop(4));

    gen.addView(Ui.text(this, "المجموعة", 12.5f, Ui.MUTED, false), lpMatchTop(10));
    reportGroups = db.listGroups();
    List<String> groupLabels = new ArrayList<String>();
    groupLabels.add("كل المجموعات");
    for (Db.Group g : reportGroups) {
      groupLabels.add(g.name == null || g.name.isEmpty() ? g.jid : g.name);
    }
    spGroup = styledSpinner(groupLabels);
    gen.addView(spGroup, lpMatchTop(4));

    final TextView status = Ui.text(this, "", 12.5f, Ui.MUTED, false);
    final Button genBtn = Ui.primaryButton(this, "إنشاء التقرير الآن");
    gen.addView(genBtn, lpMatchTop(14));
    gen.addView(status, lpMatchTop(8));
    genBtn.setOnClickListener(new View.OnClickListener() {
      public void onClick(View v) {
        onGenerate(genBtn, status);
      }
    });
    content.addView(gen, Ui.match());

    viewerCard = Ui.card(this);
    viewerCard.setVisibility(View.GONE);
    reportTitle = Ui.text(this, "التقرير", 15f, Ui.TEXT, true);
    viewerCard.addView(reportTitle);
    reportPath = Ui.text(this, "", 11f, Ui.MUTED, false);
    viewerCard.addView(reportPath, lpMatchTop(4));
    reportView = new TextView(this);
    reportView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f);
    reportView.setTextColor(Ui.TEXT_SOFT);
    reportView.setLineSpacing(Ui.dp(this, 4), 1f);
    viewerCard.addView(reportView, lpMatchTop(12));

    reportActions = new LinearLayout(this);
    reportActions.setOrientation(LinearLayout.HORIZONTAL);
    reportActions.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
    Button copyBtn = Ui.ghostButton(this, "نسخ التقرير");
    Button shareBtn = Ui.primaryButton(this, "مشاركة");
    copyBtn.setOnClickListener(new View.OnClickListener() {
      public void onClick(View v) {
        copyCurrentReport();
      }
    });
    shareBtn.setOnClickListener(new View.OnClickListener() {
      public void onClick(View v) {
        shareCurrentReport();
      }
    });
    copyBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
    shareBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
    copyBtn.setPadding(Ui.dp(this, 8), Ui.dp(this, 9), Ui.dp(this, 8), Ui.dp(this, 9));
    shareBtn.setPadding(Ui.dp(this, 8), Ui.dp(this, 9), Ui.dp(this, 8), Ui.dp(this, 9));
    LinearLayout.LayoutParams a1 = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
    a1.setMargins(Ui.dp(this, 8), 0, 0, 0);
    reportActions.addView(copyBtn, a1);
    reportActions.addView(shareBtn, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
    viewerCard.addView(reportActions, lpMatchTop(12));
    content.addView(viewerCard, lpMatchTop(12));

    content.addView(Ui.text(this, "التقارير المحفوظة", 17f, Ui.TEXT, true), lpMatchTop(18));
    savedListBox = new LinearLayout(this);
    savedListBox.setOrientation(LinearLayout.VERTICAL);
    content.addView(savedListBox, lpMatchTop(8));
    fillSavedList();
    if (selectedReportId > 0) loadReport(selectedReportId);
  }

  private void onGenerate(final Button btn, final TextView status) {
    String period = PERIOD_VALUES[Math.max(0, Math.min(PERIOD_VALUES.length - 1, spPeriod.getSelectedItemPosition()))];
    String filter = null;
    int gpos = spGroup.getSelectedItemPosition();
    if (gpos > 0 && gpos - 1 < reportGroups.size()) {
      Db.Group g = reportGroups.get(gpos - 1);
      filter = (g.name != null && !g.name.isEmpty()) ? g.name : g.jid;
    }
    btn.setEnabled(false);
    btn.setAlpha(0.6f);
    status.setText("جارٍ قراءة الرسائل وتحليلها… قد يستغرق الأمر بعض الوقت");
    final String periodValue = period;
    final String groupFilter = filter;
    final Context app = getApplicationContext();
    new Thread(new Runnable() {
      public void run() {
        try {
          final Reporter.ReportResult res = Reporter.generate(app, periodValue, false, groupFilter);
          runOnUiThread(new Runnable() {
            public void run() {
              selectedReportId = res.reportId;
              rebuildContent(3);
              Toast.makeText(MainActivity.this, "تم إنشاء التقرير", Toast.LENGTH_SHORT).show();
            }
          });
        } catch (final Exception e) {
          runOnUiThread(new Runnable() {
            public void run() {
              btn.setEnabled(true);
              btn.setAlpha(1f);
              String msg = e.getMessage() == null ? e.toString() : e.getMessage();
              status.setText("تعذر إنشاء التقرير: " + msg);
            }
          });
        }
      }
    }).start();
  }

  private void fillSavedList() {
    if (savedListBox == null) return;
    savedListBox.removeAllViews();
    List<Db.ReportRow> rows = Db.get(this).listReports(20);
    if (rows.isEmpty()) {
      savedListBox.addView(Ui.text(this, "لا توجد تقارير بعد. أنشئ تقريراً من الأعلى أو انتظر التقرير المجدول.",
          13f, Ui.MUTED, false));
      return;
    }
    for (int i = 0; i < rows.size(); i++) {
      final Db.ReportRow r = rows.get(i);
      LinearLayout row = new LinearLayout(this);
      row.setOrientation(LinearLayout.HORIZONTAL);
      row.setGravity(Gravity.CENTER_VERTICAL);
      boolean active = r.id == selectedReportId;
      row.setBackground(Ui.rounded(this, 16, Ui.WHITE, active ? Ui.EMERALD : Ui.BORDER, active ? 2 : 1));
      int p = Ui.dp(this, 12);
      row.setPadding(p, p, p, p);
      LinearLayout col = new LinearLayout(this);
      col.setOrientation(LinearLayout.VERTICAL);
      col.addView(Ui.text(this, "تقرير " + SchedulePlanner.periodName(r.period), 14f, Ui.TEXT, true));
      col.addView(Ui.text(this, SchedulePlanner.formatDateTime(r.createdAt), 11.5f, Ui.MUTED, false), lpMatchTop(2));
      row.addView(col, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
      row.addView(Ui.text(this, "‹", 22f, Ui.EMERALD, true));
      row.setOnClickListener(new View.OnClickListener() {
        public void onClick(View v) {
          selectedReportId = r.id;
          loadReport(r.id);
          fillSavedList();
        }
      });
      savedListBox.addView(row, lpMatchTop(i == 0 ? 0 : 8));
    }
  }

  private void loadReport(long id) {
    Db.ReportRow r = Db.get(this).getReport(id);
    if (r == null || reportView == null) return;
    currentMarkdown = r.content == null ? "" : r.content;
    reportTitle.setText("تقرير " + SchedulePlanner.periodName(r.period) + " — " + SchedulePlanner.formatDateTime(r.createdAt));
    reportPath.setText("محفوظ في: " + (r.filePath == null || r.filePath.isEmpty() ? "قاعدة البيانات" : r.filePath));
    reportPath.setVisibility(r.filePath == null || r.filePath.isEmpty() ? View.GONE : View.VISIBLE);
    renderMarkdown(reportView, currentMarkdown);
    viewerCard.setVisibility(View.VISIBLE);
  }

  private void copyCurrentReport() {
    if (currentMarkdown == null || currentMarkdown.isEmpty()) return;
    try {
      ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
      if (cm != null) {
        cm.setPrimaryClip(ClipData.newPlainText("تقرير واتساب", currentMarkdown));
        Toast.makeText(this, "تم نسخ التقرير", Toast.LENGTH_SHORT).show();
      }
    } catch (Exception e) {
      Toast.makeText(this, "تعذر النسخ", Toast.LENGTH_SHORT).show();
    }
  }

  private void shareCurrentReport() {
    if (currentMarkdown == null || currentMarkdown.isEmpty()) return;
    try {
      Intent send = new Intent(Intent.ACTION_SEND);
      send.setType("text/plain");
      send.putExtra(Intent.EXTRA_SUBJECT, "تقرير واتساب");
      send.putExtra(Intent.EXTRA_TEXT, currentMarkdown);
      startActivity(Intent.createChooser(send, "مشاركة التقرير"));
    } catch (Exception e) {
      Toast.makeText(this, "تعذر المشاركة", Toast.LENGTH_SHORT).show();
    }
  }

  private void appendInline(SpannableStringBuilder sb, String text, int color, float sizeSp, boolean heading) {
    int i = 0;
    boolean bold = heading;
    while (i <= text.length()) {
      int next = text.indexOf("**", i);
      String chunk = next < 0 ? text.substring(i) : text.substring(i, next);
      if (chunk.length() > 0) {
        int start = sb.length();
        sb.append(chunk);
        if (bold) {
          sb.setSpan(new StyleSpan(Typeface.BOLD), start, sb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
          if (!heading) sb.setSpan(new ForegroundColorSpan(Ui.EMERALD_DEEP), start, sb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        }
        if (color != 0) sb.setSpan(new ForegroundColorSpan(color), start, sb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        if (sizeSp > 0) sb.setSpan(new RelativeSizeSpan(sizeSp / 13.5f), start, sb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
      }
      if (next < 0) break;
      bold = heading ? true : !bold;
      if (heading) {
        // keep heading bold across inline markers
      }
      i = next + 2;
    }
  }

  private void renderMarkdown(TextView tv, String md) {
    SpannableStringBuilder sb = new SpannableStringBuilder();
    String[] lines = md.split("\n", -1);
    for (int i = 0; i < lines.length; i++) {
      String line = lines[i];
      if (i > 0) sb.append('\n');
      if ("---".equals(line.trim())) {
        int start = sb.length();
        sb.append("──────────────");
        sb.setSpan(new ForegroundColorSpan(Ui.BORDER), start, sb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        continue;
      }
      boolean quote = false;
      if (line.startsWith("  > ")) {
        quote = true;
        line = line.substring(4);
      } else if (line.startsWith("> ")) {
        quote = true;
        line = line.substring(2);
      }
      if (line.startsWith("# ")) {
        appendInline(sb, line.substring(2).trim(), Ui.EMERALD_DEEP, 18f, true);
        continue;
      }
      if (line.startsWith("## ")) {
        appendInline(sb, line.substring(3).trim(), Ui.EMERALD, 15.5f, true);
        continue;
      }
      if (line.startsWith("### ")) {
        appendInline(sb, line.substring(4).trim(), 0xFF0C5B46, 14.5f, true);
        continue;
      }
      if (line.startsWith("- ")) {
        int dotStart = sb.length();
        sb.append("• ");
        sb.setSpan(new ForegroundColorSpan(Ui.EMERALD), dotStart, sb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        appendInline(sb, line.substring(2), quote ? Ui.GOLD_TEXT : Ui.TEXT_SOFT, 0, false);
        continue;
      }
      if (quote) {
        sb.append("‹ ");
        int qStart = sb.length();
        appendInline(sb, line, Ui.MUTED, 0, false);
        sb.setSpan(new StyleSpan(Typeface.ITALIC), qStart, sb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        continue;
      }
      if (line.length() > 2 && line.startsWith("_") && line.endsWith("_")) {
        int start = sb.length();
        sb.append(line.substring(1, line.length() - 1));
        sb.setSpan(new StyleSpan(Typeface.ITALIC), start, sb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        sb.setSpan(new ForegroundColorSpan(Ui.MUTED), start, sb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        continue;
      }
      appendInline(sb, line, Ui.TEXT_SOFT, 0, false);
    }
    tv.setText(sb);
  }

  private CheckBox checkbox(String label, boolean checked) {
    CheckBox cb = new CheckBox(this);
    cb.setText(label);
    cb.setTextColor(Ui.TEXT);
    cb.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
    cb.setChecked(checked);
    return cb;
  }

  private EditText fieldWithLabel(LinearLayout parent, String label, String hint, String value, int inputType, int topDp) {
    parent.addView(Ui.text(this, label, 12f, Ui.MUTED, false), lpMatchTop(topDp));
    EditText et = Ui.input(this, hint);
    et.setText(value == null ? "" : value);
    if (inputType != 0) et.setInputType(inputType);
    parent.addView(et, lpMatchTop(4));
    return et;
  }

  private void buildSettings() {
    Prefs prefs = Prefs.get(this);

    LinearLayout sch = Ui.card(this);
    sch.addView(Ui.text(this, "مواعيد التقارير", 15f, Ui.TEXT, true));
    cbHourly = checkbox("تقرير كل ساعة", prefs.hourlyEnabled());
    sch.addView(cbHourly, lpMatchTop(12));
    cbDaily = checkbox("تفعيل التقرير اليومي", prefs.dailyEnabled());
    sch.addView(cbDaily, lpMatchTop(10));
    etDailyTime = fieldWithLabel(sch, "وقت التقرير اليومي (نظام 24 ساعة، مثال 21:00)", "21:00", prefs.dailyTime(),
        InputType.TYPE_CLASS_TEXT, 10);

    cbMonthly = checkbox("تفعيل التقرير الشهري", prefs.monthlyEnabled());
    sch.addView(cbMonthly, lpMatchTop(10));
    int gap = Ui.dp(this, 8);
    LinearLayout mrow = new LinearLayout(this);
    mrow.setOrientation(LinearLayout.HORIZONTAL);
    mrow.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
    LinearLayout dayCol = new LinearLayout(this);
    dayCol.setOrientation(LinearLayout.VERTICAL);
    dayCol.addView(Ui.text(this, "اليوم من الشهر (1-28)", 12f, Ui.MUTED, false));
    etMonthlyDay = Ui.input(this, "1");
    etMonthlyDay.setText(String.valueOf(prefs.monthlyDay()));
    etMonthlyDay.setInputType(InputType.TYPE_CLASS_NUMBER);
    dayCol.addView(etMonthlyDay, lpMatchTop(4));
    LinearLayout timeCol = new LinearLayout(this);
    timeCol.setOrientation(LinearLayout.VERTICAL);
    timeCol.addView(Ui.text(this, "الوقت (مثال 09:00)", 12f, Ui.MUTED, false));
    etMonthlyTime = Ui.input(this, "09:00");
    etMonthlyTime.setText(prefs.monthlyTime());
    timeCol.addView(etMonthlyTime, lpMatchTop(4));
    LinearLayout.LayoutParams dayLp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
    dayLp.setMargins(gap, 0, 0, 0);
    mrow.addView(dayCol, dayLp);
    mrow.addView(timeCol, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
    sch.addView(mrow, lpMatchTop(10));
    sch.addView(Ui.text(this, "تُنشأ التقارير المجدولة تلقائياً في الخلفية ما دامت صلاحية قراءة الإشعارات ممنوحة.",
        11.5f, Ui.MUTED, false), lpMatchTop(10));
    content.addView(sch, Ui.match());

    LinearLayout gf = Ui.card(this);
    gf.addView(Ui.text(this, "تصفية المجموعات", 15f, Ui.TEXT, true));
    gf.addView(Ui.text(this, "النمط", 12f, Ui.MUTED, false), lpMatchTop(10));
    List<String> modes = new ArrayList<String>();
    for (String s : MODE_LABELS) modes.add(s);
    spMode = styledSpinner(modes);
    spMode.setSelection("include".equals(prefs.groupsMode()) ? 1 : 0);
    gf.addView(spMode, lpMatchTop(4));
    etInclude = fieldWithLabel(gf, "المجموعات المشمولة (اسم أو جزء من الاسم، سطر لكل مجموعة)",
        "مثال: مجموعة العمل", prefs.groupsInclude(),
        InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE, 10);
    etInclude.setMinLines(2);
    etInclude.setGravity(Gravity.TOP | Gravity.START);
    etExclude = fieldWithLabel(gf, "المجموعات المستثناة", "اختياري", prefs.groupsExclude(),
        InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE, 10);
    etExclude.setMinLines(2);
    etExclude.setGravity(Gravity.TOP | Gravity.START);
    content.addView(gf, lpMatchTop(12));

    LinearLayout llm = Ui.card(this);
    llm.addView(Ui.text(this, "الذكاء الاصطناعي (اختياري)", 15f, Ui.TEXT, true));
    cbLlm = checkbox("استخدام نموذج ذكاء اصطناعي للتحليل", prefs.llmEnabled());
    llm.addView(cbLlm, lpMatchTop(10));
    etBaseUrl = fieldWithLabel(llm, "رابط الخدمة المتوافقة مع OpenAI", "https://api.openai.com/v1", prefs.llmBaseUrl(),
        InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI, 10);
    etApiKey = fieldWithLabel(llm, "مفتاح API", "sk-...", prefs.llmApiKey(),
        InputType.TYPE_CLASS_TEXT, 10);
    etModel = fieldWithLabel(llm, "اسم النموذج", "gpt-4o-mini", prefs.llmModel(),
        InputType.TYPE_CLASS_TEXT, 10);
    llm.addView(Ui.text(this, "عند إيقافه أو فشل الاتصال يُستخدم التحليل المحلي بالكلمات المفتاحية تلقائياً.",
        11.5f, Ui.MUTED, false), lpMatchTop(10));
    llm.addView(Ui.text(this, "ملاحظة: تحويل الرسائل الصوتية إلى نص وتحليلها يتطلب تطبيق سطح المكتب المرتبط بواتساب؛ إشعارات أندرويد لا تتيح الوصول إلى ملف الصوت.",
        11.5f, Ui.GOLD_TEXT, false), lpMatchTop(8));
    content.addView(llm, lpMatchTop(12));

    Button save = Ui.primaryButton(this, "حفظ الإعدادات");
    save.setOnClickListener(new View.OnClickListener() {
      public void onClick(View v) {
        saveSettings();
      }
    });
    content.addView(save, lpMatchTop(14));

    LinearLayout data = Ui.card(this);
    data.addView(Ui.text(this, "بيانات التطبيق", 15f, Ui.TEXT, true));
    data.addView(Ui.text(this, "تُحفظ الرسائل والتقارير محلياً على هذا الجهاز فقط. حذف البيانات لا يمكن التراجع عنه.",
        12.5f, Ui.MUTED, false), lpMatchTop(6));
    Button del = Ui.dangerButton(this, "حذف جميع البيانات");
    del.setOnClickListener(new View.OnClickListener() {
      public void onClick(View v) {
        confirmClearData();
      }
    });
    data.addView(del, lpMatchTop(12));
    content.addView(data, lpMatchTop(12));
  }

  private void saveSettings() {
    Prefs prefs = Prefs.get(this);
    String dailyTime = SchedulePlanner.normHHMM(etDailyTime.getText().toString(), "21:00");
    String monthlyTime = SchedulePlanner.normHHMM(etMonthlyTime.getText().toString(), "09:00");
    int monthlyDay = 1;
    try {
      monthlyDay = Integer.parseInt(etMonthlyDay.getText().toString().trim());
    } catch (Exception e) {
      monthlyDay = 1;
    }
    if (monthlyDay < 1) monthlyDay = 1;
    if (monthlyDay > 28) monthlyDay = 28;
    prefs.saveSchedules(cbHourly.isChecked(), cbDaily.isChecked(), dailyTime,
        cbMonthly.isChecked(), monthlyDay, monthlyTime);
    String mode = spMode.getSelectedItemPosition() == 1 ? "include" : "all";
    prefs.saveGroups(mode, etInclude.getText().toString().trim(), etExclude.getText().toString().trim());
    prefs.saveLlm(cbLlm.isChecked(), etBaseUrl.getText().toString().trim(),
        etApiKey.getText().toString().trim(), etModel.getText().toString().trim());
    etDailyTime.setText(dailyTime);
    etMonthlyTime.setText(monthlyTime);
    etMonthlyDay.setText(String.valueOf(monthlyDay));
    ReportAlarmReceiver.schedule(this);
    Toast.makeText(this, "تم حفظ الإعدادات", Toast.LENGTH_SHORT).show();
  }

  private void confirmClearData() {
    new AlertDialog.Builder(this)
        .setTitle("حذف جميع البيانات")
        .setMessage("سيتم حذف كل الرسائل والمجموعات والتقارير المحفوظة. هل أنت متأكد؟")
        .setNegativeButton("إلغاء", null)
        .setPositiveButton("حذف", new DialogInterface.OnClickListener() {
          public void onClick(DialogInterface d, int which) {
            Db.get(MainActivity.this).clearAll();
            selectedReportId = -1;
            currentMarkdown = "";
            Toast.makeText(MainActivity.this, "تم حذف البيانات", Toast.LENGTH_SHORT).show();
            if (activeTab != 4) rebuildContent(activeTab);
          }
        })
        .show();
  }
}
