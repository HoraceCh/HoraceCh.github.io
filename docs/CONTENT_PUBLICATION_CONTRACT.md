# Content Publication Contract

## Current Website Contract

The public Astro site consumes Project Markdown in `src/content/projects/**/*.{md,mdx}`, generated or hand-written Note Markdown in `src/content/notes/**/*.{md,mdx}`, and the optional `src/data/note-publication-overrides.json` artifact. These repository files are the publication inputs; the private Admin service is separate. The site builds static routes from the effective published sets. See [Administration System Architecture](./ADMIN_SYSTEM_ARCHITECTURE.md), [Administration System Implementation Plan](./ADMIN_SYSTEM_IMPLEMENTATION_PLAN.md), and [Obsidian Notes Sync](./OBSIDIAN_NOTES_SYNC.md) for Admin and sync boundaries.

## Project Markdown

Each Project requires an explicit lowercase kebab-case `id` (at most 64 characters), an explicit lowercase kebab-case `slug` (at most 80 characters), and a boolean `published`. The `id` is the stable administrative identity and homepage selection key; `slug` controls `/projects/<slug>/`. The filename is not either identity. Other frontmatter must pass `src/content.config.ts`; the Markdown body and unrelated frontmatter must be preserved by an Admin edit.

`published: false` excludes a Project from public listings, homepage selection, and static detail routes. A published Project gets a detail route. `visibility: hidden` removes it from the Project index and homepage selection but leaves its detail route available; `secondary` remains listed. `status` describes maturity and does not gate publication. `featured` does not by itself place a Project on the homepage. The current Home reads curated Project IDs from `src/data/home-v2.json.workIds` in `src/pages/index.astro` and passes them to `SelectedWorks.astro`. That component preserves the specified order; missing IDs fail its build, while unpublished or hidden IDs are omitted. Project listing order is `order`, newest `date`, then `slug`.

Duplicate IDs, slugs, or public routes fail Project model construction with `ProjectPublicationContractError`, as do missing or invalid required publication fields. An `id` must not be reused after deletion or archival. A published slug change is a migration requiring collision and reference review plus a redirect plan; until redirect support exists, the Admin must reject it or obtain a separately approved migration.

### Managed Project profile `horace-project-managed/v1`

W is actual Website document acceptance through the Project glob, Markdown processor and schema. A is the supported Admin reader target. M is document eligibility for the existing `project-publication-pr/v1` exact-token change. V1 sets M = A ⊆ W. Neither result authorizes an operation. Reject an unsupported snapshot as a whole. Keep authorization, approved path, exact head, no-op rejection, confirmation, provider, backup, lease and delivery checks independent. Change only the single published token, preserving comments, line endings, omitted fields and body bytes. Never reuse an ID or migrate an ID or slug through this operation. Repository content is public even when omitted from the site.

The loader uses the relative source filename as its internal store key so duplicate slugs reach the publication model. Neither this key nor the filename defines a public route or administrative identity. Check uniqueness across the entire collection, including unpublished files.

