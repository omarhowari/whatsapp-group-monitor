package com.wgmonitor.app;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.LinkedList;
import java.util.List;
import java.util.Map;
import java.util.Set;

public final class LlmClient {
  private LlmClient() {}

  private static final String SYSTEM_PROMPT = "أنت محلل محترف لمحادثات مجموعات واتساب. ستتلقى قائمة رسائل خلال فترة زمنية محددة.\n"
      + "مهمتك:\n"
      + "1) تلخيص ما دار في المجموعة في 2-4 جمل بالعربية، بحيث يفهم القارئ مضمون النقاش والمواضيع المطروحة والقرارات.\n"
      + "2) استخراج المشاكل والصعوبات الحقيقية التي طُرحت (وليس كل رسالة سلبية)، حتى لو كانت مكتوبة باللهجة العامية أو بشكل غير مباشر، مع اقتراح عملي مختصر لحل كل مشكلة.\n"
      + "3) رصد الأسئلة أو الطلبات التي لم تُحسم.\n"
      + "4) إبراز أبرز الأحداث أو القرارات.\n"
      + "ملاحظة: الرسائل الصوتية المفرغة تظهر بصيغة \"[رسالة صوتية] النص\"، اعتبرها رسائل عادية وفهم محتواها.\n"
      + "أعد الإجابة بصيغة JSON فقط بهذا الشكل:\n"
      + "{\"summary\":\"...\",\"topics\":[\"...\"],\"problems\":[{\"title\":\"...\",\"details\":\"...\",\"suggestion\":\"...\",\"quotes\":[\"...\"]}],\"open_questions\":[\"...\"],\"highlights\":[\"...\"]}\n"
      + "لا تختلق معلومات غير موجودة في الرسائل. اكتب كل النصوص بالعربية الفصحى المبسطة. إن لم توجد مشاكل حقيقية فأعد مصفوفة فارغة.";

  public static Analyzer.Result analyze(
      List<Analyzer.Msg> messages,
      String windowLabel,
      long windowStart,
      long windowEnd,
      Map<String, String> groupNames,
      boolean enabled,
      String baseUrl,
      String apiKey,
      String model) throws Exception {
    String base = (baseUrl == null || baseUrl.trim().isEmpty()) ? "https://api.openai.com/v1" : baseUrl.trim();
    while (base.endsWith("/")) base = base.substring(0, base.length() - 1);
    String key = apiKey == null ? "" : apiKey.trim();
    boolean local = base.matches("(?i)^https?://(localhost|127\\.0\\.0\\.1|\\[::1\\])(:.*|/.*)?$");
    if (!enabled || model == null || model.trim().isEmpty() || (key.isEmpty() && !local)) return null;

    int maxMessages = 400;
    int maxChars = 24000;
    int from = Math.max(0, messages.size() - maxMessages);
    List<Analyzer.Msg> selected = messages.subList(from, messages.size());

    LinkedList<String> lines = new LinkedList<String>();
    int chars = 0;
    for (int i = selected.size() - 1; i >= 0; i--) {
      Analyzer.Msg m = selected.get(i);
      String group = m.groupName;
      if ((group == null || group.isEmpty()) && groupNames != null && m.groupJid != null) {
        group = groupNames.get(m.groupJid);
      }
      String sender = (m.senderName != null && !m.senderName.trim().isEmpty()) ? m.senderName : "عضو";
      String prefix = (group == null || group.isEmpty()) ? sender : group + " | " + sender;
      String line = "[" + SchedulePlanner.formatDateTime(m.timestamp) + "] " + prefix + ": " + Analyzer.snippet(m.text, 500);
      if (chars + line.length() > maxChars && !lines.isEmpty()) break;
      lines.addFirst(line);
      chars += line.length() + 1;
    }

    Set<String> groupSet = new LinkedHashSet<String>();
    for (Analyzer.Msg m : selected) {
      String g = m.groupName;
      if ((g == null || g.isEmpty()) && groupNames != null && m.groupJid != null) g = groupNames.get(m.groupJid);
      if (g == null || g.isEmpty()) g = m.groupJid;
      if (g != null && !g.isEmpty()) groupSet.add(g);
    }

    StringBuilder user = new StringBuilder();
    user.append("الفترة: ").append(windowLabel).append(" (").append(SchedulePlanner.formatDateTime(windowStart)).append(" — ")
        .append(SchedulePlanner.formatDateTime(windowEnd)).append(")\n");
    user.append("المجموعات: ").append(join(groupSet, "، ")).append("\n");
    user.append("عدد الرسائل: ").append(messages.size());
    if (selected.size() < messages.size()) user.append(" (تم إرسال آخر ").append(selected.size()).append(" رسالة للنموذج)");
    user.append("\n--- بداية الرسائل ---\n");
    for (String line : lines) user.append(line).append("\n");
    user.append("--- نهاية الرسائل ---");

    JSONObject body = new JSONObject();
    body.put("model", model.trim());
    body.put("temperature", 0.2);
    JSONObject responseFormat = new JSONObject();
    responseFormat.put("type", "json_object");
    body.put("response_format", responseFormat);
    JSONArray msgArr = new JSONArray();
    JSONObject sys = new JSONObject();
    sys.put("role", "system");
    sys.put("content", SYSTEM_PROMPT);
    msgArr.put(sys);
    JSONObject usr = new JSONObject();
    usr.put("role", "user");
    usr.put("content", user.toString());
    msgArr.put(usr);
    body.put("messages", msgArr);

    HttpResult resp = postJson(base, key, body);
    if ((resp.code == 400 || resp.code == 422) && body.has("response_format")) {
      body.remove("response_format");
      resp = postJson(base, key, body);
    }
    if (resp.code < 200 || resp.code >= 300) {
      String response = resp.body;
      throw new IOException("HTTP " + resp.code + " " + (response.length() > 200 ? response.substring(0, 200) : response));
    }

    JSONObject data = new JSONObject(resp.body);
    JSONArray choices = data.optJSONArray("choices");
    String content = "";
    if (choices != null && choices.length() > 0) {
      JSONObject first = choices.optJSONObject(0);
      if (first != null) {
        JSONObject message = first.optJSONObject("message");
        if (message != null) {
          Object rawContent = message.opt("content");
          if (rawContent instanceof JSONArray) {
            StringBuilder sb = new StringBuilder();
            JSONArray parts = (JSONArray) rawContent;
            for (int i = 0; i < parts.length(); i++) {
              Object part = parts.opt(i);
              if (part instanceof JSONObject) {
                sb.append(((JSONObject) part).optString("text", ""));
              } else if (part != null && part != JSONObject.NULL) {
                sb.append(String.valueOf(part));
              }
            }
            content = sb.toString();
          } else {
            content = message.optString("content", "");
          }
        }
      }
    }
    JSONObject parsed = parseJsonLoose(content);

    Analyzer.Result result = new Analyzer.Result();
    result.provider = "llm";
    result.model = model.trim();
    result.summary = asString(parsed.optString("summary", ""), "تعذر استخراج ملخص من النموذج.");

    JSONArray probs = parsed.optJSONArray("problems");
    if (probs != null) {
      for (int i = 0; i < probs.length(); i++) {
        JSONObject p = probs.optJSONObject(i);
        if (p == null) continue;
        Analyzer.Problem problem = new Analyzer.Problem();
        problem.title = asString(p.optString("title", ""), "مشكلة غير معنونة");
        problem.details = asString(p.optString("details", ""), "");
        problem.suggestion = asString(p.optString("suggestion", ""), "مناقشة الموضوع في المجموعة وتحديد مسؤول وموعد للحل.");
        problem.quotes = asStringList(p.optJSONArray("quotes"));
        if (!problem.title.isEmpty() || !problem.details.isEmpty()) result.problems.add(problem);
      }
    }
    result.topics = asStringList(parsed.optJSONArray("topics"));
    if (result.topics.isEmpty()) result.topics = Analyzer.extractTopics(messages, 6);
    result.openQuestions = asStringList(parsed.optJSONArray("open_questions"));
    result.highlights = asStringList(parsed.optJSONArray("highlights"));
    return result;
  }

