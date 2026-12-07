# Dependency security remediation

## Result

All 75 findings from the assigned dependency audit were removed. The updated
lockfile was checked with both `pnpm audit --json` and the Replit dependency
scanner: neither reported any remaining vulnerabilities.

Key updates include Orval 8.52.0, Vite 7.3.8, Vitest 4.1.12, Zod 4.6.7,
Express 5.3.0 and esbuild 0.28.2, along with their compatible transitive packages.
The workspace retains its minimum release-age policy.

## Compatibility decisions

- Regenerated API clients and validators with the patched Orval version.
  Explicit React Query v5 configuration and the current formatter option preserve
  compatibility. The post-generation duplicate-export filter accepts either
  quote style. The browser client includes DOM iterable types for header handling.
- Retained Google Cloud Storage's maintained v7 release, 7.22.0. Version 9 fails
  with the existing Replit sidecar authentication, preventing image delivery.
  Scoped UUID 11.1.1 overrides patch the v4 UUID calls in `gaxios@6` and
  `teeny-request@9` without changing the authentication setup. Verified both
  consumers can generate valid UUIDs and an existing image returns HTTP 200.
- Retained a scoped patched selector-parser override because the latest
  Tailwind Typography release still pins an affected version.
- Kept Zod consumers on one patched v4 runtime. Existing `zod/v4` imports and
  regenerated validators pass the full workspace typecheck.
- Rewrote a test assertion against an unknown JSON response without an unsafe
  cast, removing four pre-existing TypeScript errors.

## Verification

- `pnpm run typecheck`: passed across all workspace packages.
- `pnpm --filter @workspace/api-spec run codegen`: passed.
- `PORT=18466 BASE_PATH=/ pnpm --filter @workspace/set-menu run build`: passed.
- Restarted API, visitor app and component preview services successfully.
- Health, restaurants, promotions and visitor currency API reads: HTTP 200.
- Existing storage image: HTTP 200, image/webp, nonempty body.
- Mobile visitor screenshot: application rendered; image-delivery regression
  discovered during this check was corrected and verified by an image request.
- Selected backend suites: 62 passed, 3 failed out of 65. Passing coverage
  includes ad approval/invoicing, discounts under concurrency, email verification,
  upload validation, currency validation/settings and owner support.
- Frontend discovery: 140 passed, 16 failed out of 156, plus one discovery error.
- Final currency-settings assertion change: all 9 tests in that suite passed.

The broad test runs are **not completely green**. Remaining failures were not
silenced or skipped:

1. Country/package listing tests provide API mocks without the existing
   `useListPublicPromotions` hook.
2. The cross-portal localization audit reports missing translations in existing
   interface copy.
3. CSV tests expect a previous owner-revenue column and USD for an invoice fixture
   that now defaults to SAR.
4. Vitest discovers a Node test-runner file,
   `artifacts/set-menu/tests/branch-ad-draft.test.mjs`, as an empty suite.

No venue, invoice, historical currency, storage authentication configuration or
application workflow was intentionally changed by this dependency remediation.
No production publish was performed.
