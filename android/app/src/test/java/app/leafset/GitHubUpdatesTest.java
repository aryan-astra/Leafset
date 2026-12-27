package app.leafset;

import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.InterruptedIOException;
import java.net.URI;
import java.net.UnknownHostException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.cert.Certificate;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

import javax.net.ssl.HttpsURLConnection;

import static org.junit.Assert.*;

public class GitHubUpdatesTest {
    private static final String CDN = "https://release-assets.githubusercontent.com/asset?sig=test";
    private static final String APK = "https://github.com/aryan-astra/Leafset/releases/download/v1.0.0/Leafset-1.0.0-android.apk";
    private static final String JSON = """
            {"tag_name":"v1.0.0","draft":false,"prerelease":false,"assets":[
              {"name":"Leafset-1.0.0-android.apk","state":"uploaded","size":3,
              "digest":"sha256:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
              "browser_download_url":"%s"}]}
            """.formatted(APK);

    @Rule public final TemporaryFolder folder = new TemporaryFolder();

    private static class Response extends HttpsURLConnection {
        private final String data;
        private final int status;
        boolean closed;

        Response(URI url, int status, String data) throws IOException {
            super(url.toURL());
            this.status = status;
            this.data = data;
        }

        @Override public int getResponseCode() {
            assertFalse(getInstanceFollowRedirects());
            assertTrue(getConnectTimeout() > 0 && getReadTimeout() > 0);
            assertNull(getRequestProperty("Authorization"));
            assertNull(getRequestProperty("Cookie"));
            return status;
        }
        @Override public String getHeaderField(String name) { return "Location".equals(name) ? data : null; }
        @Override public InputStream getInputStream() {
            assertEquals(200, status);
            return new ByteArrayInputStream(data.getBytes(StandardCharsets.UTF_8));
        }
        @Override public void disconnect() { closed = true; }
        @Override public void connect() {}
        @Override public boolean usingProxy() { return false; }
        @Override public String getCipherSuite() { return null; }
        @Override public Certificate[] getLocalCertificates() { return null; }
        @Override public Certificate[] getServerCertificates() { return null; }
    }

    @Test public void metadataCheckNeverDownloadsUntilRequested() throws Exception {
        List<Response> calls = new ArrayList<>();
        GitHubUpdates client = new GitHubUpdates(uri -> {
            Response response = switch (uri.toString()) {
                case GitHubRelease.LATEST -> new Response(uri, 200, JSON);
                case APK -> new Response(uri, 302, CDN);
                case CDN -> new Response(uri, 200, "abc");
                default -> throw new AssertionError("Unexpected network request");
            };
            calls.add(response);
            return response;
        });
        GitHubRelease release = client.latest(2000);
        assertEquals(1, calls.size());
        File destination = folder.newFile();
        client.download(release, destination);
        assertEquals("abc", new String(Files.readAllBytes(destination.toPath()), StandardCharsets.UTF_8));
        assertEquals(3, calls.size());
        assertTrue(calls.stream().allMatch(c -> c.closed));
    }

    @Test public void handlesOfflineRateLimitedOversizedAndRedirectedMetadata() {
        GitHubUpdates offline = new GitHubUpdates(uri -> { throw new UnknownHostException(); });
        assertThrows(IOException.class, () -> offline.latest(2000));
        for (int status : new int[]{302, 403, 404, 429, 503}) {
            GitHubUpdates error = new GitHubUpdates(uri -> new Response(uri, status, CDN));
            assertThrows(IOException.class, () -> error.latest(2000));
        }
        GitHubUpdates huge = new GitHubUpdates(uri -> new Response(uri, 200, JSON + " ".repeat(1024 * 1024)));
        assertThrows(IOException.class, () -> huge.latest(2000));
    }

    @Test public void rejectsForeignRedirectsAndLoopsBeforeWriting() throws Exception {
        GitHubRelease release = GitHubRelease.parse(JSON, 1);
        File destination = folder.newFile();
        for (String redirect : new String[]{CDN, "https://example.org/asset.apk"}) {
            AtomicInteger count = new AtomicInteger();
            GitHubUpdates client = new GitHubUpdates(uri -> {
                count.incrementAndGet();
                return new Response(uri, 302, redirect);
            });
            assertThrows(IOException.class, () -> client.download(release, destination));
            assertEquals(CDN.equals(redirect) ? 4 : 1, count.get());
            assertEquals(0L, destination.length());
        }
    }

    @Test public void canceledWorkerDoesNotStartAnotherRequest() {
        GitHubUpdates client = new GitHubUpdates(uri -> { throw new AssertionError("Canceled"); });
        Thread.currentThread().interrupt();
        try {
            assertThrows(InterruptedIOException.class, () -> client.latest(2000));
        } finally {
            Thread.interrupted();
        }
    }
}
