# XPlain — The truth is in the files.
Prototype v0.13 by Plainwork Studio. No external packages required. Run `npm start` on Node 20+ and open http://127.0.0.1:3000. Run `npm test` for parser and URL/IP tests.

## Included
Responsive interface, interactive system layers, labelled sample case, live bounded HTTP scanner, evidence cards, local browser history, JSON export. EN/RU switches main interface text; diagnostic outputs and several workspace labels remain English. Static HTML/CSS/JS chosen for dependency-free preview. The separate standalone preview works offline with sample data only.

## Live scanner
Public IPv4 HTTP(S), verified TLS on HTTPS, redirect chain, basic HTML metadata, canonical, noindex, viewport, default robots and sitemap paths, bounded same-origin HTML discovery (up to 12 attempts including entry, depth 2), certificate metadata when available, and observed timings. It does not verify mobile rendering, actual Google indexing, full DNS record inventory, strict sitemap XML validity or full site crawl. Lightweight HTML extraction is not a full HTML parser. All failures must be interpreted in context. Requests have DNS and response limits, pinned public IPv4 and redirect revalidation. Local server has basic per-IP and concurrency limits.

## Deployment
Import as a new Vercel project, framework preset Other, no build command, output directory public. API functions included. **Do not deploy as an unrestricted public service yet:** production distributed rate limiting, scan quotas, abuse protection, further SSRF/security review and live network tests are needed. Local server binds loopback only. Vercel functions are a scaffold, not a production security boundary.

## Not implemented
Paid Connected Investigation, OAuth, licensing/billing, GitHub/Vercel/Search Console access, AI model calls, automated repairs, continuous monitoring, performance/accessibility browser checks. These are explicitly labelled or disabled. No credentials required for preview; no model API requests or external account changes occur. No trademark clearance completed.

## v0.2
Visual refresh: three hero views, interactive method stages, draggable comparison, scroll reveals. No backend changes; integrations remain previews. New visual labels are English.

## v0.3
Editorial photographic gallery, four original generated images, cinematic sections and preserved v0.2 diagnostic controls. Connected services remain previews.

## v0.4
Industrial forensic redesign; four locally bundled generated technical illustrations, restrained typography and colors. Existing scan logic unchanged.

## v0.6
Origin section only: tonal background, photo contrast and responsive framing. Original image and diagnostic logic unchanged.

## v0.9
Footer only: legal links, business identification, diagnostic technology labels and secondary tagline. Connected Search Console remains a planned integration.

## v0.11
Light footer, local product-specific legal pages. Legal drafts reflect prototype functionality and the existing Plainwork 14-day defective-product refund policy; review before paid launch. Local server also serves the existing origin image.

## v0.12 — diagnostic engine phase 1
The approved v0.11 HTML, CSS, JS, legal pages and image assets are unchanged. The scanner now records the IPv4 resolver results, verified HTTPS certificate metadata when available, response timings, redirects, declared same-origin sitemap discovery (up to three maps), sitemap origin consistency, and up to six internal links. A combined domain identity finding is raised for conflicting origins in a redirected page, canonical and sitemap. Network failures produce unknown findings. Scan deadline: 44 seconds; response body limit: 512 KB.

Limitations: IPv6-only hosts are unsupported; no full crawl, full XML validation, child sitemap expansion, browser rendering, actual indexing or full DNS record inventory. Timing is server-side only. Local server rate limiting does not cover Vercel API routes; do not publicly launch without distributed quotas and a security review. AI and paid connections remain disabled. Seven automated tests cover parsing, URL restrictions, simulated domain conflict and network failure. Live Plainwork scan from the development environment failed DNS resolution (EAI_AGAIN); real network and deployment testing are still required.


## v0.12.1 — deployment hotfix
Static frontend lives in `public/`; Vercel API functions remain in `api/`. Local-only HTTP server moved to `scripts/local-server.js`. Use Framework Preset Other, no build command, Output Directory public, repository root as Root Directory. Delete the old root server.js and moved root assets when replacing the previous revision. No React migration in this hotfix.