| Field | Managed v1 rule | Website behavior |
| --- | --- | --- |
| id, slug, published | Required as above. Exactly one top-level plain `published: true` or `published: false` token, optional trailing comment | Typed boolean, including explicit YAML bool tag |
| title | Required trimmed nonempty string ≤200, no C0/C1 controls or DEL | Required string |
| description, category | Required trimmed strings ≤4000, empty allowed | Required strings |
| date | Required trimmed scalar ≤4000, real Gregorian YYYY-MM-DD or that date plus T, HH:mm, optional :ss and fractional seconds, and Z or ±HH:mm. Hours 00–23, minutes and seconds 00–59. Validate the source date before coercion | Required coercible date. February 30 can roll into March |
| status | planned, in-progress, completed, archived | Default planned |
| portfolioArea | ai-workflow, robotics, mechanical-design, embodied-ai, knowledge-system, course-project, other | Default other |
| maturity | portfolio-ready, in-progress, learning-system, planned, archive | Default in-progress |
| visibility | public, secondary, hidden | Default public |
| role, timeframe, problem, contribution, outcome | Trimmed strings ≤4000 | Optional strings |
| order | Signed safe integer in decimal notation, including negative values | Optional number including fractions |
| stack, tools, tags | String sequences, each string ≤500 | Default empty arrays |
| featured | Boolean | Default false |
| images | Sequence of exact maps with required trimmed nonempty src ≤2000 and string alt ≤500 (empty for decoration). No string conversion, asset fetch or rewrite | Default empty array. Empty src passes W. Public ProjectMedia and PhotoSwipe remain separate |
| evidence | Sequence of exact maps with required trimmed nonempty label ≤500 and url ≤2000. Optional type is repository, demo, documentation, image, note or other | Default empty array, type defaults to other |
| links | Exact map with optional github and demo HTTP(S) URLs ≤2000 and optional trimmed nonempty notes ≤2000. No fetch | Default empty map. URL syntax permits other schemes |

Rows after date are optional. Defaults describe Website reads only. Lengths use JavaScript string units. Use UTF-8 Markdown with LF or CRLF, standalone `---` fences, a block root mapping and unique known string keys at every depth. Nested flow collections are allowed. Reject YAML errors, warnings, tags, aliases, anchors, merges and nonliteral booleans. Quote timestamp-like text outside date. Accept quoted dates and plain date scalars, including the unquoted calendar dates used by the current corpus. Reject unsupported representations without normalizing them. W strips unknown object keys and rejects duplicate YAML keys.

### Executable producer handoff

[Original V1.3 fixtures](../tests/fixtures/projects/v1/project-fixtures.json) retain SHA-256 `c03f31f0bb0313935c77a1028bd186528e0b1daf728c5ae60a871f32c1b690de`. Use the [adjudicated v1 matrix](../tests/fixtures/projects/v1/adjudicated.json) for A01, SHA-256 `82c68814019d1dca65905e3f29e7dddb25859a70340e0eea25a21fbf5c76f2e4`. Only the explanatory note and eight null Website expectations changed. Each case contains identical Markdown, actual W in `website` and targets in `adminReader` and `mutationDocumentEligible`.

Run `node --test tests/publication/projectContract.test.mjs` from the checkout. PR validation already runs this suite. It uses Astro sync in a disposable root with isolated inputs and the real Project loader, plus a test-only managed policy check. Never point it at untrusted executable source. The V1.3 policy checker compares evidence only. Record the exact clean Website commit, schema blob, version, matrix digest and per-ID W results after rerunning on that commit. A01 must bind both actual parser runs to that Website commit and digest before incompatible content activation. No Admin result is implied by producer tests. W01 delivery does not depend on A01 completion.

## Note Identity and Override Artifact

The Note publication key is the final generated slug used by `/notes/<slug>/`. The Website derives it from the content entry ID with `noteSlug`; the sync pipeline owns its upstream slug/permalink/filename rules. `sourcePath` is diagnostic provenance, not a retargeting key. A sync revision can support concurrency checks but is not a public identity.

`src/data/note-publication-overrides.json`, when present, contains `{ "formatVersion": 1, "records": [...] }`. Each record has a unique lowercase kebab-case `slug` and may set only `published`, `featured`, `homepageSlot`, `publicSummary`, `order`, or `visibility`. `homepageSlot` is `selected-work-01` through `selected-work-12` and must be unique across records. `publicSummary` is a trimmed string of 1–280 characters; `order` is an integer from 0–9999; `visibility` is `public`, `secondary`, or `hidden`. Records should be sorted by slug. Unknown fields and invalid values are errors. An absent artifact currently means no overrides.

