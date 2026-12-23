package com.devidthaler.remember;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONObject;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.HashSet;
import java.util.Set;

/** Wecker aus der Web-App: stellt sie mit setAlarmClock (genau, auch im Ruhemodus, Symbol in der Statusleiste). */
final class Alarms {
  static SharedPreferences prefs(Context c) { return c.getSharedPreferences("remember", Context.MODE_PRIVATE); }

  static void save(Context c, String json) { prefs(c).edit().putString("weckers", json).apply(); }
  static JSONArray all(Context c) { try { return new JSONArray(prefs(c).getString("weckers", "[]")); } catch (Exception e) { return new JSONArray(); } }
  static JSONObject find(Context c, String id) {
    JSONArray a = all(c); for (int i = 0; i < a.length(); i++) { JSONObject x = a.optJSONObject(i); if (x != null && id.equals(x.optString("id"))) return x; } return null;
  }

  /** Nächstes Läuten in ms oder -1. Tage wie in JS: 0 = Sonntag … 6 = Samstag. */
  static long next(JSONObject x) {
    if (!x.optBoolean("on") || x.optString("time").isEmpty()) return -1;
    try {
      LocalTime t = LocalTime.parse(x.getString("time"));
      JSONArray days = x.optJSONArray("days"); String ds = x.optString("date", "");
      LocalDate from = ds.isEmpty() || "null".equals(ds) ? null : LocalDate.parse(ds);
      long now = System.currentTimeMillis();
      for (int k = 0; k < 8; k++) {
        LocalDate d = LocalDate.now().plusDays(k);
        long at = LocalDateTime.of(d, t).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
        if (at <= now) continue;
        int js = d.getDayOfWeek().getValue() % 7;
        if (days != null && days.length() > 0) { for (int i = 0; i < days.length(); i++) if (days.getInt(i) == js) return at; }
        else if (from == null || !d.isBefore(from)) return at;
      }
    } catch (Exception ignored) {}
    return -1;
  }

  static PendingIntent ring(Context c, String id, int salt) {
    Intent i = new Intent(c, AlarmService.class).setAction(AlarmService.RING).putExtra("id", id);
    return PendingIntent.getForegroundService(c, (id + salt).hashCode(), i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
  }

  static void schedule(Context c) {
    AlarmManager am = c.getSystemService(AlarmManager.class);
    SharedPreferences p = prefs(c);
    Set<String> old = new HashSet<>(p.getStringSet("weckerIds", new HashSet<>())), now = new HashSet<>();
    JSONArray a = all(c);
    PendingIntent show = PendingIntent.getActivity(c, 7, new Intent(c, MainActivity.class).setAction(MainActivity.WECKER), PendingIntent.FLAG_IMMUTABLE);
    for (int i = 0; i < a.length(); i++) {
      JSONObject x = a.optJSONObject(i); if (x == null) continue;
      long at = next(x); String id = x.optString("id");
      if (at < 0) continue;
      now.add(id);
      am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, show), ring(c, id, 0));
    }
    for (String id : old) if (!now.contains(id)) am.cancel(ring(c, id, 0));
    p.edit().putStringSet("weckerIds", now).apply();
  }

  /** Schlummern: in `min` Minuten nochmal läuten. */
  static void snooze(Context c, String id, int min) {
    long at = System.currentTimeMillis() + min * 60000L;
    PendingIntent show = PendingIntent.getActivity(c, 7, new Intent(c, MainActivity.class).setAction(MainActivity.WECKER), PendingIntent.FLAG_IMMUTABLE);
    c.getSystemService(AlarmManager.class).setAlarmClock(new AlarmManager.AlarmClockInfo(at, show), ring(c, id, 1));
  }

  /** Einmal-Wecker nach dem Läuten abschalten und der Web-App melden. */
  static void firedOnce(Context c, String id) {
    try {
      JSONArray a = all(c);
      for (int i = 0; i < a.length(); i++) {
        JSONObject x = a.getJSONObject(i);
        if (id.equals(x.optString("id"))) { JSONArray d = x.optJSONArray("days"); if (d == null || d.length() == 0) x.put("on", false); }
      }
      save(c, a.toString());
      Set<String> f = new HashSet<>(prefs(c).getStringSet("fired", new HashSet<>())); f.add(id);
      prefs(c).edit().putStringSet("fired", f).apply();
    } catch (Exception ignored) {}
  }
  static String takeFired(Context c) {
    Set<String> f = prefs(c).getStringSet("fired", new HashSet<>());
    prefs(c).edit().remove("fired").apply();
    return new JSONArray(f).toString();
  }
}
