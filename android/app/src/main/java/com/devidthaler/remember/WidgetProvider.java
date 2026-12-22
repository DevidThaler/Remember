package com.devidthaler.remember;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.widget.RemoteViews;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

/** Startbildschirm-Widget: nächste Termine und To-dos, Mikro und Plus. */
public class WidgetProvider extends AppWidgetProvider {
  static void refresh(Context c) {
    AppWidgetManager m = AppWidgetManager.getInstance(c);
    int[] ids = m.getAppWidgetIds(new ComponentName(c, WidgetProvider.class));
    if (ids.length == 0) return;
    new WidgetProvider().onUpdate(c, m, ids);
    m.notifyAppWidgetViewDataChanged(ids, R.id.list);
  }

  private static PendingIntent open(Context c, String action, int code) {
    Intent i = new Intent(c, MainActivity.class).setAction(action).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    return PendingIntent.getActivity(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
  }

  @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
    String today = LocalDate.now().format(DateTimeFormatter.ofPattern("EEEE, d. MMMM", Locale.GERMAN)).toLowerCase(Locale.GERMAN);
    for (int id : ids) {
      RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
      v.setTextViewText(R.id.date, "// " + today);
      Intent svc = new Intent(c, WidgetService.class).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id);
      svc.setData(Uri.parse(svc.toUri(Intent.URI_INTENT_SCHEME)));
      v.setRemoteAdapter(R.id.list, svc);
      v.setEmptyView(R.id.list, R.id.empty);
      v.setOnClickPendingIntent(R.id.mic, open(c, MainActivity.SPEAK, 1));
      v.setOnClickPendingIntent(R.id.add, open(c, MainActivity.NEW, 2));
      v.setOnClickPendingIntent(R.id.head, open(c, Intent.ACTION_MAIN, 3));
      v.setOnClickPendingIntent(R.id.empty, open(c, Intent.ACTION_MAIN, 3));
      v.setPendingIntentTemplate(R.id.list, PendingIntent.getActivity(c, 4, new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
          PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE));
      m.updateAppWidget(id, v);
    }
  }
}
