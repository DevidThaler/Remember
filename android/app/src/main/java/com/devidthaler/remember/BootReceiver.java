package com.devidthaler.remember;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Nach Neustart oder Update Erinnerungen neu stellen. */
public class BootReceiver extends BroadcastReceiver {
  @Override public void onReceive(Context c, Intent i) { Reminders.schedule(c); Alarms.schedule(c); WidgetProvider.refresh(c); }
}
