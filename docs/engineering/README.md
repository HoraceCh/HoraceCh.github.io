# Engineering Lab candidate

Use Node 24.24.0 and npm 12.2.3. Run `npm ci`, then `npm run build:engineering` and serve `dist-engineering` at the domain root. The prebuild produces the old static site for retained public content and image generation. Run the ordinary `npm run build` to regenerate the original Website and its Pagefind index before running Website UI tests. The manual release workflow still uses only the ordinary target. No workflow publishes this candidate.

## Design and evidence

The homepage uses the existing public team robot photograph. The project scope identifies the individual wheel and assembly work. The [retrieval case](../engineering-case.md) is the only reproduced workflow. The arm study is an independent synthetic example with no team hardware inputs. Project visibility, evidence and descriptions come from v1. Project details reuse Markdown, math, diagram decoration, project figures and the image viewer. Only published, listed project details participate in the engineering Pagefind index.

## Migration rehearsal

[routes.csv](routes.csv) records the live source, proposed destination, HTTP observations and responsibility. The liveFallback column describes the source before conversion. [legacy.json](../../engineering/legacy.json) is the handoff allowlist and section mapping. Each tuple contains the old ID, visible label and verified destination ID or null. The two application prefixes, OAuth callback and all unspecified subpaths are outside the allowlist. Never forward arbitrary query strings. Local search reads q. No live OAuth transaction was attempted.

The 518 unique observations included 514 HTTP 200s and four 404s. No HTTP redirect loops were seen. The two OpenVLA Blog paths remain unconfirmed. Preserve the public reading template and tag content with a related VLA path. Keep Research locally with a related About link because Portal /research/ was unavailable. These three routes retain the original main content without client scripts. No retirement was inferred. The historical BVr0IyHh mark returned 404. Emit it alongside the separately verified live BczcKccT mark. Both represent the original plotter SVG with different line endings.

193 confirmed destinations have visible, explicit HTML links and canonical tags. User-triggered navigation prevents silent fragment loss without JavaScript. The legacy archive keeps categories 0–3, routes Programming Languages from 5 to 4 and Robotics & Control from 6 to 5, and points Paper Reading to the archive without assigning another category. Old personal and grouped index headings expose contextual links when targeted. The case retains five old section aliases. All 1,140 old heading IDs were found in the candidate. Non-heading DOM IDs are not guaranteed durable.

The build checks 209 old HTML routes, 67 assets, 1,104 handoff or retained heading IDs, and absence of the app prefixes. Independent QA found 19 missing generated images and three incomplete holding pages. Recheck passed after restoring all 19 by hash and retaining the three public page bodies. Three public wordmark SVGs differ by line endings on Windows. Freeze and recheck all three sites before cutover. The joint release still requires the final OpenVLA decision, fallback policy, production metadata review and post-release validation.

## Local verification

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

The renderer loaded only on demand, 549066 bytes or 135618 bytes with local gzip. The production Website does not load this bundle.
