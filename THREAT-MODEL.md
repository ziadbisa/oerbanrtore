# Threat model: OerbanStore
<!-- threat-model-format: 1 -->

## System
OerbanStore is a Multi-Category Lifestyle Store and evidence-based Urban Curation Platform built with React 19, Vite 8, Tailwind CSS v4, Vercel Serverless Functions (`api/`, 12-function Hobby cap), Supabase (PostgreSQL + Auth + Storage + RLS), Midtrans Snap payment gateway, and Google Gemini AI. Operated as a single-tenant storefront deployed publicly on Vercel with Supabase Cloud (assumed). Unit tests (`*.test.ts`), `.docs/`, and `.agents/` do not ship to production.

## Principals
- P1 Anonymous Visitor: Unauthenticated internet user. Controls: URL path/query, HTTP headers, client IP, browser localStorage, public form fields (order tracking lookup, error telemetry). Trusted for: reading public catalog/Urban content and submitting bounded error telemetry.
- P2 Authenticated Customer: Logged-in Supabase Auth user (`profiles.role = 'customer'`). Controls: Supabase JWT, cart/wishlist/address payloads, checkout submissions, payment proof uploads, AI chat/look/orchestra prompts & uploaded images, lifestyle profile. Trusted for: managing own cart, orders, addresses, and own AI quota only.
- P3 External Webhook / Cron Caller: Midtrans notification server and Vercel Cron scheduler. Controls: Midtrans JSON webhook payloads + `signature_key`, or `Authorization: Bearer <CRON_SECRET>`. Trusted for: updating payment state only with valid SHA-512 signature or expiring overdue orders / ingesting whitelisted feeds only with valid `CRON_SECRET`.
- P4 Admin / Owner: Authenticated user with `profiles.role = 'admin'` (and `is_owner = true` for Owner). Controls: product/stock/promo/settings mutations, payment verification, shipping AWB, order notification dispatch, Urban curation whitelist/publish. Trusted for: store operations within RBAC boundaries.

## Assets
- A1 Financial & Inventory Integrity: Order totals, promo discounts, shipping costs, payment status (`paid`/`refunded`), and per-size variant stock. Unauthorized modification causes financial loss or overselling.
- A2 Customer PII & Private Proofs: Customer addresses, phone numbers, emails, payment proof images (`payment-proofs` private bucket), and member Orchestra photos.
- A3 Server Secrets & Paid API Quotas: `SUPABASE_SERVICE_ROLE_KEY`, `MIDTRANS_SERVER_KEY`, `GEMINI_API_KEY` / `ADMIN_GEMINI_API_KEY`, `CRON_SECRET`, `RESEND_API_KEY`, `FONNTE_API_TOKEN`, `BITESHIP_API_KEY`.
- A4 Editorial Integrity (Urban): Whitelist-only `content_sources`, closed `tag_dictionary`, and Quality Gate enforcement so unverified medical/health claims cannot publish.

## Wanted
- W1 Price, promo, shipping, or payment status tampering allowing unpaid or underpaid orders to become `paid` or `shipped` (assumed). Where: S1, S2, S4. Why: direct financial loss.
- W2 Cross-user IDOR or privilege escalation exposing another customer's orders, addresses, payment proofs, or granting `admin` role (assumed). Where: S1, S3, S4. Why: PII breach and full store takeover.
- W3 Unauthenticated or unbounded consumption of paid Gemini/Resend/Fonnte/Biteship APIs or prompt-injection bypasses (assumed). Where: S1, S3, S5. Why: quota exhaustion and abusive output.
- W4 SSRF, open redirect, XSS, or CSV formula injection via external URLs, redirects, markdown rendering, or admin exports (assumed). Where: S2, S3, S5. Why: session theft and server pivoting.
- W5 Stock overselling or leaked inventory via race conditions on checkout, expiry, cancel, or webhook settlement (assumed). Where: S2, S4. Why: unfulfillable orders and corrupted inventory.

## Not wanted
- N1 Denial of service requiring an already-authenticated Admin/Owner account. Reason: trusted principal. Source: RBAC design in `supabase/migrations/001_initial_schema.sql` and `010_owner_super_admin.sql`.
- N2 Self-XSS or localStorage tampering affecting only the acting user's own browser session. Reason: same-principal self-impact. Source: standard web threat model (assumed).

## Validation
- V1 Every finding must name the untrusted principal, concrete HTTP/RPC entry point, missing or bypassed check in source, affected asset, and observable impact.
- V2 Verify offline security regressions with `npm run lint` and `npm test` (unit & service test suite covering `server/*.test.ts` and `src/utils/*.test.ts`).

## Surfaces
### S1 AI & Customer APIs
- paths: `api/ai-*.ts`, `server/aiCsService.ts`, `server/ai/*.ts`, `server/httpUtils.ts`
- reached by: P1, P2, P4
- input: JSON chat messages, catalog snapshots, TB/BB metrics, base64 member photos, Authorization Bearer JWT
- invariants:
  - I1 Every browser POST validates same-origin headers and enforces byte limits before parsing. Enforced: `server/httpUtils.ts` `validateSameOriginBrowserRequest`, `readJsonBodyWithLimit`.
  - I2 Customer AI endpoints require valid Supabase member JWT and enforce persistent PostgreSQL quota via `consume_ai_rate_limit`. Enforced: `server/aiCsService.ts` `verifyAuthenticatedMember`, `handleAiChatPayload`, `handleAiLookStylistPayload`, `handleAiStyleOrchestra`.
  - I3 Admin AI endpoints require `profiles.role = 'admin'`. Enforced: `server/aiCsService.ts` `verifyAdminApiRequest`.
