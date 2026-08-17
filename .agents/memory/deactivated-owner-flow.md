---
name: Deactivated owner flow
description: How deactivated owner accounts are blocked server-side and cleaned up on the frontend.
---

**Rule:** requireOwner middleware now queries ownerAccountsTable.isActive on every owner request (after session check). If false → session.destroy() + 403.

**Why:** A deactivated owner with an existing session could previously access all /owner/* routes indefinitely.

**How to apply:** Any new owner middleware variant must also include the isActive DB check. The check lives in `artifacts/api-server/src/middlewares/requireOwner.ts` (after the session guard, before the ownership check).

**Frontend:** `artifacts/set-menu/src/pages/owner.tsx` MainAccountDashboard's profileError useEffect handles 403 by calling onLogout() and showing a "الحساب معطّل" destructive toast.
