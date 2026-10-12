---
name: Resend connector delivery
description: An added Resend connection can still fail at runtime when its API key or sender-domain authorization is invalid.
---

The Resend connector being marked added does not guarantee that `/emails` accepts sends; verify the provider key permissions and that the configured From address belongs to a verified sending domain.

**Why:** Email verification can fail with a generic delivery error even when the app's sender and canonical public URL are configured correctly.

**How to apply:** When registration or resend returns a delivery failure, repair the existing Replit Resend connection and provider sender-domain setup without asking the user to paste credentials into chat; avoid repeated resend attempts until the cooldown expires.

Successful delivery to Resend's official test recipients does not prove delivery to arbitrary customers. A working connection can have no verified sending domains and still accept test messages.

**Why:** Resend's test recipient succeeded with the built-in testing sender while the connected account had no verified domains; customer delivery still requires a verified owned sender domain.

**How to apply:** Use official test recipients for safe integration checks, but separately validate the sender domain before claiming public registration email delivery is fully operational. Never replace provider failures with fake success or bypass email verification.

For Set Menu's email setup, the user said: «لا املك دومين».

**Why:** The user supplied this constraint when asked for an owned sending domain.

**How to apply:** Do not assume the user can configure domain verification. Offer an explicitly authorized mailbox-based alternative for low-volume delivery, with its sender identity and sending limits explained; revisit domain ownership before choosing a domain-dependent service.