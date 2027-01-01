package app.trumpet;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.util.Arrays;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Shows the app's own pages from assets/www, plus the embedded YouTube player. */
public class MainActivity extends Activity {
    // Served under https so the page gets module scripts, storage and the microphone.
    // YouTube also requires an embedding app to identify itself as https://<application id>.
    private static final String HOST = BuildConfig.APPLICATION_ID;
    private static final String START = "https://" + HOST + "/index.html";
    private static final int PICK_FILE = 1;
    private static final int ASK_MICROPHONE = 2;
    private static final int FIND_SONG = 3;
    private static final Pattern VIDEO = Pattern.compile(
            "(?:youtu\\.be/|youtube\\.com/(?:watch\\?(?:\\S*&)?v=|shorts/|live/))([\\w-]{11})");
    private static final Map<String, String> TYPES = Map.of(
            "html", "text/html", "css", "text/css", "js", "text/javascript");

    private WebView web;
    private ValueCallback<Uri[]> fileCallback;
    private PermissionRequest microphoneRequest;
    private boolean forgetHistory;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.background));
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.setWebViewClient(new Assets());
        web.setWebChromeClient(new Chrome());

        FrameLayout root = new FrameLayout(this);
        root.addView(web);
        root.setOnApplyWindowInsetsListener(MainActivity::padForSystemBars);
        setContentView(root);
        String shared = state == null ? sharedVideo(getIntent()) : null;
        web.loadUrl(shared == null ? START : START + "?v=" + shared);

        if (android.os.Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, this::goBack);
        }
    }

    /** The video id when opened from YouTube's Share menu, otherwise null. */
    private static String sharedVideo(Intent intent) {
        String text = Intent.ACTION_SEND.equals(intent.getAction()) ? intent.getStringExtra(Intent.EXTRA_TEXT) : null;
        Matcher match = VIDEO.matcher(text == null ? "" : text);
        return match.find() ? match.group(1) : null;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        String shared = sharedVideo(intent);
        if (shared == null) return;
        forgetHistory = true;
        web.loadUrl(START + "?v=" + shared);
    }

    @Override
    public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(request, permissions, results);
        if (request != ASK_MICROPHONE || microphoneRequest == null) return;
        answerMicrophone(results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED);
    }

    private void answerMicrophone(boolean allowed) {
        if (allowed) microphoneRequest.grant(new String[] {PermissionRequest.RESOURCE_AUDIO_CAPTURE});
        else microphoneRequest.deny();
        microphoneRequest = null;
    }

    @SuppressWarnings("deprecation") // the replacement needs Android 11
    static WindowInsets padForSystemBars(View view, WindowInsets insets) {
        view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
        return insets;
    }

    private void goBack() {
        if (web.canGoBack()) web.goBack();
        else finish();
    }

    @Override
    @SuppressLint("GestureBackNavigation") // newer versions use the callback set in onCreate
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        goBack();
    }

    @Override
    protected void onPause() {
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == FIND_SONG && result == RESULT_OK) {
            web.evaluateJavascript("songFound()", null);
            return;
        }
        if (request != PICK_FILE || fileCallback == null) return;
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        fileCallback.onReceiveValue(uri == null ? null : new Uri[] {uri});
        fileCallback = null;
    }

    private class Assets extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            if (!HOST.equals(request.getUrl().getHost())) return null; // the YouTube player
            String path = request.getUrl().getPath();
            if (path != null) {
                if (path.equals("/" + FindActivity.FOUND)) {
                    try {
                        return new WebResourceResponse("audio/midi", null,
                                new FileInputStream(new File(getCacheDir(), FindActivity.FOUND)));
                    } catch (IOException missing) {
                        // Falls through to the 404 below.
                    }
                }
                String type = TYPES.get(path.substring(path.lastIndexOf('.') + 1));
                try {
                    if (type != null) return new WebResourceResponse(type, "utf-8", getAssets().open("www" + path));
                } catch (IOException missing) {
                    // Falls through to the 404 below.
                }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
                    Map.of(), new ByteArrayInputStream(new byte[0]));
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            if (HOST.equals(request.getUrl().getHost()) && "/find".equals(request.getUrl().getPath())) {
                startActivityForResult(new Intent(MainActivity.this, FindActivity.class)
                        .putExtra(FindActivity.SONG, request.getUrl().getQueryParameter("song")), FIND_SONG);
                return true;
            }
            if (!request.isForMainFrame() || HOST.equals(request.getUrl().getHost())) return false;
            // Searches, and links tapped inside the player, open in the YouTube app or browser.
            if ("https".equals(request.getUrl().getScheme())) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, request.getUrl()));
                } catch (ActivityNotFoundException e) {
                    // Nothing on this phone can show it.
                }
            }
            return true;
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            if (forgetHistory) view.clearHistory();
            forgetHistory = false;
        }
    }

    private class Chrome extends WebChromeClient {
        @Override
        public void onPermissionRequest(PermissionRequest request) {
            boolean ours = HOST.equals(request.getOrigin().getHost());
            boolean onlySound = Arrays.equals(request.getResources(),
                    new String[] {PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            if (!ours || !onlySound) {
                request.deny();
                return;
            }
            microphoneRequest = request;
            if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                answerMicrophone(true);
            } else {
                requestPermissions(new String[] {Manifest.permission.RECORD_AUDIO}, ASK_MICROPHONE);
            }
        }

        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (fileCallback != null) fileCallback.onReceiveValue(null);
            fileCallback = callback;
            // Any type: many file apps do not label .mid files as MIDI.
            Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("*/*");
            try {
                startActivityForResult(pick, PICK_FILE);
                return true;
            } catch (ActivityNotFoundException e) {
                fileCallback = null;
                return false;
            }
        }
    }
}
