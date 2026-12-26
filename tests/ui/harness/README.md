# Browser acceptance

PR Validation runs the production build, the existing Node suite and then the
**required** Chromium journeys. The browser runner is installed from its own
lockfile; it is not a dependency of the site, builds, or Pages deployment.
The runner checks that every browser file has an explicit classification.
The isolated lock pairs Playwright 1.66.1 with Chromium 161.0.8219.4. In 149.0.7827.55, a two-document, zero-application-code fixture froze after native view-transition navigation with JavaScript both on and off; the identical fixture accepted real input in the pinned 161 shell. Keep browser and verifier upgrades paired. No browser flags disable native transitions.

From the repository root, build and serve `dist` at http://127.0.0.1:4321/
(no SPA fallback). Install this directory with `npm ci --prefix tests/ui/harness`
and run `node tests/ui/harness/node_modules/playwright-core/cli.js install chromium`.
Set `PLAYWRIGHT_MODULE` to the absolute path to that playwright-core directory,
`SEARCH_HEADLESS=1` and `BROWSER_HEADLESS=1`. An existing Chromium can instead
be selected with `CHROME_PATH`. Use `node tests/ui/harness/run.mjs required`.
For a second, strict diagnostic run use `node tests/ui/harness/run.mjs extended`.
Both commands exit non-zero on any failure. PR Validation also executes the extended group with full Chromium, not the headless shell, and reports any failures explicitly without blocking the required group. The extended checks are **not** a
passing PR gate or evidence of device/iOS/Windows IME support.

All 18 suites are required. For the four history-sensitive suites the required run
deliberately disables BFCache and asserts an actual cold pageshow. The extended
run instead requires a genuine restored page (pageshow.persisted === true).
Neither mode accepts the other's result or synthesizes a browser lifecycle event.

| Required scope | Evidence |
| --- | --- |
| headerReadingProgress, narrowShell, plotterRecovery, projectMediaNarrow | Cold Back/Forward, menus, history scroll, touch gallery, mobile image crops, theme restoration, no-JS fallback and keyboard modals |
| extremeNarrow | 40 route/viewport combinations at 178–430px; each menu link in keyboard sequence remains visible and Escape restores focus |
| qualityNavigation | Real hit-test on the second navigation in each paired locale route; rendered contrast, language ownership and horizontal containment in two themes and four widths |
| searchDialog, searchProgressiveEnhancement | Chromium IME with existing results, keyboard, retry, outside click, and real JS-disabled navigation |
| headerPaint | Six paused native transitions in desktop light and mobile dark; compare rendered header and body pixels against the settled frame |
| narrowNavigationFrames | 28 native transitions, first-frame invariance, 392 sampled frames and two native no-JS checks |
| diagramReader | Diagram Fit after rotation, native zoom and arrow pan, focus restoration and static source fallback |
| pageRails | Four cold history handoffs, 77 layouts; at most one eighth CSS pixel geometry tolerance, current Header silhouette |
| noteOutlineHistory, noteReadingOrder | Outline and reading return, accessible module focus and article containment |
| plotterIdentity, plotterPhoneScroll | Navigation geometry and scroll-driven drawing on phones |
| portfolioDiscovery, supportComparison | Native project/notes discovery and interactive diagram alternatives |

| Extended scope | Why not a blocking headless PR test yet |
| --- | --- |
| headerReadingProgress, narrowShell, plotterRecovery, projectMediaNarrow | Explicitly require successful native BFCache admission, not just a working history/navigation fallback. Cloud headless Chromium explicitly reported BackForwardCacheDisabledForDelegate; verify host admission in a full browser, not via a simulated pageshow. Retain those assertions. |
