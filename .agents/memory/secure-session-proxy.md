---
name: Secure sessions behind Replit proxy
description: Required proxy trust rule for production session cookies on Replit deployments.
---

Trust exactly the first Replit proxy hop when using secure Express session cookies in production, and enable the session middleware's own proxy mode explicitly.

**Why:** Replit terminates HTTPS before forwarding to the app. Without first-hop proxy trust, a valid login can return success while Express refuses to emit the secure session cookie, so the next authenticated request returns 401.

**How to apply:** Keep Express proxy trust narrowly scoped to one hop, explicitly enable proxy handling in the session middleware, and preserve secure, HTTP-only, same-site cookies. If login succeeds but the immediate session check fails only after publishing, verify both proxy settings before changing credentials.