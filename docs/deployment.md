# Leafset on Cloudflare Pages

[Open the web edition](https://leafset.pages.dev) · [Read private diagnostics](insights.md) · [Run the local edition](local-setup.md)

## Release

Cloudflare Pages watches `aryan-astra/Leafset` on GitHub. A normal push to `main` triggers a production web build. Preview branches are disabled. The [GitHub app release workflow](ci.md) runs separately and stores installers and update files only on GitHub.

For a GitHub-only release, begin the head commit message with `[CF-Pages-Skip] ` as documented in [Pages build controls](https://developers.cloudflare.com/pages/configuration/git-integration/github-integration/). This leaves GitHub Actions enabled and skips the Pages build. Keep the prefix on the tip of every push that must leave the hosted site unchanged.

Pages installs the locked npm dependencies with Node 24, runs `npm run build:cloudflare` and publishes `dist`. Local runs write to `.cache/hosted-dist` to keep the local desktop server separate. A build needs network access to the npm registry and the pinned BusyTeX release on GitHub, plus a standard tar executable. The release archive is verified against its SHA-256 digest before extraction.

The hosted browser downloads TeX on its first build. The WebAssembly and TeX package data are served in parts no larger than 24 MiB. Keep [the loader and packaging script](../scripts/prepare-core.mjs) in sync with the archive. The build ships the [compiler notices and source references](busytex-source.txt). The web edition excludes the desktop server, its credential storage and its ChatGPT SDK cache.

The web client can ask for a [device connection](integrations.md#connect-the-web-edition-to-this-computer). Each approved window pairs `https://leafset.pages.dev` with `http://127.0.0.1:4173` for a single purpose. Keep the two origins in `src/device.ts` aligned with the deployment. Keep model, manual ZIP backup and MCP endpoints on the local server. A cross-origin opener policy that severs the window relationship would prevent pairing.

Use the [hosted registration guide](storage-sync.md#hosted-operator-setup) to enable individual providers. Pages handles drive authorization under `/api/storage/*` and optional Claude profile sign-in under `/api/auth/claude/*`. Verify the provider list at `/api/storage/config` after configuration. The browser transfers project files directly to the selected drive. Keep diagnostics separate.

### Opening access beyond testers

- **Google Drive** uses a separate external, production web client. Keep the request limited to `drive.file`. Adding sensitive scopes or a logo can change verification requirements. Check Audience and Verification Center before changing the client.
- **Dropbox** uses the app folder in each authorizing user's account. Additional users are enabled. The console requires a linked user before a production application. Follow the [review timeline](https://www.dropbox.com/developers/reference/developer-guide) and remove the beta label only after approval.
- **Claude** profile login requires an exact tester email until publication. Prove ownership of the homepage domain, submit the application and wait for [Anthropic approval](https://platform.claude.com/docs/en/manage-claude/oauth-apps/sign-in-with-claude-setup). Only then set `VITE_LEAFSET_CLAUDE_PUBLIC=true` and rebuild. That flag changes the tester notice only. Profile access does not authorize inference.
- **ChatGPT** plan access uses each user's Windows companion. An independent website client needs [OpenAI approval for hosted plan use](https://openai.com/form/sign-in-with-chatgpt-interest/). Keep all user registrations off the public server.

The production Workers compatibility date is `2026-01-01`. For OAuth, discovery, literature and public metadata requests, use `redirect: 'manual'` and reject non-success responses. On this runtime [redirect error mode](https://developers.cloudflare.com/workers/runtime-apis/request/#redirect-handling) fails before the request is sent. Never follow redirects carrying provider credentials.

## Icons and link previews

Open [the icon gallery](favicons.html) locally to compare the tab icons. Run `node scripts/brand-assets.mjs --icons-only` with Chrome installed to generate the default Quill SVG, ICO and Apple touch icon. Add `--mark=Folio` to try a different design. Omitting `--icons-only` also regenerates both sharing images from the Leafset lettering and procedural sky. Running `node test/branding.mjs` against the local server checks the icon responses and website card size.

- Pages publishes the [1200 × 630 website card](../public/leafset-social.jpg) with the next release. The initial HTML includes its public URL so messaging apps can read it without running JavaScript.
- GitHub stores its own copy of the [1280 × 640 repository card](readme/github-preview.jpg). When it changes, upload it under **Settings → General → Social preview → Edit** in the repository. Verify that the public repository page points to the new image in both `og:image` and `twitter:image`.

## Operations

- Pages serves the static UI, local fonts, compiler, privacy page and terms page. `/api/repository` caches public GitHub metadata. `/api/literature` forwards explicit same-origin queries to Crossref or arXiv. `/api/insights` accepts same-origin JSON submissions, including a deletion request from the originating browser. There is no public diagnostics reader.
- The production binding `INSIGHTS` points to the private D1 database `leafset-insights`. Initialize a new database with [scripts/insights.sql](../scripts/insights.sql) before enabling the binding. Keep preview databases separate. The schema is additive. Apply future migrations before deploying code that uses new columns.
- Set `FEEDBACK_LIMIT_KEY` as a separate high-entropy Pages production secret. The write-only `/api/feedback` endpoint accepts five messages per network address per UTC hour. Read messages only through the private dashboard. The local server forwards validated, explicitly submitted feedback to the hosted site without a session cookie. No document is attached.
- The Pages build variable `VITE_LEAFSET_RUM` is Cloudflare’s public Web Analytics site identifier for the production hostname. The app loads the manual beacon only after consent on the canonical site. Leave automatic injection disabled to prevent duplicate measurement. Never put secrets in Vite variables.
- Use **Workers & Pages → leafset → Deployments** to inspect the production commit, build log and status. To recover from a bad release, roll back to a known working Pages deployment and fix or revert the commit on GitHub. Rolling back the site does not roll back D1.
- Use **Web Analytics → leafset.pages.dev** for page views and browser performance. Use **D1 → leafset-insights → Studio** or the [private dashboard](insights.md) for application events. In Studio, run `SELECT * FROM overview` or `SELECT * FROM issues LIMIT 20`. Keep report details private. Counts reflect participating browsers and can include repeat installations, blocked beacons and synthetic tests. They are unsuitable for billing or unique-person attribution.

## Check a release

Run `npm test` and `node test/hosted.mjs` with Chrome installed. Build both editions and run `node test/device.mjs` for the cross-window checks with synthetic accounts. Test the Pages edition with a local Pages emulator bound to a test D1 database initialized with the same schema. By default `node test/pages.mjs` targets `http://127.0.0.1:8791`. It covers privacy choices, a real PDF, a synthetic exception, explicit filename review and report deletion. Only set `LEAFSET_PAGES_TEST=production` for an intentional production check. Browser reports are removed at the end of a successful test, while aggregate counters can still reflect test activity.
