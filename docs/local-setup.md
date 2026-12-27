# Leafset workspace and local setup

Use this guide to run the Node edition on Windows and work with your local projects. For the browser edition and an overview of both versions, see the [README](../README.md).

## Run the prepared copy

From the project directory run `npm start` and open [Leafset](http://127.0.0.1:4173/). Choose **Continue locally**. Keep the server running. Use the same address, port and browser profile to return to your work.

For a clean setup, use Windows with Node.js 24 or later, npm, PowerShell 7, Git, curl and tar. The initial setup downloads the pinned browser TeX runtime (roughly half a gigabyte compressed) and builds the pinned local ChatGPT DevKit. Allow several GB of disk space.

```powershell
npm ci --ignore-scripts
pwsh -File scripts/setup.ps1
npm run build
npm start
```

Rebuild after editing the frontend. Restart the process for changes to `server.mjs`. The Vite development command serves the frontend alone. Use the production build and the local server for sign-in. The server listens only on IPv4 loopback.

## Developer preview

Run `npm run dev -- --port 5187 --strictPort` and open [Welcome](http://127.0.0.1:5187/?demo=welcome), [Projects](http://127.0.0.1:5187/?demo=projects) or [Editor](http://127.0.0.1:5187/?demo=editor). The preview uses a separate local library, example projects, simulated models and a sample literature result. Imports, exports and compilation are real. Test with `node test/themes.mjs`, `node test/developer.mjs`, `node test/batch.mjs`, `node test/keys.mjs`, `node test/models.mjs`, `node test/storage.mjs`, `node test/background-backup.mjs`, `node test/sky.mjs`, `node test/transfer.mjs`, `node test/portraits.mjs`, `node test/collaboration.mjs`, `node test/inputs.mjs`, `node test/routing.mjs` and `node test/rebuild.mjs`. The preview is available only through Vite development mode.

## Navigate the workspace

Pick a template directly from the empty project library or use **Import**. Once you have projects, use the list or gallery controls beside search. The three-dot menu beside a file or project accepts arrow keys, Enter and Escape.

Hover a project and check its box, use its three-dot menu and choose **Select**, or hold Ctrl or Command as you click. The first selection reveals the checkbox before **Name** and the actions beside the heading. Clearing the selection hides both. Shift-click extends a range. With selection active, Ctrl+A or Command+A selects all visible projects and Escape exits. Star, unstar, duplicate, export or delete the selection. For multiple exports, unzip the outer archive first, then import each project ZIP separately. A duplicate starts with the source files and compiler setting. Its history starts empty.

Open **Settings → Theme** to choose Cosmos, Monochrome, Hanami, Aurora, Tidal or Ember. The setting follows you across tabs in this browser. [Preview Hanami](http://127.0.0.1:5187/?demo=welcome&theme=hanami) on the development server to see the paper flowers without changing your saved theme. With reduced motion enabled, the flowers stay open.

Open **Settings → Profile picture** to choose a mathematical avatar. **Shuffle** draws six new options locally, excluding the six pattern families you just saw. Select one to save it in this browser. **Restore original** returns to your initial design.

On wider screens drag the divider between the editor and PDF, or focus it and use the left and right arrow keys. Double-click it or press Enter to restore the initial split. The browser remembers your split. On phones use Source, PDF and Chat above the document. The file drawer is beside the back arrow.

The welcome page draws an upward-drifting galaxy with occasional stellar bursts. Stars and dust part around the pointer and settle behind it. Click or tap to start a small burst at that point. The system reduced-motion preference freezes the scene and disables animated lettering. See the [interface notes](interface.md).

## Write and compile

- Start blank, use the multi-file research example or choose either single-column resume. Treat example content as placeholders.
- **Import** accepts a source ZIP from Overleaf, Prism or Leafset, a folder, individual files and a PDF for reference. Choose the main file before opening. Use UTF-8 for source. A PDF alone opens alongside a blank source document. A ZIP restores project files only.
- Imports allow 500 project files plus the Leafset manifest. Both compressed and expanded data are limited to 48 MiB. The importer skips common editor metadata and generated files. It rejects unsafe paths, hidden files outside the skip list, several executable formats and case collisions.
- **Build** or Ctrl+Enter (Command+Enter on Mac) compiles locally in a WebAssembly worker. The shortcut keeps an unsent chat draft local. Auto is off initially. Enable it to rebuild after a typing pause. The first build loads the engine. Large projects and low-memory devices can take longer. The installed recommended TeX collection supports a subset of TeX Live. Shell escape is disabled. Choose pdfLaTeX, XeLaTeX or LuaLaTeX in project settings.
- Double-click the built PDF to find a nearby line or use the crosshair for the reverse direction. Accuracy depends on SyncTeX. The last successful PDF stays available after a failed build. Reopening an unchanged project can restore the accepted PDF, log and source map without compilation for PDFs up to 12 MiB with fewer than 40,000 mapped positions.
- Search **References** to insert a citation. The local index recognizes common BibTeX and inline references. Verify the final bibliography, especially for custom macros and complex entries.
- Ctrl+S creates a checkpoint. History keeps up to 12. Export the source ZIP regularly and export the final PDF separately. Clearing browser data or losing the profile can erase projects. Local browser storage is shared by everyone using that profile.

## References and collaboration

Use **Find literature** to look up a title or author on Crossref or arXiv. Only a submitted search query goes to the catalog. Review the metadata and BibTeX before saving. Then insert the citation from **References**. Catalog availability and rate limits vary.

**Comments** attaches a message to the selected passage and line. A live session shares the project name, all source and supporting files, comments, main file and compiler. Every participant can change or remove files and keeps a local copy. History, chat, model connections and credentials stay private. Share only with trusted editors.

1. Open **Collaborate**. For different networks, both participants should set **Network options** before exchanging codes. Try STUN for address discovery. If direct connections fail, supply your own TURN relay. Leafset provides neither a rendezvous service nor a relay.
2. Choose **Invite to project** and send the code privately. The other editor chooses **Import → Join live project**, pastes the invitation and selects **Create reply**. Codes contain network information.
3. Verify the sender, paste the reply and choose **Approve sharing**. Keep both windows open until **Synced** appears. Repeat for each editor.
4. Use **End session** or **Back to projects** for a final save and a check for pending deliveries. If disconnected, keep editing locally. To merge later, ask an editor to open the same project and send a fresh invitation. In your existing project, choose **Collaborate → Reconnect** and exchange codes again. The last known editor is a hint. Offline edits on another device remain invisible until you reconnect.

## Back up or restore a project

Open **Settings → Storage** or **Import → Drive or backup folder**. Choose a folder, Google Drive or Dropbox. See the [connection instructions](integrations.md). **Save a copy** backs up one project. **Restore as new project** leaves the original intact and gives the restored project a fresh ID.

Enable **Automatic backups** to save changed projects from this browser, including shared projects, to one destination at a chosen interval. Each editor opts in separately. Keep Leafset open. The app also tries to save when you switch away or leave a project. Closing a tab abruptly can interrupt the last save. Check the profile status and reconnect expired accounts in Storage. The browser remains the working copy. A backup cannot merge other editors’ changes.

Backup ZIPs contain the project name, source and supporting files, root file and compiler. They omit comments, collaboration state, history, previews, account data and chat. ZIPs are unencrypted. The backup manifest has its own slot alongside up to 500 project files. Keep the full archive and its expanded contents within 48 MiB.

## AI routing

Connect your own provider under **Settings → AI connections**. Choose a model and assign it to questions, source edits or both. The local server keeps API keys in memory and expires them after an hour of inactivity. Use **Check connection and refresh models** to verify access. You can also connect Ollama or LM Studio on this computer. Provider fees may apply. Leafset supplies no key or credit balance. The preview uses synthetic replies.

Open **Settings → AI routing** to choose where questions, edits and image prompts go. See [provider checks and limits](integrations.md) for the distinction between plan sign-in, built-in browser models and manual handoffs. Type “Humanize this passage” with a passage selected to request a natural-language revision.

## Control your project in Chat

Open **Chat → Workspace actions** or type `/help` in the composer. Direct commands work without a model connection. Try `Zoom in`, `Go to page 2`, `Open main.tex at line 5`, `Show comments`, `Save a checkpoint` or `Create 10 PDFs`. Put file paths with spaces in double quotes.

Choose **Project** in Chat for changes across files. Name the files when possible. Leafset includes the main source or selected passages, relevant excerpts, citations and a compact project summary. To check what will be shared, select the eye icon in the draft before sending. A model can propose one action at a time. Review it in Leafset before it runs, even in Autopilot. Direct navigation runs immediately. Changes to the source are checked with a separate build and can be undone in History. A change by another editor can invalidate a pending proposal.

- **Navigation** includes preview zoom, page jumps, files, panels and project settings.
- **Editing** includes multi-file replacements, creating, renaming and removing files, changing the main file or compiler, renaming the project and adding comments.
- **Output** includes builds, auto-build, PDF and source exports, and batches of up to 25 PDFs totaling up to 96 MiB. A numbered batch reuses one build. For different versions, ask for named variants and specify each main file or the passage to replace. Each variant supports one exact replacement. The ZIP is built from temporary copies and leaves the project intact.

Use the model button next to Send to choose a connected provider, model and any available reasoning level for the current task. Leafset shows the model selected for this request. A provider may limit a model after listing it.

## Local agent access

Choose **Continue locally** and open a project. In **Project settings → Local agent · MCP**, choose **Enable for this project**. Give your trusted Streamable HTTP client the displayed loopback address and the temporary bearer token. The client can inspect the project, navigate, and propose changes or exports. Choose the model in your MCP client. See [tools and permissions](integrations.md#local-models-and-agents). Keep the project open. Review and approve edits in Leafset. Disconnect to revoke access.

## Optional ChatGPT edits

The local server uses the [Sign in with ChatGPT DevKit](https://github.com/openai/sign-in-with-chatgpt-devkit) with Windows user credential protection. Authorize your own eligible plan in the browser. Open [ChatGPT usage settings](https://chatgpt.com/settings/usage). Under **Connected App Limits**, turn on **Leafset** and save. Choose **100%** if you want the app to be able to use the entire included allowance, or select a lower limit. Keep extra credit use disabled to avoid paid overages. Your account controls the limit. Leafset cannot set it or see your remaining balance. A successful sign-in and a visible model list can coexist with disabled plan usage. Disconnect in Settings. Projects remain in the browser after disconnection.

Select a passage and click **Edit selection**, or ask for a change to the active text file. With a connected model, **Send** or **Enter** sends the message and relevant context immediately. Use **Shift + Enter** for a new line. The eye icon opens **Preview request**. Check the message and included text, expand **Additional context** for details such as filenames and citations, and choose **Back to draft** to return without sending. The original files stay local. A connected ChatGPT edit can request one correction within the approved scope for a malformed proposal or a failed validation. A usage limit or network error stops the request.

- **Manual** starts with no edits selected. Use the eye above the source to preview all edits or just those marked **Keep**.
- **Assisted** starts with a proposed batch you can adjust or reject.
- **Autopilot** can accept compiled changes within the chosen text. It pauses for review on detected sensitive edits.

Review each replacement at its location in the source. **Keep** and **Undo** record individual decisions. Resolving the last change saves the kept edits after validation. Use **Keep all** to approve the entire proposal, or **Undo all** to cancel before saving. After discarding one change, **Keep N** approves only the remaining changes. Use the up and down buttons to jump between edits. Leafset reuses a validated PDF when it matches the selection. Otherwise, use the eye button to compile the selected edits locally without another model request. When the toolbar says **Preview of edit**, **Export PDF** saves a separate `- preview.pdf` file. The source ZIP stays unchanged until edits are saved. Restore **Before AI edit** from History to revert a saved batch.

Changes must match unique passages. Leafset checks for newly missing or duplicate citation keys, validates the proposed source with a separate build and rejects stale proposals. Restoring the previous checkpoint reverses an applied edit. The checks cannot verify the truth of a claim, catch every LaTeX issue or guarantee layout quality. Source edits stay within the active file or selection. Chat actions are limited to the open project and cannot run arbitrary code or access credentials. Live account authorization and model output require an eligible account and separate user testing.

After a response, select the token counts below the composer for [request and conversation details](integrations.md#token-usage). For plan limits, open Settings and choose **Plan usage**. The model list comes from the connected account. In **Chat**, use **Edit source** to request a change to the active text file or selection. A direct instruction such as “Rewrite the opening sentence” in document chat also prepares the source for review, even when the compiled PDF is visible. An attached reference PDF stays separate. Use **Project** for multi-file proposals. General mode gives the model conversation history only and disables model actions. PDF mode extracts selectable text locally from up to 32 pages or 48,000 characters, whichever comes first. Long questions about a document use up to 12,000 characters of primary excerpts. Review the text and recent conversation before sending. General questions can include recent conversation. Start a new thread to clear that context. Conversations live until you leave the workspace. [Whiteboard to LaTeX](integrations.md#whiteboard-to-latex) can use an installed browser model or a connected image-capable API model. Drawing traces work without an AI model.

Two-way storage sync and job matching are deferred. Review the DevKit noncommercial license, the TeXlyre BusyTeX AGPL license and bundled assets before redistributing the local Node edition.

## Check a build

Run the browser test with Chrome installed and Leafset running on the default port. It uses synthetic files and intercepts ChatGPT requests to avoid consuming plan usage.

```powershell
npm test
node server.mjs --check-store
node test/branding.mjs
node test/localAccounts.mjs
node test/agent.mjs
node test/actions.mjs
node test/interface.mjs
node test/browser.mjs
```
