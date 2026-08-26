---
name: Secure sessions behind Replit proxy
description: Required proxy trust rule for production session cookies on Replit deployments.
---

Trust exactly the first Replit proxy hop when using secure Express session cookies in production.

**Why:** Replit terminates HTTPS before forwarding to the app. Without first-hop proxy trust, a valid login can return success while Express refuses to emit the secure session cookie, so the next authenticated request returns 401.

**How to apply:** Keep proxy trust narrowly scoped to one hop and preserve secure, HTTP-only, same-site session cookies in production. If login succeeds but the immediate session check fails only after publishing, verify this rule before changing credentials or authentication logic.