## v0.13 — bounded deep scan and failure library
Preserves the working v0.12.1 static deployment structure and the approved frontend byte-for-byte. React/Vite migration is deferred to avoid changing the verified deployment during diagnostic engine development. New modules: `lib/crawl.js` and `lib/failure-library.js`.

- Up to 12 page attempts including the initial page, depth 2, parallel batches of up to 3 additional requests. The 44-second network scan budget still applies. Additional redirect hops, robots and sitemap requests are separate from the page count.
- Additional crawling stays on the final origin, skips query URLs, common assets and several action paths; robots filtering is conservative, not a complete RFC implementation. If robots policy is unavailable or declares a crawl delay, skip additional crawling. Initial user-requested URL and discovery of robots/sitemap are separate from this additional-page policy.
- Existing evidence cards display link results, scan coverage, duplicate title/description signals, missing metadata and noindex findings. Case JSON includes crawl page records and deterministic investigation codes XP-001 (domain identity conflict) and XP-002 (sitemap/noindex conflict). No Google indexing assertion or automated repair. Metadata parsing is lightweight, comparisons are sampled, and very long metadata values are truncated. JavaScript-rendered links, full sitemap traversal and authenticated pages are not scanned.
- 12 automated tests, including mocked network fixtures. No live Internet or Vercel validation in this release; distributed rate limiting and security review remain required before public access. No credentials or additional services required. The standalone preview is unchanged and uses sample data only.

## v0.14 — Performance Lab (static screening)

Adds `lib/performance.js` to the existing scan response. Findings are displayed in Evidence and included in JSON exports. Checks apply to the entry page only: final request header latency (800 ms screening threshold), received response size (250 kB threshold), missing image alt attributes, image dimension hints, document language, potentially parser-blocking classic scripts, and explicit user zoom restrictions. No additional outbound requests or dependencies. Thresholds are heuristics, not formal pass/fail standards. HTML parsing is lightweight; browser rendering, accessibility conformance and Core Web Vitals are not measured. The browser finding explicitly stays unknown. Existing static frontend and Vercel configuration are unchanged. Local server now serves both gallery images added in v0.13.2. Run `npm test` (18 tests). Live Vercel validation remains required.

## v0.15 — private AI beta

Set three server-only environment variables in Vercel (Production, then redeploy): `ANTHROPIC_API_KEY`, `XPLAIN_MODEL` (exact model ID available to your Anthropic account), `XPLAIN_AI_ACCESS_TOKEN` (random private access code, at least 24 characters; recommend 32+). Never commit these values. In a live case, open Intelligence, enter the private code and question, then submit. Only bounded evidence fields and question are sent to Anthropic; do not include secrets. API usage may incur charges. Sample/offline mode makes no AI calls. The beta checks references against submitted evidence, not factual accuracy or evidence authenticity. No code changes or external integrations are performed. The per-instance throttle is not distributed; use provider spending limits and keep the code private. Public licensing is not implemented. Tests mock Anthropic; live provider/deployment verification is still required.

## v0.15.1 — AI budget control

Configure `ANTHROPIC_API_KEY`, `XPLAIN_MODEL=claude-sonnet-4-6`, `XPLAIN_AI_ACCESS_TOKEN` (random secret >=24 characters), `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` in Vercel server-side environment variables. Use the same durable non-evicting Redis database across all XPlain deployments with these credentials; do not delete budget keys. No new dependency or build setting. Never expose these secrets in GitHub or frontend. Redeploy after setting variables.

