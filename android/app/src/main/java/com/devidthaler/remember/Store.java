package com.devidthaler.remember;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONObject;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** Kopie der Einträge aus der Web-App, für Widget und Erinnerungen. */
final class Store {
  static final class Entry {
    String id, title, time, type; LocalDate date; boolean overdue;
  }

  private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("remember", Context.MODE_PRIVATE); }
  static void save(Context c, String json) { prefs(c).edit().putString("items", json).apply(); }
  static JSONArray items(Context c) {
    try { return new JSONArray(prefs(c).getString("items", "[]")); } catch (Exception e) { return new JSONArray(); }
  }

  /** Findet eine Serie an Tag d statt? Gleiche Regeln wie occurs() in app.js. */
  static boolean occurs(JSONObject it, LocalDate start, LocalDate d) {
    if (d.isBefore(start)) return false;
    if (d.equals(start)) return true;
    String rep = it.optString("rep", "");
    switch (rep) {
      case "täglich": return true;
      case "wöchentlich": return d.getDayOfWeek() == start.getDayOfWeek();
      case "monatlich": return d.getDayOfMonth() == start.getDayOfMonth();
      case "jährlich": return d.getDayOfMonth() == start.getDayOfMonth() && d.getMonth() == start.getMonth();
      default: return false;
    }
  }

  /** Überfällige To-dos und alles der nächsten `days` Tage, nach Tag und Uhrzeit sortiert. */
  static List<Entry> upcoming(Context c, int days) {
    List<Entry> out = new ArrayList<>();
    JSONArray a = items(c); LocalDate today = LocalDate.now();
    for (int i = 0; i < a.length(); i++) {
      JSONObject it = a.optJSONObject(i); if (it == null || it.optBoolean("done") || "note".equals(it.optString("type"))) continue;
      String ds = it.optString("date", ""); if (ds.isEmpty() || "null".equals(ds)) continue;
      LocalDate start; try { start = LocalDate.parse(ds); } catch (Exception e) { continue; }
      if (start.isBefore(today) && !"event".equals(it.optString("type")) && it.optString("rep", "").isEmpty()) {
        out.add(entry(it, start, true));
        continue;
      }
      for (int k = 0; k < days; k++) { LocalDate d = today.plusDays(k); if (occurs(it, start, d)) out.add(entry(it, d, false)); }
    }
    Collections.sort(out, (x, y) -> {
      int r = x.date.compareTo(y.date); if (r != 0) return r;
      return key(x).compareTo(key(y)); // ganztägige Termine zuerst, dann Uhrzeit, To-dos ohne Zeit zuletzt
    });
    return out;
  }

  private static String key(Entry e) { return e.time != null ? e.time : "event".equals(e.type) ? " " : "99"; }

  private static Entry entry(JSONObject it, LocalDate d, boolean overdue) {
    Entry e = new Entry(); e.id = it.optString("id"); e.title = it.optString("title"); e.type = it.optString("type");
    String t = it.optString("time", ""); e.time = t.isEmpty() || "null".equals(t) ? null : t; e.date = d; e.overdue = overdue; return e;
  }

  /** Zeitpunkt der Erinnerung (ms) für das nächste Vorkommen ab jetzt, oder -1. Wie remindAt() in app.js. */
  static long remindAt(JSONObject it) {
    if (it.isNull("remind") || it.optBoolean("done")) return -1;
    String ds = it.optString("date", ""); if (ds.isEmpty() || "null".equals(ds)) return -1;
    try {
      LocalDate start = LocalDate.parse(ds); int min = it.getInt("remind");
      String t = it.optString("time", ""); LocalTime lt = t.isEmpty() || "null".equals(t) ? LocalTime.of(9, 0) : LocalTime.parse(t);
      long now = System.currentTimeMillis();
      for (int k = 0; k < 400; k++) {
        LocalDate d = start.plusDays(k);
        if (!occurs(it, start, d)) { if (it.optString("rep", "").isEmpty()) break; else continue; }
        long at = LocalDateTime.of(d, lt).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli() - min * 60000L;
        if (at > now) return at;
        if (it.optString("rep", "").isEmpty()) break;
      }
    } catch (Exception ignored) {}
    return -1;
  }
}
