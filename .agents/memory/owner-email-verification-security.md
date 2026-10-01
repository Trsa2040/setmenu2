---
name: Owner email verification security
description: Security invariants for owner activation links and resend controls.
---

Owner email-verification links must always use an explicitly configured, canonical HTTPS public URL; never derive a bearer-link destination from request headers. The first redemption must be one conditional database update so concurrent requests cannot both activate an account. Retain the current token hash until expiry and treat a valid replay for an already verified account as success, because email security scanners may open links before users do. Account resend limits must be stored in the database, not process memory.

Development registrations must link back to the Set Menu development preview, while production registrations must link to the configured production URL. Never send a token created in one database environment to the application connected to the other database.

**Why:** Host headers can be attacker-controlled, read-then-update redemption creates replay races, one-shot links can falsely report failure after a scanner consumes them, cross-environment links cannot find their account or token, and memory-only throttles reset on deployment or bypass across replicas.

**How to apply:** Preserve these invariants when changing registration, resend, verification, deployment configuration, or any future email-change flow. Reject an email-address change until it has its own re-authenticated pending-address and confirmation design.

Failed email delivery must not replace an existing usable verification token or consume the successful-send account quota. Email verification must gate every registration review queue and both approval and rejection decisions, not only the restaurant list.

**Why:** Replacing a token before a rejected send locks users out of their old link; an unfiltered agreements queue otherwise bypasses the restaurant review gate.

**How to apply:** Serialize token issuance with account-level locking and persist the new token only on accepted delivery; apply the verification policy to registration agreements as well as establishments.