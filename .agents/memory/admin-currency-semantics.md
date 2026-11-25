---
name: Admin currency semantics
description: Currency interpretation for administration invoices, agreements, prices, and revenue.
---

Advertising invoices, agreements, and legacy prices use USD. New subscription activations use the stored subscription plan currency, default SAR at 37.50 per day inclusive of tax; see [billing policy](vendor-billing-policy.md). Existing subscription invoices and sessions retain their stored USD amounts. Menu items and packages store the entered amount with the selected currency, not a converted USD amount.

Existing stored numeric values are treated as dollar amounts without conversion. Do not divide historical amounts by 3.75 or apply another exchange rate.

Visitor prices are display conversions from each item's stored currency. GeoIP selects the initial country when no saved browser preference exists; manual selection persists and takes precedence.

**Why:** The user originally chose to interpret existing values as dollars. They later explicitly corrected vendor pricing: entering 100 with SAR selected must save 100 SAR, and entering 100 with USD selected must save 100 USD.

**How to apply:** Preserve historical amounts verbatim as USD. Save edited/new menu and package amounts with their selected currency; never convert them to USD at save time. Currency switches alone affect display, not stored amounts. Preserve a price's currency when editing unrelated fields. Subscription records snapshot their plan currency; render invoices using their own currency and separate financial totals by currency.