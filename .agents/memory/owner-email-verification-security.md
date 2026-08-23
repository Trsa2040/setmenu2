---
name: Owner email verification security
description: Security invariants for owner activation links and resend controls.
---

Owner email-verification links must always use an explicitly configured, canonical HTTPS public URL; never derive a bearer-link destination from request headers. Token redemption must be one conditional database update so concurrent requests cannot both activate an account. Account resend limits must be stored in the database, not process memory.

**Why:** Host headers can be attacker-controlled, read-then-update redemption creates replay races, and memory-only throttles reset on deployment or bypass across replicas.

**How to apply:** Preserve these invariants when changing registration, resend, verification, deployment configuration, or any future email-change flow. Reject an email-address change until it has its own re-authenticated pending-address and confirmation design.