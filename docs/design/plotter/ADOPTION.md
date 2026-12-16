# Plotter: local implementation and scoped runtime decisions

**2026-12-16 · Website only.** Horace selected the Plotter-led composition and
separately approved the two exact dependencies below for this local implementation.
This is component evidence under [Design Authority v3](../UI_DESIGN.md) §11, not
a new global design authority, publication decision, merge or release approval.

## Composition

- Home: the original H drawing mark, Instrument Sans and IBM Plex Mono frame a
  two-link illustration, **not** a measured robot result. Keep HeaderGlass,
  ThemeToggle, Pagefind, the document's single heading and real lower sections.
  A fresh document picks one of three curves. Ordinary reversible scrolling draws
  it without snapping, intercepting input or running an idle animation. Skip
  drawing reaches News; a secondary native dialog contains manual controls and
  export, not a second toolbar or a recording. On compact touch layouts too short
  to pin the full hero, the drawing follows the artwork through the viewport
  without holding the page or adding a runway. Reduced motion, disabled
  scripting and short desktop layouts preserve a complete drawing. Explore projects and Read
  notes go directly to the existing indexes. The region menu retains Selected Works.
  The shared Header uses the same horizontal alignment on Home and inner pages.
  The early, normal-motion-only document opt-in captures the actual Frost header
  independently from the 110ms exit / 180ms enter of main content. No client router.
- About: reuse the EditorialHero portrait and its matched AVIF preload. Keep the
  biography heading and link directly to Projects and Resume.
- Site identity: the current H. drawing supersedes the previous inner-page mark
  at the owner's request. All routes share one Header outside the reading-width
  container and one [vector](../../../src/assets/plotter/mark.svg). The inline
  mark follows page color; a content-hashed standalone SVG follows the tab
  color scheme. Matching transparent PNG and Apple touch fallbacks retain the
  existing addresses. Legacy brand art stays in the repository, not the active
  header. Instrument Sans and IBM Plex Mono are local display and instrument
  voices, not replacements for the accepted Project and Notes typography.
- Projects: Inter index headings, DM Sans descriptions, Lora engineering detail.
  On this local candidate the two approved figures move from after the narrative
  into the introduction. Engineering uses the landscape plate on the left and a
  fluid 34-60px Lora title. The native Wheel / Chassis / Full robot group changes
  only the crop of one photograph. Software keeps its uncropped screenshot on the
  right, capped at 404px. Both stack below the introduction on narrower screens.
  PhotoSwipe and the full-size link always open the complete original. No new
  images, claims, publication metadata or changes to the Markdown source.
- Notes: Lora for Latin prose, Simplified Chinese system sans fallbacks, a 38em
  paragraph cap and a single shadow around each code panel. English plain paragraphs
  use 17px / 1.7 at the default root size, for a maximum 646px measure. Technical
  blocks and Chinese typography keep their existing rules. Native Outline history
  restores focus without replacing the browser's fragment navigation. A separate illustrative
  free-body comparison follows the existing Note, outside the search index.
  Preserve the original Markdown, outline, KaTeX and publication model.
