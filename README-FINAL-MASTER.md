# Final Master Release — Performance & Stability

Base: Abdullah-Naveed-new, main commit d75d8da3d3f1673ae6cbb6ef8f165d29f7e4acfa. This is a targeted incremental patch, not a replacement repository. Install only after the successful Phase 5 hotfix.

## Installation
1. Back up the repository and Firestore before deployment. Keep the last successful deployment available.
2. Extract this ZIP. Merge its app/, components/, lib/ and scripts/ folders into the existing repository root. Replace next.config.mjs. Do not delete existing folders. README is optional.
3. Keep package.json, package-lock.json, environment variables and existing Solar prebuild scripts unchanged. Commit the files and deploy normally to Vercel. No new dependency or mandatory manual command.
4. Confirm build, homepage, hero image, Training catalogue, course draft controls, booking and other existing integrations. Run new PageSpeed mobile and desktop reports on the production URL.

## Changes
- Homepage: independent lower-section rendering via Suspense, visible sections only, preserve saved order. Primary visible section and hero are not deferred. Root optional extras and footer have their own boundaries. Site copy provider serializes only overrides, retaining defaults and intentional blank values.
- Home course showcase: six public courses in saved order, full Training catalogue unchanged. First fetch only identity/order/visibility metadata, then get selected card fields. Rechecks publication state on second fetch, preserves order, falls back to existing catalogue reader if batch fetch fails. The two-stage lookup can add billed document reads; reduces transfer rather than guaranteeing reduced cost.
- Responsive Next 15 image optimization for approved versioned public settings images (hero and three method images). Native image fallback retains existing source if optimization fails. Existing remote/inline sources are not proxied. Image optimizer local allowlist is restricted to eight known public settings media routes, not authenticated or consent-sensitive APIs. If custom code outside this revision uses next/image for different local routes, review the allowlist before deploying.
- New public settings uploads record their URL version. Existing images remain compatible. ETag conditional responses, immutable caching only for matching stored version; legacy images receive five-minute caching, mismatched versions no-store at the source. Next's optimized derivatives have their own cache; re-upload to generate a new URL after changing a public image. Old previously cached image versions cannot be purged by this patch. Private library, drafts and student consent images remain outside the optimizer. No content migration.
- Font choices and weights preserved, removes unconditional Instrument Sans and Pixelify preloads. Font display stays swap. Measure again for any font-related layout shift.
- Motion: heading and portrait remain visible; secondary hero copy uses a short translate-only entrance. Already visible cards are not replayed on hydration. Offscreen content retains configured effects. Batched layout reads, filtered mutation observer, reduced-motion and existing page/section controls. Hero fade/mask/scale are intentionally constrained for initial paint. Mobile glass backdrop filtering is reduced; original name, gradient and portrait positioning preserved. Testimonials pause offscreen, retain hover preference and dual rows.
- Icons: shared geometry polling per Solar asset, original fallback retained. Explicit contrast badges on course/method surfaces; earlier service/problem contrast rules retained. Official social artwork not recolored. No claim that all live icon instances are verified.
- Accessibility: About text dark gold contrast; definition-list semantics with same visual order; problems tabs preserve hover/focus/click and gain roving keyboard focus, arrows/Home/End, real nested list. Card focus rings and 44px CTA minimum, image frame dimensions. This is targeted work, not a full WCAG conformance audit.
- Discovery: adds sitemap and robots links to llms.txt; existing discovery-policy.ts (including hotfix exports) not replaced. No SEO ranking guarantee.
- Security: baseline CSP preserved, legacy cross-domain policy blocked, sensitive API families receive no-store/noindex headers. Restrictive script CSP and full penetration testing not performed; no dependency versions changed. Existing Firestore rules and authenticated routes unchanged.

## Verification
Local source hashes checked against GitHub for modified existing source files where the full original was available. Homepage reconstructed from inspected current source. The lockfile was inspected (Next 15.5.29, React 19.3.1, Firebase Admin 13.10.0). Network/DNS access unavailable in working container, so dependency advisory scan and full Next.js build with installed repository dependencies were not run. No production writes or deployments performed.

Offline results: 61 new checks, 23 Phase 1, 22 Phase 2, 65 Phase 3, 55 Phase 4, 41 Phase 5, 24 discovery hotfix checks = 291 assertions. 18 TS/TSX transpilation syntax checks and two CSS parses. Eight Chromium isolated fixture assertions (not full application). These do not replace Next typecheck or live integration tests. Tests used local copies of earlier patches and hash-matched source dependencies with mocked Firestore and React hooks where applicable.

Optional commands on an actual checkout with dependencies installed:
```
node scripts/test-final-master.cjs
node scripts/test-quality-phase3.cjs
npm run build
npm audit --omit=dev --audit-level=high
node scripts/audit-quality-phase5.mjs https://itsabdullahnaveed.vercel.app/ --json
```
Keep existing tests and scripts. The audit script is from Phase 5; refer to its existing usage if options differ. On Vercel, ordinary deployment runs the existing prebuild and Next build; no terminal action required.

## Acceptance checklist
- Vercel compilation and type checking pass; no missing exports.
- Hero image appears with correct saved zoom/position on mobile and desktop; if an optimized image request fails, native fallback appears. Check network srcset and source responses.
- Home order/visibility preserved; six course preview cards, full Training catalogue available. Test draft hide/publish and course image authorization.
- Hover white icons on dark-gold badges, keyboard tabs, reduced-motion, marquee pause settings, mobile navigation.
- Verify booking approval, emails, calendar, media picker and import rollback with a safe test record (not live customer records).
- Rerun PageSpeed several times with same settings; compare report FCP/LCP and layout shift. Use Vercel function duration and Firebase region to diagnose server delays if FCP remains high. Previous lab baseline: mobile 55 performance, 17.6s FCP, 20.1s LCP; desktop 61 performance, 3.0s FCP, 3.6s LCP. No field data. Actual scores not measured for this patch.

Remaining: full production build, real mobile/browser and accessibility testing, dependency advisories, hosting latency measurement, complete centralized public media migration, global redesign across every template, exhaustive security/integration review. Do not treat this incremental master patch as certification of every feature or 90+ PageSpeed scores.
