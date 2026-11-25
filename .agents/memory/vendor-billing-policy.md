---
name: Vendor usage billing
description: Standard daily usage billing, free exceptions, and historical invoice preservation.
---

The user changed new standard activations to **37.50 SAR per day, tax included**. Never add tax on top of 37.50. Bill actual usage on the first of the next month. Only Super Admin may explicitly grant free activation. Automatic subscriptions continue until stopped; custom-day subscriptions are a separate duration choice.

**Why:** After confirming $10 USD/day, the user explicitly chose 37.50 SAR/day when moving subscriptions to SAR and clarified “شامل الضريبة”. Existing subscribers must not be charged retroactively.

**How to apply:** Snapshot currency, rate, and tax inclusion on activation and invoices. Preserve old USD sessions and invoices as USD without converting or relabeling their amounts. Never add different currencies into one financial total or invoice. No tax percentage was specified; do not invent a tax breakdown. Unmarked legacy sessions are not billable even if a historic daily-rate field is nonzero. The first session to serve a Riyadh calendar day determines its charge, so switching or restarting cannot double-bill or convert a free day into a paid one. Invoice settlement does not change access; retain the issued period record on cancellation. Advertising fees are separate.

Super Admin's approval start date controls **both visitor publication and the start of subscription charges**, not publication alone. Future approvals remain scheduled until the selected Riyadh calendar day; no new charges may be backdated.

**Why:** The user explicitly selected “النشر وبدء رسوم الاشتراك” when asked whether the approval date should also control billing.

**How to apply:** Save approval, date, and the new billing snapshot together. Exclude scheduled venues and their ads from anonymous views until that day. Cancelling an unstarted session must yield zero days, not a charge on its planned first day. Reapproval must not restart or reprice already-served usage or overwrite an existing free exception.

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
