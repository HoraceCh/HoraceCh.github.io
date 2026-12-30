# HC-331 — typed design fixtures (not a production reader)

These 30 synthetic fixtures are a **candidate** HC-331 design probe, not an approved v2 schema. They add no fields to live Markdown or Astro schema, and confer no publication rights. Reserved example.invalid addresses are inert and must not be navigated. They exercise proposed projectType, scoped license, version, relatedArticles, reproduction, and a small extension to evidence types. The alternative prior design has different license and reproduction shapes; a real and authorized HC-333 example must establish field needs before choosing either.

From a checkout of the pinned dev baseline or a descendant containing the baseline commit in history:
```sh
node --test tests/publication/projectContract.test.mjs
node tests/fixtures/projects/v2-design/probe.mjs .
```
The probe checks seven unchanged project records with the real Astro loader and managed-v1 reader; then exercises typed *post-parse* fixture values. Its allowlist and image inventory are synthetic. It is not raw YAML validation or an Admin v2 test. Deliver finalized v2 parsing, schema, media checks and publication integration only with HC-340/HC-333 accepted scope; keep original v1 fixtures unchanged. No cross-repository projection or auto-generated citations.
