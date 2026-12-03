---
name: Admin currency semantics
description: Currency interpretation for administration invoices, agreements, prices, and revenue.
---

New transactions, including advertising invoices and financially priced agreements, snapshot the configured platform currency, default SAR. New subscription activations use that stored plan currency, default SAR at 37.50 per day inclusive of tax; see [billing policy](vendor-billing-policy.md). Existing invoices and sessions retain their original currencies and amounts. Menu items and packages store the entered amount with the selected currency, not a converted USD amount.

Only legacy records whose currency was implicit are interpreted as USD. Never overwrite an explicitly stored currency or convert/reprice historical amounts. Display currency codes such as SAR and USD, not the dollar symbol, throughout financial screens and exports.

Visitor prices are display conversions from each item's stored currency. GeoIP selects the initial country when no saved browser preference exists; manual selection persists and takes precedence.

**Why:** The user originally chose to interpret existing values as dollars. They later explicitly corrected vendor pricing: entering 100 with SAR selected must save 100 SAR, and entering 100 with USD selected must save 100 USD. When removing the dollar symbol, they confirmed: «نعم، واحفظ عملات الفواتير القديمة»—new transactions default to SAR while old invoice currencies remain intact.

**How to apply:** Preserve historical amounts and currencies verbatim, assigning USD only when the old currency was implicit. Save edited/new menu and package amounts with their selected currency; never convert them to USD at save time. Currency switches alone affect display, not stored amounts. Preserve a price's currency when editing unrelated fields. New invoice quotes snapshot their currency; never prefill an old USD quote under a new SAR label without explicit conversion. Render invoices using their own currency and keep financial totals separate by currency.

**Menu-only exception:** The user subsequently required Branch Management menu creation and editing to accept SAR only, independently of visitor display currency and country visibility. Packages and historical invoices retain the rules above. Existing non-SAR menu prices require explicit SAR price entry before replacement; do not silently relabel their amounts or bulk-rewrite records.

**Why:** The user explicitly requested SAR-only enforcement for menu items and removal of the “Currency not available on platform” failure for SAR.

**How to apply:** Keep the menu price currency fixed at SAR, normalize input digits to 0-9, and always accept SAR even when countries or visitor currencies are hidden.