The override layer cannot change Note body, title, canonical description, tags, hierarchy, collection, module, role, prerequisites, concepts, source path, assets, backlinks, or outline. The effective result is never written into generated Markdown. An exact slug match applies present override fields. Otherwise, `published` defaults to `!draft`, `featured` to generated `featured` or `false`, `publicSummary` to generated description or an empty string, `order` to generated order, and `visibility` to `public`.

An unpublished Note is excluded from public listings, homepage selection, static detail routes, and public backlink destinations. `visibility: hidden` leaves the route available but removes the Note from discovery; `secondary` remains discoverable but is not homepage eligible. The Note model retains `homepageSlot` validation, its eligible `homepage` set, and `selectHomepageNotes` for compatibility with override data. Eligibility in that retained set requires a published, public Note assigned a slot, ordered by slot. The current Home is Project-only: it does not consume Note slots, including `selected-work-03`, and setting a Note slot does not place a Note on Home. Other Note lists use their relevant order or recency comparator. These retained fields do not change Note publication, privacy, routability, or Admin admission rules.

## Validation Severity

| Condition | Website result |
| --- | --- |
| Project missing/invalid `id`, `slug`, or `published`; duplicate Project ID, slug, or route | Error; Project model construction fails |
| Malformed/unreadable Note override artifact; unsupported version; invalid or unknown artifact/record field; duplicate override slug or homepage slot | Error; Note model construction fails |
| Duplicate generated Note slug | Error; Note model construction fails |
| Override slug matching no current Note entry | Warning; record is not retargeted |
| Override records out of slug order | Warning; valid records still apply |
| Missing Note override artifact | Compatibility default; no overrides |

The parser returns structured Note issues for diagnostics; `createNotePublicationModel` rejects any issue with `severity: 'error'` before Astro consumers receive a model. Warnings remain in `model.issues` and do not block the build; consumers do not necessarily log them. Astro content schema errors also fail the build before these publication models run.

An orphaned `published: false` override is a publication risk: if a later sync changes the generated slug, the old override becomes orphaned and a new non-draft Note can default to published. The Website records an orphan warning in `model.issues`, never retargets the record, and does not fail its ordinary build. This is the accepted compatibility behavior; the Admin admission gate below is stricter.

## Branch and Validation Handoff

Admin content mutations are limited to an approved `src/content/projects/*.md` file or the single `src/data/note-publication-overrides.json` artifact; the Website loader also reads Project MDX. The Admin must preserve Project body and unrelated frontmatter, and must never edit Note Markdown, the sync script, or sync configuration. The sync script writes `<!-- Generated by scripts/sync-obsidian-notes.mjs from Obsidian Publish. Do not edit by hand. -->` as the first body line immediately after generated Note frontmatter. An unmarked hand-written Note must not be treated as generated. Ambiguous marker, filename ownership, or origin must stop an Admin write while preserving the file. Marker detection and generated-file ownership belong to `obsidian_notes_pipeline`.

Note assets under `astro-public/notes-assets/**` remain sync-owned derived output. The Admin may display missing, ambiguous, collision, or stale-asset diagnostics but must not upload, replace, rename, or delete Note assets. Future Project assets belong under `astro-public/project-assets/<project-id>/`; an Admin upload may write only inside the validated Project directory. It must reject path traversal, absolute paths, symlink escapes, hidden control files, and cross-Project replacement. Before asset upload is implemented, the owner must approve allowed MIME types and formats, detected file signatures, byte and image-dimension limits, filename normalization and collision handling, and an alt-text requirement for public references.

An Admin write must start from a current base revision and create a branch/PR for the exact file mutation. The Website matches overrides against all Note content entries, including hand-written Notes; that match alone does not establish Admin eligibility. Before accepting an Admin Note-publication mutation or its PR for publication, HC-16 must verify the exact target slug belongs to the current generated Note set, with generated ownership established from the sync marker immediately after frontmatter. An unknown target, orphan introduced by the mutation, changed generated slug or registry, or stale base must stop admission without retargeting; reload the current revision and revalidate. The absent override artifact is valid for ordinary Website builds and may be created as the canonical version 1 artifact only when the first approved Admin Note-publication mutation requires it.

