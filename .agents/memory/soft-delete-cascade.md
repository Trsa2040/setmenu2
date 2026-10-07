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

**Owner self-delete restriction:** Owner can only delete unapproved branches (approvalStatus ≠ "approved"). Code in `artifacts/api-server/src/routes/owner.ts` DELETE /owner/branches/:branchId.

**Permanent delete (admin super_admin only):**
- Hard-deletes: adInvoices, ads, subscriptionInvoices, branchMessages, ownerToAdminMessages, restaurantAnalytics, restaurantAnalyticsDaily, menuItems, mealPackages, restaurantImages, then the restaurant itself.
- Code in `artifacts/api-server/src/routes/admin.ts` DELETE /admin/restaurants/:restaurantId/permanent.
