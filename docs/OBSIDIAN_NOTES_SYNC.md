# Obsidian Notes Sync 使用说明

本项目提供 `tools/sync-obsidian-notes.mjs`，用于把一个明确选择的 Obsidian Publish 文件夹同步到 Astro notes 内容集合。

这个脚本只会读取 `--source` 指定目录里的 Markdown 文件。`--vault` 不能作为发布来源，只能作为解析附件路径的辅助目录。脚本不会扫描整个 Obsidian vault 来发布 notes。

## 本地 Publish 文件夹工作流

复制仓库根目录的 `notes.publish.example.json` 为 `notes.publish.local.json`，并只在本机填写路径。该本地文件已被 `.gitignore` 忽略，不能提交。

当前本机约定为：`vaultRoot = F:/Obsidian/Baukasten_Nexus`，`publishSource = F:/Obsidian/Baukasten_Nexus/98 Publish`。Publish 文件夹位于 vault 中，但它是唯一的公开 Markdown 扫描范围；vaultRoot 只用于对单个 wikilink、图片、附件和相对路径进行解析。

`attachmentSearchPaths` 是相对于 `vaultRoot` 的附件目录列表，仅用于解析图片和附件（可递归查找文件），绝不会作为 Markdown 发布来源。推荐使用单个可移植根目录 `99 Settings/Reference`；它会覆盖当前的 C、Python、IR 图片子目录。对同名附件，脚本只在明确路径命中时选用；递归 basename 查找发现多个候选时会报告 `AMBIGUOUS_ASSET` 并在 strict 模式失败。

```powershell
npm run notes:publish:dry
npm run notes:publish
npm run notes:publish:strict
```

`notes:publish:dry` 不写入或删除文件。`notes:publish` 写入转换后的内容和必要附件。`notes:publish:strict` 会在 unresolved link、missing asset、slug conflict、frontmatter/schema warning 或其他 blocking warning 出现时失败。每次同步后运行 `npm run build`。

Publish 扫描会跳过以下内容并报告：以下划线开头的文件或文件夹、私有 / 草稿 / 模板命名的 Markdown 文件、`private` / `draft` / `template` 文件夹、frontmatter 不完整或 `publish` 值不明确的 note，以及 frontmatter 中 `publish: false` 的 note。若配置 `requireReadyFrontmatter: true`，只有显式 `publish: true` 的 note 会同步。

## 输出位置

默认输出：

- 转换后的 notes：`src/content/notes`
- 复制后的附件：`astro-public/notes-assets`

`astro-public/` 是 Astro 当前配置的 public directory，所以附件会以 `/notes-assets/...` 的 URL 在站点中访问。

## 推荐流程

先 dry-run，确认将要写入的文件和 warnings：

```powershell
npm.cmd run notes:sync:dry -- --source "D:\Path\To\Obsidian Publish" --vault "D:\Path\To\Obsidian Vault"
```

如果输出符合预期，再执行真实同步：

```powershell
npm.cmd run notes:sync -- --source "D:\Path\To\Obsidian Publish" --vault "D:\Path\To\Obsidian Vault"
```

同步后运行构建检查：

```powershell
npm.cmd run build
```

如果希望 warnings 导致命令失败，使用 strict 模式：

```powershell
npm.cmd run notes:sync:strict -- --source "D:\Path\To\Obsidian Publish" --vault "D:\Path\To\Obsidian Vault"
```

## 参数说明

`--source <path>`：Obsidian Publish 文件夹。只有这个目录里的 Markdown 文件会被发布。也可以用环境变量 `OBSIDIAN_PUBLISH_DIR` 提供。

`--target <publish-relative-path>`：只更新一个精确的 Publish 相对 Markdown 路径，例如 `Programming Languages/Python/python-print.md`。路径相对于 `--source`，不是 Vault；支持 Windows 和 POSIX 分隔符，不接受短标题、basename 猜测、绝对/驱动器路径、`..`、隐藏/私有/草稿/模板/控制文件或逃逸 source 的符号链接。目标必须存在且可发布；只允许一个 `--target`，禁止与 `--clean` 同用。

```powershell
npm.cmd run notes:publish:dry -- --target "Programming Languages/Python/python-print.md"
npm.cmd run notes:publish -- --target "Programming Languages/Python/python-print.md"
```

