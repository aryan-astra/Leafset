package app.leafset;

import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.util.Base64;
import android.webkit.WebView;

import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** No path, document ID, URI or provider-supplied error ever crosses the web message channel. */
final class FolderBridge {
    static final int CHOOSE = 103;
    private static final int ACCESS = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
    private static final String ACCESS_ERROR =
            "{\"error\":\"Allow access to the same sync folder again. Your local changes are safe.\"}";
    private static final String FILE_ERROR =
            "{\"error\":\"Could not verify the sync folder. Use a writable folder that supports renaming files.\"}";
    private final MainActivity activity;
    private final SharedPreferences prefs;
    private final ContentResolver resolver;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final SyncStream stream = new SyncStream();
    private JavaScriptReplyProxy chooser;
    private String expected;
    private boolean busy;
    private boolean closed;

    FolderBridge(MainActivity activity, WebView web) {
        this.activity = activity;
        prefs = activity.getSharedPreferences("sync-folder", Context.MODE_PRIVATE);
        resolver = activity.getContentResolver();
        WebViewCompat.addWebMessageListener(web, "LeafsetFolder", Collections.singleton(LocalContent.ORIGIN),
                (view, message, origin, main, reply) -> {
                    if (closed || !main || !LocalContent.local(origin)) return;
                    // A reload may request a new listing while the previous page's last write drains.
                    if (busy) {
                        reply.postMessage("{\"error\":\"Folder still busy. Try syncing again.\"}");
                        return;
                    }
                    busy = true;
                    if (message.getType() == WebMessageCompat.TYPE_ARRAY_BUFFER) {
                        byte[] chunk = message.getArrayBuffer();
                        execute(reply, () -> { stream.write(chunk); return "{}"; });
                        return;
                    }
                    String data = message.getData();
                    try {
                        if (data == null || data.length() > 512) throw new JSONException("Invalid message");
                        JSONObject request = new JSONObject(data);
                        String account = request.getString("account");
                        String op = request.getString("op");
                        if (!account.matches(SyncStream.ID) && !(op.equals("choose") && account.isEmpty()))
                            throw new JSONException("Invalid account");
                        if (op.equals("choose")) {
                            expected = account;
                            chooser = reply;
                            activity.startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE)
                                    .addFlags(ACCESS | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
                                            | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION), CHOOSE);
                        } else {
                            execute(reply, () -> handle(op, account, request));
                        }
                    } catch (JSONException | ActivityNotFoundException | SecurityException e) {
                        chooser = null;
                        finish(reply, ACCESS_ERROR);
                    }
                });
    }

    void selected(Uri uri, int flags) {
        JavaScriptReplyProxy reply = chooser;
        if (closed || reply == null) return;
        chooser = null;
        if (uri == null) finish(reply, "{\"cancelled\":true}");
        else execute(reply, () -> {
            if ((flags & ACCESS) != ACCESS || !activity.granted(uri, ACCESS)
                    || !DocumentsContract.isTreeUri(uri) || uri.getPathSegments().size() != 2)
                throw new SecurityException();
            return connect(uri);
        });
    }

    private interface Work { Object run() throws IOException, JSONException; }

    private void execute(JavaScriptReplyProxy reply, Work work) {
        worker.execute(() -> {
            try {
                Object value = work.run();
                activity.runOnUiThread(() -> finish(reply, value));
            } catch (IOException | JSONException | RuntimeException e) {
                stream.close();
                activity.runOnUiThread(() -> finish(reply, e instanceof SecurityException ? ACCESS_ERROR : FILE_ERROR));
            }
        });
    }

    private void finish(JavaScriptReplyProxy reply, Object value) {
        busy = false;
        if (closed) return;
        if (value instanceof byte[] bytes) reply.postMessage(bytes);
        else reply.postMessage(value.toString());
    }

    private String connect(Uri uri) throws IOException, JSONException {
        stream.close();
        String raw = uri.toString();
        String key = "tree:" + Base64.encodeToString(
                SyncStream.digest().digest(raw.getBytes(StandardCharsets.UTF_8)), Base64.NO_WRAP);
        String account = prefs.getString(key, null);
        if (!expected.isEmpty() && !expected.equals(account)) throw new SecurityException();
        if (account == null) account = UUID.randomUUID().toString();
        String old = prefs.getString("uri", null);
        resolver.takePersistableUriPermission(uri, ACCESS);
        try {
            new SyncTree(resolver, uri, true).list();
            if (!prefs.edit().putString(key, account).putString("account", account)
                    .putString("uri", raw).commit()) throw new IOException();
        } catch (IOException | RuntimeException e) {
            if (!raw.equals(old)) release(uri);
            throw e;
        }
        if (old != null && !raw.equals(old)) release(Uri.parse(old));
        return new JSONObject().put("account", account).toString();
    }

    private void release(Uri uri) {
        try {
            resolver.releasePersistableUriPermission(uri, ACCESS);
        } catch (SecurityException ignored) {
            // Android may have already revoked access.
        }
    }

    private Object handle(String op, String account, JSONObject request) throws IOException, JSONException {
        if (op.equals("cancel")) {
            stream.close();
            return "{}";
        }
        String raw = prefs.getString("uri", null);
        if (raw == null || !account.equals(prefs.getString("account", null))) {
            if (op.equals("disconnect")) return "{}";
            throw new SecurityException();
        }
        Uri tree = Uri.parse(raw);
        if (op.equals("disconnect")) {
            stream.close();
            release(tree);
            if (!prefs.edit().remove("uri").remove("account").commit()) throw new IOException();
            return "{}";
        }
        if (op.equals("next")) return stream.next();
        if (op.equals("commit")) {
            stream.commit();
            return "{}";
        }
        stream.close();
        if (!activity.granted(tree, ACCESS)) throw new SecurityException();
        SyncTree folder = new SyncTree(resolver, tree, false);
        if (op.equals("list")) return new JSONObject().put("files", folder.list()).toString();
        String name = request.getString("name");
        int size = SyncStream.checkedSize(name, request.getLong("size"));
        if (op.equals("read")) stream.read(folder.read(name, size), size);
        else if (op.equals("stage")) stream.start(folder.stage(name, size), size);
        else throw new IOException();
        return "{}";
    }

    void close() {
        closed = true;
        chooser = null;
        worker.execute(stream::close);
        worker.shutdown();
    }
}
