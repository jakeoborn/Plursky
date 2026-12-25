package com.plursky.app;

import static org.junit.Assert.*;
import java.nio.file.*;
import java.util.*;
import org.json.*;
import org.junit.Test;

// The parts of the Android app that need no phone, against the page's own rules.
public class NativeTest {
    static byte[] hex(String s) { byte[] o = new byte[s.length() / 2]; for (int i = 0; i < o.length; i++) o[i] = (byte) Integer.parseInt(s.substring(i * 2, i * 2 + 2), 16); return o; }

    @Test public void notesMatchTheJavascriptByteForByte() throws Exception {
        JSONObject v = new JSONObject(new String(Files.readAllBytes(Paths.get("../../nearby/vectors.json")))); CrewNote k = new CrewNote(hex(v.getString("secret"))), other = new CrewNote(new byte[32]); JSONArray a = v.getJSONArray("notes"); assertTrue(a.length() >= 50);
        for (int i = 0; i < a.length(); i++) { JSONObject n = a.getJSONObject(i); byte[] b = hex(n.getString("bytes"));
            assertArrayEquals(b, k.seal(n.getInt("member"), n.getDouble("lat"), n.getDouble("lng"), n.getDouble("acc"), n.getInt("stage"), n.getLong("ms"), hex(n.getString("salt"))));
            CrewNote.Place p = k.open(b); assertEquals(n.getInt("member"), p.member); assertEquals(n.getDouble("lat"), p.lat, 1e-6); assertEquals(n.getDouble("lng"), p.lng, 1e-6); assertEquals(n.getInt("stage"), p.stage); assertNull(other.open(b));
            for (int j = 1; j < b.length; j++) { byte[] c = b.clone(); c[j] ^= 1; assertNull("a changed byte is refused: " + j, k.open(c)); } }
    }
    @Test public void twoPhonesEndWithTheSameNewestNotes() throws Exception {
        Random r = new Random(7); long now = 30_000_000; CrewNote[] crews = new CrewNote[60]; for (int i = 0; i < 60; i++) { byte[] s = new byte[32]; r.nextBytes(s); crews[i] = new CrewNote(s); }
        for (int room : new int[] { 514, 182, 100, 60 }) { RelayStore a = new RelayStore(), b = new RelayStore(); Map<String, Long> best = new HashMap<>();
            for (int i = 0; i < 900; i++) { int c = r.nextInt(60), m = r.nextInt(6); long t = now - r.nextInt(600); byte[] n = crews[c].seal(m, 36, -115, 10, 1, (t + CrewNote.EPOCH) * 1000, null); if (r.nextBoolean()) a.add(n, now, false); if (r.nextBoolean()) b.add(n, now, false); }
            Map<Integer, Integer> ha = new HashMap<>(), hb = new HashMap<>(); for (byte[] f : a.haveFrames(room)) { assertTrue(f.length <= room); if (f[0] == RelayStore.HAVE) RelayStore.readHave(f, ha); } for (byte[] f : b.haveFrames(room)) if (f[0] == RelayStore.HAVE) RelayStore.readHave(f, hb);
            Deque<byte[]> ab = a.noteFrames(hb, room), ba = b.noteFrames(ha, room); int moved = 0;
            for (Object[] x : new Object[][] { { ab, b }, { ba, a } }) for (byte[] f : (Deque<byte[]>) x[0]) { assertTrue(f.length <= room); if (f[0] == RelayStore.NOTES) for (int i = 1; i + 41 <= f.length; i += 41) { moved++; assertTrue("nothing already known is sent", ((RelayStore) x[1]).add(Arrays.copyOfRange(f, i, i + 41), now, false)); } }
            assertTrue(moved > 0); assertEquals(a.size(), b.size()); Map<Integer, Integer> h2 = new HashMap<>(); for (byte[] f : b.haveFrames(room)) if (f[0] == RelayStore.HAVE) RelayStore.readHave(f, h2); assertEquals("nothing left to say", 1, a.noteFrames(h2, room).size()); }
    }
    @Test public void aBoxRefusesOldFutureAndWornNotes() throws Exception {
        CrewNote k = new CrewNote(new byte[32]); RelayStore b = new RelayStore(); long now = 30_000_000; java.util.function.LongFunction<byte[]> at = t -> { try { return k.seal(1, 1, 1, 1, 1, (t + CrewNote.EPOCH) * 1000, null); } catch (Exception e) { throw new RuntimeException(e); } };
        assertFalse(b.add(at.apply(now - 901), now, false)); assertFalse(b.add(at.apply(now + 121), now, false)); byte[] w = at.apply(now); w[0] = 24; assertFalse(b.add(w, now, false)); assertFalse(b.add(new byte[40], now, false)); assertTrue(b.add(at.apply(now), now, false)); assertFalse(b.add(at.apply(now - 30), now, false)); assertEquals(1, b.size()); b.prune(now + 901); assertEquals(0, b.size());
        for (int i = 0; i < 7000; i++) { byte[] n = new byte[41]; n[1] = 1; java.nio.ByteBuffer.wrap(n).putInt(2, i).putInt(6, (int) (now - 600 + i / 20)); b.add(n, now, false); } assertEquals("one sender of junk cannot grow the box", RelayStore.HOLD, b.size());
    }
    @Test public void setWindows() throws Exception {
        JSONArray w = new JSONArray("[{\"from\":100000000,\"to\":110000000},{\"from\":200000000,\"to\":210000000}]");
        assertTrue(SetTrackWindows.inWindow(w, 105000000)); assertFalse(SetTrackWindows.inWindow(w, 115000000)); assertTrue(SetTrackWindows.inSpan(w, 100000000 - 6 * 3600000L)); assertFalse(SetTrackWindows.inSpan(w, 100000000 - 6 * 3600000L - 1)); assertFalse(SetTrackWindows.inSpan(w, 210000001)); assertEquals(85000000, SetTrackWindows.untilNext(w, 115000000)); assertEquals(-1, SetTrackWindows.untilNext(w, 210000001)); assertFalse(SetTrackWindows.inSpan(new JSONArray(), 5));
    }
    @Test public void videoPlacesAndScreenshots() {
        double[] p = PhotoScanPlugin.parseIso6709("+36.2716-115.0103+592.1/"); assertEquals(36.2716, p[0], 1e-9); assertEquals(-115.0103, p[1], 1e-9); assertEquals(-33.9, PhotoScanPlugin.parseIso6709("-33.9000+018.4000/")[0], 1e-9);
        for (String s : new String[] { null, "", "junk", "+00.0000+000.0000/", "+99.0-200.0/" }) assertNull(PhotoScanPlugin.parseIso6709(s));
        assertTrue(PhotoScanPlugin.isScreenshot("Pictures/Screenshots/", "a.png")); assertTrue(PhotoScanPlugin.isScreenshot("DCIM/", "Screenshot_2026.jpg")); assertFalse(PhotoScanPlugin.isScreenshot("DCIM/Camera/", "PXL_2026.jpg"));
    }
}
