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

Credential checks for resending verification must use the exact password originally registered, including leading/trailing whitespace. Never repair authentication by trimming passwords, bypassing verification, or silently resetting an existing account.

**Why:** A resend-only whitespace cleanup makes a legitimate registered password fail even though login accepts it. The same visible error can also mean a genuine credential mismatch; confirming that an account exists does not establish password correctness.

**How to apply:** Test registration, login and resend together with disposable exact-byte passwords under both development and production settings. Keep credential errors distinct from delivery failures without revealing whether an email is registered, and use explicit authorized password recovery for an existing account.

Email-link paths must match the frontend's actual mount, not its artifact directory name. Preserve same-environment compatibility for already-issued links when correcting a path.

**Why:** The Set Menu preview was moved to the root mount while email generation retained a directory prefix, sending valid verification links to the application's 404 page.

**How to apply:** Check the routing configuration before changing email destinations, and test the URL extracted from an actually delivered disposable email, including older path variants.

Once registration is committed, email delivery failure must be reported separately from account-creation success. Keep a persistent recovery message rather than a disappearing registration-error toast.

Once email verification is committed, a secondary audit-log failure must not be reported as an invalid activation link. Record the operational failure without reversing the successful verification response.

**Why:** The user reported a failed-registration notice despite the owner and establishment being saved, which encouraged unnecessary repeat registrations. Reporting an audit failure after successful verification creates the same false-failure problem and sends users back into resend unnecessarily.

**How to apply:** Keep the committed account and its verification gate intact; let the UI consume delivery status explicitly and recover through resend without deleting or recreating the account. Apply the same committed-success boundary to verification audit side effects.