  private static class HttpResult {
    int code;
    String body;
  }

  private static HttpResult postJson(String base, String apiKey, JSONObject body) throws Exception {
    URL url = new URL(base + "/chat/completions");
    HttpURLConnection conn = (HttpURLConnection) url.openConnection();
    conn.setRequestMethod("POST");
    conn.setConnectTimeout(20000);
    conn.setReadTimeout(90000);
    conn.setDoOutput(true);
    conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
    if (apiKey != null && !apiKey.isEmpty()) conn.setRequestProperty("Authorization", "Bearer " + apiKey);
    byte[] payload = body.toString().getBytes(StandardCharsets.UTF_8);
    OutputStream os = conn.getOutputStream();
    try {
      os.write(payload);
    } finally {
      os.close();
    }
    int code = conn.getResponseCode();
    InputStream stream = (code >= 200 && code < 300) ? conn.getInputStream() : conn.getErrorStream();
    HttpResult res = new HttpResult();
    res.code = code;
    res.body = readAll(stream);
    return res;
  }

  private static JSONObject parseJsonLoose(String raw) throws Exception {
    String text = raw == null ? "" : raw.trim();
    if (text.startsWith("```")) {
      int nl = text.indexOf('\n');
      if (nl >= 0) text = text.substring(nl + 1);
      if (text.endsWith("```")) text = text.substring(0, text.length() - 3);
      text = text.trim();
    }
    int start = text.indexOf('{');
    int end = text.lastIndexOf('}');
    if (start == -1 || end == -1 || end <= start) throw new IOException("استجابة النموذج لا تحتوي JSON صالحاً");
    return new JSONObject(text.substring(start, end + 1));
  }

  private static String asString(String value, String fallback) {
    if (value == null) return fallback;
    String s = value.trim();
    return s.isEmpty() ? fallback : s;
  }

  private static List<String> asStringList(JSONArray arr) {
    List<String> out = new ArrayList<String>();
    if (arr == null) return out;
    for (int i = 0; i < arr.length(); i++) {
      Object v = arr.opt(i);
      if (v == null || v == JSONObject.NULL) continue;
      String s = String.valueOf(v).trim();
      if (!s.isEmpty()) out.add(s);
    }
    return out;
  }

  private static String join(Iterable<String> items, String sep) {
    StringBuilder sb = new StringBuilder();
    for (String s : items) {
      if (sb.length() > 0) sb.append(sep);
      sb.append(s);
    }
    return sb.toString();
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