The free Anthropic count_tokens endpoint estimates input tokens for the exact generation payload. Above 4,000 estimated input tokens the request is rejected (413); output is capped at 1,200. Only Sonnet 4.6 is enabled. One atomic Redis EVAL reserves the full $0.03 estimate per admitted attempt, even if generation fails or uses fewer tokens. The counters permit at most 10 attempts and $0.30 reserved per UTC day, and $5 reserved per UTC calendar month (166 full reservations). Missing storage or uncertain reservation fails closed. No automatic retries or refunds. Quick Scan is unaffected. This is an XPlain reservation budget, not a guaranteed provider billing cap: actual token counts can differ, prices can change, and other applications using the same Anthropic key are not included. Use provider-side spending limits where available. Redis usage may have its own cost. Test suite mocks HTTP endpoints; live Redis Lua execution and Anthropic billing remain unverified. No provider calls during tests.

### Vercel Marketplace Redis compatibility (0.15.2)
The automatically injected `KV_REST_API_URL` and `KV_REST_API_TOKEN` are supported as a pair and take precedence when KV_REST_API_URL is present. The original UPSTASH credentials remain supported. No budget keys or limits changed. Keep the same Redis database and ensure no eviction/deletion of budget keys.

## v0.15.3 — AI diagnostics hotfix
Preserves the existing static frontend, Vercel 60-second timeout, Redis namespace and all budget limits. Adds safe stage logs with generated correlation IDs, provider HTTP status, stop reason and token usage where reported, Redis reservation status, and explicit error codes. No request bodies, case evidence, questions, secrets, provider response bodies or raw exceptions are logged. Output prompt requests shorter compact JSON; a complete fenced JSON response is accepted only after the existing schema/reference validation. Truncated or invalid results are rejected with specific error codes, without retries or refunds. The reservation still counts even if generation fails. Token count errors stop before reservation/generation. Live testing required; simulated responses only in tests. To deploy on an existing v0.15.2 installation, replace api/explain.js and lib/intelligence.js together; keep vercel.json maxDuration 60.

## v0.15.4 — private beta session
Supersedes the old minimum code length: XPLAIN_AI_ACCESS_TOKEN accepts 8–256 characters; choose a random code, not a common password. Existing codes still work. A signed session lasts 12 hours and is stored in browser sessionStorage. Login uses a global Redis limit of five attempts per 15 minutes (including successful logins); this can temporarily block all beta testers. Existing generation budget remains unchanged. Live deployment not verified. Upload the entire archive in one commit.

## v0.16.0 — Product access, daily allowance and durable case archive

This release builds on the live-tested v0.15.4 AI engine. It does not modify the scan engine, Anthropic generation model, input/output caps, atomic reservation script, existing Redis budget keys, Vercel durations, or approved image assets. The workspace now restores its selected case, selected view, URL, question draft and up to 10 completed AI investigations per saved case (up to 12 cases). Existing `xplain-cases-v1` scan archives migrate on load. AI responses that were not saved by older versions cannot be recovered. Storage is local to this browser/origin, not synchronized between devices; clearing browser data deletes it. Export case JSON to retain a copy. Demo and offline cases are not saved. Only bounded selected evidence, not the local archive, is included in the generation request.

### Access and counters
- Set `ACCESS_CODE` in Vercel Production before deploying v0.16. This is the single product code for the owner, invited testers and paying customers. The old `XPLAIN_AI_ACCESS_TOKEN` is no longer read. Use a random code of 8–256 characters. Never put a real code in the repository, checkout URL or frontend. Code activation uses server validation and signed sessions; the raw code is not stored by XPlain. A signed bearer session is persisted in browser localStorage for up to 30 days (existing 12-hour sessions keep their original expiry). Sign-out removes it locally. Code or Anthropic key rotation invalidates prior signatures. The raw code is accepted only by the rate-limited login action, not as a bearer credential. Redis-based login attempt throttling is scoped to the platform-provided client address when available, falling back to the socket/unknown bucket.
- The server reads the existing global counters via Redis MGET and returns a read-only quota snapshot to authenticated users. Up to 10 admitted generation attempts and $0.30 of reservations per UTC day, $5 per UTC calendar month remain shared service limits, NOT an individual 50-generation customer allowance. Reservations are still $0.03 per attempt, fail closed, and are not refunded after generation failures. The UI shows the current available attempts, refreshes after analysis or on demand, and disables generation at zero or when quota cannot be verified. The authoritative atomic budget guard is unchanged. Quick Scan stays available without an access code. No paid AI trial is added.
- The Welcome overlay is shown after successful server-verified activation; a payment-return URL or `welcome=1` does not unlock the product. The standalone preview shows a labelled sample counter and activation animation; it cannot authorize access or call AI.

