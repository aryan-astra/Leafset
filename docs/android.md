# Leafset for Android

The Android app runs the shared editor, PDF viewer and TeX Live Recommended compiler in Android System WebView. It requires Android 9 or later and an up-to-date WebView with binary web messages. Keep a copy of important projects as ZIP files. Clearing app data or uninstalling Leafset removes its private library.

## Build

Use the repository's Node.js and npm versions, Java 17, Android SDK platform 36 and Build Tools 36.1.0. Set `ANDROID_HOME` to the SDK. Follow the repository setup to populate the pinned compiler in `public/core/busytex`. Run these commands from the repository root.

```powershell
npm ci
node scripts/build-app.mjs android
.\android\gradlew.bat -p android :app:testDebugUnitTest :app:assembleDebug
```

On macOS and Linux, use `bash android/gradlew -p android` in place of the batch wrapper. The app reads `.cache/app-web` directly as its assets directory. Rebuild it after changes to web code, notices or compiler files. Gradle checks for missing compiler and notice files before packaging.

The debug APK goes to `android/app/build/outputs/apk/debug/app-debug.apk`. For release builds use `:app:assembleRelease`. Without release credentials, Gradle generates `android/app/build/outputs/apk/release/app-release-unsigned.apk`. An unsigned APK cannot be installed. The signing environment uses `LEAFSET_ANDROID_KEYSTORE`, `LEAFSET_ANDROID_STORE_PASSWORD`, `LEAFSET_ANDROID_KEY_ALIAS` and `LEAFSET_ANDROID_KEY_PASSWORD`. Keep these and the release keystore outside Git. Use the same certificate for every release.

The Android package is `app.leafset`. Both build stages read `LEAFSET_VERSION` or fall back to the version in `package.json`. The numeric version code is `major × 1,000,000 + minor × 1,000 + patch`. Minor and patch each range from 0 through 999. See [Android updates](android-updates.md) for the download, verification and installation flow.

## Storage and permissions

- The APK serves its own files at `https://appassets.androidplatform.net/`. Web workers and WebAssembly load there. No local HTTP server is needed. The editor keeps projects in IndexedDB. Auto-build starts off.
- Files and project ZIPs open through the Android document picker. Android grants access to user-selected documents. The app does not request broad storage permissions.
- PDF, ZIP and source downloads open the system save picker. Only the main frame at the app origin can invoke the native message listener. Exports accept a local Blob URL, then transfer one 256 KiB slice at a time to the chosen destination. Cancelling the picker leaves the project untouched.
- HTTPS links to other sites open externally. Updates and any explicitly connected providers require a network connection. The installer can access only the update cache through the app's private file provider.
- Rotation and keyboard changes resize the editor in place. Android Back closes a visible popover, dialog or file panel first. From a project it invokes the editor's usual return action so pending edits can finish.

## Share a folder across devices

1. Open **Storage** and tap **Choose a sync folder**. Select a private parent folder that your storage app keeps in sync on both devices. Choose that same parent on the other device. Leafset creates or opens its own `Leafset` subfolder.
2. The folder opens as a separate library. Existing synced projects and display settings load there. To add local work, open **Copy local projects here**, select the projects and tap **Copy selected**. Your originals stay in the local library.
3. Keep Leafset open during sync. Pause or resume in **Storage**. If Android revokes access, choose **Reconnect** and grant access to the same parent folder. Disconnect releases the saved permission and returns to the local library. Both the folder contents and the offline library remain available when you reconnect.

Android keeps the tree permission and URI in the app. The editor sees an opaque account ID and only recognized Leafset project revisions and display settings. Sync files use the same names and ZIP format as the browser and desktop folder libraries. ZIPs can contain private source material and comments. Only use a folder shared with people who should have access.

The storage provider must return complete listings and allow creating, reopening, renaming and removing temporary files. Leafset validates each staged file before renaming it and refuses existing revision names. Interrupted stages are ignored. If the provider cannot verify a write, the project stays on the device for retry. Use ZIP export for a one-time transfer. The app accepts up to 4,096 sync entries, 48 MiB per project ZIP and 64 KiB per display file.

## Release checks

Run `node --test test/android-drive.test.mjs` for the folder adapter and ZIP round trip. With Chrome installed, run `node android/folder-smoke.mjs` for the narrow Storage dialog, user-selected copy, permission loss, reconnection and disconnect. Both use a simulated Android bridge and synthetic projects. Run the native stream checks with the Gradle unit tests above.

Use a disposable emulator with synthetic projects. Start offline and confirm the library opens, an edit survives rotation and reopening, and Back returns to Projects. Build a short paper, inspect the PDF and export it to Downloads. Change the source during a build and confirm the older result is marked stale. Export and reimport a ZIP with a second source file, then build the imported copy. Repeat on a narrow phone and a wider tablet with the keyboard visible. Check that cancelling either picker leaves the editor usable.

For folder sync, cancel the first chooser, then connect a new parent and confirm no local paper was copied. Copy one project, reopen the app and confirm permission survives. Open the shared folder on another device, edit the project and sync both ways. Revoke access, verify that choosing a different parent cannot redirect pending edits and reconnect the original parent. Disconnect and verify that the original local project remains unchanged.
