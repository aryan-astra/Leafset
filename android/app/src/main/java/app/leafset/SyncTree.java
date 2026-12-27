package app.leafset;

import android.content.ContentResolver;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;

import org.json.JSONArray;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

/** Resolve opaque provider IDs only by enumerating direct children of the chosen parent. */
final class SyncTree {
    private static final String[] COLUMNS = { Document.COLUMN_DOCUMENT_ID, Document.COLUMN_DISPLAY_NAME,
            Document.COLUMN_MIME_TYPE, Document.COLUMN_SIZE, Document.COLUMN_FLAGS };
    private final ContentResolver resolver;
    private final Uri tree;
    private final Uri folder;

    private static final class Entry {
        final Uri uri;
        final boolean directory;
        final long size;
        final int flags;

        Entry(Uri uri, Cursor row) {
            this.uri = uri;
            directory = Document.MIME_TYPE_DIR.equals(row.getString(row.getColumnIndexOrThrow(Document.COLUMN_MIME_TYPE)));
            int length = row.getColumnIndexOrThrow(Document.COLUMN_SIZE);
            size = row.isNull(length) ? -1 : row.getLong(length);
            flags = row.getInt(row.getColumnIndexOrThrow(Document.COLUMN_FLAGS));
        }
    }

    SyncTree(ContentResolver resolver, Uri tree, boolean create) throws IOException {
        this.resolver = resolver;
        this.tree = tree;
        Uri parent = DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree));
        Entry root = children(parent, "Leafset").get("Leafset");
        if (root == null && create) {
            Uri created = DocumentsContract.createDocument(resolver, parent, Document.MIME_TYPE_DIR, "Leafset");
            root = children(parent, "Leafset").get("Leafset");
            if (root == null || !root.uri.equals(created)) throw new IOException();
        }
        if (root == null || !root.directory || root.uri.equals(parent)
                || (root.flags & Document.FLAG_DIR_SUPPORTS_CREATE) == 0) throw new IOException();
        folder = root.uri;
    }

    private Map<String, Entry> children(Uri parent, String exact) throws IOException {
        Uri query = DocumentsContract.buildChildDocumentsUriUsingTree(tree, DocumentsContract.getDocumentId(parent));
        Map<String, Entry> items = new HashMap<>();
        try (Cursor rows = resolver.query(query, COLUMNS, null, null, null)) {
            if (rows == null || rows.getExtras().getBoolean(DocumentsContract.EXTRA_LOADING)
                    || rows.getExtras().containsKey(DocumentsContract.EXTRA_ERROR)) throw new IOException();
            int count = 0;
            int names = rows.getColumnIndexOrThrow(Document.COLUMN_DISPLAY_NAME);
            int ids = rows.getColumnIndexOrThrow(Document.COLUMN_DOCUMENT_ID);
            while (rows.moveToNext()) {
                if (++count > 16384) throw new IOException();
                String name = rows.getString(names);
                if (exact != null ? !exact.equals(name) : SyncStream.limit(name) == 0) continue;
                String id = rows.getString(ids);
                if (id == null || id.isEmpty()) throw new IOException();
                Uri uri = DocumentsContract.buildDocumentUriUsingTree(tree, id);
                if (uri.equals(parent) || items.put(name, new Entry(uri, rows)) != null || items.size() > 4096)
                    throw new IOException();
            }
        }
        return items;
    }

    JSONArray list() throws IOException {
        JSONArray result = new JSONArray();
        for (Map.Entry<String, Entry> item : children(folder, null).entrySet()) {
            Entry file = item.getValue();
            if (file.directory || file.size == 0) continue;
            int size = SyncStream.checkedSize(item.getKey(), file.size);
            result.put(new JSONArray().put(item.getKey()).put(size));
        }
        return result;
    }

    private InputStream open(Uri uri) throws IOException {
        InputStream input = resolver.openInputStream(uri);
        if (input == null) throw new IOException();
        return input;
    }

    InputStream read(String name, int size) throws IOException {
        SyncStream.checkedSize(name, size);
        Entry file = children(folder, name).get(name);
        if (file == null || file.directory || file.size != size) throw new IOException();
        return open(file.uri);
    }

    SyncStream.Stage stage(String name, int size) throws IOException {
        SyncStream.checkedSize(name, size);
        if (children(folder, name).containsKey(name)) throw new IOException();
        boolean zip = name.endsWith(".zip");
        String temp = "leafset-temp-" + UUID.randomUUID() + (zip ? ".zip" : ".json");
        Uri created = DocumentsContract.createDocument(resolver, folder,
                zip ? "application/zip" : "application/json", temp);
        Entry stage = children(folder, temp).get(temp);
        if (stage == null || stage.directory || !stage.uri.equals(created)) throw new IOException();
        return new SyncStream.Stage() {
            @Override public OutputStream open() throws IOException {
                int required = Document.FLAG_SUPPORTS_WRITE | Document.FLAG_SUPPORTS_RENAME
                        | Document.FLAG_SUPPORTS_DELETE;
                if ((stage.flags & required) != required) throw new IOException();
                OutputStream output = resolver.openOutputStream(created, "wt");
                if (output == null) throw new IOException();
                return output;
            }

            @Override public InputStream reopen() throws IOException {
                return SyncTree.this.open(created);
            }

            @Override public void publish() throws IOException {
                if (children(folder, name).containsKey(name)) throw new IOException();
                Uri renamed = DocumentsContract.renameDocument(resolver, created, name);
                Entry published = children(folder, name).get(name);
                if (published == null || !published.uri.equals(renamed) || published.size != size)
                    throw new IOException();
            }

            @Override public void discard() {
                // A provider may keep the same document ID after a rename. Never delete a published file.
                try {
                    Entry current = children(folder, temp).get(temp);
                    if (current != null && created.equals(current.uri))
                        DocumentsContract.deleteDocument(resolver, created);
                } catch (IOException | RuntimeException ignored) {
                    // Other devices ignore every staging name, including interrupted transfers.
                }
            }
        };
    }
}
