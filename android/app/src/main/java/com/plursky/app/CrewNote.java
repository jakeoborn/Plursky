package com.plursky.app;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

// A sealed note, byte for byte as nearby/relay.js writes it. No Android here,
// so the same class is tested on a computer.
final class CrewNote {
    static final long EPOCH = 1767225600L; static final int SIZE = 41, SLOT = 900, CREW = 32;
    private static final SecureRandom RND = new SecureRandom();
    private final byte[] sealKey, tagKey;

    CrewNote(byte[] secret) throws GeneralSecurityException {
        byte[] prk = hmac("plursky-nearby-1".getBytes(StandardCharsets.UTF_8), secret);
        sealKey = hmac(prk, "seal\u0001".getBytes(StandardCharsets.UTF_8)); tagKey = hmac(prk, "tag\u0001".getBytes(StandardCharsets.UTF_8));
    }
    private static byte[] hmac(byte[] k, byte[] m) throws GeneralSecurityException { Mac h = Mac.getInstance("HmacSHA256"); h.init(new SecretKeySpec(k, "HmacSHA256")); return h.doFinal(m); }
    byte[] tagAt(long t, int member) throws GeneralSecurityException { return Arrays.copyOf(hmac(tagKey, ByteBuffer.allocate(5).putInt((int) (t / SLOT)).put((byte) member).array()), 4); }
    // The crew's 32 tags for one quarter hour, kept: every passing note is checked against them.
    private final java.util.Map<Long, java.util.Set<Integer>> tags = new java.util.concurrent.ConcurrentHashMap<>();
    private boolean ours(byte[] b) throws GeneralSecurityException {
        long slot = time(b) / SLOT; java.util.Set<Integer> s = tags.get(slot);
        if (s == null) { s = new java.util.HashSet<>(); for (int m = 0; m < CREW; m++) s.add(ByteBuffer.wrap(tagAt(slot * SLOT, m)).getInt()); if (tags.size() > 8) tags.clear(); tags.put(slot, s); }
        return s.contains(tag(b));
    }

    byte[] seal(int member, double lat, double lng, double acc, int stage, long ms, byte[] salt) throws GeneralSecurityException {
        long t = ms / 1000 - EPOCH; if (salt == null) { salt = new byte[3]; RND.nextBytes(salt); }
        byte[] head = ByteBuffer.allocate(12).put((byte) 1).put(tagAt(t, member)).putInt((int) t).put(salt).array();
        byte[] body = ByteBuffer.allocate(12).put((byte) member).putInt((int) Math.round(lat * 1e6)).putInt((int) Math.round(lng * 1e6)).put((byte) Math.min(255, (int) Math.ceil(acc / 2))).putShort((short) stage).array();
        return ByteBuffer.allocate(SIZE).put((byte) 0).put(head).put(crypt(Cipher.ENCRYPT_MODE, head, body)).array();
    }
    private byte[] crypt(int mode, byte[] head, byte[] in) throws GeneralSecurityException {
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding"); c.init(mode, new SecretKeySpec(sealKey, "AES"), new GCMParameterSpec(128, Arrays.copyOfRange(head, 1, 13))); c.updateAAD(head); return c.doFinal(in);
    }
    static long time(byte[] b) { return ByteBuffer.wrap(b).getInt(6) & 0xffffffffL; }
    static int tag(byte[] b) { return ByteBuffer.wrap(b).getInt(2); }

    static final class Place { int member, stage, hops; double lat, lng, acc; long ms; }
    // The crew's own note, opened; null for anyone else's.
    Place open(byte[] b) {
        if (b == null || b.length != SIZE || b[1] != 1) return null;
        try {
            if (!ours(b)) return null;
            ByteBuffer p = ByteBuffer.wrap(crypt(Cipher.DECRYPT_MODE, Arrays.copyOfRange(b, 1, 13), Arrays.copyOfRange(b, 13, SIZE)));
            Place o = new Place(); o.member = p.get() & 255; o.lat = p.getInt() / 1e6; o.lng = p.getInt() / 1e6; o.acc = (p.get() & 255) * 2; o.stage = p.getShort() & 0xffff; o.ms = (time(b) + EPOCH) * 1000; o.hops = b[0] & 255; return o;
        } catch (GeneralSecurityException e) { return null; }
    }
}
