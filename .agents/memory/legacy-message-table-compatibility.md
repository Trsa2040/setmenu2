---
name: Legacy message table compatibility
description: How to keep owner and admin message writes compatible with the older production schema.
---

Production versions of the branch-message and owner-to-admin-message tables may not contain the optional `updated_at` column declared by the current Drizzle schema. Message inserts must explicitly target columns shared by both schemas instead of relying on generated full-row inserts.

**Why:** A generated insert can include the declared column even when no value is supplied. This has repeatedly caused an otherwise successful owner action to return 500 only when its follow-up notification is written.

**How to apply:** For these two message tables, use explicit shared-column SQL for writes until production schema parity is guaranteed. Read-receipt updates must also limit their SET, RETURNING, and repeated-read SELECT projections to shared columns: removing the timestamp from SET alone does not make a generated full-row projection compatible. Treat notifications and audit logging as secondary side effects so their failures cannot masquerade as a failed committed primary action.