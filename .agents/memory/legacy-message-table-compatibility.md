---
name: Message tables have no updated_at
description: Why the two message tables deliberately declare no update timestamp in the Drizzle schema.
---

The branch-message and owner-to-admin-message tables lack `updated_at` in both development and production. The Drizzle schema deliberately omits it so normal inserts, updates and selects work.

**Why:** Declaring a column the deployed tables do not have made generated inserts and full-row reads fail, often only in secondary notifications.

**How to apply:** Do not add the column to the schema unless the databases are migrated first. A test guards the message write paths.
