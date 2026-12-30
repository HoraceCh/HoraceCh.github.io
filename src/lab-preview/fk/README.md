# HC-341 synthetic FK dev fixture
This local experiment uses the established Lab layout and existing project navigation, but is not a published project. Production builds never inject this route, even if the developer flag is accidentally set. No content collection entry, homepage link, search index, public asset, or sitemap entry is added. The source remains public-safe; do not put private CAD, URLs, credentials, or unreleased project data here.

From a clean checkout on the development line with locked Node/npm:
```powershell
npm ci
$env:LAB_FK_PREVIEW = '1'
npm run dev -- --host 127.0.0.1
```
Open `/__lab-preview/fk/` at the printed local dev address. Use six joint sliders or keyboard. Click **Open 3D view** to load Three.js, drag the model to orbit or use arrow keys while the canvas is focused, then return to the drawing. The reset restores a study pose, not zero. Stop dev and clear the flag (`Remove-Item Env:LAB_FK_PREVIEW` in PowerShell).

Frame: +Z up, right-handed, local axes Z/Y/Y/X/Y/X; each joint rotates then translates in the rotated local frame; translation offsets (mm) are (0,0,120), (180,0,0), (160,0,0), (45,0,0), (40,0,0), (45,0,0). The tool orientation is shown by the colored axes. Zero pose TCP = (470,0,120) mm; shoulder -90 with others zero = (0,0,590) mm. Study pose (10,-76,69,15,40,30) degrees = (310.8,69.2,275.2) mm. All geometry and limits are illustrative. This is FK only: no actual robot data, inverse kinematics, dynamics, collision certification, or hardware control.

`node --test tests/lab/*.test.mjs` tests analytical pose, limits, independent vector-chain and route injection behavior. Optional `tests/lab/browser.py` uses a local opt-in dev server, Python Playwright, and Chromium (set CHROME to executable). It checks lazy requests, desktop 3D, 390px touch, reduced motion, disabled WebGL, renderer load failure and JS disabled. Three.js 0.188.0 is exact-pinned as a dev dependency (MIT). No model download or network service. A later public route requires separate HC-340 eligibility and approved publication; no implicit branch promotion or route activation.
