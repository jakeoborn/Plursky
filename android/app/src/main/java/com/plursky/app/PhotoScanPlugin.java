package com.plursky.app;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.ImageDecoder;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import androidx.exifinterface.media.ExifInterface;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

// "Scan my weekend" on Android. Same calls, same answers as
// ios/App/App/PhotoScanPlugin.swift, so the page's tagging code is shared.
// The time is the capture time Android read from the file; an item with none
// is left out rather than given the date it was saved.
@CapacitorPlugin(
    name = "PhotoScan",
    permissions = {
        @Permission(alias = "legacy", strings = { Manifest.permission.READ_EXTERNAL_STORAGE, Manifest.permission.ACCESS_MEDIA_LOCATION }),
        @Permission(alias = "media", strings = { "android.permission.READ_MEDIA_IMAGES", "android.permission.READ_MEDIA_VIDEO", Manifest.permission.ACCESS_MEDIA_LOCATION }),
        @Permission(alias = "partial", strings = { "android.permission.READ_MEDIA_IMAGES", "android.permission.READ_MEDIA_VIDEO", "android.permission.READ_MEDIA_VISUAL_USER_SELECTED", Manifest.permission.ACCESS_MEDIA_LOCATION })
    }
)
public class PhotoScanPlugin extends Plugin {
    private final ExecutorService io = Executors.newSingleThreadExecutor();

    private String alias() { return Build.VERSION.SDK_INT >= 34 ? "partial" : Build.VERSION.SDK_INT >= 33 ? "media" : "legacy"; }
    private boolean has(String p) { return getContext().checkSelfPermission(p) == android.content.pm.PackageManager.PERMISSION_GRANTED; }

    // "limited" is Android 14's "select photos": the scan sees only those.
    private String status() {
        boolean all = Build.VERSION.SDK_INT >= 33
            ? has("android.permission.READ_MEDIA_IMAGES") && has("android.permission.READ_MEDIA_VIDEO")
            : has(Manifest.permission.READ_EXTERNAL_STORAGE);
        if (all) return "authorized";
        if (Build.VERSION.SDK_INT >= 34 && has("android.permission.READ_MEDIA_VISUAL_USER_SELECTED")) return "limited";
        return getPermissionState(alias()) == PermissionState.DENIED ? "denied" : "notDetermined";
    }

    @PluginMethod
    public void requestAccess(PluginCall call) {
        String s = status();
        if ("authorized".equals(s) || "denied".equals(s)) { call.resolve(new JSObject().put("status", s)); return; }
        requestPermissionForAlias(alias(), call, "accessAnswered");
    }

    @PermissionCallback
    private void accessAnswered(PluginCall call) {
        String s = status();
        call.resolve(new JSObject().put("status", "notDetermined".equals(s) ? "denied" : s));
    }

    @PluginMethod
    public void scan(PluginCall call) {
        Double from = call.getDouble("startMs"), to = call.getDouble("endMs");
        if (from == null || to == null || to <= from) { call.reject("startMs and endMs are required", "bad_range"); return; }
        String s = status();
        if (!"authorized".equals(s) && !"limited".equals(s)) { call.resolve(new JSObject().put("status", s).put("assets", new JSArray())); return; }
        io.execute(() -> {
            try {
                JSArray out = new JSArray();
                int[] skipped = { 0, 0 };
                query(from.longValue(), to.longValue(), out, skipped);
                call.resolve(new JSObject().put("status", s).put("assets", out).put("screenshotsSkipped", skipped[0]).put("undatedSkipped", skipped[1]));
            } catch (Exception e) { call.reject("Couldn't read the photo library", "unreadable", e); }
        });
    }

