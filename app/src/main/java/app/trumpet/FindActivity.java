package app.trumpet;

import android.app.Activity;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * A plain web search for a song's MIDI file. When the person downloads one, it goes straight
 * to the app instead of the Downloads folder.
 */
public class FindActivity extends Activity {
    static final String SONG = "song";
    /** Where a found file is left for MainActivity, in the cache folder. */
    static final String FOUND = "found.mid";

    private WebView web;
    private TextView status;
    private boolean fetching;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        int gap = Math.round(12 * getResources().getDisplayMetrics().density);

        status = new TextView(this);
        status.setText(R.string.find_help);
        status.setTextSize(16);
        status.setTextColor(getColor(R.color.text));
        status.setGravity(Gravity.CENTER_VERTICAL);
        status.setPadding(gap, gap, gap, gap);
        status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);

        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.setWebViewClient(new Pages());
        web.setDownloadListener((url, agent, disposition, type, length) -> fetch(url));

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.addView(status);
        root.addView(web, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1));
        root.setOnApplyWindowInsetsListener(MainActivity::padForSystemBars);
        setContentView(root);

        String song = getIntent().getStringExtra(SONG);
        web.loadUrl(Uri.parse("https://duckduckgo.com/").buildUpon()
                .appendQueryParameter("q", song + " midi file download").build().toString());

        if (android.os.Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, this::goBack);
        }
    }

    private void fetch(String address) {
        if (fetching) return;
        if (!address.startsWith("https://")) {
            status.setText(R.string.find_wrong);
            return;
        }
        fetching = true;
        status.setText(R.string.find_getting);
        String agent = web.getSettings().getUserAgentString();
        String page = web.getUrl();
        new Thread(() -> {
            boolean found = false;
            try {
                found = save(address, agent, page);
            } catch (IOException e) {
                // Reported below, like any other download that is not a song.
            }
            boolean ok = found;
            runOnUiThread(() -> {
                fetching = false;
                if (isDestroyed()) return;
                if (ok) {
                    setResult(RESULT_OK);
                    finish();
                } else {
                    status.setText(R.string.find_wrong);
                }
            });
        }).start();
    }

    private boolean save(String address, String agent, String page) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        connection.setConnectTimeout(15000);
        connection.setReadTimeout(15000);
        connection.setRequestProperty("User-Agent", agent);
        if (page != null) connection.setRequestProperty("Referer", page);
        String cookies = CookieManager.getInstance().getCookie(address);
        if (cookies != null) connection.setRequestProperty("Cookie", cookies);
        try (InputStream in = connection.getInputStream()) {
            byte[] midi = MidiFile.find(in);
            if (midi == null) return false;
            try (OutputStream out = new FileOutputStream(new File(getCacheDir(), FOUND))) {
                out.write(midi);
            }
            return true;
        } finally {
            connection.disconnect();
        }
    }

    private void goBack() {
        if (web.canGoBack()) web.goBack();
        else finish();
    }

    @Override
    @android.annotation.SuppressLint("GestureBackNavigation") // newer versions use the callback set in onCreate
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        goBack();
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }

    private class Pages extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            String path = url.getPath();
            if (path != null && path.toLowerCase().matches(".*\\.midi?")) {
                fetch(url.toString());
                return true;
            }
            return !"https".equals(url.getScheme()) && !"http".equals(url.getScheme());
        }

        @Override
        public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
            if (!fetching) status.setText(R.string.find_help);
        }
    }
}