### Optional checkout configuration (do not configure until the product offer is ready)
- The shared product `ACCESS_CODE` must be configured. Create a separate XPlain offer in your payment platform (e.g. Lava.top, as in Local Signal), configure delivery of the XPlain access code after confirmed payment, and set `XPLAIN_CHECKOUT_URL` to its exact HTTPS checkout URL. Optionally set `XPLAIN_PRICE_LABEL` to the actual agreed price. Do not reuse a checkout link from another product. Without the URL the purchase page clearly indicates that checkout is not available. Never treat a return URL as proof of payment. The purchase flow is checkout → delivered code → server-verified activation → Welcome. Direct payment verification/webhooks, unique per-customer licenses and per-customer allowances are not implemented; configure those before broad paid launch, or review the shared allowance and disclose it at checkout. No price or paid-access duration has been assumed.
- Keep the existing Redis database and budget keys. Set ACCESS_CODE before the single GitHub upload so that the automatic deployment receives it. Keep the same value if you want existing signed sessions to remain valid. Review product terms and pricing before enabling checkout. `Connected Investigation` (GitHub/Vercel/Search Console) is still planned; this release prioritizes access, quota and history as requested.

Testing: `npm test` covers 61 automated tests (47 existing plus 14 added), with simulated providers and local archive storage. No paid provider requests. Browser end-to-end testing was attempted but the environment blocked the test origin (ERR_BLOCKED_BY_ADMINISTRATOR); live Vercel validation is not performed for v0.16.0. Full archive includes all source files, assets and tests. The update-only ZIP contains changed and new files with their exact paths; upload them in a single commit. No files need deletion.

### Shared access finalization
One shared product code is delivered to all authorized users. It can be forwarded by recipients; rotation invalidates existing sessions and affects all customers. All users share the existing 10-attempt daily cap and $5 monthly budget. No paid checkout or additional module pricing is enabled in this build.

## v0.17.0 — Personal Dossier / public GitHub beta

- Personal Dossier is a **browser-local profile**, not an authenticated user account. Name, random local ID and optional resized photo stay on this device. Case history remains the existing 12-case / 10-analysis-per-case archive; export JSON before clearing browser data. The photo is not included in the dossier export. The shared `ACCESS_CODE` does not identify an individual user. Do not store confidential cases in a shared browser. Server-side identity, cloud synchronization, private GitHub access, separate billing, Vercel and Search Console remain future work.
- In Vercel, add `XPLAIN_GITHUB_BETA=true` (Production) and redeploy to enable collection. Existing ACCESS_CODE, Anthropic model/key and Redis variables remain unchanged. No new GitHub token is needed. The public API is rate limited; XPlain allows four collection attempts per rolling counter window of one hour shared across all users. Redis failure blocks collection. Set the variable to `false` to disable. This is an Intelligence-access beta, not a separately purchased entitlement.
- GitHub collection fetches the default branch commit and selected public configuration files only. It extracts limited metadata and canonical origins, not full source code or private files. Missing/failed files are marked unknown. The selected website and repository are not independently proven to be linked. Optional merge copies selected website observations to a new case, leaving the original intact. Open the evidence and choose Claude analysis explicitly. Existing AI token and shared cost limits apply unchanged. Public API responses are subject to GitHub availability; no live provider test is included in the automated suite.

