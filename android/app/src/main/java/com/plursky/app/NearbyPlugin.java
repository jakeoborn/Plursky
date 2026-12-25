package com.plursky.app;

import android.Manifest;
import android.bluetooth.BluetoothManager;
import android.os.Build;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

// Find friends with no signal. start({ crew: base64 of 32 bytes, member }),
// place({ lat, lng, acc, stage }), friends(), status(), stop().
@CapacitorPlugin(name = "Nearby", permissions = {
    @Permission(alias = "bt", strings = { "android.permission.BLUETOOTH_SCAN", "android.permission.BLUETOOTH_ADVERTISE", "android.permission.BLUETOOTH_CONNECT" }),
    @Permission(alias = "old", strings = { Manifest.permission.ACCESS_FINE_LOCATION })
})
public class NearbyPlugin extends Plugin {
    private String need() { return Build.VERSION.SDK_INT >= 31 ? "bt" : "old"; }
    @Override public void load() { NearbyService.onFriend = () -> notifyListeners("friend", new JSObject()); }
    @PluginMethod public void start(PluginCall call) {
        if (getPermissionState(need()) != PermissionState.GRANTED) { requestPermissionForAlias(need(), call, "answered"); return; }
        begin(call);
    }
    @PermissionCallback private void answered(PluginCall call) { if (getPermissionState(need()) == PermissionState.GRANTED) begin(call); else call.reject("Bluetooth access is off", "denied"); }
    private void begin(PluginCall call) {
        BluetoothManager bm = getContext().getSystemService(BluetoothManager.class);
        if (bm == null || bm.getAdapter() == null) { call.reject("This phone has no Bluetooth", "unsupported"); return; }
        if (!bm.getAdapter().isEnabled()) { call.reject("Bluetooth is off", "off"); return; }
        byte[] k; try { k = Base64.decode(call.getString("crew", ""), Base64.DEFAULT); } catch (IllegalArgumentException e) { k = new byte[0]; }
        Integer m = call.getInt("member"); if (k.length != 32 || m == null || m < 0 || m > 255) { call.reject("crew and member are required", "bad_args"); return; }
        NearbyService.start(getContext(), k, m); call.resolve();
    }
    @PluginMethod public void place(PluginCall call) {
        Double la = call.getDouble("lat"), lo = call.getDouble("lng"); if (la == null || lo == null) { call.reject("lat and lng are required", "bad_args"); return; }
        NearbyService.place(la, lo, call.getDouble("acc", 0d), call.getInt("stage", 0)); call.resolve();
    }
    @PluginMethod public void friends(PluginCall call) {
        JSArray a = new JSArray(); for (CrewNote.Place p : NearbyService.friends()) a.put(new JSObject().put("member", p.member).put("lat", p.lat).put("lng", p.lng).put("acc", p.acc).put("stage", p.stage).put("ms", (double) p.ms).put("hops", p.hops));
        call.resolve(new JSObject().put("friends", a));
    }
    @PluginMethod public void status(PluginCall call) { call.resolve(new JSObject().put("running", NearbyService.running).put("carrying", NearbyService.carrying()).put("met", NearbyService.met)); }
    @PluginMethod public void stop(PluginCall call) { NearbyService.stop(getContext()); call.resolve(); }
}
