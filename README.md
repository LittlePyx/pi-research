# Pi Research

Pi Research is a bilingual AI research companion for continuous paper discovery, personalized screening, research-map growth, and evidence-grounded learning paths.

## What it does

- Scans three horizons: the latest 14 days, 6 months, and 5 years.
- Discovers papers through priority journals, Crossref, arXiv, DataCite's arXiv DOI metadata, OpenAlex, Semantic Scholar, and citation frontiers.
- Uses persistent coverage ledgers so recurring scans explore new queries, venues, pages, and graph branches.
- Uses DeepSeek Pro to reject non-papers, judge user-specific relevance, and write bilingual paper briefs and reading rationales.
- Uses one cached DeepSeek Pro query plan per research space and day, with focused, balanced, and open exploration modes.
- Separates explicit user preferences from evidence-based Pi inferences, applies time decay, and lets users disable inferred signals.
- Records concrete accept/reject reasons so later screening can learn methods, questions, scope boundaries, and known-work duplication.
- Preserves unseen, snoozed, accepted, saved, and dismissed papers in an isolated anonymous research workspace.
- Incrementally grows direction maps, records daily route changes from newly accepted evidence, and builds paper networks and personalized learning paths from real papers.
- Reports seven-day discovery yield, user acceptance, review volume, and AI token usage inside the scan details.
- Imports only user-approved public research materials; raw uploaded text is not retained.

## Workspace access and recovery

New visitors create their own research space; sample spaces live in Demo. Existing spaces keep their original IDs and ownership namespace. Loading spaces never seeds or deletes research data.

Under **Manage workspaces → Access & recovery**, sign in through the site's existing ChatGPT sign-in service and confirm connecting the current browser workspace. The account connection points to the existing workspace; it does not copy or merge spaces, papers, notes, routes or memories. A new device signed in with the same connected account can recover that workspace. A browser with different saved spaces requires an explicit switch, and its original workspace remains accessible through the return option while its browser identity is retained.

Browser-only use and legacy browser identities remain compatible; connecting an account does not revoke other pre-existing browser access. Connected browser sessions use protected cookies and require the matching platform account after sign-out. Model keys and unsaved drafts do not transfer across devices. Library exports remain separate paper/note backups. If the original browser identity was already cleared before an account connection was made, a space link alone cannot recover access.

Local identity tests use isolated Worker/D1 databases and fixture platform headers. The hosted sign-in redirect is owned by Sites; local previews do not provide that authentication service.

## Release and recovery

Keep the main branch and the deployed Site on the same Git commit. Check the active Site version and its source commit before starting a release. Fetch both histories and reconcile any divergence on an integration branch. Preserve unfinished workspace edits separately. Publish the tested commit to the existing Site, retain its identity, audience and database bindings, and compare the active source SHA with main after deployment.

Use an isolated Worker and D1 for migration and write tests. Run `npm run typecheck`, `npm test`, `npm run test:discovery` and the relevant browser regressions. The upgrade test in `tests/upgrade-data-retention.test.mjs` checks existing records and relationships across schema changes. Record the prior deployable version before publishing. For code-only rollbacks, redeploy that version against the existing database after checking schema compatibility. Never replace production records with local fixtures.

## Local development

Requirements: Node.js `>=22.13.0`.

```bash
npm install
npm run dev
```

The application needs a D1 binding named `DB`. For interactive use, open the AI model status in the webpage and paste a DeepSeek API key there. Pi verifies the key and stores it only in a protected, `HttpOnly` browser cookie; it is never written to D1 or exposed back to page JavaScript. The cookie is limited to `/api`, uses `SameSite=Strict`, and expires after 30 days. A hosted `DEEPSEEK_API_KEY` secret remains optional for unattended scheduled scans that run without a user's browser session. Never commit API keys.

During active product development, set `PI_DEVELOPMENT_UNBOUNDED=1` to remove total route, evidence-gap, model-analysis, and local Semantic Scholar usage caps. Transient work continues from durable checkpoints without a maximum attempt count. Provider backoff, request timeouts, single-flight leases, per-pass batch sizes, and final recommendation quality gates remain active.

## Route collections, library graph, and email subscriptions

