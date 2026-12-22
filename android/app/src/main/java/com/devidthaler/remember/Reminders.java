package com.devidthaler.remember;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.HashSet;
import java.util.Set;

/** Erinnerungen per AlarmManager – kommen auch bei geschlossener App. */
public class Reminders extends BroadcastReceiver {
  static final String CH = "erinnerungen";

  static void schedule(Context c) {
    AlarmManager am = c.getSystemService(AlarmManager.class);
    var prefs = c.getSharedPreferences("remember", Context.MODE_PRIVATE);
    Set<String> old = new HashSet<>(prefs.getStringSet("alarms", new HashSet<>())), now = new HashSet<>();
    JSONArray a = Store.items(c);
    for (int i = 0; i < a.length(); i++) {
      JSONObject it = a.optJSONObject(i); if (it == null) continue;
      long at = Store.remindAt(it); if (at < 0) continue;
      String id = it.optString("id"); now.add(id);
      PendingIntent pi = pending(c, id, it.optString("title"), body(it));
      if (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
      else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
    }
    for (String id : old) if (!now.contains(id)) am.cancel(pending(c, id, "", ""));
    prefs.edit().putStringSet("alarms", now).apply();
  }

  private static String body(JSONObject it) {
    String t = it.optString("time", ""); return t.isEmpty() || "null".equals(t) ? "" : t + " Uhr";
  }

  private static PendingIntent pending(Context c, String id, String title, String body) {
    Intent i = new Intent(c, Reminders.class).setAction("remind:" + id).putExtra("id", id).putExtra("title", title).putExtra("body", body);
    return PendingIntent.getBroadcast(c, id.hashCode(), i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
  }

  static void channel(Context c) {
    NotificationChannel ch = new NotificationChannel(CH, "Erinnerungen", NotificationManager.IMPORTANCE_HIGH);
    c.getSystemService(NotificationManager.class).createNotificationChannel(ch);
  }

  @Override public void onReceive(Context c, Intent in) {
    channel(c);
    String id = in.getStringExtra("id");
    PendingIntent open = PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
    Notification n = new Notification.Builder(c, CH).setSmallIcon(R.drawable.ic_stat).setContentTitle(in.getStringExtra("title"))
        .setContentText(in.getStringExtra("body")).setContentIntent(open).setAutoCancel(true).build();
    c.getSystemService(NotificationManager.class).notify(id == null ? 0 : id.hashCode(), n);
    schedule(c); // nächstes Vorkommen einer Serie
  }
}
