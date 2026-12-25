# Leafset workspace audit

This review compares the local app with the workspace before the web edition (`3a94793`) and the last local snapshot before this repair (`e0d630c`). The checks below cover the local build and the web bundle running on this computer.

## What prevented edits

A signed-in account could list models while ChatGPT denied inference. A short synthetic correction reproduced a sharing-limit error. After the account holder allowed plan use, exactly the same request returned a valid edit. The local server now distinguishes this failure from a disconnected account and points to the right settings. It never retries a blocked request with a different model or key.

The pinned DevKit also omitted reasoning metadata and the local endpoint rejected effort values. The adapter now reads advertised levels and validates the model and effort together before sending. It leaves the provider default unspecified on the wire. A catalog refresh can no longer silently replace a saved ChatGPT model. The adapter depends on the pinned DevKit build. Run `node --test test/chatgpt.test.mjs` with the DevKit installed after any change to that dependency.

ChatGPT controls the per-app allowance. Its documented sign-in flow gives users a [usage settings page](https://chatgpt.com/settings/usage) to set the limit. I found no documented client operation that sets it on their behalf. The app can use the full allowance the account holder grants. A percentage cap says nothing about the balance remaining. [OpenAI account and session controls](https://developers.openai.com/siwc/token-sharing-open-source/profiles-and-sessions)

## Workflows verified

| Area | Evidence | Coverage |
| --- | --- | --- |
| ChatGPT | Live GPT-6 Luna, synthetic paper | A Low-effort edit produced one reviewable patch. Applying it produced a PDF. History restored the previous source. A separate question with the provider default returned the correct sentence. |
| Provider adapters | Synthetic catalogs and intercepted requests | Checked effort validation and serialization, cancellation, credential expiry, local servers, hosted pairing and disconnect. Other providers were not billed or tested with live accounts. |
| Editing | Browser and unit tests | Direct revision requests in document chat use editable source. Project actions still support multiple files. Blank files accept a single reviewed insertion. Windows newlines, ambiguous matches, unsupported citations and stale edits have guards. |
| PDF engine | Browser builds and ZIP round trips | Checked compiler reuse, error recovery, attachments, selectable PDF text, PDF variants and restoration. In one local run the first build took 9.53 s, a changed build 1.93 s, undo 146 ms and an unchanged build 117 ms. Undo and unchanged builds sent no compiler work. Timing varies by device and document. |
| Collaboration and backup | Three local browser peers, synthetic cloud endpoints and local files | Checked concurrent edits, offline merge, inviter departure, scheduled backup, retry and restore. This does not establish reliability across every network or cloud account. |
| Web and desktop | Local server, local Pages emulator and isolated D1 data | Checked the consent prompt, report review and deletion, two-origin approval, MCP authorization and access revocation. A web reload now drops stale pairing routes. |
| Interface | Chrome layout checks from 320 to 1440 pixels | Checked model menus, desktop and mobile navigation, themes, compact donation controls, motion preferences and [12 tab icon options](favicons.html). |

The web edition waits for the first deliberate build before downloading the TeX runtime. Desktop preloading and cached output reuse remain in place. Hosted plan, API, MCP and cloud connections require an approved local pairing window. Reloading the hosted tab ends that pairing.

## Editing and export checks

A live GPT-6 Luna session edited a synthetic two-file paper, answered a question using its compiled PDF, revised a selected paragraph, and proposed one change spanning both files. Manual, Assisted and Autopilot paths were exercised. Restoring the previous checkpoint recovered the original text. Importing the final ZIP into a separate project and rebuilding reproduced the same rendered page and extracted text.

With the local app running, run `node test/review.mjs` to repeat the review checks in Chrome. The test intercepts model calls and uses the real local compiler. It checks that the build shortcut leaves a draft unsent, that the preview reflects only checked edits, that exporting a preview leaves the source untouched and that applying the same selection reuses that PDF. It also checks rejection, recovery in History and the narrow toolbar.

## Remaining boundaries

- Cloud connections save periodic backups. Simultaneous two-way cloud folder synchronization and uploads after an abrupt browser shutdown are not guaranteed. Keep independent backups.
- Offline collaborators exchange changes when they reconnect. Section ownership is not enforced. See [collaboration and storage](integrations.md).
- Attached reference PDFs are read-only. Full PDF-to-source reconstruction and job-specific resume scoring remain outside this version.
- Live validation covered the authorized ChatGPT model. Provider catalog contents and available effort controls vary by account and endpoint.

## Integration references

[T3 Code](https://github.com/pingdotgg/t3code/blob/main/apps/server/src/provider/CodexProvider.ts) maps the model catalog into reasoning options. [Hermes Agent](https://github.com/NousResearch/hermes-agent/blob/main/apps/docs/content/en/integrations/providers.md) scopes supported efforts to a model and endpoint. [OpenCode](https://github.com/anomalyco/opencode/blob/dev/services/site/src/docs/content/models.mdx) resolves variants from model metadata. Leafset uses the same principle of validating the selected pair against the actual provider. The tests check what the request sends as well as what the picker displays.
