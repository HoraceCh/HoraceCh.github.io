# HC-8 / HC-333 / HC-331 · public case verification

Source [5acfbb5](https://github.com/HoraceCh/Information-Retrieval-Tool/tree/5acfbb582ecff7b9e1ed7dc5fccf8265b86fd7c5), reviewed 2026-12-31. The public application's version label and package manifest both say 2.4.0. Deployment SHA was not established. The README's public name is AI Retrieval Tool (AI 检索力). The repository is Information-Retrieval-Tool. AI_RETRIEVAL_X is an interface label. The old download prefix AI竞赛助手 is not a separate tested product.

## Independent check

The tester received only the rendered project page as instructions. Fresh Chromium 160.0.8195.19, mixed language interface. Exit the walkthrough, use Offline & Installer, save the standalone HTML. Close the app, open the export in a separate offline context and type PubMed. The directory showed PubMed at https://pubmed.ncbi.nlm.nih.gov/ and PubMed高级检索 at https://pubmed.ncbi.nlm.nih.gov/advanced as expected. Both targets matched their displayed addresses. One file request, zero HTTP(S) requests during lookup. No key, authentication or provider request. No assessment of AI output quality, remote database contents or provider credential handling.

## Contract decision

Keep managed v1. All seven records parsed before and after the case edit with identical frontmatter. Six routes listed. The draft is absent from HTML, sitemap and Pagefind results. Version, license scope, related guidance and reproduction belong in linked prose for this case. Existing demo, repository and documentation evidence kinds suffice. No enumerated license extension: the root license is GPL version 3 text, App.tsx has an Apache-2.0 header, and the review did not establish a single only/or-later expression for all assets.

Run the projectContract, projectPublication and lab suites with Node 24.24.0, plus the typed proposal probe. The managed publication token edit is reversible byte for byte. A separate YAML title edit is read back through the real Astro loader. This is Website fixture coverage, not a live Admin save. Closed-key and local media checks are scoped to engineering admission. The older Website reader retains its existing acceptance decisions.
