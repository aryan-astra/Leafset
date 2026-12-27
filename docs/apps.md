# Leafset offline apps

[Download the latest release from GitHub](https://github.com/aryan-astra/Leafset/releases/latest) · [Source and licenses](app-notices.md) · [Device sync](storage-sync.md)

## Install once

| Device | Choose the file ending in | Installation |
| --- | --- | --- |
| Windows x64 | `windows-x64.exe` | Run the installer for your Windows account. Open Leafset from Start. |
| Ubuntu or Debian x64 | `linux-amd64.deb` | Open the package in your software installer. This edition supports Ubuntu's restricted user namespaces. |
| Other Linux x64 | `linux-x64.AppImage` | Save it in a writable folder, allow execution in file properties and launch it. Use a system with FUSE, `unshare` and unprivileged user namespaces. |
| Mac with Apple silicon | `macos-arm64.dmg` | Open the image and drag Leafset to Applications. |
| Intel Mac | `macos-x64.dmg` | Open the image and drag Leafset to Applications. |
| Android 9 or newer | `android.apk` | Use a current Android System WebView and confirm the signed package in Android's installer. [Android guide](android.md) |

The desktop programs bundle Chromium, the editor and a TeX distribution. The Android app uses the system WebView and includes the editor and compiler. Allow room for extraction and a future update. Windows and macOS builds have no commercial publisher certificate or Apple notarization. Your operating system may warn or block installation. Check the source, release URL and SHA-256 checksum before opening a downloaded installer. Follow your organization's device policy.

The JSON manifest, checksums and compressed web package on the release page support verification and automatic updates. You only need the installer for your device.

## Start offline

1. Open Leafset and choose **Continue locally**. You can start with an empty library on a disconnected computer.
2. Create a paper or resume, or import a source ZIP. Edit the files and choose **Build PDF**. Auto-build starts off. The same editor, preview, history, comments and ZIP format are used across editions.
3. Export a PDF for reading or a source ZIP for an independent, editable backup. ZIP exports include the main document and engine selection. Keep backups outside Leafset's app data.

The bundled compiler includes pdfLaTeX, XeLaTeX, LuaLaTeX, BibTeX, Biber and the TeX Live Recommended collection. Documents needing additional packages or external shell programs may not compile. Leafset does not execute project shell commands or download missing TeX packages.

Cloud storage, remote AI, literature searches, invite connections and update checks need connectivity to the corresponding service. A local model must already be installed and accessible. Provider sign-in and on-device model support depend on the edition and device. The desktop package does not bundle the optional ChatGPT developer kit. Use the [local Node edition](integrations.md) for integrations that require that kit. Android supports compatible direct browser providers and its folder picker. It has no local Node server.

## Keep projects and devices in sync

Each app and browser has its own private IndexedDB library. Installing Leafset cannot access your browser's documents automatically. Choose **Import** to restore a ZIP, or connect a folder in **Settings → Storage**. Desktop and browser users can choose a folder their storage client already synchronizes. On Android, select **Choose a sync folder**. Point each device to the same private parent folder. Leafset manages a subfolder called `Leafset`.

Use **Copy local projects here** to select which documents to transfer. Originals in the local library stay independent. Open the copies in the connected library on every device. Other work stays on its original device. Keep the app open while syncing and check the folder provider's own status before switching devices. Offline edits stay local until a successful sync. Concurrent edits may appear as separate conflict copies so you can compare the sources. [What sync includes](storage-sync.md#what-moves)

An export is a snapshot. It does not include local history, credentials or cached previews. Removing app data, clearing browser storage or uninstalling on Android can erase the local library. Keep independent ZIP backups. A shared folder contains unencrypted project data and can include comments and author names.

The desktop app keeps a stable local origin at `http://127.0.0.1:4174`. Its window supplies a session credential for the embedded workspace. An unrelated browser cannot open it. If another program occupies that port, close the conflicting program before starting Leafset. The standalone Node server uses a separate origin and library.

## Update in Leafset

The app checks the latest stable GitHub release on startup. Desktop also checks every twelve hours while running. Choose **Settings → Check for updates** to check manually and see your version. An offline check never disables editing. Checks contact GitHub without a project, account token or document. GitHub receives the network request, including its source IP address.

- **Choose Download or Later.** Downloads come from GitHub Releases and GitHub's asset delivery hosts. A matching desktop runtime needs only the compressed editor update. A change to the compiler, desktop wrapper, server or bundled dependencies requires the full installer.
- **Desktop** verifies a signed manifest, file length and SHA-256 digest. Editor updates activate on restart. If the cached update is damaged, startup uses the packaged editor. Windows opens the verified installer. Linux replaces a writable AppImage in place or opens a verified Debian package for confirmation in the system installer. On macOS, open the verified disk image from the update prompt and confirm replacement in Finder.
- **Android** verifies the release metadata, SHA-256, application ID, higher version and APK signer. Confirm installation in Android. [Android update details](android-updates.md)

Keep the installed app and its data in place during an update. If a download fails, retry from Settings. If necessary, download the full installer from the same release. Updating Leafset does not transfer projects between devices.

## Build from source

Use the matching Git tag, Node.js 24 or newer, npm and tar. From the repository root, install the locked packages and verify the pinned compiler archive. The first setup needs internet.

```sh
npm ci --ignore-scripts
node scripts/ci-core.mjs
npm ci --prefix desktop --ignore-scripts
node scripts/build-app.mjs desktop
node desktop/package.mjs
node scripts/app-smoke.mjs
```

Build on the target operating system and CPU architecture. Installers appear under `.cache/packages/`. Use `node desktop/package.mjs --dir` for an unpacked local test. The smoke test creates a fresh profile, blocks external page requests, compiles a paper, closes immediately after an edit and reopens that profile. Close other instances using port 4174 first.

For Android, follow the [Gradle instructions](android.md#build). For GitHub automation and release signing, see [CI and releases](ci.md).
