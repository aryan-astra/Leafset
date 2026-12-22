# Leafset

A local browser workspace for LaTeX papers and engineering resumes. The pilot runs on one Windows computer. It has no project sync, hosting, telemetry or paid API fallback.

## Run the prepared copy

From the project directory run `npm start` and open [Leafset](http://127.0.0.1:4173/). Choose **Continue locally**. Keep the server running. Use the same address, port and browser profile to return to your work.

For a clean setup, use Node.js 24 or later, npm, PowerShell 7, Git, curl and tar. The initial setup downloads the pinned browser TeX runtime (roughly half a gigabyte compressed) and builds the pinned local ChatGPT DevKit. Allow several GB of disk space.

```powershell
npm ci --ignore-scripts
pwsh -File scripts/setup.ps1
npm run build
npm start
```

Rebuild after editing the frontend. Restart the process for changes to `server.mjs`. The Vite development command serves the frontend alone. Use the production build and the local server for sign-in. The server listens only on IPv4 loopback.

## Navigate the workspace

Pick a template directly from the empty project library or use **Import**. Once you have projects, use the list or gallery controls beside search. The three-dot menu beside a file or project accepts arrow keys, Enter and Escape.

On wider screens drag the divider between the editor and PDF, or focus it and use the left and right arrow keys. Double-click it or press Enter to restore the initial split. The browser remembers your split. On phones use Source, PDF and Chat above the document. The file drawer is beside the back arrow.

The welcome page uses a small ASCII sheet and animated lettering. The system reduced-motion preference disables both animations. See the [interface notes](docs/interface.md).

## Write and compile

- Start blank, use the multi-file research example or choose either single-column resume. Treat example content as placeholders.
- **Import** accepts a source ZIP from Overleaf, Prism or Leafset, a folder, individual files and a PDF for reference. Choose the main file before opening. Use UTF-8 for source. A PDF alone opens alongside a blank source document. A ZIP restores project files only.
- Each import is limited to 500 entries and 48 MiB expanded. The importer skips common editor metadata and generated files. It rejects unsafe paths, hidden files outside the skip list, several executable formats and case collisions.
- **Build** or Ctrl+Enter compiles locally in a WebAssembly worker. Auto is off initially. Enable it to rebuild after a typing pause. The first build loads the engine. Large projects and low-memory devices can take longer. The installed recommended TeX collection supports a subset of TeX Live. Shell escape is disabled. Choose pdfLaTeX, XeLaTeX or LuaLaTeX in project settings.
- Double-click the built PDF to find a nearby line or use the crosshair for the reverse direction. Accuracy depends on SyncTeX. The last successful PDF stays available after a failed build. Reopening an unchanged project can restore the accepted PDF, log and source map without compilation for PDFs up to 12 MiB with fewer than 40,000 mapped positions.
- Search **References** to insert a citation. The local index recognizes common BibTeX and inline references. Verify the final bibliography, especially for custom macros and complex entries.
- Ctrl+S creates a checkpoint. History keeps up to 12. Export the source ZIP regularly and export the final PDF separately. Clearing browser data or losing the profile can erase projects. Local browser storage is shared by everyone using that profile.

## Optional ChatGPT edits

The local server uses the [Sign in with ChatGPT DevKit](https://github.com/openai/sign-in-with-chatgpt-devkit) with Windows user credential protection. Authorize your own eligible plan in the browser. Check [usage settings](https://chatgpt.com/settings/usage) and disable extra credits before using AI. The app asks you to confirm that setting and cannot enforce the provider's billing controls. Disconnect in Settings. Projects remain in the browser after disconnection.

Select a passage and click **Edit selection**, or ask for a change to the active text file. Inspect the outgoing text, filenames, outline, citations and excerpts in the confirmation dialog. Binary attachments and PDF contents stay local. Each request can trigger up to two validation retries using the approved scope.

- **Manual** starts with all replacements unchecked.
- **Assisted** starts with a proposed batch you can adjust or reject.
- **Autopilot** can accept compiled changes within the chosen text. It pauses for review on detected sensitive edits.

Changes must match unique passages. Leafset checks for newly missing or duplicate citation keys, validates the proposed source with a separate build and rejects stale proposals. Restoring the previous checkpoint reverses an applied edit. The checks cannot verify the truth of a claim, catch every LaTeX issue or guarantee layout quality. The model has no tools for browsing, code execution or editing other files. Live account authorization and model output require an eligible account and separate user testing.

Claude, cloud storage, simultaneous editing, external connectors, project-wide AI writes and job matching are deferred. Use the custom Leafset text alone, with a write-on entrance on the welcome screen and a still version in the workspace. Keep the interface free of a separate emblem or mascot. This is a private local pilot. Review the DevKit noncommercial license, the TeXlyre BusyTeX AGPL license and bundled assets before considering distribution.

## Check a build

Run the browser test with Chrome installed and Leafset running on the default port. It uses synthetic files and intercepts ChatGPT requests to avoid consuming plan usage.

```powershell
npm test
node server.mjs --check-store
node test/branding.mjs
node test/interface.mjs
node test/browser.mjs
```
