package com.plursky.app;

import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.bluetooth.*;
import android.bluetooth.le.*;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.*;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import java.nio.ByteBuffer;
import java.security.GeneralSecurityException;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

// Every phone advertises one service, looks for it, and holds a link to a few
// others for as long as they are in reach. On joining, each side says which
// notes it has and sends what the other lacks; after that, news goes to every
// link at once. (Short meetings instead of held links left a friend's place
// minutes old in the simulator: scripts/sim-nearby.mjs --mode=meet.)
// Frames on the one characteristic: 1 byte kind, then
// HAVE rows, HAVE_END, NOTES, DONE (RelayStore.java).
@SuppressLint("MissingPermission")
public class NearbyService extends Service {
    static final UUID SVC = UUID.fromString("b6f1a7c0-5d1e-4c0a-9a37-706c75727331"), CH = UUID.fromString("b6f1a7c1-5d1e-4c0a-9a37-706c75727331"), CCC = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb");
    static volatile boolean running = false; static volatile int met = 0; static volatile Runnable onFriend;
    private static final RelayStore box = new RelayStore(); private static final Map<Integer, CrewNote.Place> seen = new ConcurrentHashMap<>();
    private static volatile CrewNote crew; private static volatile int me = -1; private static volatile double[] at; private static volatile long atMs;
    private static final long RETRY = 45_000, NOTE_EVERY = 30_000, JOIN_MAX = 12_000; private static final int OUT_MAX = 3, LINKS_MAX = 6;

    static void start(Context c, byte[] key, int member) { try { crew = new CrewNote(key); } catch (GeneralSecurityException e) { return; } me = member; seen.clear(); c.startForegroundService(new Intent(c, NearbyService.class)); }
    static void stop(Context c) { crew = null; at = null; seen.clear(); box.clear(); c.stopService(new Intent(c, NearbyService.class)); }
    static void place(double la, double lo, double acc, int stage) { at = new double[] { la, lo, acc, stage }; atMs = System.currentTimeMillis(); }
    static Collection<CrewNote.Place> friends() { return new ArrayList<>(seen.values()); }
    static int carrying() { return box.size(); }
    private static long now() { return System.currentTimeMillis() / 1000 - CrewNote.EPOCH; }

    private final Handler h = new Handler(Looper.getMainLooper());
    private final Map<String, Long> lastMet = new HashMap<>(); private final Map<String, Integer> mtu = new ConcurrentHashMap<>(); private final Map<String, Map<Integer, Integer>> has = new ConcurrentHashMap<>(); private final Map<String, Deque<byte[]>> outbox = new ConcurrentHashMap<>();
    private BluetoothAdapter bt; private BluetoothGattServer server; private BluetoothGattCharacteristic ch; private boolean joining = false;
    private final Map<String, Link> out = new ConcurrentHashMap<>(); private final Map<String, BluetoothDevice> in = new ConcurrentHashMap<>(); private final Set<String> sending = ConcurrentHashMap.newKeySet();

