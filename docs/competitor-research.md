# Offline editing and device sync

Research snapshot, 27 December 2026 UTC. The comparison uses Leafset commit `898d6b3` so that the observations remain reproducible as fixes land. It covers a targeted sample of public GitHub reports, maintainer replies and product documentation. Reports describe particular versions or requests. They do not establish prevalence, current defects in other products or identical causes in Leafset.

**Prioritize recoverable edits and trustworthy status.** An author closing a laptop needs to know whether a revision is safe on that device, has reached the chosen destination, or is waiting for review on the phone. The same distinction matters for the PDF. A visible preview may represent an older source revision.

## What to protect first

| Evidence | Leafset at the baseline | Regression to keep or gap to close |
| --- | --- | --- |
| [Markor #3009](https://github.com/gsantner/markor/issues/3009) reported an empty file after closing a large edit. The [follow-up](https://github.com/gsantner/markor/issues/3009#issuecomment-8036480975) narrowed it to external storage on Android 13. [Zettlr #4878](https://github.com/Zettlr/Zettlr/issues/4878) reported silent save failure after external changes. | [Autosave](../src/useProject.ts) waits for a 350 ms pause and flushes on hide. [Local writes](../src/storage.ts) check revisions. [The editor](../src/Workspace.tsx) offers ZIP recovery on error. | Bound the unsaved interval during continuous typing. Interrupt storage, restore the tab and verify the last committed text. Keep the unsaved draft exportable if a second writer wins. |
| [Overleaf Workshop #353](https://github.com/overleaf-workshop/Overleaf-Workshop/issues/353) describes local edits overwritten during sync. [Joplin documents a conflict copy](https://joplinapp.org/help/apps/conflict/). | [Reconciliation](../src/reconcile.ts) follows parent revisions, preserves divergent branches and defers incoming updates to an open project. [Tests](../test/reconcile.test.mjs) cover concurrent edits and lost acknowledgements. | Reconnect two offline writers in both orders, then add a third device. Both branches must remain available without multiplying copies on retry. Offer a comparison before discarding either. |
| [TeXlyre #364](https://github.com/TeXlyre/texlyre/issues/364) requests automatic backup and conflict warnings. [#365](https://github.com/TeXlyre/texlyre/issues/365) asks for settings and project sync and [closed for inactivity](https://github.com/TeXlyre/texlyre/issues/365#issuecomment-7663618196). | [Device sync](storage-sync.md) already supports separate opt-in libraries, selected transfers, display settings and pause. [Scheduled backup](../src/backgroundBackup.ts) is a separate one-way operation. | Test a selected starred project with comments. Check both devices, the independent original and an unselected project. Keep credentials, history, AI settings and cached PDFs out of the transfer. |
| [Joplin #3872](https://github.com/laurent22/joplin/issues/3872) asks for background sync. [Soil](https://github.com/RaymonDev/soil#offline-mode) documents an offline queue count and a reconnect prompt for desktop users. | [The status panel](../src/SyncPanel.tsx) shows the last successful pass. [The sync loop](../src/deviceSync.ts) retries on connectivity and visibility changes. Its pending count covers deferred incoming changes. | Distinguish locally committed edits awaiting upload from blocked incoming edits. Clear the outgoing indicator only after that revision is acknowledged. For a desktop folder, report a folder write separately from provider delivery. |

## What can make an offline paper unreliable

| Evidence | Leafset at the baseline | Regression to keep or gap to close |
| --- | --- | --- |
| [TeXlyre #292](https://github.com/TeXlyre/texlyre/issues/292) describes reverse navigation missing included files. [Overleaf #1374](https://github.com/overleaf/overleaf/issues/1374) reports a nested main file losing to a root namesake during compilation. | [SyncTeX mapping](../src/compile.ts) uses the first suffix match. The selected main path is passed separately to the compiler. | Check nested files with the same basename in both orders. Verify the built PDF text, forward jump and reverse jump independently. |
| [LaTeX Workshop #4981](https://github.com/James-Yu/LaTeX-Workshop/issues/4981) reported an updated PDF with an old viewer. A maintainer [linked the fix](https://github.com/James-Yu/LaTeX-Workshop/issues/4981#issuecomment-5651886387). | [Build handling](../src/useBuild.ts) rejects results if the files, engine or root changed. A failed build can leave a previous preview visible. | Change a unique word while compiling, force a failure, then rebuild. Check the stale warning and extract that word from the displayed and exported PDFs. |
| [Overleaf #552](https://github.com/overleaf/overleaf/issues/552) reports undo moving comments to the bottom of a file. [#1522](https://github.com/overleaf/overleaf/issues/1522) reports history comparisons changing after a restore. | [Checkpoints](../src/project.ts) originally kept twelve file, main and engine snapshots. [Sync ZIPs](../src/syncArchive.ts) also carry comments. | Rename a commented chapter, restore its checkpoint, sync, then check the comment on the correct file. Treat source ZIP, checkpoint and device sync as distinct recovery paths. |
| [Markor #2975](https://github.com/gsantner/markor/issues/2975) reports rotation dropping queries. [TeXstudio #2171](https://github.com/texstudio-org/texstudio/issues/2171) reports PDF search stalls on roughly 470 pages. | [PDF view](../src/Pdf.tsx) renders near-visible pages. [Navigation tests](../test/pdf-navigation.mjs) cover 128 pages and a mobile cached preview. | Rotate near the end of a long paper with an active source query. Check focus, selection, page and zoom. If adding full PDF search, cancel stale searches and keep input responsive. |
| [Joplin #12301](https://github.com/laurent22/joplin/issues/12301) reports an Android startup freeze. [Its attachment settings](https://joplinapp.org/help/apps/attachments/) offer eager, manual or on-open downloads. | [Startup tests](../test/startup.mjs) count reads, but [library listing](../src/storage.ts) reads entire project records, including files and history. | Measure cold start and peak memory with attachment-heavy synthetic projects. List metadata first and load selected records on demand. A project marked offline-ready must include all build inputs. |

## Baseline reproductions

These are isolated Node checks of the relevant functions at `898d6b3`, using synthetic input. They did not run TeX or contact a provider.

- With files ordered `intro.tex`, `sections/intro.tex`, a SyncTeX input of `/project/sections/intro.tex` mapped line 42 to the root file. Match the full path first, then the longest valid path suffix.
- The [compiler pre-scan](../src/compile.ts) reduced `10\% \cite{example}` to `10\`, hiding the citation from rerun detection. Include escaped percents and real comments in the same regression.
- Ordinary ZIPs of 499 and 500 small source files both imported. Only 499 passed both [backup](../src/backup.ts) and [sync](../src/syncArchive.ts) encoding. Each adds a manifest under the [documented 500-entry cap](local-setup.md). Warn before transfer and retain an export path for all original files.

## Keep the offline build small and verifiable

[SwiftLaTeX #43](https://github.com/SwiftLaTeX/SwiftLaTeX/issues/43) discusses the cost of bundling all CTAN files. [Tectonic #977](https://github.com/tectonic-typesetting/tectonic/issues/977) asks about a minimal offline bundle. [LaTeX Editor Android](https://github.com/Chiranth-Janardhan-moger/latex-editor-android) describes native compilation and downloading missing fonts and packages. [TeXlyre](https://github.com/TeXlyre/texlyre/blob/main/README.md) documents browser compilation with local IndexedDB storage. Each approach makes the availability of a paper’s specific dependencies worth testing.

Measured in the prepared `public/core/busytex/` directory for [BusyTeX assets 1.4.1](../scripts/prepare-core.mjs). Add the listed file lengths and divide by 1,048,576. These raw sizes exclude scripts, compression, memory overhead and all packaging.

| Files | MiB | Implication |
| --- | ---: | --- |
| `busytex.wasm` + `texlive-recommended.data` | 222.9 | Keep startup independent of the compiler. Auto-build stays off. |
| `biber.wasm` + `biber.data` | 29.3 | Exercise an offline bibliography build before claiming Biber support. |
| `texlive-basic.data` + `texlive-extra.data` | 414.2 | Check the packaged file list for redundant data before distributing an app. |

## Release checks in priority order

1. **Prevent loss.** Save while typing, background the app, terminate it after a confirmed local write and reopen offline. Test concurrent writers and incomplete provider listings with synthetic drives. Never assume a final upload. [Android can terminate cached processes](https://developer.android.com/guide/components/activities/process-lifecycle) and [periodic WorkManager jobs have a 15-minute minimum interval](https://developer.android.com/develop/background-work/background-tasks/persistent/getting-started/define-work).
2. **Prove offline capability per edition.** With networking disabled, start a fresh packaged install and compile a resume and multi-file paper. For the web edition, repeat after explicit preparation and a cold restart. Remove one runtime part, verify an actionable error and preserve source export. [Browser storage can be evicted](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria). Recheck readiness after restart.
3. **Measure the cost of one edit.** Record installed bytes, time to first editable text, first and warm build times, peak memory and sync bytes. Change one sentence beside a 10 MiB incompressible image. [Sync stores full revision ZIPs](storage-sync.md), so measure repeated attachment traffic before designing incremental transfer. A no-change pass should send no new project ZIP.

### Local changes after the baseline

Commits `8a6d3e7` and `a6b9832` add comment data to checkpoints and protect multi-project saves. Commits `95a7b07` and `0ef6942` guard against incomplete cloud listings, duplicate filenames and spurious conflict uploads. See [project tests](../test/project.test.mjs), [storage durability](../test/storage-durability.mjs), [drive tests](../test/cloud-drive.test.mjs) and [reconciliation tests](../test/reconcile.test.mjs). These are code changes in the local checkout. Device and provider checks above are proposed acceptance tests.
