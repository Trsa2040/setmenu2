---
name: Advertising placement policy
description: Visitor map glow versus priority listing rules, pricing scope, and historical invoice boundaries
---

The visitor map is exclusively for restaurants and cafes, with distinguishable pins, city/category/nearest filters and a quick card with a real package and SAR price. Missing coordinates must not be fabricated.

**Why:** The user explicitly described a dedicated restaurant/cafe map, not advertisements on an external map provider.

**How to apply:** Use stored venue coordinates and actual packages. Map tiles may require connectivity; denied location permission must not prevent browsing.

There are three separate advertising placements: page advertisement, map glow, and top listing. The map glow may have a small active-promotion badge, but top listing must not display “إعلان” or “مموّل” to visitors.

**Why:** The user explicitly requested an understated, unlabeled top listing, then separately requested a badge for map glow. These are different surfaces, not conflicting global rules.

**How to apply:** Never turn map/priority advertisements into page carousel images. Apply the subtle glow only during its approved dates. Return top listings to natural ranking after expiry, retaining the visitor’s chosen order for other venues.

Priority placement is limited to 3 concurrent venues per city and restaurant/cafe section. Reservations use inclusive Riyadh dates, including future approvals. Keep manual per-request quotes unless the user supplies a tariff.

**Why:** The user requested a 2–3 venue maximum, and 3 was the stated implementation choice. No new advertising tariff was supplied; the subscription daily tariff is not an advertising price.

**How to apply:** Capacity checks must serialize concurrent approvals and check actual overlapping days, not merely the number of intervals intersecting the whole requested range.

New advertising invoices are separate per advertisement and in SAR. Complimentary activation and discounts are Super Admin decisions, not defaults. A free activation must have an explicit zero-value invoice record, not a fabricated payment timestamp.

**Why:** The user requires unified administration of all three placements with independently identifiable invoices and preserved historical financial records.

**How to apply:** Issue the invoice and approve the scheduled placement atomically. Retain original historical invoice currency/amount and approved date range; renewal cannot reuse an old approval to extend free exposure.
