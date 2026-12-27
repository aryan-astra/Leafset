package app.leafset;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Process;
import android.webkit.CookieManager;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import java.util.Collections;

public final class MainActivity extends Activity {
    private static final int OPEN = 101;
    private WebView web;
    private AndroidUpdater updater;
    private Exports exports;
    private FolderBridge folders;
    private ValueCallback<Uri[]> selection;

    @SuppressLint("SetJavaScriptEnabled")
    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        if (!attachBridges()) {
            web.destroy();
            web = null;
            TextView message = new TextView(this);
            message.setText(R.string.update_webview);
            message.setGravity(android.view.Gravity.CENTER);
            setContentView(message);
            return;
        }

        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        FrameLayout frame = new FrameLayout(this);
        frame.setBackgroundColor(getColor(R.color.background));
        ViewCompat.setOnApplyWindowInsetsListener(frame, (view, insets) -> {
            Insets area = insets.getInsets(WindowInsetsCompat.Type.systemBars()
                    | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime());
            view.setPadding(area.left, area.top, area.right, area.bottom);
            return WindowInsetsCompat.CONSUMED;
        });
        web.setBackgroundColor(getColor(R.color.background));
        frame.addView(web);
        setContentView(frame);

        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        web.setWebViewClient(new LocalContent(this));
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                                       FileChooserParams params) {
                if (selection != null) return false;
                selection = callback;
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE,
                                params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                try {
                    startActivityForResult(intent, OPEN);
                } catch (ActivityNotFoundException e) {
                    finishSelection(null);
                    Toast.makeText(MainActivity.this, "No file picker is available.", Toast.LENGTH_SHORT).show();
                }
                return true;
            }
        });
        updater = new AndroidUpdater(this, web);
        exports = new Exports(this, web);
        folders = new FolderBridge(this);

        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        }
        web.loadUrl(LocalContent.ORIGIN + "/");
        updater.checkOnStartup();
    }

    private boolean attachBridges() {
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)
                && WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_ARRAY_BUFFER)) {
            WebViewCompat.addWebMessageListener(web, "LeafsetAndroid", Collections.singleton(LocalContent.ORIGIN),
                    (view, message, origin, mainFrame, reply) -> {
                        if (!mainFrame || !LocalContent.local(origin)) return;
                        if (message.getType() == androidx.webkit.WebMessageCompat.TYPE_STRING
                                && updater.receive(message.getData())) return;
                        exports.receive(message);
                    });
            WebViewCompat.addWebMessageListener(web, "LeafsetFolder", Collections.singleton(LocalContent.ORIGIN),
                    (view, message, origin, mainFrame, reply) -> {
                        if (mainFrame && LocalContent.local(origin)) folders.receive(message, reply);
                    });
            return true;
        }
        return false;
    }

    private void finishSelection(Uri[] uris) {
        ValueCallback<Uri[]> callback = selection;
        selection = null;
        if (callback != null) callback.onReceiveValue(uris);
    }

    boolean granted(Uri uri, int access) {
        return uri != null && "content".equals(uri.getScheme()) && uri.getAuthority() != null
                && !uri.getAuthority().equals(getPackageName() + ".updates")
                && checkUriPermission(uri, Process.myPid(), Process.myUid(), access)
                == PackageManager.PERMISSION_GRANTED;
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (web == null) return;
        if (request == OPEN) {
            Uri[] files = null;
            if (result == RESULT_OK && data != null) {
                ClipData clip = data.getClipData();
                if (clip != null && clip.getItemCount() <= 500) {
                    files = new Uri[clip.getItemCount()];
                    for (int i = 0; i < files.length; i++) files[i] = clip.getItemAt(i).getUri();
                } else if (clip == null && data.getData() != null) {
                    files = new Uri[]{data.getData()};
                }
            }
            if (files != null) {
                for (Uri file : files) {
                    if (!granted(file, Intent.FLAG_GRANT_READ_URI_PERMISSION)) {
                        finishSelection(null);
                        return;
                    }
                }
            }
            finishSelection(files);
        } else if (request == Exports.SAVE) {
            exports.saveTo(result == RESULT_OK && data != null ? data.getData() : null);
        } else if (request == FolderBridge.CHOOSE) {
            if (result == RESULT_OK && data != null) folders.selected(data.getData(), data.getFlags());
            else folders.selected(null, 0);
        } else {
            updater.onActivityResult(request);
        }
    }

    // Only Android 9–12 use this fallback. Android 13+ uses the platform dispatcher registered above.
    @SuppressLint("GestureBackNavigation")
    @Override @SuppressWarnings("deprecation") public void onBackPressed() {
        if (Build.VERSION.SDK_INT < 33 && web != null) back();
        else super.onBackPressed();
    }

    private void back() {
        // The editor's own button flushes pending edits and asks before leaving a live session.
        web.evaluateJavascript("""
            (() => {
              const top = selector => [...document.querySelectorAll(selector)].filter(el => el.getClientRects().length).at(-1);
              const menu = top(':popover-open');
              if (menu) { menu.hidePopover(); return true; }
              const dialog = top('dialog[open]');
              if (dialog) { dialog.dispatchEvent(new Event('cancel', {cancelable: true})); return true; }
              const control = top('button[aria-label="Close files"]') ||
                top('button[aria-label="Close selection"]') ||
                top('button[aria-label="Back to projects"]');
              if (control) { control.click(); return true; }
              return false;
            })()
            """, handled -> {
                if (web == null || "true".equals(handled)) return;
                if (web.canGoBack()) web.goBack();
                else moveTaskToBack(true);
            });
    }

    @Override protected void onPause() {
        // Ask for the pending keystrokes before a picker or the launcher covers the editor.
        if (web != null) web.evaluateJavascript("void window.flushLeafsetProjects?.()", null);
        super.onPause();
    }

    @Override protected void onDestroy() {
        if (web != null) {
            finishSelection(null);
            updater.close();
            exports.close();
            folders.close();
            ((FrameLayout) web.getParent()).removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
