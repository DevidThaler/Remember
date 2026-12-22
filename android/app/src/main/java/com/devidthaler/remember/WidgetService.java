package com.devidthaler.remember;

import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public class WidgetService extends RemoteViewsService {
  @Override public RemoteViewsFactory onGetViewFactory(Intent intent) { return new Factory(getApplicationContext()); }

  static final class Factory implements RemoteViewsFactory {
    private final Context c; private List<Store.Entry> rows = new ArrayList<>();
    Factory(Context c) { this.c = c; }
    @Override public void onCreate() {}
    @Override public void onDataSetChanged() { rows = Store.upcoming(c, 21); if (rows.size() > 40) rows = rows.subList(0, 40); }
    @Override public void onDestroy() {}
    @Override public int getCount() { return rows.size(); }
    @Override public RemoteViews getLoadingView() { return null; }
    @Override public int getViewTypeCount() { return 1; }
    @Override public long getItemId(int i) { return i; }
    @Override public boolean hasStableIds() { return false; }

    private static String day(LocalDate d) {
      LocalDate t = LocalDate.now();
      if (d.equals(t)) return "heute";
      if (d.equals(t.plusDays(1))) return "morgen";
      return d.format(DateTimeFormatter.ofPattern("EE d.M.", Locale.GERMAN)).replace(".,", ",").toLowerCase(Locale.GERMAN);
    }

    @Override public RemoteViews getViewAt(int i) {
      Store.Entry e = rows.get(i);
      RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_item);
      boolean newDay = i == 0 || rows.get(i - 1).overdue != e.overdue || !rows.get(i - 1).date.equals(e.date);
      v.setTextViewText(R.id.day, newDay ? (e.overdue ? "überfällig" : day(e.date)) : "");
      v.setTextViewText(R.id.time, e.time != null ? e.time : "event".equals(e.type) ? "ganzt." : "☐");
      v.setTextViewText(R.id.title, e.title);
      v.setTextColor(R.id.day, e.overdue ? 0xFFFF8A80 : 0xFF4DA3FF);
      v.setOnClickFillInIntent(R.id.row, new Intent().setAction(MainActivity.OPEN));
      return v;
    }
  }
}