Route backbones remain small, curated sets. The related-literature panel reads the entire current-space library with pagination: current audited abstract relevance is used when available, conservative unreviewed title/abstract keyword matches are labelled as such, and users can add method, background, related-work, or evidence-to-examine categories. These memberships never accept a recommendation or promote formal route evidence. User exclusions and deactivated route nodes do not reappear as automatic matches.

The graph's primary explorer accepts any owned library paper as its starting point, including unreviewed papers. Queries store provider-backed references/citations separately from route membership. DOI, arXiv, and Semantic Scholar identifiers are supported; missing identifiers, pending queries, partial pages, empty source responses, and source errors are distinct states. Each query reads at most 50 references and 50 citations, retains progress, and stops at 400 relationships. This is a bounded source lookup, not proof of complete academic coverage. Existing route graph tools remain under a labelled secondary disclosure; direct, intermediate, and unrelated citation scopes are separate.

Background research maintenance now runs on existing non-visit scheduler ticks. Eligible spaces rotate by their last attempt, alternating citation lookup and route relevance review. A pass queries one paper or reviews up to four library papers against one route; route selection rotates too. Paused spaces and those outside the existing seven-day activity window are excluded. Successful citation lookups become eligible for refresh after seven days; partial pages continue sooner, with provider cooldowns preserved. No browser visit is needed, and the eligibility timestamp is not a completion guarantee.

Route review reuses the two-call abstract relevance audit, saves exact quotes and limitations, and examines the whole library over successive batches instead of requiring keyword overlap. Manual memberships and exclusions remain separate. Changed paper identity, title, abstract, or route title invalidates the saved projection; the atomic save checks sources, exclusions, pause state and lease ownership again. These relevance judgments never promote formal evidence or alter reading progress. Today, route overview/materials and the graph report actual coverage and recent work; current content remains visible while refreshing. Existing intelligence, evolution and route repair lanes now rotate instead of always preferring intelligence. Full semantic claim graphs, adaptive prerequisite DAGs and browser end-to-end acceptance remain separate outstanding work.

Daily mail is opt-in per research space. The Today page collects a recipient address, sends a six-digit verification code, and requires confirmation before enabling. Default delivery is **10:00 Asia/Shanghai**; users can edit the time or pause. The existing website scheduler checks due subscriptions, so sending may occur after the chosen minute. No Codex automation is created or resumed.

