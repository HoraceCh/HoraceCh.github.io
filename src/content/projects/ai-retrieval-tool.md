---
title: AI Retrieval Tool · AI 检索力
description: A browser-based academic search-strategy builder that expands bilingual keywords, drafts database-oriented Boolean queries, compares model outputs, and checks query structure.
id: ai-retrieval-tool
slug: ai-retrieval-tool
published: true
date: 2026-06-23
status: in-progress
category: AI Workflow
role: Solo developer
timeframe: June 2026-present
portfolioArea: ai-workflow
maturity: in-progress
visibility: public
order: 1
stack:
  - React 19
  - TypeScript
  - Vite 6
  - Tailwind CSS 4
tools:
  - React 19
  - TypeScript
  - Vite 6
  - Tailwind CSS 4
  - Recharts and D3
  - i18next
  - Google GenAI SDK
  - OpenAI-compatible APIs
problem: Turning a research question into a reproducible database search strategy requires concept decomposition, bilingual terminology, Boolean grouping, and platform-specific syntax checks.
contribution: Designed and implemented the public browser-based workflow for research-intent input, keyword expansion, model-assisted query drafting and comparison, structural validation, and supporting research guides.
outcome: The public GitHub Pages app provides editable query drafts, a Boolean logic visualization, a database-link directory, and a portable offline URL-reference export; formal retrieval-quality benchmarking has not been established.
evidence:
  - label: Live application
    url: https://horacech.github.io/Information-Retrieval-Tool/
    type: demo
  - label: Public repository
    url: https://github.com/HoraceCh/Information-Retrieval-Tool
    type: repository
  - label: User guide
    url: https://github.com/HoraceCh/Information-Retrieval-Tool/blob/main/docs/USER_GUIDE.md
    type: documentation
  - label: Developer guide
    url: https://github.com/HoraceCh/Information-Retrieval-Tool/blob/main/docs/DEVELOPMENT.md
    type: documentation
  - label: Speech provider architecture
    url: https://github.com/HoraceCh/Information-Retrieval-Tool/blob/main/docs/SPEECH_PROVIDERS.md
    type: documentation
tags:
  - Academic search
  - Boolean queries
  - Keyword expansion
  - Multi-model AI
  - TypeScript
featured: true
links:
  github: https://github.com/HoraceCh/Information-Retrieval-Tool
  demo: https://horacech.github.io/Information-Retrieval-Tool/
---

## Problem and constraints

