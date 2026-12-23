package com.devidthaler.remember;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import org.json.JSONObject;

/** Läutet wie ein Wecker: Weckton in Schleife, Vibration, großes Bild auch bei gesperrtem Handy. */
public class AlarmService extends Service {
  static final String RING = "ring", STOP = "stop", SNOOZE = "snooze", CH = "wecker";
  static final int SNOOZE_MIN = 9;
  private MediaPlayer player; private Vibrator vib; private String id;
  private final Handler h = new Handler(Looper.getMainLooper());
  private final Runnable autoStop = () -> stop(false);

  static void channel(Context c) {
    NotificationChannel ch = new NotificationChannel(CH, "Wecker", NotificationManager.IMPORTANCE_HIGH);
    ch.setSound(null, null); ch.setBypassDnd(true); // Ton kommt vom Wecker selbst
    c.getSystemService(NotificationManager.class).createNotificationChannel(ch);
  }

  private PendingIntent self(String action, int code) {
    return PendingIntent.getService(this, code, new Intent(this, AlarmService.class).setAction(action).putExtra("id", id),
        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
  }

  @Override public int onStartCommand(Intent in, int flags, int startId) {
    String a = in == null ? RING : in.getAction();
    if (STOP.equals(a)) { stop(false); return START_NOT_STICKY; }
    if (SNOOZE.equals(a)) { stop(true); return START_NOT_STICKY; }
    if (player != null) release(); // neuer Wecker während einer läutet
    id = in == null ? "" : in.getStringExtra("id");
    JSONObject x = id == null ? null : Alarms.find(this, id);
    String label = x == null || x.optString("label").isEmpty() ? "Wecker" : x.optString("label");
    String time = x == null ? "" : x.optString("time");
    channel(this);
    Intent full = new Intent(this, AlarmActivity.class).putExtra("id", id).putExtra("label", label).putExtra("time", time)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_USER_ACTION);
    PendingIntent fullPi = PendingIntent.getActivity(this, 11, full, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    Notification n = new Notification.Builder(this, CH).setSmallIcon(R.drawable.ic_stat).setContentTitle("⏰ " + time + "  " + label)
        .setContentText("Wecker läutet").setCategory(Notification.CATEGORY_ALARM).setOngoing(true)
        .setFullScreenIntent(fullPi, true).setContentIntent(fullPi)
        .addAction(new Notification.Action.Builder(null, "Schlummern " + SNOOZE_MIN + " Min.", self(SNOOZE, 12)).build())
        .addAction(new Notification.Action.Builder(null, "Aus", self(STOP, 13)).build()).build();
    startForeground(4711, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
    play();
    if (x != null) Alarms.firedOnce(this, id);
    Alarms.schedule(this); // nächstes Mal bei Serien
    h.postDelayed(autoStop, 10 * 60000L); // nach 10 Minuten von selbst aus
    try { startActivity(full); } catch (Exception ignored) {} // geht, wenn Vollbild erlaubt ist
    return START_NOT_STICKY;
  }

  private void play() {
    try {
      Uri u = RingtoneManager.getActualDefaultRingtoneUri(this, RingtoneManager.TYPE_ALARM);
      if (u == null) u = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
      player = new MediaPlayer();
      player.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
      player.setDataSource(this, u); player.setLooping(true); player.prepare(); player.start();
    } catch (Exception ignored) {}
    vib = getSystemService(Vibrator.class);
    if (vib != null) vib.vibrate(VibrationEffect.createWaveform(new long[]{0, 800, 600}, 0),
        new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
  }

  private void release() {
    h.removeCallbacks(autoStop);
    if (player != null) { try { player.stop(); } catch (Exception ignored) {} player.release(); player = null; }
    if (vib != null) vib.cancel();
  }

  private void stop(boolean snooze) {
    if (snooze && id != null) Alarms.snooze(this, id, SNOOZE_MIN);
    release();
    sendBroadcast(new Intent(AlarmActivity.CLOSE).setPackage(getPackageName()));
    stopForeground(STOP_FOREGROUND_REMOVE); stopSelf();
  }

  @Override public void onDestroy() { release(); super.onDestroy(); }
  @Override public IBinder onBind(Intent i) { return null; }
}
