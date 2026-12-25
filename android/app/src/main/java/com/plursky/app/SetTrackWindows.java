package com.plursky.app;

import org.json.JSONArray;
import org.json.JSONObject;

// When to run and when to sample. Plain arithmetic, tested without a phone.
final class SetTrackWindows {
    static final long LEAD_MS = 6 * 3600_000L, EVERY_MS = 120_000, TIMEOUT_MS = 30_000, SPACING_MS = 20_000;
    private SetTrackWindows() {}
    private static boolean any(JSONArray ws, long now, long lead) {
        for (int i = 0; i < ws.length(); i++) { JSONObject w = ws.optJSONObject(i); if (w != null && now >= w.optLong("from", Long.MAX_VALUE) - lead && now <= w.optLong("to", 0)) return true; }
        return false;
    }
    static boolean inWindow(JSONArray ws, long now) { return any(ws, now, 0); }
    static boolean inSpan(JSONArray ws, long now) { return any(ws, now, LEAD_MS); }
    // Milliseconds until the next window opens, or -1 when none is left.
    static long untilNext(JSONArray ws, long now) {
        long best = -1;
        for (int i = 0; i < ws.length(); i++) { JSONObject w = ws.optJSONObject(i); if (w == null) continue; long f = w.optLong("from"); if (f > now && (best < 0 || f - now < best)) best = f - now; }
        return best;
    }
}
