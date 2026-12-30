package com.grambasket.employee;

import android.Manifest;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebSettings;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {

    private static final int PERMISSION_REQUEST_CODE = 4091;
    private static final String PREFS_NAME = "gbt_employee_auth";
    private static final String KEY_AUTH_JSON = "auth_state_json";

    public static class AndroidAuthBridge {
        private final SharedPreferences prefs;

        AndroidAuthBridge(SharedPreferences prefs) {
            this.prefs = prefs;
        }

        @JavascriptInterface
        public void saveAuth(String jsonStr) {
            if (jsonStr != null) {
                prefs.edit().putString(KEY_AUTH_JSON, jsonStr).apply();
            }
        }

        @JavascriptInterface
        public String loadAuth() {
            return prefs.getString(KEY_AUTH_JSON, "");
        }

        @JavascriptInterface
        public void clearAuth() {
            prefs.edit().remove(KEY_AUTH_JSON).apply();
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Keep WebView cleanly below the system status bar and above gesture navigation bar
        WindowCompat.setDecorFitsSystemWindows(getWindow(), true);
        getWindow().setStatusBarColor(Color.parseColor("#0f172a"));
        getWindow().setNavigationBarColor(Color.parseColor("#0f172a"));
        WindowInsetsControllerCompat insetsCtrl =
            WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (insetsCtrl != null) {
            insetsCtrl.setAppearanceLightStatusBars(false);
            insetsCtrl.setAppearanceLightNavigationBars(false);
        }

        View contentRoot = findViewById(android.R.id.content);
        if (contentRoot != null) {
            ViewCompat.setOnApplyWindowInsetsListener(contentRoot, (v, windowInsets) -> {
                Insets bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsetsCompat.CONSUMED;
            });
        }

        requestRequiredRuntimePermissions();

        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebSettings ws = this.bridge.getWebView().getSettings();
            ws.setDomStorageEnabled(true);
            ws.setDatabaseEnabled(true);
            ws.setMediaPlaybackRequiresUserGesture(false);
            SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
            this.bridge.getWebView().addJavascriptInterface(new AndroidAuthBridge(prefs), "AndroidAuthBridge");
            this.bridge.getWebView().setWebChromeClient(new BridgeWebChromeClient(this.bridge) {
                @Override
                public void onPermissionRequest(final PermissionRequest request) {
                    runOnUiThread(() -> request.grant(request.getResources()));
                }
            });
        }
    }

    @Override
    public void onPause() {
        stampNativeLastActive();
        try {
            CookieManager.getInstance().flush();
        } catch (Exception ignored) {
        }
        super.onPause();
    }

    @Override
    public void onStop() {
        stampNativeLastActive();
        try {
            CookieManager.getInstance().flush();
        } catch (Exception ignored) {
        }
        super.onStop();
    }

    private void stampNativeLastActive() {
        try {
            SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
            String raw = prefs.getString(KEY_AUTH_JSON, "");
            if (raw != null && !raw.isEmpty()) {
                JSONObject obj = new JSONObject(raw);
                if (obj.has("token") && !obj.optString("token", "").isEmpty()) {
                    obj.put("lastActiveAt", System.currentTimeMillis());
                    prefs.edit().putString(KEY_AUTH_JSON, obj.toString()).apply();
                }
            }
        } catch (Exception ignored) {
        }
    }

    private void requestRequiredRuntimePermissions() {
        List<String> needed = new ArrayList<>();
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.CAMERA);
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.RECORD_AUDIO);
        }
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.POST_NOTIFICATIONS);
        }
        if (!needed.isEmpty()) {
            ActivityCompat.requestPermissions(this, needed.toArray(new String[0]), PERMISSION_REQUEST_CODE);
        }
    }
}
