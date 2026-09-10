---
name: Owner email verification security
description: Security invariants for owner activation links and resend controls.
---

Owner email-verification links must always use an explicitly configured, canonical HTTPS public URL; never derive a bearer-link destination from request headers. The first redemption must be one conditional database update so concurrent requests cannot both activate an account. Retain the current token hash until expiry and treat a valid replay for an already verified account as success, because email security scanners may open links before users do. Account resend limits must be stored in the database, not process memory.

Development registrations must link back to the Set Menu development preview, while production registrations must link to the configured production URL. Never send a token created in one database environment to the application connected to the other database.

**Why:** Host headers can be attacker-controlled, read-then-update redemption creates replay races, one-shot links can falsely report failure after a scanner consumes them, cross-environment links cannot find their account or token, and memory-only throttles reset on deployment or bypass across replicas.

**How to apply:** Preserve these invariants when changing registration, resend, verification, deployment configuration, or any future email-change flow. Reject an email-address change until it has its own re-authenticated pending-address and confirmation design.