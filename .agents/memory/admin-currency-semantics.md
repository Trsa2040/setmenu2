---
name: Admin currency semantics
description: Currency interpretation for administration invoices, agreements, prices, and revenue.
---

All monetary values shown or entered in the general administration are denominated in USD.

Existing stored numeric values are treated as dollar amounts without conversion. Do not divide historical amounts by 3.75 or apply another exchange rate.

**Why:** The user explicitly chose to reinterpret the current values as dollars and change the currency only.

**How to apply:** Use USD and the `$` symbol in administration UI, invoices, exports, audit descriptions, and notification messages while preserving existing numeric values.