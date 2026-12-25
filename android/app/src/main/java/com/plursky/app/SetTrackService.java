package com.plursky.app;

import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.BatteryManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

// One location fix every two minutes during set windows, with a notification
// the whole time. Ends itself after the last window, at 20% battery, or on
// Turn off.
public class SetTrackService extends Service implements LocationListener {
    static volatile boolean running = false;
    private static final int NOTE = 41;
    private final Handler h = new Handler(Looper.getMainLooper());
    private LocationManager lm;
    private boolean sampling = false;
    private long sampleStart = 0, last = 0;
    private Location best;
    private final Runnable tick = this::evaluate;

    static void start(Context c) { try { c.startForegroundService(new Intent(c, SetTrackService.class)); } catch (RuntimeException ignored) {} }
    static void stop(Context c) { c.stopService(new Intent(c, SetTrackService.class)); }

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public int onStartCommand(Intent i, int flags, int id) {
        NotificationManager nm = getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel("set-track", "Set tracking", NotificationManager.IMPORTANCE_LOW));
        Intent open = getPackageManager().getLaunchIntentForPackage(getPackageName());
        Notification n = new NotificationCompat.Builder(this, "set-track").setSmallIcon(R.drawable.ic_note).setContentTitle("Counting your sets")
            .setContentText("Plursky checks which stage you're at every two minutes.").setOngoing(true)
            .setContentIntent(PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE)).build();
        try { ServiceCompat.startForeground(this, NOTE, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION); }
        catch (RuntimeException e) { stopSelf(); return START_NOT_STICKY; }
        running = true; lm = getSystemService(LocationManager.class); h.removeCallbacks(tick); evaluate();
        return START_NOT_STICKY;   // Android will not let a location service restart itself in the background
    }

    private boolean batteryLow() {
        BatteryManager b = getSystemService(BatteryManager.class);
        int pct = b.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY);
        return pct > 0 && pct < 20 && !b.isCharging();
    }

    private void evaluate() {
        h.removeCallbacks(tick);
        long now = System.currentTimeMillis(); JSONArray ws = SetTrackStore.windows(this);
        if (batteryLow() || !SetTrackWindows.inSpan(ws, now)) { stopSelf(); return; }
        if (sampling && now - sampleStart >= SetTrackWindows.TIMEOUT_MS) endSample();
        if (sampling) { h.postDelayed(tick, Math.max(500, sampleStart + SetTrackWindows.TIMEOUT_MS - now)); return; }
        if (SetTrackWindows.inWindow(ws, now)) {
            long due = sampleStart + SetTrackWindows.EVERY_MS - now;
            if (sampleStart == 0 || due <= 0) { beginSample(now); h.postDelayed(tick, SetTrackWindows.TIMEOUT_MS); } else h.postDelayed(tick, due);
        } else { long next = SetTrackWindows.untilNext(ws, now); h.postDelayed(tick, next < 0 ? 60_000 : Math.min(next, 15 * 60_000)); }
    }

    @SuppressLint("MissingPermission")
    private void beginSample(long now) {
        sampling = true; sampleStart = now; best = null;
        for (String p : new String[] { LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER }) {
            try { if (lm.getAllProviders().contains(p)) lm.requestLocationUpdates(p, 0, 0, this, Looper.getMainLooper()); } catch (SecurityException | IllegalArgumentException ignored) {}
        }
    }

    private void endSample() {
        sampling = false; lm.removeUpdates(this); Location b = best; best = null; if (b == null) return;
        long ms = b.getTime(); String fid = SetTrackStore.festival(this);
        if (fid == null || !SetTrackWindows.inWindow(SetTrackStore.windows(this), ms) || ms - last < SetTrackWindows.SPACING_MS) return;
        last = ms;
        try { SetTrackStore.append(this, new JSONObject().put("lat", b.getLatitude()).put("lng", b.getLongitude()).put("accuracy", b.getAccuracy()).put("timestamp", ms).put("atMs", System.currentTimeMillis()).put("festivalId", fid)); } catch (JSONException ignored) {}
    }

    @Override public void onLocationChanged(Location l) {
        if (!sampling || !l.hasAccuracy() || l.getTime() < sampleStart - 1000) return;
        if (best == null || l.getAccuracy() < best.getAccuracy()) best = l;
        if (best.getAccuracy() <= (SetTrackStore.saver(this) ? 100 : 30)) { endSample(); evaluate(); }
    }
    @Override public void onStatusChanged(String p, int s, Bundle b) {}
    @Override public void onProviderEnabled(String p) {}
    @Override public void onProviderDisabled(String p) {}

    @Override public void onDestroy() { running = false; h.removeCallbacksAndMessages(null); if (lm != null) lm.removeUpdates(this); super.onDestroy(); }
}
