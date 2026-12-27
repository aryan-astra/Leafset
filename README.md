<div align="center">

<h1><img src="docs/readme/leafset.svg" width="920" alt="Leafset"></h1>

<p><strong>A local-first LaTeX workspace for research papers and engineering resumes.</strong></p>

<p>
  <a href="https://leafset.pages.dev"><strong>Open Leafset</strong></a> ·
  <a href="https://github.com/aryan-astra/Leafset/releases/latest">Download apps</a> ·
  <a href="#run-the-prepared-copy">Run locally</a> ·
  <a href="#what-you-can-do">Features</a> ·
  <a href="https://github.com/aryan-astra/Leafset/issues">Issues</a>
</p>

</div>

Start from a blank document, a multi-file research paper or a single-column resume. Compile the PDF on your device and invite a coauthor to review it alongside the source. You can start writing without a Leafset account.

![Leafset’s file tree, LaTeX editor and compiled PDF for the sample paper on urban shade](docs/readme/editor.webp)

<p align="center"><sub>The sample research project in the developer preview. Click the image for a full-size view.</sub></p>

## Choose an edition

**[Install Leafset for Windows, Linux, macOS or Android](https://github.com/aryan-astra/Leafset/releases/latest)** to write, build PDFs and export projects offline from the first launch. Choose **Continue locally** to start. Use a ZIP or an explicitly connected folder to move existing work. The apps check GitHub for updates and ask before downloading. [Installation and offline guide](docs/apps.md)

| | Browser edition | Local Node edition |
| --- | --- | --- |
| **Start** | [Open Leafset](https://leafset.pages.dev) in your browser. | [Run the server](#run-the-prepared-copy) on your computer. |
| **Workspace** | Edit, compile, collaborate and sync through a folder or configured cloud provider. | Use the same sync options or manual ZIP backups. |
| **Optional AI** | Use a personal API key, an on-device model or a prompt handoff. Pair a Windows computer for ChatGPT plan access. | Connect an eligible ChatGPT plan, your own API keys, a local model server or an MCP client. |

**Continue locally** opens the workspace without sign-in. You can add your own connections at any time.

| I want to… | Where to start |
| --- | --- |
| Work across devices | In **Settings → Storage**, connect your Google Drive or Dropbox account on each device. Choose which existing projects to copy. Dropbox is in beta. |
| Use an API key | **Settings → AI connections** supports OpenAI, Claude, Gemini, Sarvam, OpenRouter, Groq, Mistral, DeepSeek, Grok and Perplexity. Direct browser keys stay in tab memory. If a provider blocks browser requests, [pair the local edition](docs/integrations.md#connect-the-web-edition-to-this-computer). |
| Use a ChatGPT subscription | [Run the Windows companion](#run-the-prepared-copy) on your own computer, choose **Continue with ChatGPT → Connect my ChatGPT plan** and approve the account. Availability and limits depend on your plan. |
| Write with Claude | Choose **Use Claude API key**. Claude profile sign-in is currently invitation-only and does not include model usage. |
| Report a bug or ask a question | Open **Settings → Feedback**. Include a reply address if you want a response. Keep credentials and private documents out of the message. |

## What you can do

- **Write and build.** Press <kbd>Ctrl</kbd> + <kbd>Enter</kbd> to build with pdfLaTeX, XeLaTeX or LuaLaTeX. Double-click the PDF to jump to the corresponding source line with SyncTeX. A failed build keeps the last successful preview on screen.
- **Bring your files.** Import a source ZIP, a folder, individual files or a PDF for reference. Export the source ZIP and the finished PDF separately.
- **Work across languages.** [Connect your Sarvam key](docs/integrations.md#sarvam-and-voice) for dictation, read-aloud, translation and text extraction from scans. Keep your preferred writing model or use Sarvam for chat and edits too.
- **Manage references.** Search your bibliography and insert citations. Search Crossref and arXiv from the editor, review the BibTeX and add it to your project.
- **Work together.** Exchange invitation and reply codes privately with a trusted editor. Each participant can change files, comment on a passage and keep a local copy. Some networks need a TURN relay that you supply.
- **Review edits.** Press <kbd>Ctrl</kbd> + <kbd>S</kbd> to save a checkpoint before a revision. Inspect the context you share with a model and review its suggested changes. Leafset runs a separate build to check source edits.
- **Adjust the layout.** Drag the divider to resize the source and PDF on a desktop. On a phone, switch between Source, PDF and Chat.

Auto-build is off by default. Allow extra time for the first build to load the TeX engine. Leafset supports a subset of TeX Live with shell escape disabled. Imports are limited to 500 entries and 48 MiB expanded.

## Run the prepared copy

If you already completed setup, run `npm start` from the project directory. For a fresh setup on Windows, install Node.js 24 or later, npm, PowerShell 7, Git, curl and tar. Allow several GB of disk space for the TeX runtime and ChatGPT DevKit. Run these commands from the project directory.

```powershell
npm ci --ignore-scripts
pwsh -File scripts/setup.ps1
npm run build
npm start
```

Open [Leafset on your computer](http://127.0.0.1:4173/) and choose **Continue locally**. Keep the server running. For development, tests and collaboration instructions, see the [workspace guide](docs/local-setup.md).

## Privacy and backups

Projects start in the current browser. A [synced library](docs/storage-sync.md) restores projects, comments, stars and display settings from your own drive or a desktop folder. Self-hosted installations need their own provider registrations. Local history, API keys and active AI sessions stay on the device.

**Export a source ZIP** before clearing site data. ZIP backups also record which file to compile and which compiler to use. Keep the destination private.

The hosted app counts daily events by default without a browser identifier. You can turn this off in **Settings → Diagnostics**. Detailed diagnostics are opt-in. You choose when to share a project, connect a service or send text to a provider. Review outgoing requests and check your provider’s billing terms. [Privacy policy](https://leafset.pages.dev/privacy)

## Support Leafset

[GitHub Sponsors](https://github.com/sponsors/aryan-astra) · [Buy Me a Coffee](https://buymeacoffee.com/ryanlovescaffeine) · [Star the repository](https://github.com/aryan-astra/Leafset)

[Workspace guide](docs/local-setup.md) · [AI, MCP and storage](docs/integrations.md) · [CI and releases](docs/ci.md) · [Deployment guide](docs/deployment.md) · [Interface notes](docs/interface.md) · [Issues](https://github.com/aryan-astra/Leafset/issues)

Leafset application code is licensed under [AGPL-3.0-only](LICENSE). See [sources and third-party notices](docs/app-notices.md) for scope and component licenses.
