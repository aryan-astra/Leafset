package app.leafset;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.io.InputStream;
import java.io.InterruptedIOException;
import java.io.OutputStream;
import java.net.URI;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** An update can only be constructed from a newer, complete GitHub release. */
final class GitHubRelease {
    static final String LATEST = "https://api.github.com/repos/aryan-astra/Leafset/releases/latest";
    private static final String DOWNLOAD = "https://github.com/aryan-astra/Leafset/releases/download/";
    private static final Pattern STABLE = Pattern.compile("v?(0|[1-9][0-9]{0,3})[.](0|[1-9][0-9]{0,2})[.](0|[1-9][0-9]{0,2})");
    // The APK includes the offline TeX distribution.
    private static final long MAX_BYTES = 1024L * 1024 * 1024;

    final String version;
    final long versionCode;
    final URI url;
    final long size;
    private final byte[] digest;

    private GitHubRelease(String version, long versionCode, URI url, long size, byte[] digest) {
        this.version = version;
        this.versionCode = versionCode;
        this.url = url;
        this.size = size;
        this.digest = digest;
    }

    /** A null result means the installed version is current or newer. */
    static GitHubRelease parse(String json, long installedCode) throws JSONException, IOException {
        JSONObject release = new JSONObject(json);
        String tag = release.getString("tag_name");
        Matcher parts = STABLE.matcher(tag);
        if (!Boolean.FALSE.equals(release.get("draft"))
                || !Boolean.FALSE.equals(release.get("prerelease")) || !parts.matches()) {
            throw new IOException("Expected a published stable release");
        }
        long code = Long.parseLong(parts.group(1)) * 1_000_000
                + Long.parseLong(parts.group(2)) * 1_000 + Long.parseLong(parts.group(3));
        if (code < 1 || code >= 2_100_000_000L) throw new IOException("Unsupported version");
        if (code <= installedCode) return null;

        String version = tag.startsWith("v") ? tag.substring(1) : tag;
        String name = "Leafset-" + version + "-android.apk";
        String url = DOWNLOAD + tag + "/" + name;
        JSONArray assets = release.getJSONArray("assets");
        JSONObject apk = null;
        for (int i = 0; i < assets.length(); i++) {
            JSONObject asset = assets.getJSONObject(i);
            if (!name.equals(asset.get("name"))) continue;
            if (apk != null) throw new IOException("Ambiguous Android asset");
            apk = asset;
        }
        if (apk == null || !"uploaded".equals(apk.get("state"))
                || !url.equals(apk.get("browser_download_url"))) {
            throw new IOException("Missing or untrusted release asset");
        }
        Object size = apk.get("size");
        if (!(size instanceof Integer || size instanceof Long)
                || apk.getLong("size") <= 0 || apk.getLong("size") > MAX_BYTES) {
            throw new IOException("Invalid APK size");
        }
        String hash = apk.getString("digest");
        if (!hash.matches("sha256:[a-f0-9]{64}")) throw new IOException("Missing SHA-256");
        byte[] expected = new byte[32];
        for (int i = 0; i < expected.length; i++) {
            expected[i] = (byte) Integer.parseInt(hash.substring(7 + i * 2, 9 + i * 2), 16);
        }
        return new GitHubRelease(version, code, URI.create(url), apk.getLong("size"), expected);
    }

    static boolean trustedRedirect(URI uri) {
        if (!"https".equals(uri.getScheme()) || uri.getRawFragment() != null) return false;
        String authority = uri.getRawAuthority();
        return "release-assets.githubusercontent.com".equals(authority)
                || "objects.githubusercontent.com".equals(authority)
                || "github-releases.githubusercontent.com".equals(authority);
    }

    void copyVerified(InputStream source, OutputStream target) throws IOException {
        MessageDigest sha256;
        try {
            sha256 = MessageDigest.getInstance("SHA-256");
        } catch (NoSuchAlgorithmException e) {
            throw new IOException(e);
        }
        byte[] buffer = new byte[64 * 1024];
        long count = 0;
        int length;
        while ((length = source.read(buffer)) != -1) {
            if (Thread.currentThread().isInterrupted()) throw new InterruptedIOException();
            count += length;
            if (count > size) throw new IOException("APK exceeds declared size");
            sha256.update(buffer, 0, length);
            target.write(buffer, 0, length);
        }
        if (count != size || !MessageDigest.isEqual(digest, sha256.digest())) {
            throw new IOException("APK failed integrity check");
        }
    }

    record Apk(String packageName, String version, long code, Set<String> signers) {}

    void verifyApk(Apk installed, Apk candidate) throws IOException {
        if (!installed.packageName.equals(candidate.packageName)
                || !version.equals(candidate.version) || candidate.code != versionCode
                || candidate.code <= installed.code || installed.signers.isEmpty()
                || !installed.signers.equals(candidate.signers)) {
            throw new IOException("Unexpected APK package, version or signing certificate");
        }
    }
}
