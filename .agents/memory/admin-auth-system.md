---
name: Admin auth system
description: How admin authentication, roles, and audit logging work in Set Menu.
---

## Admin accounts table
`set_menu_admin_accounts` — stores all staff accounts. Password stored in plaintext (same pattern as owner_accounts). Default super admin seeded: `admin@setmenu.app` / `Admin@2026`.

## Roles
`super_admin` | `verifier` | `finance_manager` | `ads_specialist` | `support_agent`

## Session fields
`adminAccountId`, `adminRole`, `adminName` added to `express-session` SessionData.

## Routes
- `POST /admin/auth/login` — sets session fields
- `POST /admin/auth/logout` — clears session fields  
- `GET /admin/auth/me` — returns AdminSessionInfo (401 if not logged in)
- All other `/admin/*` routes protected by `requireAdmin()` middleware

## Middleware
`artifacts/api-server/src/middlewares/requireAdmin.ts` — `requireAdmin(roles?: string[])`. Applied as `router.use(requireAdmin())` at top of admin.ts.

## Audit log helper
`artifacts/api-server/src/lib/adminAuditLog.ts` — `logAudit(req, actionType, opts)`. Called after approval changes and subscription changes in admin.ts.

## Frontend
- `AdminDashboard` wrapper calls `useGetAdminMe({ query: { retry: false, queryKey: getGetAdminMeQueryKey() } })` — queryKey is REQUIRED in the options object (omitting causes TS2741).
- Shows `AdminLoginScreen` on 401; renders `AdminDashboardContent` when authenticated.
- New components in `artifacts/set-menu/src/components/admin-extensions.tsx`: `AdminLoginScreen`, `StaffTab`, `AuditTab`, `ROLE_LABELS`.

**Why:** `useGetAdminMe` from Orval codegen requires `queryKey` in the `query` options object — passing only `{ retry: false }` raises TS2741.