单篇模式仍读取完整 Publish 索引，以保留跨笔记链接、标题片段和 slug 唯一性判断，但只转换和写入目标。它使用独立的协调路径，按现有 manifest 中精确的 sourcePath 识别旧输出，不把单篇计划当成完整集合；保留其他 Notes、资产、manifest 条目和额外元数据。已有数组若遵循规范排序则继续使用同一排序；若为其他有效顺序，只在原位置替换目标条目，保留无关条目的相对顺序。slug 变化时，只移除 manifest 和frontmatter 之后第一行的生成标记共同确认归属的旧目标（没有 frontmatter 的独立标记不能建立归属），以及 manifest 登记在该旧 slug 下且不再使用的资产，不递归删除未登记文件。

目标模式在写入前拒绝损坏/冲突的 manifest、非目标所有的输出或资产、未标记的手写笔记和符号链接输出路径。若 manifest 缺失而已有生成 Notes 或资产，必须停止，不猜测或重建部分归属。全新空输出目录可由目标模式初始化。目标内容变化但 metadata、slug 和资产成员未变时，manifest 保持原字节；再次执行应无内容差异。dry-run 不写入或删除任何文件。所有目标归属判断通过后才开始写入；它不提供并发写入锁，运行时必须维持单写者。

`--vault <path>`：可选的 Obsidian vault 根目录。只用于辅助查找被引用的附件；不要把它当作发布来源。

`--out <path>`：转换后 notes 的输出目录。默认是 `src/content/notes`。

`--assets <path>`：附件输出目录。默认是 `astro-public/notes-assets`。

`--dry-run`：只打印计划动作和 warnings，不写入、不删除、不复制、不修改任何文件。

`--clean`：同步前清理脚本之前生成的 notes 和附件。清理范围只限配置的 `--out` 和 `--assets` 目录；不会触碰 Obsidian source、vault、Astro 页面、布局或网站设计。

`--strict`：如果出现 warnings，以非零状态码结束，适合 CI 或发布前检查。

## 会转换的内容

- `[[Note Name]]` 转成 `/notes/[slug]/` 链接。
- `[[Note Name|Alias]]` 保留显示文本，链接到对应 note。
- `![[image.png]]` 和 Markdown 图片会复制附件到 `astro-public/notes-assets/[note-slug]/`。
- 附件查找会优先保持原有顺序：note 同级、Publish 文件夹、常见附件目录，然后在 `--vault` 中查找。额外支持 vault 下的集中图片目录：`99 Settings/Reference/C Images` 和 `99 Settings/Reference/Python Images`。
- 如果同一篇 note 中两个不同来源的附件清理后会写到同一个输出文件名，脚本会保留第一个输出路径，并给后续冲突文件追加来自源路径的短后缀，避免静默覆盖。
- Obsidian callout 会转换成普通 Markdown blockquote。
- `==highlight==` 会转换成 `<mark>highlight</mark>`。
- 代码围栏的语言标记会做确定性规范化，不修改代码内容或额外 metadata：`C` / `c语言` -> `c`，`Python` / `py` -> `python`，`Cpp` / `C++` / `cpp` -> `cpp`，`SHELL` / `Shell` -> `shell`，`bash` -> `bash`，`OUTPUT` / `output` / `txt` -> `text`。
- Dataview / DataviewJS 代码块会被移除，并输出 warning。
- 缺失或不符合 Astro notes schema 的 frontmatter 会被规范化。

## Warnings 需要处理什么

`unresolved wiki link`：wiki link 没有在 `--source` 的 Markdown 文件中找到对应 note。确认目标 note 是否应该放进 Publish 文件夹，或者改成普通外部链接。

`missing asset`：引用的附件找不到。确认附件是否在 Publish 文件夹、note 同级目录、常见附件目录，或 `--vault` 里。

`asset-collision`：两个不同来源的附件会写入同一个清理后的输出文件名。脚本会为后续文件追加短后缀并在 dry-run 中报告映射结果。

`removed Dataview block`：Dataview 内容不会发布。需要公开展示的内容应改成普通 Markdown。

`skipped existing file`：输出目录里已有同名文件，但不是此脚本生成的文件。脚本会跳过它，避免覆盖手写内容。

## 安全边界

