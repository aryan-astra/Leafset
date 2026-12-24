# Leafset

Build a browser workspace for research papers and plain, monochrome engineering resumes. Use the spelling "resume". Keep the dark interface calm and accessible on mobile and desktop. Auto-build starts off.

## Working agreements

- Development is local only. No hosting, pushes, remote creation, billable services or deployments without explicit permission. Storage connections are opt-in. Keep browser storage as the default and require an explicit user action for transfers. Use only user-authorized AI connections and credentials. Never ship product API keys.
- Review each diff. Make and verify a separate small signed commit for each completed change, even minor edits. Use the existing Windows cached GPG wrapper and identity only. Never add a co-author, ask for secrets, show credentials or fall back to unsigned commits. On failure try the existing noninteractive recovery, then preserve changes and report it.
- Keep user documents, identity data, tokens, output and caches out of Git. Use synthetic test projects. Keep dependencies pinned with a lockfile. Check compatibility before switching tools.
- Test every changed workflow. Check desktop and narrow layouts. Verify actual PDF output, stale build handling and ZIP round trips when changing compilation or storage.
- Treat TeX, PDFs, archives and AI output as untrusted. Keep compilation isolated. Don't execute project scripts or silently upload documents. Require explicit provider authorization. Constrain AI edits to the requested scope, validate them and keep an undo path. Never invent citations, credentials or research results.
- Maintain project decisions in docs. Keep agent instructions separate from model prompts.
