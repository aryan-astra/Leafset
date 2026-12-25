# Private Leafset insights

On a trusted computer with the project dependencies installed, sign in to Wrangler with an account that can read the Leafset D1 database. Use the repository root and the same terminal environment where Wrangler works.

```sh
npm run insights
```

The command opens a private dashboard in your default browser. Keep the terminal running. Use **Refresh** inside the dashboard. If you reload or close it, stop the process with **Ctrl+C** and run the command again. A failed refresh leaves the last successful snapshot visible. Check Wrangler access and the deployed [schema](../scripts/insights.sql) before retrying.

## Default usage analytics

The top section counts events from the hosted edition over the last 30 UTC calendar dates, including today. Switch **View** between **Daily totals** and **Event categories** for the individual counts and error reasons. Errors include failed builds. A visit is a page load or the first time analytics is enabled on an open page. Repeat visits and project opens count again.

These daily counters contain no browser ID. They exclude events sent through opt-in diagnostics. Each event goes to one of the two sections. Visitors can switch modes during a visit. Browser privacy signals, opt-outs and delivery failures can reduce the counts.

## Feedback

The dashboard shows the newest 100 messages received within 90 days, newest first. **Type** filters those messages locally. Open a row to read the message. If the sender provided an address, **Reveal reply email** shows it separately. The dashboard cannot reply, edit or delete messages. Feedback is submitted explicitly and works independently of analytics.

## Opt-in diagnostics

- **Browsers** counts opted-in browser identities. One person can use several devices or profiles. Active means seen in the past five minutes. Lifetime opt-ins include returning browsers that enroll again after their 30-day record expires.
- **Daily activity** uses UTC dates over the last 30 days. The boundary days may be partial. Average build time covers successful builds. The daily error column includes follow-up reports. The error total and category table count automatic errors only.
- **Builds and project size** can be grouped by release, browser, operating system, screen class or engine. Averages describe event samples with files. A frequently edited project contributes multiple samples.
- **Recent diagnostics** shows up to 60 automatic errors and 30 follow-up reports. Filters apply to this list locally. Expand an entry for device, source position and size details. Filenames are optional and hidden until you expand them separately.

## Keep access private

Every visible minute uses one read-only Wrangler command against remote D1. A hidden tab pauses scheduled reads. The dashboard binds to a random IPv4 loopback port, requires a temporary capability plus same-origin browser checks, and keeps snapshots in memory. The launch fragment is removed on load. Wrangler disk logging and usage reporting are disabled for the child process.

Keep the launch link and reports private. The snapshot includes message text, optional email addresses and any shared filenames even when the rows are collapsed. Treat them as untrusted and potentially identifying. Avoid screen sharing and forwarding the port. Close the dashboard tab and stop the command after use. There is no dashboard route on the hosted site.
