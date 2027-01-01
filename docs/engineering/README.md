# Engineering Lab

Use Node 24.24.0 and npm 12.2.3. Run `npm ci`, then `npm run build:engineering` and serve `dist-engineering` at the domain root. The prebuild produces the old static site for retained public content and image generation. Run the ordinary `npm run build` to regenerate the original Website and its Pagefind index before running Website UI tests. The PR Validation workflow checks both targets and archives only the verified Engineering output on successful main pushes. The existing manual-only Pages workflow checks the Engineering receipt and original CI tar, requires the current main SHA, and defaults to prepare-only. PR #52 shipped on GitHub Pages at aab5c2113f8610c731ebd8e40bfe7d31a6104ba5. Pushes and tags do not deploy the site. See [Release Policy](../RELEASE_POLICY.md).

## Design and evidence

The homepage uses the existing public team robot photograph. The project scope identifies the individual wheel and assembly work. The [retrieval case](../engineering-case.md) is the only reproduced workflow. The arm study is an independent synthetic example with no team hardware inputs. Project visibility, evidence and descriptions come from v1. Project details reuse Markdown, math, diagram decoration, project figures and the image viewer. Only published, listed project details participate in the engineering Pagefind index.

## Historical migration rehearsal

[routes.csv](routes.csv) records the live source, proposed destination, HTTP observations and responsibility. The liveFallback column describes the source before conversion. [legacy.json](../../engineering/legacy.json) is the handoff allowlist and section mapping. Each tuple contains the old ID, visible label and verified destination ID or null. The two application prefixes, OAuth callback and all unspecified subpaths are outside the allowlist. Never forward arbitrary query strings. Local search reads q. No live OAuth transaction was attempted.

The initial 518 unique observations included 514 HTTP 200s and four 404s. No HTTP redirect loops were seen. The original rehearsal held three pages. The HC-353 final correction verifies the Portal homepage's `#research-directions` in current build and live HTML and uses that exact native handoff instead of the rejected /research/ path; the canonical identifies the fragment-free Portal document. HC-330 intentionally retires the OpenVLA reading template and its exclusive tag, which have no direct replacement; the two old URLs retain explicit noindex retirement notices and original anchors, with a link to related VLA material (not a claimed equivalent or automatic redirect). The historical BVr0IyHh mark returned 404. The candidate emits it alongside the separately verified live BczcKccT mark. Both represent the original plotter SVG with different line endings.

194 confirmed destinations have visible, explicit HTML links and canonical tags. The two intentional OpenVLA retirements have a native related destination but no misleading canonical. User-triggered navigation prevents silent fragment loss without JavaScript. The legacy archive keeps categories 0–3, routes Programming Languages from 5 to 4 and Robotics & Control from 6 to 5, and points Paper Reading to the archive without assigning another category. Old personal and grouped index headings expose contextual links when targeted. The case retains five old section aliases. All 1,140 old heading IDs were found in the candidate. Non-heading DOM IDs are not guaranteed durable.

The build checks 209 old HTML routes, 67 assets, 1,104 handoff or retained heading IDs, and absence of the app prefixes. Independent QA initially found 19 missing generated images and three incomplete holding pages. Recheck restored all 19 by hash; final HC-353 accepts the confirmed Research mapping and intentional two retirements rather than republishing the retired bodies. Three public wordmark SVGs differ by line endings on Windows. Freeze and recheck all three sites before cutover. The release gate verifies all 194 mapped and two retired native links in a real JavaScript-disabled browser, the 1,104 handoff anchors and 19 generated legacy assets, checks unknown paths are true 404s and excludes both distinct Pages applications. The 10 sitemap destinations have self-canonical and local owned Open Graph metadata; search and 404 remain noindex. It never performs an OAuth transaction; their live availability and callbacks must be independently checked after coordinated release.

## Original candidate verification

The Website regression suite passed 599 tests after pinning the introductory repository link. Seven projects parsed unchanged, with six searchable and one draft excluded. Independent offline reproduction in Chromium returned both expected PubMed URLs without HTTP requests. The editor check was a local round trip.

Chromium covered light and dark appearance at 1920×1080, 1440×900, 1280×800, 1024×768, 768×1024, 390×844 and 360×800 with reduced motion. No horizontal page overflow on the four primary routes. Dark contrast and narrow tables passed a second independent review after fixes. Both mobile back paths restored 1,211 px. Tested keyboard limits, touch presets, failed chunk, missing WebGL, context loss and restoration, HTML-only navigation, filters and PubMed full-text search. Zero and upright TCP positions were (470, 0, 120) and (0, 0, 590) mm.

Cold local HTTP resource body bytes at 1440×900, excluding headers, sampled after fonts loaded. These are static build measurements without transport compression or real-world performance claims.

| Surface | Total bytes | Initial JS bytes |
| --- | ---: | ---: |
| Home | 523424 | 5811 |
| Gallery | 239692 | 5811 |
| Retrieval case | 162331 | 6606 |
| Robot detail | 325188 | 12012 |
| Study | 132237 | 11217 |

The renderer loaded only on demand, 549066 bytes or 135618 bytes with local gzip. The renderer is excluded from initial directory requests.

## Production review · 2026-12-31

[Main CI](https://github.com/HoraceCh/HoraceCh.github.io/actions/runs/52936966654) produced artifact 18316574621. [Prepare](https://github.com/HoraceCh/HoraceCh.github.io/actions/runs/52937779700) skipped deployment. [Release](https://github.com/HoraceCh/HoraceCh.github.io/actions/runs/52940149138) staged artifact 18319218637 and succeeded as Pages deployment 8981522616. The [public receipt](https://horacech.github.io/engineering-release.json) matched the merge SHA and reported 332 files. The preceding Pages deployment was 8921608961 at a56b40c. This snapshot excludes subsequent dev analytics and local UI changes.

After each Owner-approved deployment, compare the latest successful github-pages deployment, its Actions job URL and the live receipt with the approved main SHA. Compare the content digest with the verified CI receipt. The CI and staged ZIPs have separate identities. The workflow compares their inner tar bytes. The metadata job checks the workflow SHA and Linear receipt but does not verify live HTTP content. Check the sitemap, legacy handoffs, an unknown path, and both independent applications separately.

The live matrix recheck found 194 canonical handoffs, two intentional retirements, all mapped destination fragments and the historical SVG. The old Blog archive endpoint took one HTTP hop. The previous Portal research URL and the two retired Blog URLs still returned 404. The wildcard in the callback policy is a scope marker, not an application endpoint.

## Local interaction checks

Run `node tests/release/engineering.browser.mjs` after the Engineering build. Set `CHROME_PATH` for a local Chrome executable and `LAB_WEBGL=1` for an additional pass with WebGL2 and WEBGL_lose_context support. Both passes exercise the 2D fallback. Run the Website UI harness against a separate completed Website build with Pagefind, since the Engineering prebuild replaces dist.
