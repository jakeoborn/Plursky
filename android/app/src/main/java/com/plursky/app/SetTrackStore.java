package com.plursky.app;

import android.content.Context;
import android.content.SharedPreferences;
import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.FileReader;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

// The armed windows and the fixes not yet drained. Private to the app, never backed up.
final class SetTrackStore {
    private SetTrackStore() {}
    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("set-track", Context.MODE_PRIVATE); }
    private static File file(Context c) { return new File(c.getNoBackupFilesDir(), "set-track.jsonl"); }
    static void arm(Context c, String fid, JSONArray ws, boolean saver) { prefs(c).edit().putString("fid", fid).putString("ws", ws.toString()).putBoolean("saver", saver).apply(); }
    static void disarm(Context c) { prefs(c).edit().clear().apply(); }
    static String festival(Context c) { return prefs(c).getString("fid", null); }
    static boolean saver(Context c) { return prefs(c).getBoolean("saver", false); }
    static JSONArray windows(Context c) { try { return new JSONArray(prefs(c).getString("ws", "[]")); } catch (JSONException e) { return new JSONArray(); } }
    static synchronized void append(Context c, JSONObject fix) {
        try (FileOutputStream o = new FileOutputStream(file(c), true)) { o.write((fix + "\n").getBytes(StandardCharsets.UTF_8)); } catch (IOException ignored) {}
    }
    static synchronized JSONArray read(Context c) {
        JSONArray a = new JSONArray(); File f = file(c); if (!f.exists()) return a;
        try (BufferedReader r = new BufferedReader(new FileReader(f))) { String l; while ((l = r.readLine()) != null) { try { a.put(new JSONObject(l)); } catch (JSONException ignored) {} } } catch (IOException ignored) {}
        return a;
    }
    static synchronized JSONArray drain(Context c) { JSONArray a = read(c); clear(c); return a; }
    static synchronized void clear(Context c) { file(c).delete(); }
}
