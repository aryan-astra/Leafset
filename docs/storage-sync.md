# Device sync

## Open a library

The [offline apps](apps.md) and browser use independent libraries. To connect them through a shared folder, choose the same parent folder on each device. On Android, follow the [system folder picker instructions](android.md#share-a-folder-across-devices). A successful local folder write still needs your storage client to deliver the file to other devices.

1. Open **Settings → Storage**. Choose Google Drive or Dropbox and approve access in the provider window. **Connect** opens the provider’s account chooser. No developer key is needed from users. **Via folder** uses the installed desktop sync app. **Check again** refreshes service availability. You can enter Leafset locally or use any supported writing assistant.
2. If direct sign-in is unavailable, choose a **private desktop folder** already synced by that provider. Give the browser permission to read and write. On the other device select the same parent folder. Leafset uses a subfolder named `Leafset`. The desktop client handles delivery. Folder picking requires a compatible browser. Mobile users without folder access need a registered provider or ZIP transfer.
3. The synced library opens separately from local projects. **Copy local projects here** transfers only selected projects. The original copies stay independent. Projects created inside this library sync automatically.
4. Connect the same provider account on another device. Check the status in Storage. You can sync now, pause or choose a 1, 5, 15, 30 or 60 minute interval. Leave both devices open until changes arrive. Desktop folder users should also check the provider’s sync status.
5. **Disconnect and return to local** stops this browser's sync. The provider retains files. Local caches stay on this device for offline recovery. To withdraw a service grant, revoke it at the provider too. Export important work before clearing site data.

If another tab is syncing, wait for it to finish, check the selected library and choose **Disconnect** again. Leafset does not queue disconnect requests. If a tab reports that the selection changed elsewhere, save your work and reload that tab.

**Changes waiting** can mean a saved project or star still needs to reach the selected drive, or a remote revision is waiting for an open project to close. Open Storage to see how many projects have local changes. **Last synced** records a completed pass. For a folder, also check the folder provider's delivery status on the other device.

## Local saves

Each library stores project files, comments and history locally in IndexedDB. A separate catalog stores names, paths, dates and revisions for listing and searching. Saving or deleting a project updates both stores in one transaction. A stale revision aborts the batch. The first upgrade builds the catalog one project at a time and keeps the original data if the transaction fails. Close older tabs if they block the upgrade.

Sync and scheduled backups check the catalog before loading attachments. A failed save can retry without the cached PDF when space is low. Keep independent source ZIPs or automatic backups outside the app. Removing site or app data can remove the entire local library.

A browser that is asleep or closed cannot guarantee a final upload. Leafset checks on entry, on network return, on visibility changes, when leaving an editor and on the chosen interval while visible. Save failures leave local edits in place for the next pass. Check Storage before switching devices. For simultaneous editing with other people, use [live project editing](integrations.md#live-project-editing). Do not share a private sync folder as a way of inviting collaborators.

## What moves

| Synced | Device only |
| --- | --- |
| Source files, attachments, comments including author names, project name and dates, main document, engine and stars | PDF preview cache, local undo history and collaboration credentials |
| Theme, editor text size and project layout | Sign-in credentials, AI settings, keys, prompts, usage information, diagnostics choices, shortcuts and panel sizes |

A storage account or selected folder identifies one library. Leafset does not link accounts through email, model credentials, diagnostic IDs or profile names. AI sign-in does not authorize file access. Direct sign-in and desktop folder sync are separate methods. Use the same method on both devices.

Leafset uses separate browser databases for each library. The drive holds unencrypted ZIP snapshots named `ls2-…zip` and display settings named `ls2-display-…json`. Only changed projects get new snapshots. Each ZIP stores a complete source revision and links to its predecessor by filename. Keep the folder private and watch storage usage. Old versions are retained and removing or renaming them can break the revision chain. Local deletion does not delete a cloud archive. A new device can still restore that project.

Incoming edits wait while a project is open. On return to Projects, the previous version becomes a history checkpoint. Concurrent edits on different devices create separate branches. Review both copies, including the one marked **(conflict)**, and combine the changes you want. No source merge runs silently. A synced snapshot is independent of a live peer session.

## Local operator setup

One registration serves all Leafset users on that installation. Run `npm run connections:check` to see the expected callback URLs, local configuration status and the running server's provider list. It prints no secrets. Set `LEAFSET_PORT` to check a non-default local port. The normal server is at `http://127.0.0.1:4173`. Use the same browser profile and address to see existing local projects.

1. In your own [Google Cloud project](https://console.cloud.google.com/apis/library/drive.googleapis.com), enable the Drive API. Configure the consent screen and add the intended test accounts.
2. Under [Google Auth Platform → Clients](https://console.cloud.google.com/auth/clients), create a **Web application** client with the exact authorized redirect URI `http://127.0.0.1:4173/api/storage/google/callback`. Use the callback printed by the check if your local address differs. Request only `drive.file`.
3. Download the client JSON into the repository's ignored `private/google-drive.json` path. Never send the file in a chat or put it in `public`. The local server reads the web client when its registered callback matches and the Google variables are unset. It generates a private encryption key in `private/oauth.key` on first use. Keep that key stable. No file is generated for an unconfigured installation.
4. For Google Drive, Dropbox or Claude, you can also put the server variables from the table below in `private/oauth.env`, one assignment per line. Include `LEAFSET_STORAGE_ORIGIN` if the address differs from the normal server. Process environment variables take precedence. A fully environment-based setup also needs the encryption key and origin below.
5. If the running server returns 403 or 404 for `/api/storage/config`, save your work and restart the local server with the updated code. Recheck the provider list, then open Storage. If a service is still missing, check the web client type, origin and callback. Confirm sign-in with test accounts before release.

### Before opening access to other people

- A local client redirects to the computer running Leafset. Each installation needs server configuration. Use separate HTTPS clients for a public deployment. Never distribute a local client secret with the editor.
- **Google Drive** requires each tester on the Audience list while the app is in Testing. Drive refresh tokens [expire after seven days in this mode](https://developers.google.com/identity/protocols/oauth2#expiration). Use **Reconnect Google Drive** with the same account to resume that library. The [Standard Tier](https://developers.google.com/workspace/drive/api/guides/quotas) has usage limits and no Google Cloud charges.
- **Dropbox** starts with developer-only access. [Enable additional users](https://www.dropbox.com/developers/reference/developer-guide) to allow testers to link their own app folders. Once 50 users link, Dropbox allows two weeks for production approval before it freezes new links.
- **Claude** has a separate [test user list](https://platform.claude.com/docs/en/manage-claude/oauth-apps/sign-in-with-claude-setup). Profile sign-in gives Leafset identity information only. Keep linked billing off. A writing assistant requires its own authorized connection.

## Hosted operator setup

Register a web application once per provider. Use the exact canonical origin for callbacks and allow test accounts first. Use a separate client and key for tests. Configure these as server runtime variables on [Pages](https://developers.cloudflare.com/pages/functions/bindings/) or in the environment of the local Node process. Never prefix them with `VITE_`, commit values or place them in a public directory.

- `LEAFSET_STORAGE_ORIGIN` is the exact public HTTPS origin without a trailing slash, for example `https://leafset.pages.dev`. For a loopback server, use the same host and port the browser uses. The standard local address is `http://127.0.0.1:4173`. Providers may require an HTTPS development origin.
- `LEAFSET_STORAGE_KEY` is a private 32-byte random value represented by 64 hexadecimal characters. Generate it with a secure secret manager. Use one stable key across instances. Rotation invalidates outstanding sign-ins and encrypted grants.
- Configure each enabled provider below. Keep all client secrets in the server's secret store. A missing pair disables that service's direct sign-in.

| Provider | Server variables | Callback under the origin | Registration |
| --- | --- | --- | --- |
| Google Drive | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | `/api/storage/google/callback` | Enable Drive API. Create a [web OAuth client](https://developers.google.com/identity/protocols/oauth2/web-server). Request [drive.file](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) for app-created files. Leafset finds its own folder with a private app property. |
| Dropbox | `DROPBOX_CLIENT_ID`, `DROPBOX_CLIENT_SECRET` | `/api/storage/dropbox/callback` | Use the app key as ID. Select [App Folder](https://developers.dropbox.com/oauth-guide) at creation. Enable `account_info.read`, `files.metadata.read`, `files.content.read`, `files.content.write`. |
| Claude profile | `CLAUDE_CLIENT_ID`, `CLAUDE_CLIENT_SECRET` | `/api/auth/claude/callback` | Create a [confidential sign-in app](https://platform.claude.com/docs/en/manage-claude/oauth-apps/sign-in-with-claude-setup) with the default ES256 signing algorithm. Enable `openid email profile`. Use test users before publishing. |

Provider review, consent screens and tenant permissions remain the operator's responsibility. In particular, a client for the existing Google desktop flow is different from this web registration. Check `GET /api/storage/config` on the configured origin. The response exposes provider names and the Claude availability flag only. Never log callback queries, cookies, request headers, token responses or drive download URLs.

The same-origin handler exchanges authorization codes with PKCE and a ten-minute state cookie. It reads the Drive permission ID or Dropbox account ID and derives a provider-specific identifier. It keeps a renewal credential and identifier encrypted in an HTTP-only cookie for up to 30 days per renewal. The browser receives short-lived access in memory and sends documents directly to the provider. There is no account database or file relay. Diagnostics are independent. Provider consent is required on each new browser.

## Verification before release

Run `npm test`, `npm run build`, `node test/device-sync.mjs`, `node test/claude-profile.mjs`, `npm run build:cloudflare` and `node test/device.mjs`. The browser tests use isolated contexts and synthetic upstreams. They cannot certify an actual registration. Before rollout, use a dedicated test user per enabled provider and verify consent, callback, refresh after expiration, transfer to a second device, revoked access, cancellation, offline retries and conflict recovery. Check the destination contains only the intended files and never grant access to a personal research library for a smoke test.