    private void query(long from, long to, JSArray out, int[] skipped) {
        ContentResolver cr = getContext().getContentResolver();
        Uri files = MediaStore.Files.getContentUri(MediaStore.VOLUME_EXTERNAL);
        String[] cols = { MediaStore.Files.FileColumns._ID, MediaStore.Files.FileColumns.MEDIA_TYPE, MediaStore.MediaColumns.DATE_TAKEN,
            MediaStore.MediaColumns.DISPLAY_NAME, MediaStore.MediaColumns.DURATION,
            Build.VERSION.SDK_INT >= 29 ? MediaStore.MediaColumns.RELATIVE_PATH : MediaStore.MediaColumns.DATA };
        String kind = MediaStore.Files.FileColumns.MEDIA_TYPE + " IN (" + MediaStore.Files.FileColumns.MEDIA_TYPE_IMAGE + "," + MediaStore.Files.FileColumns.MEDIA_TYPE_VIDEO + ")";
        // Items with no capture time that were saved in the window are counted, not guessed at.
        try (Cursor c = cr.query(files, new String[] { MediaStore.Files.FileColumns._ID },
            kind + " AND " + MediaStore.MediaColumns.DATE_TAKEN + " IS NULL AND " + MediaStore.MediaColumns.DATE_ADDED + " BETWEEN ? AND ?",
            new String[] { String.valueOf(from / 1000), String.valueOf(to / 1000) }, null)) { if (c != null) skipped[1] = c.getCount(); }
        try (Cursor c = cr.query(files, cols, kind + " AND " + MediaStore.MediaColumns.DATE_TAKEN + " BETWEEN ? AND ?",
            new String[] { String.valueOf(from), String.valueOf(to) }, MediaStore.MediaColumns.DATE_TAKEN + " ASC, " + MediaStore.Files.FileColumns._ID + " ASC")) {
            if (c == null) return;
            while (c.moveToNext()) {
                String path = c.getString(5), name = c.getString(3);
                if (isScreenshot(path, name)) { skipped[0]++; continue; }
                boolean video = c.getInt(1) == MediaStore.Files.FileColumns.MEDIA_TYPE_VIDEO;
                Uri uri = ContentUris.withAppendedId(video ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI : MediaStore.Images.Media.EXTERNAL_CONTENT_URI, c.getLong(0));
                JSObject row = new JSObject().put("id", uri.toString()).put("mediaType", video ? "video" : "image")
                    .put("createdMs", (double) c.getLong(2)).put("duration", video ? c.getLong(4) / 1000.0 : 0).put("name", name);
                double[] at = video ? videoPlace(uri) : photoPlace(uri);
                if (at != null) { row.put("lat", at[0]); row.put("lng", at[1]); if (at[2] >= 0) row.put("acc", at[2]); }
                out.put(row);
            }
        }
    }

    static boolean isScreenshot(String path, String name) {
        String p = (path == null ? "" : path).toLowerCase(java.util.Locale.ROOT), n = (name == null ? "" : name).toLowerCase(java.util.Locale.ROOT);
        return p.contains("screenshot") || p.contains("screen recordings") || n.startsWith("screenshot") || n.startsWith("screen_recording") || n.startsWith("screen recording");
    }

    // "+36.2716-115.0103/" or "+36.2716-115.0103+592.1/", as cameras write it in a video.
    static double[] parseIso6709(String s) {
        if (s == null) return null;
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("^([+-]\\d+(?:\\.\\d+)?)([+-]\\d+(?:\\.\\d+)?)").matcher(s.trim());
        if (!m.find()) return null;
        double la = Double.parseDouble(m.group(1)), lo = Double.parseDouble(m.group(2));
        return Math.abs(la) > 90 || Math.abs(lo) > 180 || (la == 0 && lo == 0) ? null : new double[] { la, lo, -1 };
    }

    private double[] photoPlace(Uri uri) {
        try (InputStream in = getContext().getContentResolver().openInputStream(original(uri))) {
            if (in == null) return null;
            ExifInterface x = new ExifInterface(in);
            double[] ll = x.getLatLong();
            if (ll == null || (ll[0] == 0 && ll[1] == 0)) return null;
            return new double[] { ll[0], ll[1], x.getAttributeDouble(ExifInterface.TAG_GPS_H_POSITIONING_ERROR, -1) };
        } catch (Exception | Error e) { return null; }
    }

