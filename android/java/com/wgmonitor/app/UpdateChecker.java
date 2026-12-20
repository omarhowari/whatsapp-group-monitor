package com.wgmonitor.app;

import android.content.Context;
import android.content.pm.PackageInfo;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

public final class UpdateChecker {
  private UpdateChecker() {}

  public static final String REPO = "omarhowari/whatsapp-group-monitor";
  public static final String APK_ASSET = "WGMonitor.apk";
  public static final String RELEASES_URL = "https://github.com/" + REPO + "/releases";
  public static final String LATEST_API_URL = "https://api.github.com/repos/" + REPO + "/releases/latest";
  public static final String LATEST_APK_URL = "https://github.com/" + REPO + "/releases/latest/download/" + APK_ASSET;

  public static class Info {
    public String current = "";
    public String latest = "";
    public boolean hasUpdate = false;
    public String downloadUrl = LATEST_APK_URL;
    public String releaseUrl = RELEASES_URL;
    public String notes = "";
    public String error = "";
  }

  public static String currentVersion(Context ctx) {
    try {
      PackageInfo pi = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);
      return pi.versionName == null ? "" : pi.versionName;
    } catch (Exception e) {
      return "";
    }
  }

  public static Info check(Context ctx) {
    Info info = new Info();
    info.current = currentVersion(ctx);
    HttpURLConnection conn = null;
    try {
      URL url = new URL(LATEST_API_URL);
      conn = (HttpURLConnection) url.openConnection();
      conn.setRequestMethod("GET");
      conn.setConnectTimeout(10000);
      conn.setReadTimeout(15000);
      conn.setRequestProperty("Accept", "application/vnd.github+json");
      conn.setRequestProperty("User-Agent", "WGMonitor-Android/" + info.current);
      int code = conn.getResponseCode();
      if (code == 404) {
        info.error = "لا يوجد إصدار منشور بعد";
        return info;
      }
      if (code < 200 || code >= 300) {
        info.error = "GitHub API " + code;
        return info;
      }
      String body = readAll(conn.getInputStream());
      JSONObject data = new JSONObject(body);
      info.latest = Version.normalize(data.optString("tag_name", ""));
      String html = data.optString("html_url", "");
      if (!html.isEmpty()) info.releaseUrl = html;
      info.notes = data.optString("body", "");
      info.downloadUrl = LATEST_APK_URL;
      JSONArray assets = data.optJSONArray("assets");
      if (assets != null) {
        String firstApk = "";
        for (int i = 0; i < assets.length(); i++) {
          JSONObject a = assets.optJSONObject(i);
          if (a == null) continue;
          String name = a.optString("name", "");
          String dl = a.optString("browser_download_url", "");
          if (name.equals(APK_ASSET) && !dl.isEmpty()) {
            info.downloadUrl = dl;
            break;
          }
          if (firstApk.isEmpty() && name.toLowerCase(Locale.ROOT).endsWith(".apk") && !dl.isEmpty()) {
            firstApk = dl;
          }
        }
        if (info.downloadUrl.equals(LATEST_APK_URL) && !firstApk.isEmpty()) info.downloadUrl = firstApk;
      }
      info.hasUpdate = Version.isNewer(info.current, info.latest);
      return info;
    } catch (Exception e) {
      String m = e.getMessage();
      info.error = (m == null || m.trim().isEmpty()) ? e.toString() : m;
      return info;
    } finally {
      if (conn != null) {
        try {
          conn.disconnect();
        } catch (Exception ignored) {}
      }
    }
  }

  private static String readAll(InputStream is) throws IOException {
    if (is == null) return "";
    BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8));
    StringBuilder sb = new StringBuilder();
    String line;
    while ((line = br.readLine()) != null) sb.append(line).append('\n');
    br.close();
    return sb.toString();
  }
}