Before enabling production mail, a site administrator must set `RESEND_API_KEY` and `EMAIL_FROM` (a sender on a verified domain), and optionally `EMAIL_SITE_URL`. Keys belong only in server runtime secrets, never user forms. The UI reports an unconfigured service and disables verification/subscription rather than claiming success. See [Resend sender requirements](https://www.resend.com/docs/api-reference/errors) and [idempotency](https://resend.com/docs/dashboard/emails/idempotency-keys).

Mail contains that date's saved brief papers only when their recommendation evidence is verified; otherwise it honestly reports that the digest is not ready. It does not generate model content or substitute old daily papers. Durable daily delivery rows, leases, an immutable payload and provider idempotency keys protect concurrent/retry delivery. Retries stop before the provider's 24-hour idempotency expiry. “Sent” means accepted by the mail service, not proof of inbox delivery. Unsubscribe GET shows a confirmation page; POST (including one-click mail-client requests) disables sending.

## Comparison workflow pilot

The live Library can start a comparison directly from search results. Expand **Choose papers to compare**, select the owning research route, enter a focused question, and select two or three eligible papers across result pages. The tray rechecks source eligibility before continuing. Search, filters, pagination and the route are retained in the return URL; paper choices and question drafts are stored separately per user, workspace and route in the current tab. Explicitly cleared questions stay empty. Saved comparisons and unsubmitted judgment drafts keep their own version identities. Demo continues to use its existing preset comparisons.

Ready comparisons lead with the reviewed abstract comparison, the user's judgment and unresolved questions. Processing records and judgment editing are secondary disclosures; unsaved edits and available local drafts remain explicit. Research-check completion counts only research steps; optional supporting learning has its own status and saved entries remain compatible. Finishing the last research check does not start learning automatically. Opening evidence adds one browser-history entry; paper and dimension switches replace that entry. Back closes the inspector and restores its original trigger, including after refresh. Direct evidence links close in place unless a same-workbook opening entry is available.

The comparison uses one set of evidence cells and return anchors for both layouts. Narrow reading areas show dimension cards with each paper's identity and complete statement; wider areas show a table with sticky headers. The overview and open-question area share the next research-check selector and open that exact task. Pending comparison drafts or unsaved notes must be resolved first. The inspector presents the current cell statement, its check goal, corresponding abstract quotes and evidence scope; the full research question and overall comparison boundary are expandable. Paper or dimension switches preserve their separate notes.

Judgment and unresolved-question editing share one editor inside the overview. Optional artifact `links` associate a local task and target field with its saved text snapshot, artifact revision and reviewed evidence IDs. New links are checked against durable practice results; later practice revisions retain the linked snapshot and prompt for an explicit update. Association and removal do not rewrite judgment prose. Legacy records remain readable without migration, and old save clients preserve existing links when omitting that field. Dimension navigation uses the pinned workbook URL with replace-history updates, keeping reading return and evidence-inspector focus separate.

The tray names the route and question and separates selection input, a local comparison draft, and an existing comparison record. An owner-scoped read-only intent lookup distinguishes an exact existing question/source set from a new comparison; entering or resuming never generates content. Resume opens the recorded version and preserves separate local inputs. Comparison navigation state lives in `use-comparison-workspace`, scoped continuation reads in `use-comparison-task`, and reading position in `use-library-return`. The library keeps question editing collapsed by default and shows the current result range. Reading return waits for its result page, restores the paper anchor and keyboard focus, and survives a refresh in the same tab. Priority ranking no longer moves a paper solely because it was opened.

Browser regression runs the built Worker with an isolated D1 database and deterministic model replies using two public paper abstracts. It tests desktop and mobile search, pagination, exact selection, reading/return, refresh recovery, route changes, dropped requests, provider cooldown and concurrent saves. These replies exercise the workflow; they are not a new live academic quality evaluation. With Node 24, run `npm run build`, `npx playwright install chromium --only-shell`, then `npm run test:browser`. Reports, screenshots and failed-run traces are written under `outputs/browser-acceptance/`. CI runs this suite after its deterministic checks; no production credentials or external model calls are required.

Paper comparison offers an opt-in, one-correction workflow using LangGraph.js. Existing comparisons keep their original identities and remain in history. Current baselines append `:evidence-v8`; field-correction trials append `:revision-v8`. Selection lookup prefers these versions, then falls back to matching retained older versions and the original baseline. No prior rejection or correction count is reset in place. Rejected comparisons show field-specific review reasons and links to the relevant source papers.

The graph routes through draft, batched independent review, optional correction and a final publication gate. It collects a complete review before deciding whether a correction is justified. Only explicitly repairable issues enter the correction branch; an evidence gap stops it. One successful correction is allowed, followed by a new review of **every** field. A second rejection stops the run. Corrections are field patches: server-generated target IDs permit changes only to failed bilingual field groups. Approved fields, dimension/paper identities and step order are preserved exactly. Extra targets, full rewrites, missing/duplicate patches and dangling dependent references are rejected atomically without consuming the committed correction allowance.

New drafts use `anchors-v2`: the server slices exact abstract spans into a stable quote catalog and supplies short paper keys. Each cell selects 1–4 `quoteIds` from the same paper instead of copying quotations and UUIDs. The server resolves them to individually located original passages in `quotes`; `quote` retains the first passage for older consumers. The UI displays each passage separately, never as a fabricated stitched quotation. Every passage is checked (including secondary ones); unknown, duplicate or cross-paper IDs are invalid. Catalogs are reconstructed from the current source snapshot under the existing revision/lease guards. Legacy single-quote content remains readable without changing its saved fields.

Review explicitly checks every cell clause against **that cell's selected passages, collectively**, rather than approving it because another unselected abstract sentence contains the fact. Each passage remains limited to 1,200 characters; contiguous context windows are available when useful. Cell corrections receive their current citation IDs and may add missing passages or narrow wording while preserving all approved field groups. Reader-facing P1/P2/P3 labels use the same source order as generation. Draft/correction recovery hints are scoped to their stage and cannot tell an independent reviewer to return patches. Concrete patch-value objects illustrate the exact allowed keys. A researcher-supplied focus is passed alone as the generation/review question; route background remains in revision identity and source ranking. New generation and correction instructions must use the displayed dimension-row/paper-column layout, with common reversed-layout instructions rejected.

Each HTTP advance performs at most one model call. The existing D1 workbook row is the authoritative domain checkpoint; a new graph invocation rehydrates its draft, checks and correction count. Saves retain the existing owner, source revision and lease-token guards. This pilot does **not** use a native LangGraph checkpointer, a background graph server or an in-memory saver for durability. A crashed invocation can require its unfinished model call again after lease expiry; previously committed batches are not repeated. Successful-response token usage remains recorded by the existing application accounting.

Only `@langchain/langgraph` and its required `@langchain/core` dependency are added. Model calls continue through the existing direct DeepSeek adapter; the LangChain agent framework, generic ReAct tool loop, and external tracing services are not enabled. Monitoring and learning-path orchestration keep their existing implementations.

Comparison protocol failures distinguish malformed JSON, empty content, abnormal completion and invalid provider envelopes using fixed diagnostic codes, never raw model responses. A complete outer JSON code fence can be removed; malformed escapes and arbitrary surrounding prose are rejected. Protocol retries request correct JSON escaping while preserving decoded evidence verbatim.

Generated fields exceeding their declared character limits are rejected with targeted rewrite feedback. Validation never clips a generated sentence or quote to fit, since clipping can remove a mathematical qualification or make bilingual content incomplete. Historical saved text is not reconstructed from missing original model output.

`tests/workbook-graph.test.mjs` compares call budgets on identical deterministic content and covers evidence gaps, correction limits, invalid evidence and retry recovery. The built Worker API test also restarts Miniflare with persisted D1 between review batches. These checks establish runtime/recovery behavior, **not** improved academic content quality. Broader adoption requires paired real-model results on the same sources, independently assessed quality, token/latency measurements and an acceptable deployment-size cost.

## Validation

```bash
npm run lint
npm test
npm run test:live
```

`npm test` runs the production build and deterministic product tests. `npm run test:live` checks the public contracts of Crossref, OpenAlex, DataCite, arXiv, and Semantic Scholar; the shared quality pipeline keeps healthy-source evidence when any optional public endpoint rate-limits anonymous requests.

GitHub Actions separates code regressions from production operations:

- **Pi code checks** runs on pushes to `main`, pull requests and manual dispatch. It uses Node 24, `npm ci`, lint, the build/product tests and the offline discovery benchmark, in sequence. It needs no application secrets and does not deploy or scan production papers.
- **Pi background research scheduler** wakes production and checks persistent incidents. A failed run here is an operational signal, not necessarily a build or test failure. Public-provider probes (`test:live`, `test:discovery:live`) remain separate from deterministic code checks.

## Data model

Pi Research stores structured research state in D1. Scan jobs, source/query coverage, candidate provenance, AI decisions, delivery state, feedback, research tracks, paper edges, learning paths, imports, and share snapshots are durable and scoped to one anonymous workspace and research space.

The scheduled worker is configured to check due research spaces every 10 minutes; actual wake intervals must be verified from runtime records. Each space normally completes one scan every 24 hours; failed jobs preserve discovered candidates and completed AI review batches so retries do not start from zero.


### 论文配图排查

在论文库的「导出资料」中查看全库配图检查。先确认已有的是图片文件、图片外链还是 PDF 页码。能读取且许可允许复用的 PDF 应核对图注、裁图，并验证清晰图和缩略图都能重新打开。

遇到 `nextCheck: author_institution`，用 DOI、题名和作者查找作者所在单位的论文库或成果报道。核对论文版本、图注、装置标记或坐标轴以及原图署名与许可。将报道图号和论文图号分别记入 `lib/verified-institutional-figures.ts`，同时记录报道地址、原始图像文件和原文页码。只找到部分图时，为其余已定位的图保留原文入口。新增来源后在断开查图接口的情况下验证今日页、论文详情和放大图。


图片核验分别记录完整图片、缩略图、已验证的 PDF 和具体原文页。对开放全文，系统用 DOI 和论文版本匹配出版方、预印本或开放档案，逐一尝试可用图源。按图注取图时会识别跨栏插图、拆开的图号和补充图，最多检查前 48 页。已定位图号而裁切失败时保留对应页。可复用的原图与预览保存在服务器，已核验的历史裁图也随站点交付。

私人阅读可以在论文详情选择自己的 PDF。浏览器会核对论文题名，在本机裁图，并按研究空间和论文保存。文件不会上传。可在同一处移除这张本机存图。