    private double[] videoPlace(Uri uri) {
        MediaMetadataRetriever r = new MediaMetadataRetriever();
        try { r.setDataSource(getContext(), original(uri)); return parseIso6709(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_LOCATION)); }
        catch (Exception e) { return null; }
        finally { try { r.release(); } catch (Exception ignored) {} }
    }

    // Android hides the location of someone's photos from apps unless this is asked for.
    private Uri original(Uri uri) {
        return Build.VERSION.SDK_INT >= 29 && has(Manifest.permission.ACCESS_MEDIA_LOCATION) ? MediaStore.setRequireOriginal(uri) : uri;
    }

    private File dir() { File d = new File(getContext().getCacheDir(), "plursky-scan"); d.mkdirs(); return d; }

    @PluginMethod
    public void export(PluginCall call) {
        String id = call.getString("id");
        if (id == null || !id.startsWith("content://media/")) { call.reject("id is required", "bad_id"); return; }
        io.execute(() -> {
            Uri uri = Uri.parse(id);
            String mime = getContext().getContentResolver().getType(uri), name = null;
            try (Cursor c = getContext().getContentResolver().query(uri, new String[] { MediaStore.MediaColumns.DISPLAY_NAME }, null, null, null)) {
                if (c == null || !c.moveToFirst()) { call.reject("That photo is no longer in the library", "not_found"); return; }
                name = c.getString(0);
            } catch (Exception e) { call.reject("No photo library access", "no_access", e); return; }
            String base = uri.getLastPathSegment(), stem = name == null ? base : name.replaceFirst("\\.[^.]+$", "");
            boolean video = mime != null && mime.startsWith("video/");
            boolean asIs = video || "image/jpeg".equals(mime) || "image/png".equals(mime) || "image/webp".equals(mime);
            String ext = video ? ("video/quicktime".equals(mime) ? "mov" : "video/webm".equals(mime) ? "webm" : "mp4") : "image/png".equals(mime) ? "png" : "image/webp".equals(mime) ? "webp" : "jpg";
            File out = new File(dir(), (video ? "v" : "i") + base + "." + ext);
            try {
                if (asIs) copy(uri, out);
                else { // HEIC and raw photos become JPEG, which every WebView can show
                    Bitmap b = Build.VERSION.SDK_INT >= 28 ? ImageDecoder.decodeBitmap(ImageDecoder.createSource(getContext().getContentResolver(), uri), (d, i, src) -> d.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE))
                        : MediaStore.Images.Media.getBitmap(getContext().getContentResolver(), uri);
                    try (OutputStream o = new FileOutputStream(out)) { b.compress(Bitmap.CompressFormat.JPEG, 90, o); }
                    b.recycle(); mime = "image/jpeg"; carryExif(uri, out);
                }
            } catch (Exception | OutOfMemoryError e) { out.delete(); call.reject("Couldn't read that " + (video ? "video" : "photo"), "unreadable"); return; }
            call.resolve(new JSObject().put("path", Uri.fromFile(out).toString()).put("mimeType", mime == null ? "image/jpeg" : mime).put("name", stem + "." + ext));
        });
    }

    private void copy(Uri uri, File out) throws java.io.IOException {
        try (InputStream in = getContext().getContentResolver().openInputStream(original(uri)); OutputStream o = new FileOutputStream(out)) {
            if (in == null) throw new java.io.IOException("no stream");
            byte[] b = new byte[1 << 16]; int n; while ((n = in.read(b)) > 0) o.write(b, 0, n);
        }
    }

    private void carryExif(Uri uri, File out) {
        try (InputStream in = getContext().getContentResolver().openInputStream(original(uri))) {
            ExifInterface a = new ExifInterface(in), b = new ExifInterface(out);
            for (String t : new String[] { ExifInterface.TAG_DATETIME_ORIGINAL, ExifInterface.TAG_OFFSET_TIME_ORIGINAL, ExifInterface.TAG_GPS_LATITUDE, ExifInterface.TAG_GPS_LATITUDE_REF, ExifInterface.TAG_GPS_LONGITUDE, ExifInterface.TAG_GPS_LONGITUDE_REF, ExifInterface.TAG_GPS_H_POSITIONING_ERROR }) { String v = a.getAttribute(t); if (v != null) b.setAttribute(t, v); }
            b.saveAttributes();   // the decoder already turned the pixels upright, so no orientation is carried
        } catch (Exception | Error ignored) {}
    }

    @PluginMethod
    public void discard(PluginCall call) {
        String path = call.getString("path"); Uri u = path == null ? null : Uri.parse(path);
        if (u == null || !"file".equals(u.getScheme()) || u.getPath() == null) { call.reject("path is required", "bad_path"); return; }
        try {
            File f = new File(u.getPath()).getCanonicalFile();
            if (!f.getPath().startsWith(dir().getCanonicalPath() + File.separator)) { call.reject("Not a scan export", "bad_path"); return; }
            f.delete(); call.resolve();
        } catch (java.io.IOException e) { call.reject("Not a scan export", "bad_path"); }
    }
}
