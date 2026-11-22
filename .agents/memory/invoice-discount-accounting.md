---
name: Invoice discount accounting
description: Preserve original invoice amounts and reconcile discounts consistently when reading or settling.
---

Keep the original charged subtotal separate from any discount. A discount replacement is always calculated from that original subtotal; removing it restores the subtotal. A zero balance from a full discount does not imply that the invoice has been settled.

**Why:** Historic invoices are whole-dollar amounts; discounts can produce cents and must not erase the original figure or automatically activate the branch. An old payment confirmation can otherwise settle the wrong amount if another admin changes the discount.

**How to apply:** Use the same effective amount for views, sums, exports, and settlement. Compare the pending status and confirmed final amount atomically with the status update. Apply financial schema changes to cloned test tables inside the test initialization as well as to the app database at startup.