The Admin must not merge on a stale validation result; it must check the validation outcome for the proposed commit. The handoff must identify the base and proposed commit, affected Project IDs or Note slugs, generated target evidence for Note mutations, command exit statuses, publication diagnostics, and affected route presence or absence. Merge, redirect, rollback, and production deployment are separate controlled steps, not effects of editing these files. HC-16 owns the Admin-side Project/Note write and validation handoff; this Website contract only defines the consumer behavior.

For a proposed Website branch, run from its checkout:

```sh
npm ci
npm run build
node --test "tests/**/*.test.mjs" "tests/**/*.test.ts"
git fetch origin main
git diff --check origin/main...HEAD
```

The PR validation workflow runs the first three commands on pull requests targeting `main` and on pushes to `main`/ `dev`; deployment requires a separate explicit manual request on `main` and the exact successful push-main CI artifact. The commit recorded by Pages must equal both the dispatch SHA and artifact SHA. Record the exact proposed commit, command exit statuses, Project and Note route presence/absence for affected slugs, and the PR validation result. A passing build demonstrates the current Website consumer checks, including error-severity rejection. It does not replace the stricter HC-16 admission check for generated Note ownership, current registry state, and stable Project identities and slugs.

## Offline Content Health projection (HC-311, RC2-DG2)

The sole handoff is a private local file named `content-health.v1.json`. No static route, download, site integration or deployment step is added. W02 remains disabled. This read-only scope cannot attest private continuity, transfer approval, deletion, completeness or orphan status.

### Trust inputs

Use audited committed code, the approved toolchain, full history, private OS temp and one writer. B is the **latest independently verified successful production Pages deployment**; R is the exact owner-reviewed clean tracked candidate (or the actual delivered commit in post-merge verification, where B can equal R). The PR CI test-merge, a branch name or a previous successful deploy is not a receipt. Do not precompute the next deployment identity.

**Two inputs with independent provenance.** A release authority outside the producer checks GitHub before each issuance: canonical repository, latest successful active deployment to `github-pages`, completed successful **deploy job** of the matching `.github/workflows/deploy.yml` main run, deployment ID, run ID, and identical deployed commit B and tree. Verify the candidate R/tree independently, the reviewed tool bytes, scope, public inventory and golden fixture. Missing/ambiguous links between run and deployment, drift, no independent authority or uncertain time: stop. A later Linear accounting error alone does not undo a confirmed successful Pages deploy.

That authority atomically provisions the single private, non-synced file `.horace-pages-authority/current.json` under the operator's OS account profile (not environment-provided HOME/USERPROFILE), **outside** the repository, generated-output directory and site. Protect its directory/file from other writers, links and environment redirection; use a controlled launcher/account, reliable clock, no Git or Node preload overrides. The authority, directory ACL (including inherited grants and ancestors) and clock must be independently verified on the target host; this CLI does not establish them. Unknown custody: do not provision or promote. The producer never creates this directory, writes trust decisions or selects an authority path from CLI. The operator obtains the SHA-256 of those exact receipt bytes from the separate owner-approved channel; **never compute the approval from the file presented for validation**. Removing/replacing the authority file or withdrawing approval invalidates the receipt. The CLI checks it before and after generation/verification; a validated offline instant does not establish continuous freshness. The operator must recheck the authoritative Pages state and approval immediately before promotion and revoke on any drift. If that workflow is unavailable, leave the handoff disabled.

Receipt encoding: UTF-8, compact JSON, the following string keys in exact order and one trailing LF. No unknown/duplicate fields, BOM or alternate formatting. Maximum 4 KiB. `checkedAt` records the actual independent freshness observation in UTC ISO format with milliseconds; validity is less than 15 minutes, never from a future instant. Renew/revoke via the independent authority, not by editing a timestamp locally.

