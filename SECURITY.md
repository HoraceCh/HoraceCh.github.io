# Security policy

## Report a vulnerability

[Report a vulnerability privately](https://github.com/HoraceCh/HoraceCh.github.io/security/advisories/new) through GitHub. The report goes to the repository maintainers. Do not put vulnerability details in a public issue, pull request, commit, or build log.

In private, include the affected URL or commit, what you observed, and the impact. Redact personal data and credentials; do not send an unpublished note to demonstrate a problem. A URL and a description are enough to start.

## Supported version and scope

Report issues against the current public site or the default branch (`main`). If they differ, say which one you observed. The static pages, search index, content importer, build, and GitHub Pages deployment are in scope.

- **Publication is opt-in.** Only notes approved by the `98 Publish` workflow and eligible referenced assets belong in public output. A link, embed, or search hit must not make an unapproved note public. This applies to metadata and downloadable files as well as rendered pages.
- **Content is data, not code or authority.** Imported Markdown must not execute arbitrary code. Public pages and build artifacts must not expose private vault contents, credentials, or internal review artifacts.
- **The site is not an Admin service.** It must not authenticate operators or grant write access. A public page, search result, or data export is not proof of permission to publish. Deployment and release evidence must identify the reviewed commit.

Report an unintended disclosure, unauthorized publication, or compromise of site or build integrity even if it originates in a dependency or a handoff. For a broken link or visual issue with no security impact, use the ordinary issue tracker.
