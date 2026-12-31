package com.grambasket.employee;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebSettings;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {

    private static final int PERMISSION_REQUEST_CODE = 4091;
    private static final String PREFS_NAME = "gbt_employee_auth";
    private static final String KEY_AUTH_JSON = "auth_state_json";

    public static class AndroidAuthBridge {
        private final SharedPreferences prefs;
        private final Context appContext;

        AndroidAuthBridge(SharedPreferences prefs, Context appContext) {
            this.prefs = prefs;
            this.appContext = appContext;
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

        @JavascriptInterface
        public void setBadgeCount(int count) {
            int safeCount = Math.max(0, count);
            try {
                String pkgName = appContext.getPackageName();
                String className = MainActivity.class.getName();

                // Samsung / LG / standard launcher badge broadcast
                Intent standardIntent = new Intent("android.intent.action.BADGE_COUNT_UPDATE");
                standardIntent.putExtra("badge_count", safeCount);
                standardIntent.putExtra("badge_count_package_name", pkgName);
                standardIntent.putExtra("badge_count_class_name", className);
                appContext.sendBroadcast(standardIntent);

                // Sony launcher badge broadcast
                Intent sonyIntent = new Intent("com.sonyericsson.home.action.UPDATE_BADGE");
                sonyIntent.putExtra("com.sonyericsson.home.intent.extra.badge.PACKAGE_NAME", pkgName);
                sonyIntent.putExtra("com.sonyericsson.home.intent.extra.badge.ACTIVITY_NAME", className);
                sonyIntent.putExtra("com.sonyericsson.home.intent.extra.badge.MESSAGE", safeCount > 0 ? String.valueOf(safeCount) : "");
                sonyIntent.putExtra("com.sonyericsson.home.intent.extra.badge.SHOW_MESSAGE", safeCount > 0);
                appContext.sendBroadcast(sonyIntent);

                // Clear active notifications from shade when unread count reaches 0
                if (safeCount == 0) {
                    NotificationManager nm = (NotificationManager) appContext.getSystemService(Context.NOTIFICATION_SERVICE);
                    if (nm != null) {
                        nm.cancelAll();
                    }
                }
            } catch (Exception ignored) {
            }
        }

        @JavascriptInterface
        public void installApkUpdate(String downloadUrl, String version) {
            if (downloadUrl == null || downloadUrl.trim().isEmpty()) return;
            new Thread(() -> {
                try {
                    cleanupOldApks(appContext);
                    File updatesDir = new File(appContext.getFilesDir(), "updates");
                    if (!updatesDir.exists()) updatesDir.mkdirs();
                    String safeVer = (version == null ? "latest" : version).replaceAll("[^a-zA-Z0-9._-]", "");
                    File outFile = new File(updatesDir, "GramBasket-Employee-v" + safeVer + ".apk");

                    URL url = new URL(downloadUrl.trim());
                    HttpURLConnection conn = (HttpURLConnection) url.openConnection();
                    conn.setInstanceFollowRedirects(true);
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(60000);
                    conn.connect();
                    if (conn.getResponseCode() < 200 || conn.getResponseCode() >= 300) {
                        return;
                    }
                    try (InputStream in = conn.getInputStream();
                         FileOutputStream out = new FileOutputStream(outFile)) {
                        byte[] buf = new byte[16384];
                        int n;
                        while ((n = in.read(buf)) > 0) {
                            out.write(buf, 0, n);
                        }
                    }
                    Uri apkUri = FileProvider.getUriForFile(
                        appContext,
                        appContext.getPackageName() + ".fileprovider",
                        outFile
                    );
                    Intent installIntent = new Intent(Intent.ACTION_VIEW);
                    installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                    installIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    appContext.startActivity(installIntent);
                } catch (Exception ignored) {
                }
            }).start();
        }
    }

    private static void cleanupOldApks(Context ctx) {
        try {
            File[] dirs = new File[] {
                new File(ctx.getFilesDir(), "updates"),
                ctx.getCacheDir(),
                ctx.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)
            };
            for (File d : dirs) {
                if (d != null && d.isDirectory()) {
                    File[] files = d.listFiles();
                    if (files != null) {
                        for (File f : files) {
                            if (f.isFile() && f.getName().toLowerCase().endsWith(".apk")) {
                                // Delete old downloaded APKs automatically after update or before next update
                                //noinspection ResultOfMethodCallIgnored
                                f.delete();
                            }
                        }
                    }
                }
            }
        } catch (Exception ignored) {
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

        createNotificationChannel();
        cleanupOldApks(getApplicationContext());
        requestRequiredRuntimePermissions();

        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebSettings ws = this.bridge.getWebView().getSettings();
            ws.setDomStorageEnabled(true);
            ws.setDatabaseEnabled(true);
            ws.setMediaPlaybackRequiresUserGesture(false);
            SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
            this.bridge.getWebView().addJavascriptInterface(new AndroidAuthBridge(prefs, getApplicationContext()), "AndroidAuthBridge");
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

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try {
                NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm == null) return;
                NotificationChannel channel = new NotificationChannel(
                    "gbt_employee_alerts",
                    "Employee Hub Alerts",
                    NotificationManager.IMPORTANCE_HIGH
                );
                channel.setDescription("Attendance, leave, chat, and official workspace notifications");
                channel.setShowBadge(true);
                channel.enableVibration(true);
                channel.enableLights(true);
                channel.setLightColor(Color.parseColor("#4F46E5"));
                Uri soundUri = Uri.parse("android.resource://" + getPackageName() + "/" + R.raw.gbt_employee_chime);
                AudioAttributes attrs = new AudioAttributes.Builder()
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                    .build();
                channel.setSound(soundUri, attrs);
                nm.createNotificationChannel(channel);
            } catch (Exception ignored) {
            }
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
