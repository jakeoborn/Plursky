package com.plursky.app;

import android.graphics.Color;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// The app's light or dark choice, carried to the bars around the page. Same
// contract as ios/App/App/AppearancePlugin.swift.
@CapacitorPlugin(name = "Appearance")
public class AppearancePlugin extends Plugin {
    @PluginMethod
    public void setStyle(PluginCall call) {
        String style = call.getString("style", "system");
        getActivity().runOnUiThread(() -> {
            int night = getContext().getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK;
            boolean light = "light".equals(style) || (!"dark".equals(style) && night != android.content.res.Configuration.UI_MODE_NIGHT_YES);
            WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getActivity().getWindow(), getActivity().getWindow().getDecorView());
            c.setAppearanceLightStatusBars(light);
            c.setAppearanceLightNavigationBars(light);
            getActivity().findViewById(android.R.id.content).setBackgroundColor(Color.parseColor(light ? "#F7F6F2" : "#0A0A0C"));
            call.resolve();
        });
    }
}
