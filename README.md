# Leafset

A local browser workspace for LaTeX papers and engineering resumes. The pilot runs on one Windows computer. It has no cloud project sync, hosting, telemetry or paid API fallback.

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

## Developer preview

Run `npm run dev -- --port 5187 --strictPort` and open [Welcome](http://127.0.0.1:5187/?demo=welcome), [Projects](http://127.0.0.1:5187/?demo=projects) or [Editor](http://127.0.0.1:5187/?demo=editor). The preview uses a separate local library, example projects, simulated models and a sample literature result. Imports, exports and compilation are real. Test with `node test/developer.mjs`, `node test/batch.mjs`, `node test/keys.mjs`, `node test/storage.mjs`, `node test/transfer.mjs`, `node test/portraits.mjs`, `node test/collaboration.mjs`, `node test/inputs.mjs`, `node test/routing.mjs` and `node test/rebuild.mjs`. The preview is available only through Vite development mode.

## Navigate the workspace

Pick a template directly from the empty project library or use **Import**. Once you have projects, use the list or gallery controls beside search. The three-dot menu beside a file or project accepts arrow keys, Enter and Escape.

Use the checkbox before **Name** to select all visible projects. The actions appear beside the heading. Choose **Select projects** beside search or hold Ctrl or Command as you click a project. Shift-click extends a range. With selection active, Ctrl+A or Command+A selects all visible projects and Escape exits. Star, unstar, duplicate, export or delete the selection. For multiple exports, unzip the outer archive first, then import each project ZIP separately. A duplicate starts with the source files and compiler setting. Its history starts empty.

Open **Settings → Profile picture** to choose a mathematical avatar. **Shuffle** draws six new options locally from fresh random seeds. Select one to save it in this browser. **Restore original** returns to your initial design.

On wider screens drag the divider between the editor and PDF, or focus it and use the left and right arrow keys. Double-click it or press Enter to restore the initial split. The browser remembers your split. On phones use Source, PDF and Chat above the document. The file drawer is beside the back arrow.

The welcome page draws an upward-drifting galaxy with occasional stellar bursts. The pointer gently shifts nearby stars. The system reduced-motion preference freezes the scene and disables animated lettering. See the [interface notes](docs/interface.md).

## Write and compile

- Start blank, use the multi-file research example or choose either single-column resume. Treat example content as placeholders.
- **Import** accepts a source ZIP from Overleaf, Prism or Leafset, a folder, individual files and a PDF for reference. Choose the main file before opening. Use UTF-8 for source. A PDF alone opens alongside a blank source document. A ZIP restores project files only.
- Each import is limited to 500 entries and 48 MiB expanded. The importer skips common editor metadata and generated files. It rejects unsafe paths, hidden files outside the skip list, several executable formats and case collisions.
- **Build** or Ctrl+Enter compiles locally in a WebAssembly worker. Auto is off initially. Enable it to rebuild after a typing pause. The first build loads the engine. Large projects and low-memory devices can take longer. The installed recommended TeX collection supports a subset of TeX Live. Shell escape is disabled. Choose pdfLaTeX, XeLaTeX or LuaLaTeX in project settings.
- Double-click the built PDF to find a nearby line or use the crosshair for the reverse direction. Accuracy depends on SyncTeX. The last successful PDF stays available after a failed build. Reopening an unchanged project can restore the accepted PDF, log and source map without compilation for PDFs up to 12 MiB with fewer than 40,000 mapped positions.
- Search **References** to insert a citation. The local index recognizes common BibTeX and inline references. Verify the final bibliography, especially for custom macros and complex entries.
- Ctrl+S creates a checkpoint. History keeps up to 12. Export the source ZIP regularly and export the final PDF separately. Clearing browser data or losing the profile can erase projects. Local browser storage is shared by everyone using that profile.

## References and collaboration

Use **Find literature** to look up a title or author on Crossref or arXiv. Only a submitted search query goes to the catalog. Review the metadata and BibTeX before saving. Then insert the citation from **References**. Catalog availability and rate limits vary.

**Comments** associates a message with the selected passage and line at creation. To share the active text file and its comments, choose **Collaborate** and invite a trusted peer. Exchange codes privately. The recipient pastes the invitation in their own project and returns the reply code. The host must approve it. A guest receives a separate text file and can edit it. Codes contain network details. Allow only trusted participants because they can change the entire shared file, including TeX commands. Everyone keeps a local copy. Sharing stops on exit. Reconcile disconnected edits manually before pairing again. This pilot uses direct WebRTC and Yjs with no relay. Test on the same computer in separate browser profiles. Project archives exclude discussion history.

To send an independent project, choose **Collaborate → Send project copy → Create invitation**. The recipient chooses **Import → Receive project** and sends back a reply code. Verify who sent the reply before selecting **Approve and send**. Keep both dialogs open. The recipient chooses **Save as new project**. This transfers a compressed snapshot over a direct same-network connection. Future edits stay separate.

## Back up or restore a project

Open **Settings → Storage**, also available through **Import → Drive or backup folder**. The browser stays the working copy. Choose a folder, including one synced by your own cloud client, or authorize Google Drive using the [connection instructions](docs/integrations.md). Select the project and **Save a copy**. Each backup creates a new ZIP. **Restore as new project** preserves the original and gives the copy a fresh project ID.

A backup or transfer includes the project name, source and supporting files, root file and compiler. Check the files before sharing. History, comments, compiled preview cache, account data and chat stay local. The ZIP is unencrypted. The backup manifest uses one of the 500 allowed entries. Keep the full archive and its expanded contents below 48 MiB.

## AI routing

Connect your own provider under **Settings → AI connections**. Choose a model and assign it to questions, source edits or both. The local server keeps API keys in memory for up to one hour. Provider fees may apply. Leafset supplies no key or credit balance. The preview uses synthetic replies.

Open **Settings → AI routing** to choose where questions, edits and image prompts go. See [provider checks and limits](docs/integrations.md) for the distinction between plan sign-in, built-in browser models and manual handoffs. Type “Humanize this passage” with a passage selected to request a natural-language revision.

## Optional ChatGPT edits

The local server uses the [Sign in with ChatGPT DevKit](https://github.com/openai/sign-in-with-chatgpt-devkit) with Windows user credential protection. Authorize your own eligible plan in the browser. Check [usage settings](https://chatgpt.com/settings/usage) and disable extra credits before using AI. The app asks you to confirm that setting and cannot enforce the provider's billing controls. Disconnect in Settings. Projects remain in the browser after disconnection.

Select a passage and click **Edit selection**, or ask for a change to the active text file. Inspect the outgoing text, filenames, outline, citations and excerpts in the confirmation dialog. The original files stay local. Each edit request can trigger up to two validation retries using the approved scope.

- **Manual** starts with all replacements unchecked.
- **Assisted** starts with a proposed batch you can adjust or reject.
- **Autopilot** can accept compiled changes within the chosen text. It pauses for review on detected sensitive edits.

Changes must match unique passages. Leafset checks for newly missing or duplicate citation keys, validates the proposed source with a separate build and rejects stale proposals. Restoring the previous checkpoint reverses an applied edit. The checks cannot verify the truth of a claim, catch every LaTeX issue or guarantee layout quality. The model has no tools for browsing, code execution or editing other files. Live account authorization and model output require an eligible account and separate user testing.

The model list comes from the connected account. The usage link opens ChatGPT because the integration supplies no exact plan balance. **Chat** is read-only. Choose the preview PDF, source or a general question. PDF mode extracts selectable text locally from up to 32 pages or 48,000 characters, whichever comes first. Long questions about a document use up to 12,000 characters of primary excerpts. Review the text and recent conversation before sending. General questions can include recent conversation. Start a new thread to clear that context. Conversations live until you leave the workspace. Dictation and image transcription require local browser support and installed models. Drawing traces work without an AI model.

Automatic cloud sync, project-wide AI writes and job matching are deferred. Use the custom Leafset text alone, with a write-on entrance on the welcome screen and a still version in the workspace. Keep the interface free of a separate emblem or mascot. This is a private local pilot. Review the DevKit noncommercial license, the TeXlyre BusyTeX AGPL license and bundled assets before considering distribution.

## Check a build

Run the browser test with Chrome installed and Leafset running on the default port. It uses synthetic files and intercepts ChatGPT requests to avoid consuming plan usage.

```powershell
npm test
node server.mjs --check-store
node test/branding.mjs
node test/localAccounts.mjs
node test/interface.mjs
node test/browser.mjs
```
