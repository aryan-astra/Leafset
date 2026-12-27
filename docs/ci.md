# Continuous integration and releases

## Web checks

[Checks](../.github/workflows/checks.yml) runs on pull requests targeting `main` and pushes to `main`.
Pushes changing only Markdown or `film/` skip it. Each new run supersedes older runs for the same
event and ref. You can also run it manually in Actions or call it with
`uses: ./.github/workflows/checks.yml` and `contents: read`. It takes no inputs or secrets.

## Reproduce locally

Use Node.js 24, npm and tar in a clean checkout. On Linux, add `--with-deps` to the Playwright
install command if the system browser libraries are missing.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run build -- --outDir .cache/checks
node scripts/ci-core.mjs .cache/checks/core
node node_modules/playwright/cli.js install --only-shell chromium
node scripts/ci-browser.mjs
node scripts/ci-workspace.mjs
```

The build type-checks the app. The first setup downloads the pinned BusyTeX archive (522 MB) and the
Playwright browser. CI caches npm downloads and `.cache/busytex.tar.gz`. Every extraction checks the
archive against the SHA-256 in [prepare-core.mjs](../scripts/prepare-core.mjs). On a digest mismatch,
discard the affected cache entry and fetch the archive again. Keep the pin intact.

The [browser test](../scripts/ci-browser.mjs) serves the build on loopback in a fresh browser profile.
It stubs disconnected account and storage services and rejects unexpected HTTP requests. It imports
a synthetic ZIP, checks that Auto starts off, edits during a build and verifies that Leafset rejects
the stale result. It then builds with the real TeX worker, checks the rendered text and downloaded
PDF, compares exported source and binary files byte for byte, and reopens the project at 390 px.
It also simulates a broken cover encoder to make sure the PDF still opens.

The [workspace checks](../scripts/ci-workspace.mjs) use separate Chromium profiles for catalog
migration and rollback, strict local writes, offline autosave, quota recovery, file renames, mobile
keyboard navigation and folder sync. Two tabs exercise competing changes to a library selection.

The check needs no provider account or user files. It has read-only repository access, disables
credential persistence and uploads no test projects or screenshots. DevKit-specific tests skip when
the optional local sign-in SDK is absent. See [local setup](local-setup.md) for those checks.

## Native app checks

[Build and release apps](../.github/workflows/apps.yml) also runs on pull requests to `main`. These runs have read access and no release environment. They build installers on Windows x64, Linux x64, Apple silicon and Intel Macs and run the packaged [offline smoke test](../scripts/app-smoke.mjs). The Android job builds a debug APK and an unsigned release APK. It runs JVM tests, release lint and an offline launch, PDF and persistence check in an Android 36 emulator. Only the debug build is inspected through the WebView test interface. The release APK has no debugging flag.

The app jobs build from the same checkout as the web editor, with a clean Vite environment and a pinned TeX distribution. See the [desktop build instructions](apps.md#build-from-source) and [Android guide](android.md). No release signing key is required to review a pull request.

## GitHub Releases

1. A successful **Checks** run for a push to the upstream `main` branch starts packaging. A pull request, a manual web check, a failed run or a superseded commit cannot publish. Limit direct writes to `main` to maintainers you trust to change the build and release scripts.
2. The planner uses the version in `package.json` as a minimum. If that version is already published, the next patch number is selected automatically. A previous draft can only resume at the same commit. Bump the minimum deliberately for a new major or minor series.
3. Four desktop jobs and the Android job build and test without publishing privileges. Artifacts from this run stay on GitHub temporarily. The publish job requires all five builds and uses the `leafset-release` environment, restricted to `main`. Only this job receives repository write access. Never expose those secrets to pull request code.
4. Android signing uses `LEAFSET_ANDROID_STORE` (base64 PKCS#12 with alias `leafset`) and `LEAFSET_ANDROID_PASSWORD`. The update manifest uses `LEAFSET_UPDATE_SIGNING_KEY` (base64 Ed25519 PKCS#8 DER) and is verified against [the public key](../desktop/update-key.pub). Keep separate recoverable backups. Replacing these identities can break upgrades for existing installations.
5. The publisher confirms all desktop runtimes match, checks the signed manifest and stages a GitHub draft with six installers, the compressed web update, signed manifest and checksums. It compares every uploaded SHA-256 digest to the local output and rechecks `main` before making the release public. Published assets are never overwritten. Re-run the failed workflow for the same commit to resume an interrupted upload. Release notes link the corresponding source and notices.

See the [web deployment guide](deployment.md#release) to publish a GitHub-only update without triggering a Pages deployment.
