# XPlain — The truth is in the files.
Prototype v0.12 by Plainwork Studio. No external packages required. Run `npm start` on Node 20+ and open http://127.0.0.1:3000. Run `npm test` for parser and URL/IP tests.

## Included
Responsive interface, interactive system layers, labelled sample case, live bounded HTTP scanner, evidence cards, local browser history, JSON export. EN/RU switches main interface text; diagnostic outputs and several workspace labels remain English. Static HTML/CSS/JS chosen for dependency-free preview. The separate standalone preview works offline with sample data only.

## Live scanner
Public IPv4 HTTP(S), verified TLS on HTTPS, redirect chain, basic HTML metadata, canonical, noindex, viewport, default robots and sitemap paths, up to three same-origin internal links. It does not verify mobile rendering, actual Google indexing, DNS record inventory, certificate expiry, sitemap XML validity or full site crawl. Lightweight HTML extraction is not a full HTML parser. All failures must be interpreted in context. Requests have DNS and response limits, pinned public IPv4 and redirect revalidation. Local server has basic per-IP and concurrency limits.

## Deployment
Import as a new Vercel project, framework preset Other, no build command, output directory root/default. API functions included. **Do not deploy as an unrestricted public service yet:** production distributed rate limiting, scan quotas, abuse protection, further SSRF/security review and live network tests are needed. Local server binds loopback only. Vercel functions are a scaffold, not a production security boundary.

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
