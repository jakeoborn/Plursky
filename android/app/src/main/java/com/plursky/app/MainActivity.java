package com.plursky.app;

import android.os.Bundle;
import android.view.View;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppearancePlugin.class);
        registerPlugin(PhotoScanPlugin.class);
        registerPlugin(SetTrackPlugin.class);
        registerPlugin(NearbyPlugin.class);
        super.onCreate(savedInstanceState);
        // Android 15 and later draw apps under the status and navigation bars,
        // and the WebView does not report those bars to CSS everywhere. Pad
        // the page's container instead, so nothing sits under the clock, a
        // camera hole or the keyboard.
        View root = findViewById(android.R.id.content);
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
            Insets i = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime());
            v.setPadding(i.left, i.top, i.right, i.bottom);
            return WindowInsetsCompat.CONSUMED;
        });
    }
}
