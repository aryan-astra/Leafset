package app.leafset;

import org.json.JSONException;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InterruptedIOException;
import java.net.URI;
import java.nio.charset.StandardCharsets;

import javax.net.ssl.HttpsURLConnection;

/** Native HTTPS only. No WebView state, project data or user-provided endpoints. */
final class GitHubUpdates {
    private static final int MAX_METADATA = 1024 * 1024;
    interface Connector {
        HttpsURLConnection connect(URI url) throws IOException;
    }
    private final Connector connector;

    GitHubUpdates() {
        this(url -> (HttpsURLConnection) url.toURL().openConnection());
    }

    GitHubUpdates(Connector connector) {
        this.connector = connector;
    }

    GitHubRelease latest(long installedCode) throws IOException, JSONException {
        HttpsURLConnection api = open(URI.create(GitHubRelease.LATEST), false);
        try (InputStream stream = api.getInputStream()) {
            ByteArrayOutputStream json = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            int n;
            while ((n = stream.read(buffer)) != -1) {
                if (Thread.currentThread().isInterrupted()) throw new InterruptedIOException();
                if (json.size() + n > MAX_METADATA) throw new IOException("Oversized release");
                json.write(buffer, 0, n);
            }
            return GitHubRelease.parse(json.toString(StandardCharsets.UTF_8.name()), installedCode);
        } finally {
            api.disconnect();
        }
    }

    void download(GitHubRelease release, File destination) throws IOException {
        HttpsURLConnection asset = open(release.url, true);
        try (InputStream stream = asset.getInputStream();
             FileOutputStream out = new FileOutputStream(destination)) {
            release.copyVerified(stream, out);
        } finally {
            asset.disconnect();
        }
    }

    private HttpsURLConnection open(URI url, boolean asset) throws IOException {
        for (int hop = 0; hop <= 3; hop++) {
            if (Thread.currentThread().isInterrupted()) throw new InterruptedIOException();
            HttpsURLConnection connection = connector.connect(url);
            connection.setInstanceFollowRedirects(false);
            connection.setUseCaches(false);
            connection.setConnectTimeout(10_000);
            connection.setReadTimeout(20_000);
            connection.setRequestProperty("User-Agent", "Leafset-Android");
            connection.setRequestProperty("Accept-Encoding", "identity");
            connection.setRequestProperty("Accept", asset ? "application/octet-stream" : "application/vnd.github+json");
            boolean success = false;
            try {
                int status = connection.getResponseCode();
                if (status == 200) {
                    success = true;
                    return connection;
                }
                String location = connection.getHeaderField("Location");
                if (!asset || location == null || (status != 301 && status != 302 && status != 303
                        && status != 307 && status != 308)) {
                    throw new IOException("GitHub did not return a release");
                }
                url = URI.create(location);
                if (!GitHubRelease.trustedRedirect(url)) throw new IOException("Untrusted release redirect");
            } finally {
                if (!success) connection.disconnect();
            }
        }
        throw new IOException("Too many redirects");
    }
}
