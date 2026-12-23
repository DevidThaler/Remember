package com.devidthaler.remember;

import android.Manifest;
import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.CalendarContract;
import android.provider.MediaStore;
import android.speech.RecognizerIntent;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;

/** Hülle um die Web-App: Google-Spracheingabe, Teilen, „Zum Kalender hinzufügen“, Widget, Erinnerungen. */
public class MainActivity extends Activity {
  static final String URL = "https://devidthaler.github.io/Remember/";
  static final String SPEAK = "com.devidthaler.remember.SPEAK", NEW = "com.devidthaler.remember.NEW", OPEN = "com.devidthaler.remember.OPEN", WECKER = "com.devidthaler.remember.WECKER";
  private static final int REQ_SPEECH = 1, REQ_FILE = 2;
  private WebView web;
  private String pending; // Auftrag an die Web-App (JSON), holt sie mit RememberAndroid.pending()
  private ValueCallback<Uri[]> fileCb;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    getWindow().setStatusBarColor(Color.parseColor("#07090d"));
    getWindow().setNavigationBarColor(Color.parseColor("#07090d"));
    Reminders.channel(this);
    if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
      requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 9);

    web = new WebView(this);
    web.setBackgroundColor(Color.parseColor("#07090d"));
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setDatabaseEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setCacheMode(WebSettings.LOAD_DEFAULT);
    web.addJavascriptInterface(new Bridge(), "RememberAndroid");
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl();
        if (u.toString().startsWith(URL)) return false;
        try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) {}
        return true; // fremde Links im Browser öffnen
      }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onConsoleMessage(android.webkit.ConsoleMessage m) {
        android.util.Log.i("RememberWeb", m.message() + " @" + m.lineNumber()); return true;
      }
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
        if (fileCb != null) fileCb.onReceiveValue(null);
        fileCb = cb;
        try { startActivityForResult(p.createIntent(), REQ_FILE); } catch (Exception e) { fileCb = null; return false; }
        return true;
      }
    });
    setContentView(web);
    take(getIntent());
    if (b != null) web.restoreState(b); else web.loadUrl(URL);
  }

  @Override protected void onSaveInstanceState(Bundle o) { super.onSaveInstanceState(o); web.saveState(o); }

  @Override protected void onNewIntent(Intent i) {
    super.onNewIntent(i); setIntent(i); take(i);
    if (pending != null) web.evaluateJavascript("window.nativeIntent && window.nativeIntent()", null);
    // Nur in Test-Builds: JavaScript von außen ausführen
    if ((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0 && i.getStringExtra("js") != null)
      web.evaluateJavascript(i.getStringExtra("js"), v -> android.util.Log.i("RememberWeb", "js=" + v));
  }

  @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else super.onBackPressed(); }

  /** Eingehenden Auftrag (Widget, Teilen, Kalender) in JSON für die Web-App übersetzen. */
  private void take(Intent i) {
    if (i == null || i.getAction() == null) return;
    try {
      JSONObject o = new JSONObject();
      String a = i.getAction();
      if (SPEAK.equals(a)) o.put("kind", "speak");
      else if (NEW.equals(a)) o.put("kind", "new");
      else if (WECKER.equals(a)) o.put("kind", "wecker");
      else if (Intent.ACTION_INSERT.equals(a) || Intent.ACTION_EDIT.equals(a)) {
        o.put("kind", "event");
        o.put("title", str(i, CalendarContract.Events.TITLE));
        o.put("loc", str(i, CalendarContract.Events.EVENT_LOCATION));
        o.put("notes", str(i, CalendarContract.Events.DESCRIPTION));
        o.put("begin", i.getLongExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, 0));
        o.put("end", i.getLongExtra(CalendarContract.EXTRA_EVENT_END_TIME, 0));
        o.put("allDay", i.getBooleanExtra(CalendarContract.EXTRA_EVENT_ALL_DAY, false));
      } else if (Intent.ACTION_VIEW.equals(a) && i.getData() != null) {
        o.put("kind", "ics"); o.put("text", read(i.getData()));
      } else if (Intent.ACTION_SEND.equals(a)) {
        Uri u = i.getParcelableExtra(Intent.EXTRA_STREAM);
        if (u != null) { o.put("kind", "ics"); o.put("text", read(u)); }
        else {
          String t = (str(i, Intent.EXTRA_SUBJECT) + " " + str(i, Intent.EXTRA_TEXT)).trim();
          o.put("kind", t.contains("BEGIN:VEVENT") ? "ics" : "text"); o.put("text", t);
        }
      } else return;
      pending = o.toString();
    } catch (Exception e) { Toast.makeText(this, "Konnte das nicht lesen", Toast.LENGTH_SHORT).show(); }
  }

  private static String str(Intent i, String k) { CharSequence v = i.getCharSequenceExtra(k); return v == null ? "" : v.toString(); }

  private String read(Uri u) throws Exception {
    try (InputStream in = getContentResolver().openInputStream(u); BufferedReader r = new BufferedReader(new InputStreamReader(in, StandardCharsets.UTF_8))) {
      StringBuilder sb = new StringBuilder(); String line; int n = 0;
      while ((line = r.readLine()) != null && n++ < 5000) sb.append(line).append('\n');
      return sb.toString();
    }
  }

  @Override protected void onActivityResult(int req, int res, Intent data) {
    super.onActivityResult(req, res, data);
    if (req == REQ_FILE && fileCb != null) { fileCb.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data)); fileCb = null; }
    if (req == REQ_SPEECH) {
      ArrayList<String> alts = res == RESULT_OK && data != null ? data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS) : null;
      String js = new JSONArray(alts == null ? new ArrayList<String>() : alts).toString();
      web.evaluateJavascript("window.nativeSpeech(" + JSONObject.quote(js) + ")", null);
    }
  }

  /** Von der Web-App aus aufrufbar (window.RememberAndroid). */
  final class Bridge {
    @JavascriptInterface public void sync(String json) {
      android.util.Log.i("RememberWeb", "sync " + json.length());
      Store.save(MainActivity.this, json);
      Reminders.schedule(MainActivity.this);
      WidgetProvider.refresh(MainActivity.this);
    }
    @JavascriptInterface public void alarms(String json) { Alarms.save(MainActivity.this, json); Alarms.schedule(MainActivity.this); }
    @JavascriptInterface public String firedOnce() { return Alarms.takeFired(MainActivity.this); }
    @JavascriptInterface public boolean canRing() {
      return Build.VERSION.SDK_INT < 34 || getSystemService(android.app.NotificationManager.class).canUseFullScreenIntent();
    }
    @JavascriptInterface public void ringSettings() {
      runOnUiThread(() -> { try { startActivity(new Intent(android.provider.Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + getPackageName()))); } catch (Exception e) {
        startActivity(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()))); } });
    }
    @JavascriptInterface public void server(String url, String token) { // gleicher Server wie der Abgleich, für Nexi-Meldungen
      Nexi.prefs(MainActivity.this).edit().putString("server", url.replaceAll("/+$", "")).putString("token", token).apply();
      Nexi.schedule(MainActivity.this);
    }
    @JavascriptInterface public String nexiState() {
      String on = android.provider.Settings.Secure.getString(getContentResolver(), "enabled_notification_listeners");
      android.content.SharedPreferences p = Nexi.prefs(MainActivity.this);
      try {
        return new JSONObject().put("on", on != null && on.contains(getPackageName() + "/")).put("waiting", Nexi.queue(MainActivity.this).length())
            .put("last", p.getLong("last", 0)).put("error", p.getString("error", "")).toString();
      } catch (Exception e) { return "{}"; }
    }
    @JavascriptInterface public void nexiSettings() {
      runOnUiThread(() -> { try { startActivity(new Intent(android.provider.Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)); } catch (Exception ignored) {} });
    }
    @JavascriptInterface public void appSettings() {
      runOnUiThread(() -> startActivity(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()))));
    }
    @JavascriptInterface public String pending() { String p = pending; pending = null; return p; }
    @JavascriptInterface public void listen() {
      runOnUiThread(() -> {
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "de-DE")
            .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5)
            .putExtra(RecognizerIntent.EXTRA_PROMPT, "z. B. „Notiz, Pfadfinder, …“")
            .putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 2500L)
            .putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 2500L);
        try { startActivityForResult(i, REQ_SPEECH); }
        catch (Exception e) { Toast.makeText(MainActivity.this, "Keine Google-Spracheingabe gefunden", Toast.LENGTH_LONG).show(); }
      });
    }
    @JavascriptInterface public void saveFile(String name, String text) {
      try {
        ContentValues v = new ContentValues();
        v.put(MediaStore.Downloads.DISPLAY_NAME, name); v.put(MediaStore.Downloads.MIME_TYPE, "application/json");
        Uri u = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
        try (OutputStream o = getContentResolver().openOutputStream(u)) { o.write(text.getBytes(StandardCharsets.UTF_8)); }
        runOnUiThread(() -> Toast.makeText(MainActivity.this, "Gespeichert in Downloads: " + name, Toast.LENGTH_LONG).show());
      } catch (Exception e) {
        runOnUiThread(() -> Toast.makeText(MainActivity.this, "Speichern fehlgeschlagen", Toast.LENGTH_LONG).show());
      }
    }
  }
}