A research question rarely fits a database search box on the first try. A phrase that works in PubMed can fail in another platform because the field names, grouping rules and operators differ. I built **AI Retrieval Tool (AI 检索力)** to make each translation step visible and editable. The [Information-Retrieval-Tool repository](https://github.com/HoraceCh/Information-Retrieval-Tool/tree/5acfbb582ecff7b9e1ed7dc5fccf8265b86fd7c5) and the interface label `AI_RETRIEVAL_X` refer to this project.

The tool prepares a search strategy. A researcher still chooses the database, checks its current syntax and runs the search there. For use away from a network, I separated a smaller task that can work entirely on a laptop: finding a saved database address.

## My contribution

I designed and implemented the browser workflow for entering a topic, expanding bilingual terms, comparing model drafts and reviewing query structure. I also integrated the resource directory and export flow. The search platforms, language models and their indexes are external services.

## Architecture and decisions

| Stage | Implementation | Why it matters |
| --- | --- | --- |
| Draft | The [React and TypeScript interface](https://github.com/HoraceCh/Information-Retrieval-Tool/blob/5acfbb582ecff7b9e1ed7dc5fccf8265b86fd7c5/src/App.tsx) collects the research question, target and concept groups. A configured [model service](https://github.com/HoraceCh/Information-Retrieval-Tool/blob/5acfbb582ecff7b9e1ed7dc5fccf8265b86fd7c5/src/services/modelService.mjs) supplies suggestions. | A user can change terms before committing to a query. |
| Review | The [Boolean validator](https://github.com/HoraceCh/Information-Retrieval-Tool/blob/5acfbb582ecff7b9e1ed7dc5fccf8265b86fd7c5/src/utils/booleanSyntaxValidator.ts) checks structural issues such as unmatched brackets and misplaced operators. The interface displays the logical groups. | A structurally valid draft can still use the wrong field or miss relevant papers. |
| Export | The [directory](https://github.com/HoraceCh/Information-Retrieval-Tool/blob/5acfbb582ecff7b9e1ed7dc5fccf8265b86fd7c5/src/components/OfficialWhitelist.tsx) supplies names, categories and URLs. The [exporter](https://github.com/HoraceCh/Information-Retrieval-Tool/blob/5acfbb582ecff7b9e1ed7dc5fccf8265b86fd7c5/src/components/OfflineDownloader.tsx) embeds that data, the pinyin index and the filtering code in one HTML file. | Searching the saved list requires no model or server. A snapshot can become stale, so export again when the list changes. |

The [user guide](https://github.com/HoraceCh/Information-Retrieval-Tool/blob/5acfbb582ecff7b9e1ed7dc5fccf8265b86fd7c5/docs/USER_GUIDE.md) and [developer guide](https://github.com/HoraceCh/Information-Retrieval-Tool/blob/5acfbb582ecff7b9e1ed7dc5fccf8265b86fd7c5/docs/DEVELOPMENT.md) describe the source release candidate. Its public AI mode uses a configured service. A static download cannot supply that service. [Speech adapters](https://github.com/HoraceCh/Information-Retrieval-Tool/blob/5acfbb582ecff7b9e1ed7dc5fccf8265b86fd7c5/docs/SPEECH_PROVIDERS.md) have separate configuration requirements and were outside this check.

## Reproduce the offline lookup

Use desktop Chrome or Chromium with JavaScript and downloads enabled. Start with an empty browser profile in the default mixed Chinese/English interface. No sign-in, model selection or API key is needed.

1. While online, open the [live application](https://horacech.github.io/Information-Retrieval-Tool/). If the walkthrough appears, close it with the **×** labelled **Exit Tour**.
2. In the top toolbar, select the download icon titled **一键离线安装与本地部署说明 (Offline & Installer)**. In the HTML section choose **一键打包下载离线版 HTML**. Save the HTML file. No installer is needed.
3. Close the application tab. Disconnect the browser from the network **before** opening the downloaded HTML file from disk. Keep JavaScript enabled.
4. In the directory search field type `PubMed`. Inspect the names and addresses without following either external link.

**Expected** — two entries, one for the main PubMed site and one for advanced search. The check fails if the directory needs a network connection, asks for credentials or omits either address.

## Observed results

On 31 December 2026 a fresh Chromium session exported the file from the public application. A second offline context opened it via `file:` and returned these two entries for `PubMed`. No HTTP or HTTPS requests were observed during the local lookup.

| Entry | Address displayed offline |
| --- | --- |
| PubMed | `https://pubmed.ncbi.nlm.nih.gov/` |
| PubMed高级检索 | `https://pubmed.ncbi.nlm.nih.gov/advanced` |

This result checks the saved directory and its filter. Opening a database or generating an AI query requires a connection. Custom file records store names only. To open a referenced file, keep it beside the exported HTML. The test does not establish retrieval quality, model accuracy, service availability or database coverage.

## Version and source scope

The tested interface displayed **V2.4.0**. The [package manifest](https://github.com/HoraceCh/Information-Retrieval-Tool/blob/5acfbb582ecff7b9e1ed7dc5fccf8265b86fd7c5/package.json) at source revision [5acfbb5](https://github.com/HoraceCh/Information-Retrieval-Tool/commit/5acfbb582ecff7b9e1ed7dc5fccf8265b86fd7c5) also reports 2.4.0. The matching labels do not establish that the deployed bundle came from that commit. The [README](https://github.com/HoraceCh/Information-Retrieval-Tool/blob/5acfbb582ecff7b9e1ed7dc5fccf8265b86fd7c5/README.md) distinguishes the public demo from the release candidate.

The repository includes a [GNU GPL version 3 text](https://github.com/HoraceCh/Information-Retrieval-Tool/blob/5acfbb582ecff7b9e1ed7dc5fccf8265b86fd7c5/LICENSE). [App.tsx](https://github.com/HoraceCh/Information-Retrieval-Tool/blob/5acfbb582ecff7b9e1ed7dc5fccf8265b86fd7c5/src/App.tsx#L1-L4) carries an Apache-2.0 file header. These are source references. I have not assigned a single license expression to all source files, screenshots and third-party resources.

## Further reading

- [Academic literature search](https://horacech.github.io/Information-Retrieval-Tool/guides/academic-literature-search/)
- [Boolean search](https://horacech.github.io/Information-Retrieval-Tool/guides/boolean-search/)
- [Keyword expansion](https://horacech.github.io/Information-Retrieval-Tool/guides/keyword-expansion/)
- [Information retrieval series on Horace Blog](https://blog.horacech.com/series/information-retrieval/)