- sinks: Google Gemini API calls, Supabase service-role rate-limit RPCs.

### S2 Payment, Cron & Operational APIs
- paths: `api/midtrans-*.ts`, `api/cron-expire-orders.ts`, `api/ops.ts`, `server/midtransService.ts`, `server/opsService.ts`, `server/notificationService.ts`, `server/urbanPipelineService.ts`
- reached by: P1, P2, P3, P4
- input: Midtrans webhook payloads, Snap creation requests, Cron Bearer tokens, shipping rate queries, error telemetry, Urban ingest/synthesize commands
- invariants:
  - I4 Midtrans webhook verifies SHA-512 signature in constant time and matches exact `gross_amount` before updating DB. Enforced: `server/midtransService.ts` `handleMidtransWebhook`, `src/utils/midtrans.ts` `verifyMidtransWebhookSignature`.
  - I5 Midtrans finish redirect origin is allowlisted to prevent open redirects. Enforced: `src/utils/midtrans.ts` `resolveAllowedMidtransFinishOrigin`.
  - I6 Cron and operational notification/pipeline triggers require `CRON_SECRET` (timing-safe) or verified Admin JWT. Enforced: `api/cron-expire-orders.ts` `handler`, `server/opsService.ts` `handleOpsRequest`, `verifyAdminBearer`.
  - I7 Error telemetry redacts tokens/emails/phones and enforces per-IP rate limiting before persisting. Enforced: `server/opsService.ts` `sanitizeErrorText`, `checkErrorReportRateLimit`.
  - I8 Urban RSS/Atom feed fetching only reads active `is_auto_ingest = true` whitelisted HTTPS public URLs. Enforced: `server/urbanPipelineService.ts` `handleUrbanIngest`, `isSafePublicFeedUrl`.
- sinks: Midtrans Core/Snap API, Supabase service-role RPCs, Resend/Fonnte/WA Cloud/Biteship/Sentry outbound HTTP fetches.

### S3 Storefront & Admin Client
- paths: `src/**`, `index.html`, `vercel.json`, `vite.config.ts`
- reached by: P1, P2, P4
- input: URL routes/params, user form inputs, Supabase responses, localStorage state
- invariants:
  - I9 Vite exposes only explicit public env prefixes so server secrets cannot leak into client bundles. Enforced: `vite.config.ts` `envPrefix`.
  - I10 Post-auth redirects reject external origins/protocol-relative URLs and enforce role separation. Enforced: `src/utils/security.ts` `resolveSafePostAuthRedirect`, `isSafeInternalPath`.
  - I11 Admin CSV exports neutralize spreadsheet formula injection (`=`, `+`, `-`, `@`). Enforced: `src/utils/security.ts` `neutralizeCsvFormula`, `src/utils/salesReport.ts` `buildSalesReportCsv`.
  - I12 Urban editorial markdown renders through safe React nodes without `dangerouslySetInnerHTML`, and YouTube embeds accept only validated `youtube-nocookie.com` IDs. Enforced: `src/pages/UrbanArticlePage.tsx` `EditorialMarkdownBody`, `src/utils/urbanCuration.ts` `toSafeYouTubeEmbedUrl`.
- sinks: DOM rendering, navigation redirects, CSV download, `/api/*` requests.

### S4 Supabase Database Schema, RLS & RPCs
- paths: `supabase/migrations/*.sql`
- reached by: P1, P2, P3, P4
- input: Authenticated RPC arguments, direct PostgREST table queries, Storage object uploads
- invariants:
  - I13 Order totals, promo discounts, regional shipping costs, operational status, and stock deductions are calculated and locked atomically inside `create_order` with advisory & `FOR UPDATE` row locks. Enforced: `supabase/migrations/018_production_readiness_ops.sql` `create_order`, `calculate_regional_shipping_cost`.
  - I14 Non-admin users cannot escalate `profiles.role` or execute admin/service-role `SECURITY DEFINER` RPCs. Enforced: `supabase/migrations/001_initial_schema.sql` `prevent_role_self_escalation`, `016_phase1_security_integrity_fixes.sql` `REVOKE ALL`.
  - I15 Public guest tracking RPC masks customer PII (name/address/phone) while exposing only non-sensitive shipping status. Enforced: `supabase/migrations/017_phase2_tracking_cancel_cron.sql` `public_track_order_by_number`.
- sinks: PostgreSQL tables (`orders`, `product_variants`, `profiles`, `contents`), Storage buckets (`payment-proofs`, `product-images`).

### S5 SEO Metadata & Sitemap Endpoints
- paths: `api/og-meta.ts`, `api/sitemap.ts`, `server/ogMetaService.ts`, `server/sitemapService.ts`
- reached by: P1
- input: Request URL path, `Host` / `X-Forwarded-Host` headers
- invariants:
  - I16 All dynamic values interpolated into OG HTML and XML sitemap are strictly escaped. Enforced: `server/ogMetaService.ts` `escapeHtmlAttr`, `server/sitemapService.ts` `escapeXml`.
- sinks: HTML/XML HTTP responses cached at Vercel Edge.

## Global invariants
- G1 Security headers (`CSP`, `HSTS`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`) are enforced on all routes. Enforced: `vercel.json` `headers`.
- G2 Server-side service-role operations fail closed when `SUPABASE_SERVICE_ROLE_KEY` or required payment secrets are absent. Enforced: `server/midtransService.ts` `handleMidtransCreateTransaction`, `api/cron-expire-orders.ts` `handler`.
