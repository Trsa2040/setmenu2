---
name: Soft-delete cascade rules
description: What happens to related data when a restaurant is soft-deleted or permanently deleted.
---

**Soft-delete (admin or owner self-delete):**
- Sets `restaurants.deletedAt = NOW()`
- Sets `restaurants.subscriptionStatus = "inactive"`
- Cancels pending `subscriptionInvoicesTable` rows (status → "cancelled")
- Inserts an owner-facing `branchMessagesTable` notification (admin soft-delete only)

**Why:** Leaving subscriptionStatus as "active" after deletion causes billing cron to still charge, and invoices remain pending with no path to payment.

**Owner branch deletion:** Owners may confirm archival of their own branch in any approval state, including approved. Keep historical invoices and identifiers, cancel only pending invoices, stop its advertising and billing sessions, and remove it from active owner/public listings. Do not use permanent deletion for this action.

**Why:** The user explicitly requested a direct safe Delete Branch action in vendor cards and branch management, superseding the earlier draft-only restriction.

**How to apply:** Preserve ownership checks and cancellation confirmation. A secondary audit failure must not falsely report a failed archival.

**Permanent delete (admin super_admin only):**
- Hard-deletes: adInvoices, ads, subscriptionInvoices, branchMessages, ownerToAdminMessages, restaurantAnalytics, restaurantAnalyticsDaily, menuItems, mealPackages, restaurantImages, then the restaurant itself.
- Code in `artifacts/api-server/src/routes/admin.ts` DELETE /admin/restaurants/:restaurantId/permanent.
