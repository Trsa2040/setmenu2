---
name: Secure sessions behind Replit proxy
description: Required proxy trust rule for production session cookies on Replit deployments.
---

Trust exactly the first Replit proxy hop when using secure Express session cookies in production, and enable the session middleware's own proxy mode explicitly.

**Why:** Replit terminates HTTPS before forwarding to the app. Without first-hop proxy trust, a valid login can return success while Express refuses to emit the secure session cookie, so the next authenticated request returns 401.

**How to apply:** Keep Express proxy trust narrowly scoped to one hop, explicitly enable proxy handling in the session middleware, and preserve secure, HTTP-only, same-site cookies. If login succeeds but the immediate session check fails only after publishing, verify both proxy settings before changing credentials.

Database-backed session cleanup can complete after the rejection response has already ended. Cleanup callbacks must not write response headers or send another response.

**Why:** With asynchronous PostgreSQL session deletion, a late cookie-clearing call threw outside Express's request error handling and terminated the API process, making unrelated administrator logins unavailable.

**How to apply:** Choose one response owner: either complete cleanup before sending the response, or clear the browser cookie and respond immediately while the callback only logs cleanup failures. Keep authorization fail-closed and test delayed and failed session deletion, not only in-memory synchronous assumptions.