    @Override public IBinder onBind(Intent i) { return null; }
    @Override public int onStartCommand(Intent i, int f, int id) {
        getSystemService(NotificationManager.class).createNotificationChannel(new NotificationChannel("nearby", "Finding friends", NotificationManager.IMPORTANCE_LOW));
        Notification n = new NotificationCompat.Builder(this, "nearby").setSmallIcon(R.drawable.ic_note).setContentTitle("Finding your crew without signal").setContentText("Passing sealed notes between nearby Plursky phones.").setOngoing(true)
            .setContentIntent(PendingIntent.getActivity(this, 1, getPackageManager().getLaunchIntentForPackage(getPackageName()), PendingIntent.FLAG_IMMUTABLE)).build();
        try { ServiceCompat.startForeground(this, 42, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE); } catch (RuntimeException e) { stopSelf(); return START_NOT_STICKY; }
        if (running) return START_NOT_STICKY;
        BluetoothManager bm = getSystemService(BluetoothManager.class); bt = bm.getAdapter(); if (bt == null || !bt.isEnabled() || crew == null) { stopSelf(); return START_NOT_STICKY; }
        running = true; openServer(bm); advertise(); scan(); h.post(beat); return START_NOT_STICKY;
    }
    private final Runnable beat = new Runnable() { public void run() {
        box.prune(now()); double[] p = at; CrewNote c = crew;
        if (p != null && c != null && System.currentTimeMillis() - atMs < 10 * 60_000) try { byte[] n = c.seal(me, p[0], p[1], p[2], (int) p[3], atMs, null); if (box.add(n, now(), true)) spread(n, null); } catch (GeneralSecurityException ignored) {}
        h.postDelayed(this, NOTE_EVERY);
    } };
    private void take(byte[] b, String from) {
        if (!box.add(b, now(), false)) return; b = b.clone(); b[0]++; spread(b, from); CrewNote c = crew; CrewNote.Place p = c == null ? null : c.open(b); if (p == null || p.member == me) return;
        CrewNote.Place was = seen.get(p.member); if (was == null || p.ms > was.ms) { seen.put(p.member, p); Runnable r = onFriend; if (r != null) h.post(r); }
    }
    // ── Frames ──
    private void readNotes(byte[] v, String from) { for (int i = 1, n = 0; i + CrewNote.SIZE <= v.length && n < 16; i += CrewNote.SIZE, n++) take(Arrays.copyOfRange(v, i, i + CrewNote.SIZE), from); }

    private void spread(byte[] note, String from) {   // news goes to every link but the one it came by
        byte[] f = ByteBuffer.allocate(1 + CrewNote.SIZE).put(RelayStore.NOTES).put(note).array();
        for (Map.Entry<String, Link> l : out.entrySet()) if (!l.getKey().equals(from)) l.getValue().add(f);
        for (Map.Entry<String, BluetoothDevice> d : in.entrySet()) if (!d.getKey().equals(from) && mtu.getOrDefault(d.getKey(), 23) - 3 >= f.length) { Deque<byte[]> q = outbox.get(d.getKey()); if (q != null && q.size() < 500) { q.add(f); push(d.getValue(), false); } }
    }