- 不要把整个 Obsidian vault 传给 `--source`。
- `--source` 是唯一会被扫描并发布 Markdown 的目录。
- `--vault` 不会被扫描成公开 notes。
- 脚本不会在 Obsidian vault 内创建、修改或删除文件。
- `--dry-run` 不会产生任何文件系统改动。
- `--clean` 只清理配置的输出 notes 目录和附件目录中由脚本生成的内容。
- 脚本不会修改 Obsidian source、vault、Astro 页面、布局或现有设计。

## Private Notes admission before public object creation (W02)

**Publication hold.** This repository has local generation commands, PR validation and a main-branch Pages workflow. It has no admitted Notes uploader, trusted continuity service or human review signer. The local guard in [notes-admission.mjs](../tools/notes-admission.mjs) ends at a simulated provider boundary. Never send private candidates to a public Git remote for validation. Manual Git pushes, web edits, other clients, Admin and direct provider API calls do not pass through this module. CI runs too late to prevent disclosure.

The [ordinary v1 consumer](CONTENT_PUBLICATION_CONTRACT.md) still defaults to an empty override set when the artifact is absent. A non-draft rename can lose a negative override. Public assets are copied independently of route eligibility. A successful sync, strict check or build grants no publication authority.

### Local contract and trust boundary

1. A trusted host calls `withPrivateNotesStage({ publicKey, readHead, readDecision }, work)` in a private, exclusive environment with an OS-private temporary directory outside all checkouts. Only synthetic tests are admitted here. The host must supply a pinned Ed25519 public key and **synchronous live** lookups from outside the candidate. No candidate-provided key, local registry, cached receipt or self-asserted identity is trusted. An unavailable authority must fail closed.
2. Stage complete base and candidate Notes bundles in the two fresh directories. Each contains only the full flat Markdown collection, full Notes assets tree including its sync manifest, and the v1 override artifact at repository-relative paths. Use the exact verified Git base. The live `readHead()` result must contain `revision` and an independently computed `inventoryDigest` of the complete Notes bundle at that revision. Hash UTF-8 JSON without whitespace of `[path, lowercase SHA-256 of raw bytes]` pairs sorted by slash-separated path in JavaScript ordinal order. Dry-run and strictly validate the explicit source before generating privately. A target sync still requires the entire resulting bundle. Do not include source trees, Git metadata, build outputs or review material.
3. `review()` returns sensitive local inventory and changed paths. Keep those private. Its subject binds a per-stage nonce, revision and SHA-256 of each ordered inventory of relative paths and byte hashes. Validate both complete inventories against independent base and intended batch evidence, including every asset, generated marker, source instance, negative override, manifest and unexpected file. Inspect actual private HTML, search output and static assets. The local gate permits only existing routable generated body and existing asset updates. It rejects changes to membership, frontmatter, hand-written files, manifest or overrides, and rejects orphan overrides. Unsupported cases require separate review.
4. The trusted authority must establish uninterrupted instance history for **every** generated slug, including deletion and recreation between snapshots. Paths, titles, slugs, current bytes and manifest entries alone cannot prove it. The signed JSON payload binds the subject, complete batch assertion, exact ordered planned changes, unique matching base and candidate instance identifiers, continuity, passing validation evidence digest, human reviewer, approval and expiry in Unix milliseconds. See the [executable synthetic example](../tests/publication/notesAdmission.test.mjs). Without independent evidence the signer must refuse. This module checks the signed decision and cannot itself establish human identity, completeness of upstream inputs or intervening history.
5. `arm(validationDigest)` compares the signed validation digest with the independent digest for the first reviewed subject, checks the live decision and returns a one-use synchronous handoff. Immediately before the first possible object creation it rescans both directories, rechecks head, signature, expiry and unchanged review, then passes only validated changed bytes and the expected base. The callback must never reopen paths or enqueue an unchecked later write. Any future provider must enforce a current base and revocation at its own boundary. No such provider is enabled here.

Run `node --test tests/publication/notesAdmission.test.mjs` on the pinned toolchain. The tests use disposable sources, actual full and targeted sync, a synthetic Astro route with the Website publication model, Pagefind and a counting callback. The normal production build and full suite cover the unchanged site.

### Integrated private rehearsal

`rehearseNotesSync(host)` is the full-batch rehearsal entry point. It only accepts captured file bytes in two Maps, never a source or Vault path. The caller supplies the independently pinned base through `readHead`, plus `plan.sourceDigest` and `plan.candidateDigest` using the same inventory encoding as the base. Materialize the expected plan independently. Do not approve observed output merely because it exists.

