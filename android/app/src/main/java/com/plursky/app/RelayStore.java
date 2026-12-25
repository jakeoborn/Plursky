package com.plursky.app;

import java.nio.ByteBuffer;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

// The notes a phone carries for everyone, under the limits in nearby/relay.js,
// and the frames two phones swap when they meet. No Android here either.
final class RelayStore {
    static final int MAX_AGE = 900, FUTURE = 120, MAX_HOPS = 24, HOLD = 6000, PER_MEET = 1000, HAVE_MAX = 1500;
    static final byte HAVE = 1, NOTES = 2, DONE = 3, HAVE_END = 4;
    private final Map<Integer, byte[]> notes = new HashMap<>();

    synchronized boolean add(byte[] b, long now, boolean own) {
        if (b == null || b.length != CrewNote.SIZE || b[1] != 1) return false;
        long t = CrewNote.time(b); int hops = own ? 0 : (b[0] & 255) + 1;
        if (t > now + FUTURE || now - t > MAX_AGE || hops > MAX_HOPS) return false;
        int tag = CrewNote.tag(b); byte[] was = notes.get(tag);
        if (was != null && CrewNote.time(was) >= t) { if (CrewNote.time(was) == t && hops < (was[0] & 255)) was[0] = (byte) hops; return false; }
        if (was == null && notes.size() >= HOLD) {
            Integer old = null; long tOld = Long.MAX_VALUE; for (Map.Entry<Integer, byte[]> e : notes.entrySet()) if (CrewNote.time(e.getValue()) < tOld) { tOld = CrewNote.time(e.getValue()); old = e.getKey(); }
            if (t <= tOld) return false; notes.remove(old);
        }
        byte[] c = b.clone(); c[0] = (byte) hops; notes.put(tag, c); return true;
    }
    synchronized void prune(long now) { notes.values().removeIf(b -> now - CrewNote.time(b) > MAX_AGE); }
    synchronized int size() { return notes.size(); }
    synchronized void clear() { notes.clear(); }

    private synchronized List<byte[]> newest() { List<byte[]> a = new ArrayList<>(); for (byte[] b : notes.values()) a.add(b.clone()); a.sort((x, y) -> Long.compare(CrewNote.time(y), CrewNote.time(x))); return a; }
    // HAVE rows are 5 bytes: 3 of the tag, 2 of the time (seconds, wrapping at 18 hours; notes live 15 minutes).
    private static int key(byte[] b) { return CrewNote.tag(b) >>> 8; }
    Deque<byte[]> haveFrames(int room) {
        List<byte[]> a = newest(); int n = Math.min(a.size(), HAVE_MAX), per = Math.max(1, (room - 1) / 5); Deque<byte[]> q = new ArrayDeque<>();
        for (int i = 0; i < n; i += per) { int m = Math.min(per, n - i); ByteBuffer o = ByteBuffer.allocate(1 + m * 5).put(HAVE); for (int j = 0; j < m; j++) { byte[] b = a.get(i + j); int k = key(b); o.put((byte) (k >> 16)).put((byte) (k >> 8)).put((byte) k).putShort((short) CrewNote.time(b)); } q.add(o.array()); }
        q.add(new byte[] { HAVE_END }); return q;
    }
    static void readHave(byte[] v, Map<Integer, Integer> into) { for (int i = 1; i + 5 <= v.length && into.size() < HAVE_MAX; i += 5) into.put((v[i] & 255) << 16 | (v[i + 1] & 255) << 8 | (v[i + 2] & 255), (v[i + 3] & 255) << 8 | (v[i + 4] & 255)); }
    Deque<byte[]> noteFrames(Map<Integer, Integer> have, int room) {
        List<byte[]> a = new ArrayList<>(); for (byte[] b : newest()) { Integer t = have.get(key(b)); if (t == null || (short) (CrewNote.time(b) - t) > 0) { a.add(b); if (a.size() == PER_MEET) break; } }
        // A phone that would not raise the packet size cannot take a note in one frame, so it gets none.
        int per = (room - 1) / CrewNote.SIZE; Deque<byte[]> q = new ArrayDeque<>();
        for (int i = 0; per > 0 && i < a.size(); i += per) { int m = Math.min(per, a.size() - i); ByteBuffer o = ByteBuffer.allocate(1 + m * CrewNote.SIZE).put(NOTES); for (int j = 0; j < m; j++) o.put(a.get(i + j)); q.add(o.array()); }
        q.add(new byte[] { DONE }); return q;
    }
}
