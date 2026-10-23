---
name: Vendor usage billing
description: Confirmed billing timing, automatic mode wording, and legacy financial history policy.
---

Vendor recurring invoices issue on the first Gregorian day of each month for actual calendar days used in the previous month, not payment in advance for the upcoming month. Automatic subscription continues until stopped; custom-day subscriptions are a separate explicit choice.

**Why:** The user explicitly selected “الاستخدام الفعلي للشهر السابق” after supplying the invoices-center requirements.

**How to apply:** New usage-based activation must not issue an upfront fixed-duration invoice. Count activation and stop days inclusively, but charge a calendar day only once after same-day stop/restart. Preserve the existing USD daily rate and never reinterpret historical prepaid invoices as arrears.

The default vendor subscription selector must literally display “تلقائي” / “Automatic”, not a numeric spinner with an assumed 30 or 1. Custom-day inputs and all billing numbers use Western digits 0–9 in both languages.

**Why:** The user repeatedly rejected numeric substitutes and supplied a screenshot specifically because “تلقائي” was missing.

**How to apply:** Keep automatic and custom-day modes distinct in both UI and requests. Do not silently invent a custom duration. Changes to preferences apply to the next activation, not retroactively to a running session or an issued invoice.
