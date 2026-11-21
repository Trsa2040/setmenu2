---
name: Advertisement expiration
description: Calendar cutoff and renewal rules for vendor and visitor advertisements.
---

An ad's end day is inclusive in the Riyadh timezone. At the next midnight, vendors should see “منتهي” / “Expired”, and visitors must not see the ad even if its stored active flag is still true.

**Why:** Vendor views showed stale flags, and UTC cutoffs could leave expired ads visible for three extra hours.

**How to apply:** Use Riyadh calendar days with Western digits for reads, filters, and activation checks. Derive expiry before pagination rather than waiting on maintenance; the visitor UI also checks cached results and updates at midnight. A vendor renewing an expired ad supplies both new dates and sends it back to review; renewal does not publish it or change prior invoices.

In the vendor's all-branches My Ads view, show ad dates without a price or currency badge. Keep advertising charges in the separate Advertising Invoices section, and preserve owner-entered prices appearing as part of an ad's title or description.

**Why:** The ad card's default 0 is not an invoice amount or a menu price.