### v0.18 public Deep Code Investigation
Select Deep code investigation or Configuration snapshot in the existing GitHub panel. Deep mode reads a pinned public tree, samples up to eight files (80 KB per file), reports heuristic code signals with file/line references, counts test/workflow/lockfile paths, and lists up to five recent commit IDs. No code execution, raw source transfer to Claude, private repository access, advisory database or diff analysis. Existing Redis quota and beta switch apply. Scope is always reported; heuristic findings require verification. The dossier remains browser-local.

## v0.18.1
Contextual lexical signals and inline GitHub AI analysis. Context summaries are derived without transferring raw source. INFO is descriptive, WARNING is a candidate for manual review. No AST, data-flow or advisory database analysis yet.

## v0.19.0 — Guided Investigation (public beta)

The investigation workspace now offers a local four-stage flow (Collect, Review, Analyze, Report), categorized evidence, optional preset goals, help, saved structured AI results and direct archive reopening. Manual questions remain optional. GitHub collection never invokes Claude automatically; clicking Start AI investigation consumes a shared attempt after existing server-side checks. A guided request may select a bounded subset of evidence; the report records the selected/total counts. The unchanged provider token-count gate enforces the 4,000-token cap. Browser-local dossier storage and access-code model remain unchanged. Existing text-only reports remain readable.

Deep mode reads at most 12 files (including configuration and a test sample), spreading slots across API, library and browser paths. Vendored Acorn 8.15.0 (MIT, see `lib/vendor/ACORN-LICENSE.txt`) parses plain JavaScript without execution or npm installation; JSX/TypeScript/Python and unparsed files retain lexical checks with an explicit limitation. Structural signals, local import references and control marker locations are evidence, not call-graph or data-flow proofs. Commit metadata is taken from the pinned commit, not interpreted diffs. Manifest version ranges are not installed versions or vulnerability checks. Raw source is not passed to Claude. No OSV/advisory lookup, multi-request automatic AI orchestration, private-account linking or exhaustive repository security audit is implemented. The preview uses a labelled demo, never a live API request. Existing Vercel variables and budgets remain unchanged. If updating by hand, upload the update archive preserving directory structure, including the parser and its license. Versioned asset URLs reduce stale-script mismatches.

### v0.19.1 — Evidence Intelligence
Collector metrics distinguish sampled source files from evidence records submitted to AI. Coverage is calculated in the report, including legacy cases where the original scope text supports it. Evidence references open the relevant record; recognized source locations link to the pinned public commit. HTML assignment inspection uses AST expression classification (literal, recognizable escaping call, unresolved). It does not verify sanitizers, HTML context, or interprocedural taint flows. No raw source or literal values are included in these new findings. Existing AI budget and local archives remain unchanged. Live deployment and browser interactions require verification.

## v0.19.2 — Deep Context Engine

Deep collection starts with at most 12 paths and automatically attempts up to six additional allowlisted paths over two waves, following static local imports and explicit classic deferred scripts from the sampled public entry point. All reads are pinned to one commit. No source code is executed or sent verbatim to Claude. The GitHub function duration is set to 60 seconds; per-request deadlines, the shared GitHub rate limit and AI budget remain in force.

The bounded JavaScript context inspector resolves a conservative subset of unique local constant aliases and source patterns (browser storage, network responses, function arguments), inspects a specific five-character HTML encoder implementation, and detects matching declarations in earlier classic deferred scripts. It distinguishes expression patterns from confirmed vulnerabilities; it does not prove runtime bindings, complete interprocedural taint flows, URL/attribute safety or exploitability. Empty catch records identify observed operation categories rather than assuming failed authentication; detail is capped at 18 records. Coverage includes follow-up files and is explicitly shown in the guided UI. Technical syntax counters and control locations are placed in an appendix. Evidence ranking favors actionable context over telemetry. The existing one-request Claude budget and browser-local dossier are unchanged. No advisory database, AI-driven iterative tool calls, private repository access or full audit is implemented.
