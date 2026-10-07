---
name: Admin currency semantics
description: Currency interpretation for administration invoices, agreements, prices, and revenue.
---

All stored monetary values and all values shown or entered in the general administration are denominated in USD.

Existing stored numeric values are treated as dollar amounts without conversion. Do not divide historical amounts by 3.75 or apply another exchange rate.

Visitor prices are display conversions from the stored USD amount. GeoIP selects the initial country when no saved browser preference exists; manual selection persists and takes precedence.

**Why:** The user explicitly chose to reinterpret the current values as dollars and change the currency only.

**How to apply:** Preserve USD in storage and administration. Apply exchange rates only when formatting visitor-facing prices; never write converted display values back to package or invoice records.