# HoraceCh Agent Workflow

[AGENTS.md](../AGENTS.md) defines normal local authority; [HORACEOS.md](HORACEOS.md) locates affected contracts.

## Three-tier iteration trial

**Trial and owner review checkpoint:** the trial begins only when the policy is separately authorized and actually adopted on protected `main`. Review seven calendar days after the adoption date (Beijing time); for example, adoption on 2026-12-27 gives a 2027-01-03 review. A local draft, PR or passing CI is not adoption and does not start the clock. Preserve the prior procedure below verbatim as nonoperative history during the adopted trial; it is not a second set of steps. On the review date, compare outcomes and ask the owner to retain, amend, extend or revert the trial. If review is delayed, the trial grants no extra authority beyond explicitly authorized scope; maintain all protections and continue only authorized safe work. No historical policy text is deleted automatically. Remove it only if the owner explicitly determines the trial is stable and authorizes removal.

<!-- NONOPERATIVE HISTORICAL POLICY: preceding operating flow, retained verbatim for review and rollback. It does not impose extra iteration steps during the trial.

## Operating flow

1. Identify the authorized outcome, affected source/contract, protected behavior and acceptance criteria.
2. Let one root writer make the necessary adjacent Website implementation/test edits, reading context on demand.
3. Run behavior-matched checks; report outcome, material evidence, risks and blockers.
4. Obtain separate authorization for external delivery or protected-domain changes outside the task.

-->

### Classify the change, not the project

At task entry, identify one observable outcome, its likely affected paths/behavior and protected invariants. Reclassify against the real diff and public artifact before requesting delivery; an ambiguous or mixed change takes the higher tier. File paths locate likely risks but never prove isolation. Splitting a task is useful only if independently reviewable and reversible; splitting must not bypass a gate.

| Tier | Eligible scope and exclusions | Evidence before handoff |
| --- | --- | --- |
| T1 · Fast iteration | Public-only presentation and owner-authorized public copy, e.g. a Home/About component or local CSS. No private/Vault input, new public visibility or claims, routing/identity/schema/build/dependency/SEO semantics, global security/privacy, major-library adoption, evidence-gated design candidate acceptance or protected-surface behavior changes. Prefer a separate, reversible preview using already public/synthetic inputs; no new public preview deployment without authorization. | Root reviews the diff; check affected behavior, visual responsive/theme, accessibility and reduced-motion cases as applicable. Run the relevant automated tests and `npm run build` for source/build changes. Share a concise screenshot/demo or observable evidence when useful. No specialist is required for ordinary local work; existing design-authority exceptions and formal release review still apply. |
| T2 · Engineering iteration | Public-only computation/rendering or shared runtime changes, search indexing, SEO at the existing origin, build or package/dependency changes. If visibility, trust, permission, private input, a contract or the production/domain boundary changes, use T3. A dependency/change outside existing authority requires explicit approval. | Establish affected invariants first (for example URLs, published source set, inclusion in search, rendering semantics and resource loading). Run targeted automated/regression checks and a complete build for source/build changes. Use independent delta review when risk, novelty, shared reach or evidence requires semantic judgment. Keep required independent review for formal release decisions and any explicit evidence-gated work. |
| T3 · Controlled iteration | Private Vault/data access; publication membership, visibility, identity/slugs or generated ownership; actual publishing; cross-repository changes or contracts; credentials/auth, privacy/security, governance/authority, production activation, deployment infrastructure or domain migration. | Retain the relevant existing contract, admission, per-boundary permission, independent review, exact-candidate/release/production evidence and rollback requirements. A successful preview or CI run is not publication, runtime-trust or production acceptance. Do not share private material even in a Draft PR or public preview. |

A T1 or T2 implementation lane does not convert a later production deployment or other protected action into a local change. Preserve the current release authority and applicable T3 requirements.

### One deliverable, one writer

1. Agree the bounded outcome and tier; use the existing Website-local authority for necessary adjacent edits. Start observable preview feedback early, not a second planning project. Use one root writer and consult a specialist only when the assigned risk/authority requires it or expertise would materially help.
2. Keep one coherent reversible stage and candidate. Group related changes with compatible risk; do not delay an independent low-risk deliverable simply to accumulate unrelated work. Respect any owner-approved combined release order.
3. Run behavior-matched checks during development. Keep the mandatory PR CI unchanged. Reuse evidence for the same exact candidate, verified base and unchanged acceptance scope; on change, independently recheck the affected delta and any invalidated gates, not the entire planning history. Do not reuse stale CI or unsupported release evidence.
4. For external delivery, the owner may explicitly authorize the named stage's commit, push and PR in one grant identifying the scope, repository and destination. Do not stop for repeated approval of actions that grant actually covers. Ask before any omitted external action, scope expansion or protected-boundary change; no standing grant is inferred. Preserve protected main, required PR validation and explicit owner merge/deploy authorization. This procedure does not cancel a separate approved release gate, publication freeze or cross-project dependency.
5. Keep feedback proportional: outcome, reproducible evidence, unverified risks and the next action. Use existing issue/PR notes, not a new reporting system, to record the first usable preview time, time from successful current-candidate CI to the delivery decision, and any regression/rollback or boundary incident. Compare these at the trial checkpoint; do not claim unmeasured time savings.

Current release and protected-domain procedures remain in force. The iteration labels describe process risk, not the existing model-routing capability levels. They do not modify router or specialist authority, required review modes, or project publication rules.

Consult specialists when ambiguity, risk or expertise warrants it. Ownership labels do not require root to hand off routine multi-file work. Delegated agents retain their assigned scope/sandbox; only root delegates. Preserve depth one, jobs within 30 minutes, the current three-agent cap and one retained-diff writer. Parallel investigation is read-only.

## Available specialists

| Role | Responsibility when consulted |
| --- | --- |
| `project_architect` | Read-only architecture, migration, IA and authority/routing decisions |
| `obsidian_notes_pipeline` | Sync, schema, generated ownership, assets and publication/privacy |
| `design_system_curator` | Read-only visual direction, candidate evidence and specs |
| `content_ia_editor` | Factual copy, claims and IA |
| `frontend_implementer` | Scoped Astro/UI implementation from a clear request or accepted spec |
| `qa_build_reviewer` | Independent risk review or release-readiness assessment; read-only for source |

These are the six current roles, not a required sequence. Deliberate specialist/model routing uses [Agent Routing](CODEX_AGENT_ROUTING.md) and [Model Usage](CODEX_MODEL_USAGE.md), including Registry/attestation gates; ordinary root work needs no model-routing classification or envelope.

## Validation and reporting

- Source/build changes: `npm run build` and affected tests.
- UI: relevant v3 criteria and practical rendered responsive/theme/accessibility/reduced-motion checks.
- Pipeline: supplied-source `npm run notes:sync:dry` when available, affected strict/publication checks and build after writes or source/schema changes. Never widen discovery to the private vault.
- Governance: `npm run rules:validate`, affected routing/validator tests, diff/link/format checks; use repository Node/npm and Python 3.11+.
- Material events: existing [maintenance policy](../.agents/rules/maintenance-logging.md).

Independent semantic review follows risk, not file count; authority/security/publication changes and release decisions require it. Mechanical checks cannot replace that judgment or grant release permission. For actual readiness assessment, use `qa_build_reviewer` with `website-release-gate`; [review modes](CODEX_AGENT_ROUTING.md#qa-gate) retain their verdicts. A required unverified build is `BLOCKED: build not verified`.

Reports are proportional: outcome, evidence, risks/blockers and next action. Existing Skills retain their bounded procedures when invoked; ordinary root work has no fixed report template.
