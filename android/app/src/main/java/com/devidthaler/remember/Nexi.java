package com.devidthaler.remember;

import android.app.Notification;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.regex.Pattern;

/** Liest nur Meldungen der Nexi-App mit einem Betrag und schickt sie an Server01 (Finanz-App). Alles andere wird sofort verworfen. */
public class Nexi extends NotificationListenerService {
  private static final Pattern MONEY = Pattern.compile("(€|\\bEUR|\\bUSD|\\bCHF|\\bGBP|\\$)\\s*\\d|\\d\\s*(€|EUR|USD|CHF|GBP|\\$)", Pattern.CASE_INSENSITIVE);
  private static final Object LOCK = new Object();
  private static final int JOB = 77;

  static SharedPreferences prefs(Context c) { return c.getSharedPreferences("nexi", Context.MODE_PRIVATE); }
  static boolean wanted(Context c, String pkg) {
    boolean debug = (c.getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
    return pkg.equals("it.icbpi.mobile") || pkg.startsWith("it.nexi.") || (debug && pkg.equals("com.android.shell")); // Shell: nur im Test-Build
  }

  @Override public void onListenerConnected() {
    try { for (StatusBarNotification n : getActiveNotifications()) onNotificationPosted(n); } catch (Exception ignored) {}
    schedule(this);
  }

  @Override public void onNotificationPosted(StatusBarNotification n) {
    if (n == null || !wanted(this, n.getPackageName()) || prefs(this).getString("server", "").isEmpty()) return;
    Notification x = n.getNotification();
    if ((x.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;
    Bundle e = x.extras;
    String title = str(e, Notification.EXTRA_TITLE), text = str(e, Notification.EXTRA_BIG_TEXT);
    if (text.isEmpty()) text = str(e, Notification.EXTRA_TEXT);
    if (!MONEY.matcher(title + " " + text).find()) return; // z. B. Einmal-Codes: gar nicht erst merken
    long at = x.when > 0 ? x.when : n.getPostTime();
    try {
      JSONObject o = new JSONObject().put("id", hash(at + "|" + title + "|" + text)).put("at", at).put("title", title).put("text", text);
      synchronized (LOCK) {
        JSONArray q = queue(this);
        for (int i = 0; i < q.length(); i++) if (q.getJSONObject(i).getString("id").equals(o.getString("id"))) return;
        prefs(this).edit().putString("queue", q.put(o).toString()).commit();
      }
    } catch (Exception ex) { return; }
    schedule(this);
  }

  private static String str(Bundle e, String k) { CharSequence v = e.getCharSequence(k); return v == null ? "" : v.toString().trim(); }
  private static String hash(String s) throws Exception {
    byte[] d = MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8));
    StringBuilder b = new StringBuilder(); for (int i = 0; i < 8; i++) b.append(String.format("%02x", d[i])); return b.toString();
  }
  static JSONArray queue(Context c) { try { return new JSONArray(prefs(c).getString("queue", "[]")); } catch (Exception e) { return new JSONArray(); } }

  /** Senden, sobald Netz da ist. Ist Server01 nicht erreichbar (Tailscale aus), versucht Android es später wieder. */
  static void schedule(Context c) {
    if (queue(c).length() == 0) return;
    c.getSystemService(JobScheduler.class).schedule(new JobInfo.Builder(JOB, new ComponentName(c, Send.class))
        .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setBackoffCriteria(60000, JobInfo.BACKOFF_POLICY_EXPONENTIAL).setPersisted(true).build());
  }

  public static class Send extends JobService {
    @Override public boolean onStartJob(JobParameters p) {
      new Thread(() -> { boolean ok = flush(this); jobFinished(p, !ok); }).start();
      return true;
    }
    @Override public boolean onStopJob(JobParameters p) { return true; }
  }

  private static boolean flush(Context c) {
    String server = prefs(c).getString("server", ""), token = prefs(c).getString("token", "");
    if (server.isEmpty()) return true;
    JSONArray q = queue(c);
    for (int i = 0; i < q.length(); i++) {
      JSONObject o = q.optJSONObject(i); if (o == null) continue;
      int code = post(server + "/nexi", token, o.toString());
      if (code != 200 && code != 400) { prefs(c).edit().putString("error", code == 401 ? "Schlüssel falsch" : code == 0 ? "Server01 nicht erreichbar" : "Fehler " + code).apply(); return false; }
      synchronized (LOCK) { // nur diesen einen entfernen, inzwischen kann ein neuer dazugekommen sein
        JSONArray now = queue(c), rest = new JSONArray();
        for (int k = 0; k < now.length(); k++) { JSONObject x = now.optJSONObject(k); if (x != null && !x.optString("id").equals(o.optString("id"))) rest.put(x); }
        prefs(c).edit().putString("queue", rest.toString()).putLong("last", System.currentTimeMillis()).remove("error").commit();
      }
    }
    return true;
  }

  private static int post(String url, String token, String body) {
    HttpURLConnection h = null;
    try {
      h = (HttpURLConnection) new URL(url).openConnection();
      h.setConnectTimeout(10000); h.setReadTimeout(10000); h.setRequestMethod("POST"); h.setDoOutput(true); h.setInstanceFollowRedirects(false);
      h.setRequestProperty("content-type", "application/json"); h.setRequestProperty("x-token", token);
      try (OutputStream o = h.getOutputStream()) { o.write(body.getBytes(StandardCharsets.UTF_8)); }
      return h.getResponseCode();
    } catch (Exception e) { return 0; } finally { if (h != null) h.disconnect(); }
  }
}
