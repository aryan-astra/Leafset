package app.leafset;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.webkit.WebView;
import android.widget.Toast;

import androidx.webkit.WebMessageCompat;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.io.OutputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Keep the Blob in WebView and pull a single bounded slice at a time after a user picks a file. */
final class Exports {
    static final int SAVE = 102;
    private static final int CHUNK = 256 * 1024;
    private final MainActivity activity;
    private final WebView web;
    private final ExecutorService writer = Executors.newSingleThreadExecutor();
    private OutputStream stream; // Accessed only on the writer thread.
    private Intent picker;
    private long size;
    private long offset;
    private int pending;
    private boolean closed;

    Exports(MainActivity activity, WebView web) {
        this.activity = activity;
        this.web = web;
    }

    void receive(WebMessageCompat message) {
        if (closed) return;
        if (message.getType() == WebMessageCompat.TYPE_ARRAY_BUFFER) {
            if (pending == 0) return;
            byte[] bytes = message.getArrayBuffer();
            if (bytes.length != pending) {
                fail();
                return;
            }
            pending = 0;
            boolean last = offset + bytes.length == size;
            writer.execute(() -> {
                try {
                    stream.write(bytes);
                    if (last) stream.close();
                    web.post(() -> {
                        if (closed || picker == null) return;
                        offset += bytes.length;
                        if (last) finish("File saved.");
                        else next();
                    });
                } catch (IOException | RuntimeException e) {
                    web.post(this::fail);
                }
            });
            return;
        }
        String data = message.getData();
        if (data == null || data.length() > 4096) return;
        if (picker != null) {
            if ("failed".equals(data)) fail();
            else if (data.startsWith("ready:") && size == -1) {
                try {
                    size = Long.parseLong(data.substring(6));
                    if (size < 0 || size > Integer.MAX_VALUE) fail();
                    else activity.startActivityForResult(picker, SAVE);
                } catch (ActivityNotFoundException | NumberFormatException e) {
                    fail();
                }
            } else if (data.startsWith("{")) {
                Toast.makeText(activity, "Finish the current export first.", Toast.LENGTH_SHORT).show();
            }
            return;
        }
        try {
            JSONObject request = new JSONObject(data);
            String url = request.getString("url");
            String type = request.getString("type");
            if (!validBlob(url) || !validType(type)) return;
            size = -1;
            offset = 0;
            picker = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType(type).putExtra(Intent.EXTRA_TITLE, filename(request.getString("name"), type));
            // Pin the Blob immediately. The shared download helper revokes its object URL after 60s.
            web.evaluateJavascript("""
                    fetch(%s).then(response => response.blob()).then(blob => {
                      window.leafsetExport = blob;
                      LeafsetAndroid.postMessage('ready:' + blob.size);
                    }).catch(() => LeafsetAndroid.postMessage('failed'));
                    """.replace("%s", JSONObject.quote(url)), null);
        } catch (JSONException ignored) {
            // Only the download message format is accepted here.
        }
    }

    static boolean validBlob(String url) {
        String prefix = "blob:" + LocalContent.ORIGIN + "/";
        return url.startsWith(prefix) && url.substring(prefix.length()).matches("[a-f0-9-]{36}");
    }

    static boolean validType(String type) {
        return type.equals("application/zip") || type.equals("application/pdf")
                || type.equals("application/octet-stream");
    }

    static String filename(String name, String type) {
        String suffix = type.equals("application/pdf") ? ".pdf" : type.equals("application/zip") ? ".zip" : "";
        String safe = name.replaceAll("[\\p{Cntrl}\\p{Cf}/\\\\:*?\"<>|]", "-").replaceFirst("^[ .]+", "").trim();
        if (!suffix.isEmpty() && safe.endsWith(suffix)) safe = safe.substring(0, safe.length() - 4);
        if (safe.isEmpty()) safe = "Leafset";
        return safe.substring(0, Math.min(120, safe.length())) + suffix;
    }

    void saveTo(Uri target) {
        if (picker == null || closed) return;
        if (target == null) {
            finish(null);
            return;
        }
        if (!activity.granted(target, Intent.FLAG_GRANT_WRITE_URI_PERMISSION)) {
            fail();
            return;
        }
        writer.execute(() -> {
            try {
                stream = activity.getContentResolver().openOutputStream(target, "wt");
                if (stream == null) throw new IOException();
                if (size == 0) stream.close();
                web.post(() -> {
                    if (closed || picker == null) return;
                    if (size == 0) finish("File saved.");
                    else next();
                });
            } catch (IOException | RuntimeException e) {
                web.post(this::fail);
            }
        });
    }

    private void next() {
        pending = (int) Math.min(size - offset, CHUNK);
        web.evaluateJavascript("Promise.resolve().then(() => window.leafsetExport.slice("
                + offset + "," + (offset + pending) + ").arrayBuffer())"
                + ".then(bytes => LeafsetAndroid.postMessage(bytes))"
                + ".catch(() => LeafsetAndroid.postMessage('failed'))", null);
    }

    private void fail() {
        if (!closed && picker != null) finish("Could not save the file. Try exporting again.");
    }

    private void finish(String notice) {
        picker = null;
        pending = 0;
        web.evaluateJavascript("delete window.leafsetExport", null);
        writer.execute(() -> {
            try {
                if (stream != null) stream.close();
            } catch (IOException ignored) {
                // A successful export closes the stream before notifying the user.
            }
            stream = null;
        });
        if (notice != null) Toast.makeText(activity, notice, Toast.LENGTH_SHORT).show();
    }

    void close() {
        closed = true;
        if (picker != null) finish(null);
        writer.shutdown();
    }
}
