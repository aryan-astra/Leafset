package app.leafset;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.content.pm.Signature;
import android.net.Uri;
import android.provider.Settings;
import android.text.format.Formatter;
import android.webkit.WebView;
import android.widget.Toast;

import androidx.core.content.FileProvider;

import java.io.File;
import java.io.IOException;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

/** One controller per Activity. Public entry points run on the UI thread. */
final class AndroidUpdater {
    private static final int INSTALL_SETTINGS = 4178;
    private final Activity activity;
    private final WebView web;
    private final UpdateSave save = new UpdateSave();
    private final Runnable saveTimeout = () -> saved(false);
    private final PackageManager packages;
    private final GitHubUpdates updates = new GitHubUpdates();
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private boolean closed;
    private boolean checking;
    private boolean manual;
    private AlertDialog dialog;
    private File awaitingPermission;

    AndroidUpdater(Activity activity, WebView web) {
        this.activity = activity;
        this.web = web;
        packages = activity.getPackageManager();
    }

    void checkOnStartup() {
        check(false);
    }

    boolean receive(String message) {
        if ("checkUpdates".equals(message)) {
            check(true);
            return true;
        }
        if (message == null || !message.startsWith(UpdateSave.PREFIX)) return false;
        Boolean result = save.finish(message);
        if (result != null) saved(result);
        return true;
    }

    private boolean active() {
        return !closed && !activity.isFinishing() && !activity.isDestroyed();
    }

    private void check(boolean requested) {
        if (!active() || awaitingPermission != null || (dialog != null && dialog.isShowing())) return;
        if (requested) toast("Checking GitHub for updates…");
        if (checking) {
            manual |= requested;
            return;
        }
        checking = true;
        manual = requested;
        worker.execute(() -> {
            try {
                clearOldDownloads();
                PackageInfo installed = packages.getPackageInfo(activity.getPackageName(), 0);
                GitHubRelease release = updates.latest(installed.getLongVersionCode());
                activity.runOnUiThread(() -> {
                    checking = false;
                    if (!active()) return;
                    if (release != null) offer(release);
                    else if (manual) toast("Leafset is up to date.");
                });
            } catch (Exception e) {
                activity.runOnUiThread(() -> {
                    checking = false;
                    if (active() && manual) toast("Couldn’t check for an Android update. Try again later.");
                });
            }
        });
    }

    private void offer(GitHubRelease release) {
        dialog = new AlertDialog.Builder(activity)
                .setTitle("Leafset " + release.version + " is available")
                .setMessage("Download " + Formatter.formatFileSize(activity, release.size)
                        + " from GitHub? Save your work before installing. Android will ask for confirmation.")
                .setNegativeButton("Later", null)
                .setPositiveButton("Download", (d, which) -> download(release))
                .show();
    }

    private File updateDirectory() {
        return new File(activity.getCacheDir(), "updates");
    }

    private void clearOldDownloads() {
        File[] files = updateDirectory().listFiles();
        if (files == null) return;
        long cutoff = System.currentTimeMillis() - TimeUnit.DAYS.toMillis(1);
        for (File file : files) {
            if (file.getName().startsWith("Leafset-") && file.lastModified() < cutoff) file.delete();
        }
    }

    private void download(GitHubRelease release) {
        AlertDialog progress = new AlertDialog.Builder(activity)
                .setTitle("Updating Leafset")
                .setMessage("Downloading and verifying " + release.version + "…")
                .setNegativeButton("Cancel", (d, which) -> d.cancel())
                .show();
        dialog = progress;
        Future<?> task = worker.submit(() -> {
            File apk = null;
            try {
                File dir = updateDirectory();
                if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("Cache unavailable");
                apk = File.createTempFile("Leafset-", ".apk", dir);
                updates.download(release, apk);
                int flags = PackageManager.GET_SIGNING_CERTIFICATES;
                PackageInfo installed = packages.getPackageInfo(activity.getPackageName(), flags);
                PackageInfo archive = packages.getPackageArchiveInfo(apk.getAbsolutePath(), flags);
                release.verifyApk(identity(installed), identity(archive));
                File verified = apk;
                activity.runOnUiThread(() -> {
                    if (!active() || !progress.isShowing()) {
                        verified.delete();
                        return;
                    }
                    progress.dismiss();
                    confirmInstall(verified, release.version);
                });
            } catch (Exception e) {
                if (apk != null) apk.delete();
                activity.runOnUiThread(() -> {
                    if (active() && progress.isShowing()) {
                        progress.dismiss();
                        toast("Couldn’t download or verify the update. Nothing was installed.");
                    }
                });
            }
        });
        progress.setOnCancelListener(d -> task.cancel(true));
    }

