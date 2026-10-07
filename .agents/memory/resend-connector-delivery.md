---
name: Resend connector delivery
description: An added Resend connection can still fail at runtime when its API key or sender-domain authorization is invalid.
---

The Resend connector being marked added does not guarantee that `/emails` accepts sends; verify the provider key permissions and that the configured From address belongs to a verified sending domain.

**Why:** Email verification can fail with a generic delivery error even when the app's sender and canonical public URL are configured correctly.

**How to apply:** When registration or resend returns a delivery failure, repair the existing Replit Resend connection and provider sender-domain setup without asking the user to paste credentials into chat; avoid repeated resend attempts until the cooldown expires.