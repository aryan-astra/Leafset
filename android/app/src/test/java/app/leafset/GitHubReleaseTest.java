package app.leafset;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import org.junit.Test;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.Set;

import static org.junit.Assert.*;

public class GitHubReleaseTest {
    private static final String SHA_ABC = "sha256:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
    private static final String HOST = "https://github.com/aryan-astra/Leafset/releases/download/";

    private JSONObject release(String tag) throws JSONException {
        String name = "Leafset-" + tag.replaceFirst("^v", "") + "-android.apk";
        JSONObject asset = new JSONObject().put("name", name).put("state", "uploaded")
                .put("size", 3).put("digest", SHA_ABC)
                .put("browser_download_url", HOST + tag + "/" + name);
        return new JSONObject().put("tag_name", tag).put("draft", false)
                .put("prerelease", false).put("assets", new JSONArray().put(asset));
    }

    private void reject(JSONObject release) {
        try {
            GitHubRelease.parse(release.toString(), 1);
            fail("Expected release to be rejected");
        } catch (IOException | JSONException expected) {
            // Invalid and incomplete metadata must both fail closed.
        }
    }

    @Test public void comparesVersionComponentsNumerically() throws Exception {
        GitHubRelease update = GitHubRelease.parse(release("v1.10.2").toString(), 1_009_999);
        assertEquals("1.10.2", update.version);
        assertEquals(1_010_002, update.versionCode);
        assertEquals(HOST + "v1.10.2/Leafset-1.10.2-android.apk", update.url.toString());
        assertNull(GitHubRelease.parse(release("1.10.2").toString(), 1_010_002));
        assertNull(GitHubRelease.parse(release("v0.10.2").toString(), 1_000_000));
        assertEquals("0.3.0", GitHubRelease.parse(release("0.3.0").toString(), 2_000).version);
    }

    @Test public void rejectsDraftsPreviewsMalformedAndOutOfRangeVersions() throws Exception {
        for (String tag : new String[]{"v1.2", "01.0.0", "1.2.03", "v1.0.1-preview",
                "v1.0.1+foo", "1.0.1/", "1.1000.0", "0.0.0", "2100.0.0"}) {
            reject(release(tag));
        }
        reject(release("v1.0.0").put("draft", true));
        reject(release("v1.0.0").put("prerelease", true));
        reject(release("v1.0.0").put("prerelease", "false"));
    }

    @Test public void demandsOneCompleteAssetWithExactUrlAndDigest() throws Exception {
        for (Object[] change : new Object[][]{
                {"name", "Leafset-1.0.0-android.apk.zip"}, {"state", "open"},
                {"browser_download_url", HOST + "v2.0.0/Leafset-1.0.0-android.apk"},
                {"browser_download_url", "https://example.org/Leafset-1.0.0-android.apk"},
                {"browser_download_url", HOST + "v1.0.0/Leafset-1.0.0-android.apk?x"},
                {"size", 0}, {"size", -1}, {"size", 1.5}, {"size", "3"}, {"size", 1_073_741_825},
                {"digest", null}, {"digest", JSONObject.NULL}, {"digest", "sha256:00"},
                {"digest", SHA_ABC.replace("sha256", "sha1")}, {"digest", SHA_ABC + "f"}
        }) {
            JSONObject data = release("v1.0.0");
            data.getJSONArray("assets").getJSONObject(0).put((String) change[0], change[1]);
            reject(data);
        }
        JSONObject data = release("v1.0.0");
        JSONArray assets = data.getJSONArray("assets");
        assets.put(assets.getJSONObject(0));
        reject(data);
    }

    @Test public void limitsRedirectsToExactGitHubAssetHosts() {
        assertTrue(GitHubRelease.trustedRedirect(URI.create("https://release-assets.githubusercontent.com/path?sig=abc")));
        for (String uri : new String[]{"http://release-assets.githubusercontent.com/path",
                "https://objects.githubusercontent.com.attacker.invalid/",
                "https://objects.githubusercontent.com@attacker.invalid/",
                "https://attacker.invalid@objects.githubusercontent.com/",
                "https://objects.githubusercontent.com:1234/", "https://github.com/other", "/relative"}) {
            assertFalse(GitHubRelease.trustedRedirect(URI.create(uri)));
        }
    }

    @Test public void verifiesBytesAndRejectsCorruptShortAndOverlongDownloads() throws Exception {
        GitHubRelease update = GitHubRelease.parse(release("v1.0.0").toString(), 1);
        ByteArrayOutputStream saved = new ByteArrayOutputStream();
        byte[] bytes = "abc".getBytes(StandardCharsets.UTF_8);
        update.copyVerified(new ByteArrayInputStream(bytes), saved);
        assertArrayEquals(bytes, saved.toByteArray());
        for (String bad : new String[]{"ab", "abd", "abcd"}) {
            assertThrows(IOException.class, () -> update.copyVerified(
                    new ByteArrayInputStream(bad.getBytes(StandardCharsets.UTF_8)), new ByteArrayOutputStream()));
        }
    }

    @Test public void requiresMatchingPackageVersionAndEntireSignerSet() throws Exception {
        GitHubRelease update = GitHubRelease.parse(release("v1.0.0").toString(), 1);
        Set<String> keys = Set.of("a", "b");
        String id = "app.leafset";
        GitHubRelease.Apk installed = new GitHubRelease.Apk(id, "0.2.0", 2000, keys);
        GitHubRelease.Apk valid = new GitHubRelease.Apk(id, "1.0.0", 1_000_000, keys);
        update.verifyApk(installed, valid);
        for (GitHubRelease.Apk bad : new GitHubRelease.Apk[]{
                new GitHubRelease.Apk("other", "1.0.0", 1_000_000, keys),
                new GitHubRelease.Apk(id, "1.0.1", 1_000_000, keys),
                new GitHubRelease.Apk(id, "1.0.0", 1_000_001, keys),
                new GitHubRelease.Apk(id, "1.0.0", 1_000_000, Set.of()),
                new GitHubRelease.Apk(id, "1.0.0", 1_000_000, Set.of("b")),
                new GitHubRelease.Apk(id, "1.0.0", 1_000_000, Set.of("b", "c"))
        }) {
            assertThrows(IOException.class, () -> update.verifyApk(installed, bad));
        }
        assertThrows(IOException.class, () -> update.verifyApk(valid, valid));
    }
}