    private static GitHubRelease.Apk identity(PackageInfo info) throws IOException {
        if (info == null || info.signingInfo == null) throw new IOException("Unsigned APK");
        // Match the current signer set exactly. A retired signer alone is insufficient.
        Signature[] current = info.signingInfo.getApkContentsSigners();
        if (current == null || current.length == 0) throw new IOException("No signing certificate");
        Set<String> signers = new HashSet<>();
        for (Signature signature : current) signers.add(signature.toCharsString());
        return new GitHubRelease.Apk(info.packageName, info.versionName, info.getLongVersionCode(), signers);
    }

    private void confirmInstall(File apk, String version) {
        boolean allowed;
        try {
            allowed = packages.canRequestPackageInstalls();
        } catch (SecurityException e) {
            apk.delete();
            toast("Android blocked installation from Leafset.");
            return;
        }
        awaitingPermission = apk;
        dialog = new AlertDialog.Builder(activity)
                .setTitle("Leafset " + version + " verified")
                .setMessage(allowed ? "Open the Android installer to update Leafset?"
                        : "To continue, allow installs from Leafset in Android settings. "
                        + "Android will still ask you to approve the update.")
                .setNegativeButton("Cancel", (d, which) -> discard())
                .setOnCancelListener(d -> discard())
                .setPositiveButton(allowed ? "Install" : "Settings", (d, which) -> {
                    if (allowed) {
                        saveBeforeInstall();
                        return;
                    }
                    try {
                        Intent settings = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                Uri.parse("package:" + activity.getPackageName()));
                        activity.startActivityForResult(settings, INSTALL_SETTINGS);
                    } catch (RuntimeException e) {
                        discard();
                        toast("Android couldn’t open install settings.");
                    }
                })
                .show();
    }

    void onActivityResult(int requestCode) {
        if (requestCode == INSTALL_SETTINGS && awaitingPermission != null && active()) saveBeforeInstall();
    }

    private void saveBeforeInstall() {
        // Android can terminate the old process during an upgrade. The page's
        // promise resolves only after the actual IndexedDB transaction commits.
        dialog = new AlertDialog.Builder(activity)
                .setMessage("Saving open projects…")
                .setCancelable(false)
                .show();
        String id = save.begin();
        web.postDelayed(saveTimeout, 10_000);
        try {
            web.evaluateJavascript("""
                (async () => {
                  let saved = false;
                  try { saved = await window.flushLeafsetProjects(); } catch {}
                  window.LeafsetAndroid.postMessage('%s' + (saved === true ? 'ok' : 'failed'));
                })()
                """.replace("%s", id), null);
        } catch (RuntimeException e) {
            saved(false);
        }
    }

    private void saved(boolean ok) {
        web.removeCallbacks(saveTimeout);
        save.cancel();
        if (!active() || awaitingPermission == null) return;
        dialog.dismiss();
        if (ok) install();
        else {
            discard();
            toast("Update paused. Save your edits or export a backup, then try again.");
        }
    }

    private void install() {
        try {
            if (!packages.canRequestPackageInstalls() || !awaitingPermission.isFile()) {
                discard();
                toast("Update canceled. Nothing was installed.");
                return;
            }
            Uri uri = FileProvider.getUriForFile(activity, activity.getPackageName() + ".updates", awaitingPermission);
            Intent intent = new Intent(Intent.ACTION_VIEW)
                    .setDataAndType(uri, "application/vnd.android.package-archive")
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            List<ResolveInfo> installers = packages.queryIntentActivities(intent,
                    PackageManager.MATCH_DEFAULT_ONLY | PackageManager.MATCH_SYSTEM_ONLY);
            if (installers.isEmpty()) throw new IllegalStateException("No system installer");
            intent.setClassName(installers.get(0).activityInfo.packageName, installers.get(0).activityInfo.name);
            activity.startActivity(intent);
            // The installer can still be reading this file after our Activity is destroyed.
            awaitingPermission = null;
        } catch (RuntimeException e) {
            discard();
            toast("Android couldn’t open the installer.");
        }
    }

    private void discard() {
        if (awaitingPermission != null) awaitingPermission.delete();
        awaitingPermission = null;
    }

    private void toast(String message) {
        Toast.makeText(activity, message, Toast.LENGTH_LONG).show();
    }

    void close() {
        closed = true;
        web.removeCallbacks(saveTimeout);
        save.cancel();
        worker.shutdownNow();
        if (dialog != null) dialog.dismiss();
        discard();
    }
}