- Retain the light palette and native sun/moon control. In dark mode use graphite
  canvas/surface (#14171b / #1d2227), #eef1f4 headings and #d6dde4 body copy.

The first-party Plotter and diagram artwork come from the approved Website
prototype. This is a native Astro/SVG implementation (Level 1), not an embedded
document. Apple's [product storytelling](https://www.apple.com/) and
[Edwin's reading layout](https://edwinjing-blog.com/) are Level 0 references
only: no external artwork or implementation copied. The local font files are the
prototype's unmodified faces; [font notices](../../../astro-public/fonts/plotter/OFL.txt)
record versions, copyright and SIL OFL 1.1 terms. Astro derives 2× WebP art from
three 4× masters at build time; the three image references total 46,926 bytes in
the Astro 7.0.3 Windows build, down from 646,896 bytes. No runtime image service.

## Discovery and reading order

[Edwin's collections](https://edwinjing-blog.com/) and the nested outline in
[the calibration article](https://edwinjing-blog.com/OsdNotes/Embodied%20AI/%E3%80%90Hand-Eye%20Calibration%E3%80%91%20%E6%89%8B%E7%9C%BC%E6%A0%87%E5%AE%9A%E7%90%86%E8%AE%BA%E4%B8%8E%E5%AE%9E%E8%B7%B5/)
inform two separate decisions: offer real starting points on the index and
distinguish nearby articles from headings in this article. No persistent file
tree, alternative router, borrowed assets or runtime UI package is needed.

- Reuse the existing publication models, NoteCard, NoteList, NoteOutline and
  ProjectCard. Shared IndexJumps links to real rendered groups. Three original
  SVG sketches introduce a short editorial selection, intersected at build
  time with ordinary discoverable Notes. Hidden and index notes cannot become
  featured reading. The archive can filter visible titles and tags in place;
  without scripting the full list and counted category anchors remain intact.
  Pagefind still owns full-text search.
- Use a single desktop reading rail and native disclosures on narrow screens.
  The position is an ordinal, **not** completion or progress. Limit adjacent
  links to a real direct sibling group or an existing standalone learning path.
  Show no artificial neighbors for singletons. Keep public heading fragments,
  browser history, keyboard focus and the source text intact. Soft-wrap inline
  code only; fenced examples keep horizontal scrolling.
- The article footer and Project detail footer follow the same order as their
  respective browse lists. Stop at either end; do not loop or expose a route
  merely because it can be served. Exclude local navigation from Pagefind.
  The resulting patterns are first-party Astro components (Level 1).

## Two Level 4 decisions

**[PhotoSwipe](https://github.com/dimsemenov/PhotoSwipe) 5.4.4 · MIT.**
Approve pinch, pan, zoom and keyboard dismissal on the two existing ProjectFigure
images. An ordinary link remains the non-scripted way to inspect the original,
but an equivalent native modal would duplicate gesture, focus and zoom code.
Only an explicit image activation loads the viewer and its stylesheet. The
adapter preserves alt text, traps and restores focus, prevents overlapping
dialogs and disables zoom animation for reduced motion. If loading fails, the
native full-size link remains available. No global gallery or second zoom layer.

**[img-comparison-slider](https://github.com/sneas/img-comparison-slider)
8.0.7 · MIT.** Approve a single locally loaded custom element on
`/notes/free-body-diagrams/`. Side-by-side figures alone make it hard to align
the same support point on a narrow screen. The library owns touch dragging and
clipping. The local adapter owns the three direct choices, arrow keys, Home/End
and the spoken value. No timed animation. With the module absent, render both
labelled SVGs in order, plus the force explanation. No generic Note runtime.

Both official npm artifacts are pinned with integrity hashes. Each adds zero
transitive packages; neither introduces a framework or hydration root. Preserve
[MIT notices](../../../astro-public/plotter-notices.txt). In the local production
build the PhotoSwipe JS/CSS chunks gzip to about 16.4/1.4 KiB; the comparison
module including its adapter is about 3.9 KiB gzip. These are artifact sizes,
not field timing or total page transfers. The Website maintainers own adapter
changes, dependency advisory and license review before upgrades, and revalidation.
To remove an enhancement, retain its native link or paired SVGs, remove its
import and adapter, and update the manifest and lockfile together.

## Narrow-screen corrections

The bar retains its Frost treatment, but native document transitions paint only
the **incoming** bar. The outgoing translucent layer duplicated its shadow and
looked like a positional shake even when the controls never moved. The first
incoming capture uses a CSS Frost surface if the SVG enhancement has not run.
The approved main-content animation remains separate. On very narrow screens,
keep one row of touch targets where they fit; native no-script navigation still
uses the same disclosure and real links.

On phones, the local Notes disclosure exposes the current note and its immediate
peers, with a link to the full module. Returning through native history restores
the exact link in the previous article instead of preserving a misleading
numeric position. Properties remain in the same semantic order, and the phone
footer scrolls with the document, not inside a nested panel. A vertical page
swipe on the comparison must not change its selected split.

Keep search results usable in short viewports and leave modal Close visible
while Study contents scroll. Use a native modal boundary around the existing
PhotoSwipe viewer; the library still owns its gestures and opens original media.
Search and PhotoSwipe release their scroll locks before native Back/Forward can
freeze the document. These are local interaction fixes, not new dependencies.

## Acceptance

The Website implementer owns the build, regression suite and geometry tests
in [plotterSuccessor.test.mjs](../../../tests/ui/plotterSuccessor.test.mjs).
[Outline history](../../../tests/ui/noteOutlineHistory.browser.mjs) and
[Plotter recovery](../../../tests/ui/plotterRecovery.browser.mjs) exercise the
built site in Chromium. Additional regressions cover [identity during cold
loads](../../../tests/ui/plotterIdentity.browser.mjs), [reading-order focus
and resize](../../../tests/ui/noteReadingOrder.browser.mjs), and [built
discovery links](../../../tests/ui/portfolioDiscovery.test.mjs). [Browser journeys](../../../tests/ui/portfolioDiscovery.browser.mjs) check the archive filter alongside full-text search, native jumps and reciprocal project links.
[Narrow shell regression](../../../tests/ui/narrowShell.browser.mjs),
[frame-by-frame navigation](../../../tests/ui/narrowNavigationFrames.browser.mjs),
[project media](../../../tests/ui/projectMediaNarrow.browser.mjs) and
[comparison gesture](../../../tests/ui/supportComparison.browser.mjs) cover
short viewports and actual Chromium touch input. Independent QA covers both
themes, narrow and wide layouts, reduced
motion, failed modules, keyboard/focus, mobile touch emulation, native links,
and scroll reversal. Check cold startup with delayed fonts and scripts: reserve
the header and drawing distance **before** lower content paints. Do not count
only settled screenshots. Record the actual outcomes in the maintenance event;
physical iOS/Safari validation and protected-branch release gates are separate.
