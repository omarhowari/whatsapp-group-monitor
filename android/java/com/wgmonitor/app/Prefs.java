package com.wgmonitor.app;

import android.content.Context;
import android.content.SharedPreferences;

public class Prefs {
  private final SharedPreferences sp;

  private Prefs(Context ctx) {
    sp = ctx.getApplicationContext().getSharedPreferences("wgm", Context.MODE_PRIVATE);
  }

  public static Prefs get(Context ctx) {
    return new Prefs(ctx);
  }

  public boolean hourlyEnabled() {
    return sp.getBoolean("sch.hourly.enabled", false);
  }

  public boolean dailyEnabled() {
    return sp.getBoolean("sch.daily.enabled", true);
  }

  public String dailyTime() {
    return sp.getString("sch.daily.time", "21:00");
  }

  public boolean monthlyEnabled() {
    return sp.getBoolean("sch.monthly.enabled", true);
  }

  public int monthlyDay() {
    return sp.getInt("sch.monthly.day", 1);
  }

  public String monthlyTime() {
    return sp.getString("sch.monthly.time", "09:00");
  }

  public String groupsMode() {
    return sp.getString("groups.mode", "all");
  }

  public String groupsInclude() {
    return sp.getString("groups.include", "");
  }

  public String groupsExclude() {
    return sp.getString("groups.exclude", "");
  }

  public boolean llmEnabled() {
    return sp.getBoolean("llm.enabled", true);
  }

  public String llmBaseUrl() {
    return sp.getString("llm.baseUrl", "");
  }

  public String llmApiKey() {
    return sp.getString("llm.apiKey", "");
  }

  public String llmModel() {
    return sp.getString("llm.model", "");
  }

  public void saveSchedules(boolean hourly, boolean daily, String dailyTime, boolean monthly, int monthlyDay, String monthlyTime) {
    sp.edit()
        .putBoolean("sch.hourly.enabled", hourly)
        .putBoolean("sch.daily.enabled", daily)
        .putString("sch.daily.time", dailyTime)
        .putBoolean("sch.monthly.enabled", monthly)
        .putInt("sch.monthly.day", monthlyDay)
        .putString("sch.monthly.time", monthlyTime)
        .apply();
  }

  public void saveGroups(String mode, String include, String exclude) {
    sp.edit()
        .putString("groups.mode", mode)
        .putString("groups.include", include)
        .putString("groups.exclude", exclude)
        .apply();
  }

  public void saveLlm(boolean enabled, String baseUrl, String apiKey, String model) {
    sp.edit()
        .putBoolean("llm.enabled", enabled)
        .putString("llm.baseUrl", baseUrl)
        .putString("llm.apiKey", apiKey)
        .putString("llm.model", model)
        .apply();
  }

  public String getState(String key) {
    if (!sp.contains(key)) return null;
    return sp.getString(key, null);
  }

  public void setState(String key, String value) {
    sp.edit().putString(key, value).apply();
  }

  public void resetScheduleState() {
    SharedPreferences.Editor ed = sp.edit();
    ed.remove("last:hourly");
    ed.remove("last:daily");
    ed.remove("last:monthly");
    ed.remove("scheduler.initialized");
    ed.apply();
  }
}
