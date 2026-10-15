---
name: Legacy analytics table compatibility
description: Handling public restaurant analytics in development databases whose historical constraints may differ from the declared schema.
---

Public restaurant-event recording must not assume every branch already has an aggregate analytics row or that the development database has the unique `restaurant_id` constraint declared by the current schema.

**Why:** Older development data can predate the aggregate-row seeding and constraint, so a conflict-target upsert can fail even though the TypeScript schema declares the key.

**How to apply:** For public interaction events, first update an existing aggregate row and insert one only when it is absent; retain the daily analytics upsert, whose unique key is present. Reconcile schema constraints separately when the database migration flow is available.

Do not approve analytics-table truncation merely to apply unrelated additive schema changes.

**Why:** Whole-schema development pushes can surface the historical unique-key mismatch even when the requested feature only adds nullable restaurant fields.

**How to apply:** Keep the requested schema additions in source, apply only those additive changes in development if an unrelated prompt blocks the broad push, and leave historical analytics reconciliation separate. Production schema changes still belong to the supported Publish flow.