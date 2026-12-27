package com.bugua.shuati;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

public class MainActivity extends Activity {

    private static final int FILE_PICK_REQUEST = 1001;

    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private FrameLayout root;
    private String lastSavedPath = "";

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        enableEdgeToEdge();
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.WHITE);
        root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View v, WindowInsets insets) {
                int left = 0, top = 0, right = 0, bottom = 0;
                if (Build.VERSION.SDK_INT >= 30) {
                    Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                    Insets ime = insets.getInsets(WindowInsets.Type.ime());
                    left = Math.max(bars.left, ime.left);
                    top = bars.top;
                    right = Math.max(bars.right, ime.right);
                    bottom = Math.max(bars.bottom, ime.bottom);
                } else {
                    left = insets.getSystemWindowInsetLeft();
                    top = insets.getSystemWindowInsetTop();
                    right = insets.getSystemWindowInsetRight();
                    bottom = Math.max(insets.getSystemWindowInsetBottom(), 0);
                }
                v.setPadding(left, top, right, bottom);
                return insets;
            }
        });
        webView = new WebView(this);
        webView.setBackgroundColor(Color.WHITE);
        root.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(root);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setTextZoom(100);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);

        webView.addJavascriptInterface(new NativeBridge(), "AndroidBridge");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return url == null || !url.startsWith("file://");
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                try {
                    Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("*/*");
                    startActivityForResult(intent, FILE_PICK_REQUEST);
                    return true;
                } catch (Exception e) {
                    filePathCallback = null;
                    callback.onReceiveValue(null);
                    return false;
                }
            }
        });

        webView.loadUrl("file:///android_asset/www/index.html");
        applyTheme(false);
    }

    private void enableEdgeToEdge() {
        Window window = getWindow();
        if (Build.VERSION.SDK_INT >= 30) {
            window.setDecorFitsSystemWindows(false);
        } else {
            window.getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
        window.setStatusBarColor(Color.TRANSPARENT);
        window.setNavigationBarColor(Color.TRANSPARENT);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == FILE_PICK_REQUEST) {
            if (filePathCallback != null) {
                Uri[] results = null;
                if (resultCode == Activity.RESULT_OK && data != null) {
                    Uri uri = data.getData();
                    if (uri != null) {
                        results = new Uri[]{uri};
                    }
                }
                filePathCallback.onReceiveValue(results);
                filePathCallback = null;
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    protected void onPause() {
        if (webView != null) {
            try {
                webView.evaluateJavascript("if(window.__appSaveNow){window.__appSaveNow()}", null);
            } catch (Exception ignored) {
            }
            webView.onPause();
        }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
        }
    }

    @Override
    public void onBackPressed() {
        if (webView == null) {
            super.onBackPressed();
            return;
        }
        webView.evaluateJavascript(
                "(function(){try{return ui.screen+':'+(ui.sheet?1:0)+':'+ui.history.length}catch(e){return 'home:0:0'}})()",
                new ValueCallback<String>() {
                    @Override
                    public void onReceiveValue(String value) {
                        String state = value == null ? "home:0:0" : value.replace("\"", "");
                        if (state.startsWith("home:0:0") || state.startsWith("home:1:0")) {
                            finish();
                        } else {
                            webView.evaluateJavascript("window.__appBack&&window.__appBack()", null);
                        }
                    }
                });
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            if (filePathCallback != null) {
                filePathCallback.onReceiveValue(null);
                filePathCallback = null;
            }
            webView.removeJavascriptInterface("AndroidBridge");
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    private final class NativeBridge {

        @JavascriptInterface
        public void setTheme(final String dark, final String color) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    applyTheme("1".equals(dark));
                }
            });
        }

        @JavascriptInterface
        public boolean shareFileBase64(final String name, final String base64, final String mime) {
            try {
                String rawName = safeName(name);
                final String fileName = rawName.length() == 0 ? "bugua-file" : rawName;
                byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
                File dir = new File(getCacheDir(), "shared");
                if (!dir.exists()) {
                    dir.mkdirs();
                }
                final File out = new File(dir, fileName);
                FileOutputStream fos = new FileOutputStream(out);
                try {
                    fos.write(bytes);
                    fos.flush();
                } finally {
                    try {
                        fos.close();
                    } catch (Exception ignored) {
                    }
                }
                final Uri uri = Uri.parse("content://" + ShareFileProvider.AUTHORITY + "/" + Uri.encode(fileName));
                final String type = (mime == null || mime.length() == 0) ? "application/octet-stream" : mime;
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        try {
                            Intent send = new Intent(Intent.ACTION_SEND);
                            send.setType(type);
                            send.putExtra(Intent.EXTRA_STREAM, uri);
                            send.putExtra(Intent.EXTRA_SUBJECT, fileName);
                            send.setClipData(ClipData.newRawUri(fileName, uri));
                            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                            Intent chooser = Intent.createChooser(send, "转发数据包");
                            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                            startActivity(chooser);
                        } catch (Exception ignored) {
                        }
                    }
                });
                return true;
            } catch (Throwable error) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean saveFileBase64(String name, String base64, String mime) {
            try {
                String fileName = safeName(name);
                if (fileName.length() == 0) {
                    fileName = "bugua-file";
                }
                byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
                if (mime == null || mime.length() == 0) {
                    mime = "application/octet-stream";
                }
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, fileName);
                    values.put(MediaStore.Downloads.MIME_TYPE, mime);
                    values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/不挂刷题");
                    values.put(MediaStore.Downloads.IS_PENDING, 1);
                    Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (uri == null) {
                        return false;
                    }
                    OutputStream os = null;
                    try {
                        os = getContentResolver().openOutputStream(uri);
                        if (os == null) {
                            return false;
                        }
                        os.write(bytes);
                        os.flush();
                    } finally {
                        if (os != null) {
                            try {
                                os.close();
                            } catch (Exception ignored) {
                            }
                        }
                    }
                    ContentValues done = new ContentValues();
                    done.put(MediaStore.Downloads.IS_PENDING, 0);
                    getContentResolver().update(uri, done, null, null);
                    lastSavedPath = Environment.DIRECTORY_DOWNLOADS + "/不挂刷题/" + fileName;
                    return true;
                }
                File dir = null;
                try {
                    dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "不挂刷题");
                    if (!dir.exists()) {
                        dir.mkdirs();
                    }
                    if (!dir.canWrite()) {
                        dir = null;
                    }
                } catch (Exception ignored) {
                    dir = null;
                }
                if (dir == null) {
                    dir = new File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "不挂刷题");
                    if (!dir.exists()) {
                        dir.mkdirs();
                    }
                }
                File target = new File(dir, fileName);
                FileOutputStream fos = new FileOutputStream(target);
                try {
                    fos.write(bytes);
                    fos.flush();
                } finally {
                    try {
                        fos.close();
                    } catch (Exception ignored) {
                    }
                }
                lastSavedPath = target.getAbsolutePath();
                return true;
            } catch (Throwable error) {
                return false;
            }
        }

        @JavascriptInterface
        public String getLastSavedPath() {
            return lastSavedPath == null ? "" : lastSavedPath;
        }

        /* 整份学习数据写入 App 内部文件，避开 WebView localStorage 约 5 MB 的配额（题库带图片/源文件容易超限）。 */
        @JavascriptInterface
        public String readAppData() {
            try {
                File file = new File(getFilesDir(), "app-data.json");
                if (!file.exists() || file.length() == 0) {
                    return "";
                }
                long len = file.length();
                if (len > 256L * 1024 * 1024) {
                    return "";
                }
                byte[] buf = new byte[(int) len];
                int off = 0;
                try (java.io.FileInputStream in = new java.io.FileInputStream(file)) {
                    while (off < buf.length) {
                        int n = in.read(buf, off, buf.length - off);
                        if (n < 0) {
                            break;
                        }
                        off += n;
                    }
                }
                return new String(buf, 0, off, java.nio.charset.StandardCharsets.UTF_8);
            } catch (Throwable error) {
                return "";
            }
        }

        @JavascriptInterface
        public boolean writeAppData(String json) {
            if (json == null) {
                return false;
            }
            File dir = getFilesDir();
            File tmp = new File(dir, "app-data.json.tmp");
            File dst = new File(dir, "app-data.json");
            try {
                try (java.io.FileOutputStream out = new java.io.FileOutputStream(tmp)) {
                    out.write(json.getBytes(java.nio.charset.StandardCharsets.UTF_8));
                    out.flush();
                    out.getFD().sync();
                }
                if (tmp.renameTo(dst)) {
                    return true;
                }
                if (dst.exists() && !dst.delete()) {
                    return false;
                }
                return tmp.renameTo(dst);
            } catch (Throwable error) {
                try {
                    if (tmp.exists()) {
                        tmp.delete();
                    }
                } catch (Exception ignored) {
                }
                return false;
            }
        }
    }

    private String safeName(String name) {
        if (name == null) {
            return "";
        }
        String cleaned = name.replaceAll("[\\\\/:*?\"<>|\\r\\n]", "_").trim();
        if (cleaned.length() > 120) {
            cleaned = cleaned.substring(cleaned.length() - 120);
        }
        return cleaned;
    }

    private void applyTheme(boolean dark) {
        Window window = getWindow();
        int bg = Color.parseColor(dark ? "#172332" : "#ffffff");
        window.setStatusBarColor(bg);
        window.setNavigationBarColor(bg);
        if (root != null) {
            root.setBackgroundColor(bg);
        }
        if (webView != null) {
            webView.setBackgroundColor(bg);
        }
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller = window.getInsetsController();
            if (controller != null) {
                int lightMask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                        | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                controller.setSystemBarsAppearance(dark ? 0 : lightMask, lightMask);
            }
        } else {
            View decor = window.getDecorView();
            int flags = decor.getSystemUiVisibility();
            flags |= View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION;
            if (dark) {
                if (Build.VERSION.SDK_INT >= 23) {
                    flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                }
                if (Build.VERSION.SDK_INT >= 26) {
                    flags &= ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                }
            } else {
                if (Build.VERSION.SDK_INT >= 23) {
                    flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                }
                if (Build.VERSION.SDK_INT >= 26) {
                    flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                }
            }
            decor.setSystemUiVisibility(flags);
        }
    }
}