    // ── The side that waits ──
    private void openServer(BluetoothManager bm) {
        server = bm.openGattServer(this, new BluetoothGattServerCallback() {
            @Override public void onConnectionStateChange(BluetoothDevice d, int s, int st) { String a = d.getAddress(); if (st != BluetoothProfile.STATE_CONNECTED) { in.remove(a); sending.remove(a); mtu.remove(a); has.remove(a); outbox.remove(a); } else if (in.size() + out.size() >= LINKS_MAX) server.cancelConnection(d); else { in.put(a, d); outbox.put(a, new java.util.concurrent.ConcurrentLinkedDeque<>()); } }
            @Override public void onMtuChanged(BluetoothDevice d, int m) { mtu.put(d.getAddress(), m); }
            @Override public void onDescriptorWriteRequest(BluetoothDevice d, int r, BluetoothGattDescriptor x, boolean p, boolean resp, int o, byte[] v) { if (resp) server.sendResponse(d, r, BluetoothGatt.GATT_SUCCESS, 0, null); }
            @Override public void onCharacteristicWriteRequest(BluetoothDevice d, int r, BluetoothGattCharacteristic c, boolean p, boolean resp, int o, byte[] v) {
                if (resp) server.sendResponse(d, r, BluetoothGatt.GATT_SUCCESS, 0, null); if (v == null || v.length == 0) return; String a = d.getAddress(); int room = mtu.getOrDefault(a, 23) - 3;
                if (v[0] == RelayStore.HAVE) RelayStore.readHave(v, has.computeIfAbsent(a, x -> new HashMap<>()));
                else if (v[0] == RelayStore.HAVE_END) { Deque<byte[]> q = outbox.get(a); Map<Integer, Integer> h = has.remove(a); if (q != null) { q.addAll(box.haveFrames(room)); q.addAll(box.noteFrames(h == null ? new HashMap<>() : h, room)); push(d, false); } }
                else if (v[0] == RelayStore.NOTES) readNotes(v, a);
            }
            @Override public void onNotificationSent(BluetoothDevice d, int s) { push(d, true); }
        });
        if (server == null) return; BluetoothGattService s = new BluetoothGattService(SVC, BluetoothGattService.SERVICE_TYPE_PRIMARY);
        ch = new BluetoothGattCharacteristic(CH, BluetoothGattCharacteristic.PROPERTY_WRITE | BluetoothGattCharacteristic.PROPERTY_NOTIFY, BluetoothGattCharacteristic.PERMISSION_WRITE); ch.addDescriptor(new BluetoothGattDescriptor(CCC, BluetoothGattDescriptor.PERMISSION_READ | BluetoothGattDescriptor.PERMISSION_WRITE)); s.addCharacteristic(ch); server.addService(s);
    }
    // One frame at a time to each phone: the next leaves when the last is away.
    @SuppressWarnings("deprecation") private synchronized void push(BluetoothDevice d, boolean sent) {
        String a = d.getAddress(); if (sent) sending.remove(a); if (server == null || sending.contains(a)) return;
        Deque<byte[]> q = outbox.get(a); byte[] f = q == null ? null : q.poll(); if (f == null) return; sending.add(a);
        if (Build.VERSION.SDK_INT >= 33) server.notifyCharacteristicChanged(d, ch, false, f); else { ch.setValue(f); server.notifyCharacteristicChanged(d, ch, false); }
    }
    private final AdvertiseCallback adv = new AdvertiseCallback() {};
    private void advertise() { BluetoothLeAdvertiser a = bt.getBluetoothLeAdvertiser(); if (a != null) a.startAdvertising(new AdvertiseSettings.Builder().setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_LOW_LATENCY).setTxPowerLevel(AdvertiseSettings.ADVERTISE_TX_POWER_HIGH).setConnectable(true).build(), new AdvertiseData.Builder().addServiceUuid(new ParcelUuid(SVC)).build(), adv); }

    // ── The side that connects ──
    private final ScanCallback sc = new ScanCallback() { @Override public void onScanResult(int t, ScanResult r) {
        String a = r.getDevice().getAddress(); long n = SystemClock.elapsedRealtime(); Long l = lastMet.get(a);
        if (joining || out.size() >= OUT_MAX || out.size() + in.size() >= LINKS_MAX || out.containsKey(a) || in.containsKey(a) || (l != null && n - l < RETRY)) return;
        if (lastMet.size() > 2000) lastMet.values().removeIf(x -> n - x > RETRY); lastMet.put(a, n); joining = true; Link k = new Link(a); k.g = r.getDevice().connectGatt(NearbyService.this, false, k, BluetoothDevice.TRANSPORT_LE); out.put(a, k); h.postDelayed(k.late, JOIN_MAX);
    } };
    private void scan() { BluetoothLeScanner s = bt.getBluetoothLeScanner(); if (s != null) s.startScan(Collections.singletonList(new ScanFilter.Builder().setServiceUuid(new ParcelUuid(SVC)).build()), new ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_BALANCED).build(), sc); }

    private final class Link extends BluetoothGattCallback {
        final String a; BluetoothGatt g; private int m = 23; private boolean haveSent, haveRead, joined, busy; private final Map<Integer, Integer> theyHave = new HashMap<>(); private final Deque<byte[]> q = new ArrayDeque<>();
        final Runnable late = () -> { if (!joined) end(); };
        Link(String a) { this.a = a; }
        void end() { h.removeCallbacks(late); if (out.remove(a) != null && !joined) joining = false; BluetoothGatt x = g; if (x != null) { x.disconnect(); x.close(); } }
        synchronized void add(byte[] f) { if (joined && m - 3 >= f.length && q.size() < 500) { q.add(f); pump(); } }
        private synchronized void pump() { if (busy) return; byte[] f = q.poll(); if (f == null) return; busy = true; send(f); }
        @Override public void onConnectionStateChange(BluetoothGatt x, int s, int st) { g = x; if (st == BluetoothProfile.STATE_CONNECTED && s == BluetoothGatt.GATT_SUCCESS) { if (!x.requestMtu(517)) x.discoverServices(); } else h.post(this::end); }
        @Override public void onMtuChanged(BluetoothGatt x, int n, int s) { if (s == BluetoothGatt.GATT_SUCCESS) m = n; x.discoverServices(); }
        @SuppressWarnings("deprecation") @Override public void onServicesDiscovered(BluetoothGatt x, int s) {
            BluetoothGattCharacteristic c = c(); BluetoothGattDescriptor d = c == null ? null : c.getDescriptor(CCC); if (d == null) { h.post(this::end); return; } x.setCharacteristicNotification(c, true);
            if (Build.VERSION.SDK_INT >= 33) x.writeDescriptor(d, BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE); else { d.setValue(BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE); x.writeDescriptor(d); }
        }
        private BluetoothGattCharacteristic c() { BluetoothGattService s = g == null ? null : g.getService(SVC); return s == null ? null : s.getCharacteristic(CH); }
        @SuppressWarnings("deprecation") private void send(byte[] f) { BluetoothGattCharacteristic c = c(); if (c == null) return; if (Build.VERSION.SDK_INT >= 33) g.writeCharacteristic(c, f, BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT); else { c.setWriteType(BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT); c.setValue(f); g.writeCharacteristic(c); } }
        // First what we have, then, once their list has arrived, what they lack.
        @Override public synchronized void onDescriptorWrite(BluetoothGatt x, BluetoothGattDescriptor d, int s) { q.addAll(box.haveFrames(m - 3)); haveSent = true; pump(); if (haveRead) notes(); }
        @Override public synchronized void onCharacteristicWrite(BluetoothGatt x, BluetoothGattCharacteristic c, int s) { busy = false; pump(); }
        private void notes() { q.addAll(box.noteFrames(theyHave, m - 3)); theyHave.clear(); joined = true; joining = false; met++; pump(); }
        private synchronized void got(byte[] v) {
            if (v == null || v.length == 0) return;
            if (v[0] == RelayStore.HAVE) RelayStore.readHave(v, theyHave); else if (v[0] == RelayStore.HAVE_END) { haveRead = true; if (haveSent && !joined) notes(); }
        }
        // Notes are read outside this link's lock: passing them on takes the other links' locks.
        private void in(byte[] v) { if (v != null && v.length > 0 && v[0] == RelayStore.NOTES) readNotes(v, a); else got(v); }
        @SuppressWarnings("deprecation") @Override public void onCharacteristicChanged(BluetoothGatt x, BluetoothGattCharacteristic c) { if (Build.VERSION.SDK_INT < 33) in(c.getValue()); }
        @Override public void onCharacteristicChanged(BluetoothGatt x, BluetoothGattCharacteristic c, byte[] v) { in(v); }
    }
    @Override public void onDestroy() {
        running = false; h.removeCallbacksAndMessages(null); for (Link l : new ArrayList<>(out.values())) l.end();
        try { if (bt != null && bt.getBluetoothLeAdvertiser() != null) bt.getBluetoothLeAdvertiser().stopAdvertising(adv); if (bt != null && bt.getBluetoothLeScanner() != null) bt.getBluetoothLeScanner().stopScan(sc); if (server != null) server.close(); } catch (RuntimeException ignored) {}
        super.onDestroy();
    }
}
