package com.devidthaler.remember;

import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Großes Wecker-Bild, auch über dem Sperrbildschirm. */
public class AlarmActivity extends Activity {
  static final String CLOSE = "com.devidthaler.remember.CLOSE_ALARM";
  private final BroadcastReceiver close = new BroadcastReceiver() { @Override public void onReceive(Context c, Intent i) { finish(); } };

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    setShowWhenLocked(true); setTurnScreenOn(true);
    getWindow().setStatusBarColor(Color.parseColor("#07090d")); getWindow().setNavigationBarColor(Color.parseColor("#07090d"));
    String id = getIntent().getStringExtra("id");
    LinearLayout root = new LinearLayout(this); root.setOrientation(LinearLayout.VERTICAL); root.setGravity(Gravity.CENTER);
    root.setBackgroundColor(Color.parseColor("#07090d")); root.setPadding(60, 60, 60, 60);
    TextView t = new TextView(this); t.setText(getIntent().getStringExtra("time")); t.setTextColor(Color.WHITE); t.setTextSize(84);
    t.setTypeface(Typeface.create("monospace", Typeface.NORMAL)); t.setGravity(Gravity.CENTER);
    TextView l = new TextView(this); l.setText(getIntent().getStringExtra("label")); l.setTextColor(Color.parseColor("#8cc3ff")); l.setTextSize(24); l.setGravity(Gravity.CENTER);
    root.addView(t); root.addView(l);
    root.addView(button("Schlummern " + AlarmService.SNOOZE_MIN + " Min.", "#1c2433", AlarmService.SNOOZE, id), lp(120));
    root.addView(button("Aus", "#4da3ff", AlarmService.STOP, id), lp(36));
    setContentView(root);
    registerReceiver(close, new IntentFilter(CLOSE), Context.RECEIVER_NOT_EXPORTED);
  }

  private LinearLayout.LayoutParams lp(int top) {
    LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 190); p.topMargin = top; return p;
  }

  private Button button(String text, String color, String action, String id) {
    Button bt = new Button(this); bt.setText(text); bt.setAllCaps(false); bt.setTextSize(22); bt.setTextColor(Color.WHITE);
    GradientDrawable g = new GradientDrawable(); g.setColor(Color.parseColor(color)); g.setCornerRadius(95); bt.setBackground(g);
    bt.setOnClickListener(v -> { startService(new Intent(this, AlarmService.class).setAction(action).putExtra("id", id)); finish(); });
    return bt;
  }

  @Override public void onBackPressed() { /* nur mit Aus oder Schlummern */ }
  @Override protected void onDestroy() { unregisterReceiver(close); super.onDestroy(); }
}
