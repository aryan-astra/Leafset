# Web checks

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

The check needs no provider account or user files. It has read-only repository access, disables
credential persistence and uploads no test projects or screenshots. DevKit-specific tests skip when
the optional local sign-in SDK is absent. See [local setup](local-setup.md) for those checks.
