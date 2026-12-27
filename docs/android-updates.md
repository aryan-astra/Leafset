# Android updates

Leafset checks the [latest public GitHub release](https://api.github.com/repos/aryan-astra/Leafset/releases/latest) at startup. You can also choose **Check for updates**. The native checker sends a GET request without account credentials, project content or the installed version. GitHub receives the normal network request, including your IP address. The editor stays available if the check fails. A manual check reports the result.

1. Review the version and size. **Later** skips the download. Choose **Download** to fetch the APK directly from GitHub. You can cancel during the transfer.
2. Once Leafset verifies the file, choose **Install**, or **Settings** if Android needs permission to install from Leafset. Installing an update restarts the app. Leafset waits up to ten seconds for pending local saves to finish before it opens the installer. If a save fails or times out, the update stops. Keep the editor open, export a backup or retry the save, then check for updates again.
3. Confirm or cancel in Android’s installer. If you granted permission, you can revoke it later in Android’s **Install unknown apps** settings.

## Release requirements

- Publish a stable numeric tag such as `v1.2.3` or `1.2.3` in `aryan-astra/Leafset`. Use the same version without the optional `v` for the package version and APK file name. Drafts, preview tags, build suffixes and leading zeros are rejected.
- Use the Android build’s version code of `major * 1000000 + minor * 1000 + patch`. Major must be at most 2099, minor and patch at most 999, and the code must be positive. Only a higher code can be offered.
- Attach exactly one uploaded APK named `Leafset-1.2.3-android.apk` for version 1.2.3. The [GitHub asset metadata](https://docs.github.com/en/rest/releases/assets) must include its size, canonical download URL and a SHA-256 digest. The checker accepts up to 1 MiB of release metadata and a 1 GiB APK including the offline TeX distribution.
- Keep the package ID and current signing certificates identical to the installed build. A debug build signed with a different key cannot install a production release through this flow. Key rotation requires a separate migration plan.

## Verification and storage

The [release API](https://docs.github.com/en/rest/releases/releases#get-the-latest-release) cannot redirect the check. The APK must start at the exact HTTPS GitHub URL for that tag and file. Up to three redirects are allowed, only to `release-assets.githubusercontent.com`, `objects.githubusercontent.com` or `github-releases.githubusercontent.com` over HTTPS.

Leafset checks the streamed byte count and SHA-256 digest, then checks the package name, version name, version code and [current APK signers](https://developer.android.com/reference/android/content/pm/SigningInfo#getApkContentsSigners()). It grants only a system installer temporary read access to the verified APK using a [FileProvider](https://developer.android.com/reference/androidx/core/content/FileProvider) restricted to the app’s private update cache. There is no silent install.

Failed or canceled downloads are discarded. After handoff, the file can remain in the cache while the installer reads it. Later checks remove update files older than one day. If Android clears the cache or stops Leafset while you are in Settings, repeat the check.

## Local checks

Run `:app:testDebugUnitTest` from the Android Gradle project after preparing its web and compiler assets. The update tests use synthetic release metadata, file bytes and signer identities. For a full installation check, use a disposable emulator, a prior build signed with the release certificate and an authorized published update. Test declining, canceling, denying permission and approving installation separately. Confirm the resulting version and that a synthetic project survives.
