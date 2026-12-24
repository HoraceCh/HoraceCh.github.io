# Diagrams in the Notes reader

The Notes article remains ordinary static HTML. Only an actual typed Markdown code fence is eligible. The original code (and its Pagefind ownership) stays intact. A generated figure, text view and explicit enlargement belong to the reader, not the note's stored body. Projects still uses its existing PhotoSwipe behavior.

## Reading

- Go to /notes/statics/ and find the first Flowchart (流程图). Read inline or open it, zoom to native pixels, pan and return to fit. Escape or Close returns keyboard focus to the trigger. The connections list and unmodified source work without JavaScript; the ordinary image link still works.
- Light and dark asset variants follow the website theme. No Mermaid browser runtime, external renderer, iframe, document hydration or new global client framework is needed.
- Parsed flowcharts and links to 'fit' views do not replace a complete author-written textual description; labels and connections are machine-derived.
- An invalid or unsupported Mermaid source displays its original code, without trying to repair it. This profile accepts ordinary graph/flowchart diagrams, not all Mermaid grammars. A missing browser for a new, otherwise eligible input intentionally fails the build instead of silently producing a stale snapshot.

## Authoring and reproducible build

Use the same real 'mermaid' fenced block as before. A graph whose source or rendering profile has changed is rendered with the locked Mermaid package in an offline, network-blocked Chromium context. Publication emits raster images only for routable notes; cached assets are not in the public directory. Source metadata is keyed by normalized source and renderer profile. Bounded input, dashboard size and render deadlines prevent unbounded work. Bump the profile and validate cached outputs when the renderer configuration or fonts change.

Use Node 24.24.0 and npm 12.2.3; run npm ci and npm run build. Current examples are prebuilt. For new eligible graphs install Chromium for the locked Playwright version or set NOTES_DIAGRAM_CHROMIUM to a local Chrome executable, install a CJK font (e.g. Noto Sans CJK), and build. To retain reviewed caches set NOTES_DIAGRAM_WRITE_CACHE=1 on a local authoring build. Verify candidate against the previous production dist with python3 tests/diagrams/compare-output.py BEFORE_DIST AFTER_DIST. Run node --test tests/diagrams/reader.test.mjs and the normal website gates as well.

## JSON Canvas: explicit read-only subset

The author may supply a 'jsoncanvas' fenced block inside an already permitted note. The server accepts bounded plain text nodes, groups and connecting edges. The inline SVG overview retains the layout and labels; text mode retains complete content, including text clipped in the overview. Open the inspector to pan/zoom using the shared read-only inspector. No editor, vault traversal, remote fetch, arbitrary embeds, Markdown HTML, file/URL nodes or import from real .canvas paths. An unsupported Canvas fails the build, without printing its contents; nothing unsafe is exposed via a source fallback.

There is no public Canvas content in the acceptance baseline; the demonstration fixture in the evidence kit is synthetic. Do not place it in the public site. A real Canvas import must have separate evidence of publishing membership and a validated resolution rule for every referenced object.

## Sync and rollback

Obsidian prose comments are removed across the same input stream used by the source and summary readers. Markdown/code/math literal spans are preserved exactly. An unmatched comment or one spanning a protected literal stops publication rather than guessing. This restricted profile is not a general Obsidian parser.

Rollback by reverting the coordinated reader, asset route, dependencies and comment-stripper changes; author-owned notes and slugs are unchanged. No migration of site content or project galleries is required.

## Third-party implementation

[Mermaid](https://github.com/mermaid-js/mermaid) (MIT): parse/layout and server-only controlled rasterization.
[PhotoSwipe](https://github.com/dimsemenov/PhotoSwipe) (MIT): image gestures, reusing the site's existing project viewer.
[D3 zoom](https://d3js.org/d3-zoom) and [D3 selection](https://d3js.org/d3-selection) (ISC): on-demand camera/gestures for the very same sanitized inline SVG. One projection feeds both ordinary reading and inspection; no second parser, web component stylesheet or editor.
[JSON Canvas 1.0](https://jsoncanvas.org/spec/1.0/): interchange semantics.
[Playwright](https://github.com/microsoft/playwright) (Apache-2.0): build host browser driver. The deployed /licenses/notes-diagram-reader.txt includes notices and licenses for the client viewer, PhotoSwipe and the pinned viewer dependency tree.

## Figure plate design

Use the article's serif hierarchy, a numbered figure caption and a low-chroma ground. For ordinary fully directed Mermaid flowcharts, a unique entry and a unique terminal can be distinguished with separate ink treatments. Multiple endpoints do not assert a synthetic order; explicit author styles take precedence. The figures still expose their original connections in text. Both color schemes use transparent raster assets; only the active scheme is requested. The Canvas overview uses the same figure frame without changing author coordinates. A multiply wrapped long label may be clipped to its box; read the complete node label in Connections. The expanded inspector keeps a labeled, keyboard-accessible Fit action, 1:1 control and a clear return to the original figure, and honours reduced motion.
