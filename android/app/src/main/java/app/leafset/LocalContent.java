package app.leafset;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.res.AssetManager;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.webkit.WebViewAssetLoader;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;

/** Serve the bundled Vite site and TeX files without a socket, file scheme or remote fallback. */
final class LocalContent extends WebViewClient {
    static final String ORIGIN = "https://" + WebViewAssetLoader.DEFAULT_DOMAIN;
    private final Activity activity;
    private final WebViewAssetLoader loader;

    LocalContent(Activity activity) {
        this.activity = activity;
        loader = new WebViewAssetLoader.Builder().addPathHandler("/", this::open).build();
    }

    static boolean local(Uri uri) {
        return "https".equals(uri.getScheme())
                && WebViewAssetLoader.DEFAULT_DOMAIN.equals(uri.getEncodedAuthority());
    }

    @Override public boolean shouldOverrideUrlLoading(WebView web, WebResourceRequest request) {
        Uri uri = request.getUrl();
        if (!request.isForMainFrame()) return true;
        if (local(uri)) return !page(uri.getPath());
        if (request.hasGesture() && "https".equals(uri.getScheme()) && uri.getHost() != null) {
            try {
                activity.startActivity(new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE));
            } catch (ActivityNotFoundException e) {
                Toast.makeText(activity, "No browser is available.", Toast.LENGTH_SHORT).show();
            }
        }
        return true;
    }

    @Override public WebResourceResponse shouldInterceptRequest(WebView web, WebResourceRequest request) {
        Uri uri = request.getUrl();
        if (request.isForMainFrame() && (!local(uri) || !page(uri.getPath()))) return missing();
        // Remote HTTPS fetches, including explicitly authorized providers, remain subject to CORS.
        if (!local(uri)) return null;
        if (!"GET".equals(request.getMethod())) return missing();
        WebResourceResponse response = loader.shouldInterceptRequest(uri);
        return response == null ? missing() : response;
    }

    private static boolean page(String path) {
        return "/".equals(path) || "/terms".equals(path) || "/privacy".equals(path)
                || "/THIRD-PARTY-NOTICES.txt".equals(path)
                || "/core/busytex/SOURCES.txt".equals(path)
                || "/core/busytex/LICENSE-AGPL.txt".equals(path)
                || "/core/busytex/LICENSE-TeXLive.txt".equals(path);
    }

    static String assetPath(String path) {
        if (path.isEmpty() || path.equals("terms") || path.equals("privacy")) return "index.html";
        if (path.startsWith("/") || path.contains("..") || path.contains("\\") || path.indexOf(0) >= 0) {
            return null;
        }
        if (path.startsWith("core/busytex/")) return path;
        if (path.startsWith("assets/") || page("/" + path) || path.startsWith("favicon.")
                || path.equals("apple-touch-icon.png") || path.equals("leafset-social.jpg")) return path;
        return null;
    }

    static String mime(String path) {
        return switch (path.substring(path.lastIndexOf('.') + 1)) {
            case "html" -> "text/html";
            case "js", "mjs" -> "text/javascript";
            case "css" -> "text/css";
            case "json" -> "application/json";
            case "wasm" -> "application/wasm";
            case "txt", "cnf", "profile" -> "text/plain";
            case "woff", "woff2", "ttf" -> "font/" + path.substring(path.lastIndexOf('.') + 1);
            case "svg" -> "image/svg+xml";
            case "ico" -> "image/x-icon";
            case "png" -> "image/png";
            case "jpg", "jpeg" -> "image/jpeg";
            default -> "application/octet-stream";
        };
    }

    private WebResourceResponse open(String path) {
        String file = assetPath(path);
        if (file == null) return missing();
        try {
            InputStream input = activity.getAssets().open(file, AssetManager.ACCESS_STREAMING);
            String type = mime(file);
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "no-store");
            headers.put("X-Content-Type-Options", "nosniff");
            headers.put("Content-Security-Policy", "script-src 'self' 'wasm-unsafe-eval' blob:; "
                            + "worker-src 'self' blob:; object-src 'none'; base-uri 'none'; "
                            + "frame-src 'none'; form-action 'none'; frame-ancestors 'none'");
            return new WebResourceResponse(type, type.startsWith("text/") ? "UTF-8" : null,
                    200, "OK", headers, input);
        } catch (IOException e) {
            return missing();
        }
    }

    private static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                Collections.singletonMap("Cache-Control", "no-store"), new ByteArrayInputStream(new byte[0]));
    }
}
