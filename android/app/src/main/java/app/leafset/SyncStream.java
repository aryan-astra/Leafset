package app.leafset;

import java.io.Closeable;
import java.io.DataInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.security.DigestOutputStream;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.regex.Pattern;

/** One bounded transfer. Only a completely written, re-opened and verified stage can be published. */
final class SyncStream implements Closeable {
    static final int CHUNK = 256 * 1024;
    static final String ID = "[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}";
    private static final Pattern ZIP = Pattern.compile("ls2-" + ID + "-[a-f0-9]{32}-[a-f0-9]{32}\\.zip");
    private static final Pattern DISPLAY = Pattern.compile("ls2-display-[0-9]{10}-" + ID + "\\.json");

    static int limit(String name) {
        if (name == null || name.length() > 120) return 0;
        if (ZIP.matcher(name).matches()) return 48 * 1024 * 1024;
        return DISPLAY.matcher(name).matches() ? 65536 : 0;
    }

    static int checkedSize(String name, long size) throws IOException {
        if (size < 1 || size > limit(name)) throw new IOException("Invalid sync file size or name.");
        return (int) size;
    }

    interface Stage {
        OutputStream open() throws IOException;
        InputStream reopen() throws IOException;
        void publish() throws IOException;
        void discard();
    }

    private Stage stage;
    private DigestOutputStream output;
    private DataInputStream input;
    private int size;
    private int remaining;

    void read(InputStream source, int length) {
        input = new DataInputStream(source);
        remaining = length;
    }

    byte[] next() throws IOException {
        if (input == null || remaining <= 0) throw new IOException();
        byte[] bytes = new byte[Math.min(CHUNK, remaining)];
        input.readFully(bytes);
        remaining -= bytes.length;
        if (remaining == 0) {
            if (input.read() != -1) throw new IOException();
            close();
        }
        return bytes;
    }

    void start(Stage target, int length) throws IOException {
        stage = target;
        size = remaining = length;
        output = new DigestOutputStream(stage.open(), digest());
    }

    void write(byte[] bytes) throws IOException {
        if (output == null || bytes.length == 0 || bytes.length > Math.min(remaining, CHUNK))
            throw new IOException();
        output.write(bytes);
        remaining -= bytes.length;
    }

    void commit() throws IOException {
        if (output == null || remaining != 0) throw new IOException();
        output.close();
        byte[] expected = output.getMessageDigest().digest();
        output = null;
        MessageDigest actual = digest();
        try (InputStream file = stage.reopen()) {
            byte[] buffer = new byte[32768];
            int left = size;
            while (left > 0) {
                int count = file.read(buffer, 0, Math.min(left, buffer.length));
                if (count < 1) throw new IOException();
                actual.update(buffer, 0, count);
                left -= count;
            }
            if (file.read() != -1 || !MessageDigest.isEqual(actual.digest(), expected))
                throw new IOException();
        }
        stage.publish();
        stage = null;
    }

    @Override public void close() {
        try {
            if (output != null) output.close();
            if (input != null) input.close();
        } catch (IOException | RuntimeException ignored) {
            // A failed or interrupted transfer is never published.
        }
        if (stage != null) stage.discard();
        stage = null;
        input = null;
        output = null;
        remaining = 0;
    }

    static MessageDigest digest() {
        try {
            return MessageDigest.getInstance("SHA-256");
        } catch (NoSuchAlgorithmException impossible) {
            throw new AssertionError(impossible);
        }
    }
}