| Keys in order | Meaning |
| --- | --- |
| `version`, `repository`, `environment`, `workflow`, `branch`, `status` | `w03-pages-receipt/v1`, `HoraceCh/HoraceCh.github.io`, `github-pages`, `.github/workflows/deploy.yml`, `main`, `latest-successful-deployment` |
| `deploymentId`, `runId` | Distinct fields for the verified GitHub deployment and corresponding run; positive decimal strings. |
| `baselineRevision`, `baselineTree`, `revision`, `candidateTree` | Exact lowercase Git object IDs for the B/R commit and tree pairs. B must be an ancestor of or equal to R. |
| `scope`, `fixtureSha256`, `checkedAt` | `verified-public-baseline`, digest of the unchanged golden fixture below, time of the external decision. |

The earlier fixed deployment proof string is deliberately no longer accepted. No network discovery, general trust service, new artifact fields or live Admin access are introduced.

The producer pins the complete Notes source and asset trees (including the manifest) and override blob. It builds B and R separately with Astro, using the same installed dependencies. An ephemeral collection probe writes a private projection outside its static output. Both builds must produce the canonical detail HTML for every eligible node. Notes come from discoverable and Projects from listed. Resolve existing outgoing backlinks and Note related slugs with the original models before filtering. Unknown, ambiguous, invalid, self or unresolved targets invalidate the export. Preserve all existing publication errors. Drop known ineligible endpoints and incident edges. Intersect typed nodes and edges by public route identity across revisions. No Project edges or inferred relationships.

### Closed bytes and receipt

Exactly these ordered keys are permitted. `version` is `horace-content-health/v1`, `scope` is `verified-public-baseline`, `baselineRevision` and `revision` are lowercase 40-hex B and R, then `nodes` and `edges`. Each node contains only kind (note or project) and canonical lowercase kebab slug. Each edge contains only kind (link or related), from and to (distinct included note:slug keys). Collapse repeated resolved links. Reject duplicate nodes, duplicate encoded edges, unknown fields, alternate encodings and invalid Unicode. Sort by (kind,slug) and (kind,from,to) ordinal UTF-8. Compact JSON.stringify, no BOM and one final LF. [Golden bytes](../tests/fixtures/content-health/v1/golden.json) use synthetic revisions and SHA-256 `a4597ba451470c96f6d1cdb746a66ce50247050a09298640c68493d00f87f11f`.

First generate and verify in an **empty private scratch directory** directly beneath the OS temp directory named `horace-health-` plus six alphanumeric characters. The CLI refuses generation into the promoted slot even for a valid receipt. In scratch, generation invalidates the previous result before trust checks. No links or concurrent writers. On failure or interruption reject the result; a surviving old file is not current trust. Keep the dedicated operator-home `.horace-content-health` slot untouched until a separately approved promotion.

```powershell
# B, R and receiptDigest come from the independent exact approval; dir is private scratch.
rtk proxy node tools/content-health.mjs generate $B $R $receiptDigest $dir
# trustedDigest is the independently verified ARTIFACT digest, not the receipt digest.
rtk proxy node tools/content-health.mjs verify $B $R $receiptDigest $dir $trustedDigest
```

Obtain `$trustedDigest` from the independent exact-revision receipt, never the untrusted file. Verify raw bytes before loading. Bind repo, B, R, deployment, inventory, schema, scope, fixture and artifact digests, independent QA and owner approval out of band. A02 must suppress cached results on missing file (missing), changed revision (stale), malformed data or integrity error (invalid), unavailable trust or unsupported contract (unknown). Never infer mutation authority. No Admin consumption before owner G2. Rebind after any change to the producer revision. Roll back by revoking the receipt and removing only the dedicated artifact. Keep real Notes transfer frozen.
