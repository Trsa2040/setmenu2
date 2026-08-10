---
name: Set Menu routing structure
description: URL routing for visitor app, vendor portal, and admin dashboard in the set-menu artifact
---

# Set Menu routing structure

- `/`, `/cafes`, `/restaurant/:id`, `/favorites` → `VisitorLayout` (mobile-first, 3-tab bottom nav: مطاعم · كفيهات · المفضلة)
- `/vendor`, `/vendor/login`, `/vendor/register` → `DashboardLayout` (desktop, top bar, "فتح التطبيق" button)
- `/admin` → `DashboardLayout` with "لوحة الإدارة الكبرى" subtitle + "لوحة المنشأة" link
- `/management/*` → redirect routes to new paths (backward compat)

**Why:** Architecture split Task #15 — mobile-first visitor UX separate from desktop owner/admin portals.

**How to apply:** Any new owner/admin page belongs under `/vendor/*` or `/admin`. Visitor pages belong at top-level routes.

## Notes
- `management.tsx` is dead code — safe to delete
- `ProtectedOwnerRoute` redirects to `/vendor/login`
