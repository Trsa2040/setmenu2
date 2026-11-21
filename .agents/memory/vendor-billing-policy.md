---
name: Vendor usage billing
description: Subscriptions are free; automatic mode and historical invoice preservation.
---

Subscriptions are free, with no daily or monthly fees and no new subscription invoices. Automatic subscription continues until stopped; custom-day subscriptions are a separate explicit duration choice, not a paid package.

**Why:** After learning that the old policy charged USD 10/day, the user explicitly said “انا اريده بدون رسوم اريده مجاني”. This overrides the earlier paid usage-billing request.

**How to apply:** Enforce free subscriptions in the server, not just displayed prices. Never generate new subscription invoices from activation, registration, approval, maintenance, or manual invoice endpoints. Suppress charges from older sessions even if their saved rates were nonzero. Preserve already-issued invoice amounts and history. Advertising fees are a separate product and were not included in this request.

The default vendor subscription selector must literally display “تلقائي” / “Automatic”, not a numeric spinner with an assumed 30 or 1. Custom-day inputs and all billing numbers use Western digits 0–9 in both languages.

**Why:** The user repeatedly rejected numeric substitutes and supplied a screenshot specifically because “تلقائي” was missing.

**How to apply:** Keep automatic and custom-day modes distinct in both UI and requests. Do not silently invent a custom duration. Changes to preferences apply to the next activation, not retroactively to a running session or an issued invoice.

The main vendor dashboard exposes Invoices and My Ads directly, not as inbox navigation. Branch management shows only that branch's invoices, while the main dashboard includes all owned branches and preserved historical invoices.

**Why:** The user explicitly requested separating financial/advertising tools from correspondence and preventing other branches' invoices appearing in branch management.

**How to apply:** Apply branch filtering on the server before pagination with owner authorization; never infer a global-versus-branch view just from the number of branches.

In the all-branch vendor view, “Invoices” shows subscription history only; advertising invoices have their own section inside “My Ads.”

**Why:** The user requested a clear separation between advertising fees and regular branch billing without removing any invoice history.

**How to apply:** Pass the invoice type to the server before pagination, and keep the dashboard shortcut count scoped to subscription invoices. Do not change the invoice list inside an individual branch as part of the all-branch split.

Keep advertisement date calendars in a reserved row below their input inside the scrollable ad dialog, not floating over other fields.

**Why:** Viewport collision handling can flip a floating calendar over the title or description in the tall form. The date grid and its labels must also hold up on a 320 px Arabic screen.

**How to apply:** Use the real seven-column month grid from DayPicker v9, preserve RTL/LTR direction, and explicitly request Western digits even with the Arabic calendar locale.
