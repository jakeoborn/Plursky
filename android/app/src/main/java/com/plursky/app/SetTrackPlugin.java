package com.plursky.app;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

// Set tracking with the screen locked. Same calls and fix shape as
// ios/App/App/SetTrackPlugin.swift: the page arms it with the set windows
// while visible, drains the fixes later, and the copy here is deleted.
@CapacitorPlugin(name = "SetTrack")
public class SetTrackPlugin extends Plugin {
    private String auth() {
        return getContext().checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ? "whenInUse" : "notDetermined";
    }
    private JSObject state() throws JSONException {
        String fid = SetTrackStore.festival(getContext());
        return new JSObject().put("auth", auth()).put("tracking", SetTrackService.running).put("festivalId", fid == null ? JSONObject.NULL : fid);
    }
    @PluginMethod
    public void status(PluginCall call) {
        try { call.resolve(state().put("held", SetTrackStore.read(getContext()).length()).put("internal", false).put("testUntil", 0).put("testFixes", 0)); }
        catch (JSONException e) { call.reject("status failed"); }
    }
    @PluginMethod
    public void arm(PluginCall call) {
        String fid = call.getString("festivalId"); JSArray ws = call.getArray("windows");
        if (fid == null || ws == null) { call.reject("festivalId and windows are required"); return; }
        SetTrackStore.arm(getContext(), fid, ws, Boolean.TRUE.equals(call.getBoolean("saver", false)));
        // Android lets a location service start only while the app is open; this call is.
        if (!"notDetermined".equals(auth()) && SetTrackWindows.inSpan(ws, System.currentTimeMillis())) SetTrackService.start(getContext());
        else SetTrackService.stop(getContext());
        try { call.resolve(state()); } catch (JSONException e) { call.reject("arm failed"); }
    }
    @PluginMethod
    public void disarm(PluginCall call) { Context c = getContext(); SetTrackService.stop(c); SetTrackStore.disarm(c); SetTrackStore.clear(c); call.resolve(); }
    @PluginMethod
    public void drain(PluginCall call) {
        JSONArray f = SetTrackStore.drain(getContext()); String fid = SetTrackStore.festival(getContext());
        try { call.resolve(new JSObject().put("festivalId", fid == null ? JSONObject.NULL : fid).put("fixes", f)); } catch (Exception e) { call.reject("drain failed"); }
    }
    @PluginMethod
    public void clear(PluginCall call) { SetTrackStore.clear(getContext()); call.resolve(); }
}