The coordinator checks base ownership before sync, creates independent private copies and runs the real sync CLI with `--complete-batch --strict` first in dry-run mode and then in write mode. This opt-in mode requires an explicit ready flag on every source Note and rejects skipped inputs. Both executions are isolated from the public checkout. A failed strict run may already have written private files. The entire temporary stage is discarded.

The trusted validator inspects the private projection and returns a passing result with nonempty evidence bytes. The coordinator hashes the reviewed subject, source inventory and evidence digest together, requests independent review and rechecks the signed validation digest at authorization and handoff. The simulator returns only a file count, validation digest and simulation status. It has no remote destination. Tests run the real Astro and Pagefind projection with synthetic inputs. A live source of verified instance history, an authorized reviewer service, a protected host and a concurrency-safe provider are still missing. Keep actual delivery frozen.

### Controlled transfer adapter (disabled in production)

`submitNotesSync(host, provider)` shares the full private sync and validation above. It has no CLI, credential, endpoint client or production caller. The ordinary Publish commands generate local files. A Git push may disclose a pack before ref acceptance. A provider blob upload can disclose bytes before a commit. Never use either as a validation step.

The proposed Windows host must run audited code in an isolated account with private, non-synced temporary storage and a persistent ACL-protected claim directory outside staging and all checkouts. No untrusted plugins, shared writers, candidate code execution or secrets in the validator. Pin independent Ed25519 keys outside the bundle. Load the complete base inventory from the verified revision. Resolve the fixed Website repository and a pre-existing dedicated `codex/notes-*` branch pinned by the host. Both that branch (`readHead`) and protected main (`readMain`) must match the approved revision. No branch creation. No deployment.

1. The identity custodian independently checks uninterrupted per-instance history against the trusted base, captured source, candidate and every generated slug. The existing manifest has paths and slugs but no such history. Missing intervals, replacement, rename or ambiguous reuse require a freeze and owner reconciliation. Never bootstrap trust from path matches. Return a live signed JSON payload with context = SHA-256 of UTF-8 JSON.stringify of the supplied purpose in insertion order, expiresAt (epoch ms) and the same ordered identities as the review. Recheck the same proof and its revocation state on every read. A signature cannot establish that the underlying history is true.
2. Human review must inspect exact private diffs, continuity, destination, evidence and assets. Independently recompute validationDigest over {subject,sourceDigest,evidence,binding}, where evidence is SHA-256 of validation bytes and binding includes notes-transfer/v1, repository, branch, subject, source digest, revision, base and candidate inventory hashes and continuity proof digest. Rehearsal decisions are ineligible. A revoked decision must disappear from live reads. Unknown time, authority or freshness fails closed.
3. Atomically create a directory named for the base SHA before final checks. Only one cooperating process using this persistent directory can proceed per base. Never rotate directories to retry. Recheck inventory, proofs, heads and decision, then call synchronous postGraphQL exactly once with the serialized createCommitOnBranch request. This invocation is the first possible public write. The host must send those exact bytes immediately to GitHub with no queue, logging, fallback or retries. Only reviewed replacements are encoded. No manifest, override, source, claim or approval upload.
4. GitHub [CreateCommitOnBranchInput](https://github.com/octokit/graphql-schema/blob/main/schema.graphql) specifies expectedHeadOid for the target branch. This does not lock main, prevent ABA, attest revocation at server time or prove that rejected requests create no objects. A local denial has zero attempts. A transport failure or server conflict after dispatch is an attempted write with unknown outcome. Check the returned commit, parent, exact remote diff and branch independently before recording any private acceptance receipt. No successful response alone authorizes W03.
5. Keep the claim across crashes, denials after reservation, response loss and success. Stop the writer, revoke approval, retain the last verified base and negative overrides, reconcile provider history and any exposure privately. Only after explicit owner resolution may the custodian retire a claim and require an entirely fresh nonce, proof and review. Never replay. Manual Git, API, web and other machines remain outside this exclusion. Keep publication frozen until actual custody, isolation, transport and concurrency assumptions are approved and verified.

### Failure and rollback

Revoke the decision, disable handoff, retain the last verified base and negative overrides, and discard the private stage. Reconcile identity and the entire intended batch before fresh validation and human review. If the guard is unavailable or reverted, keep delivery frozen. Never fall back to manual upload. A provider error after invocation has unknown outcome and requires reconciliation before any retry.
