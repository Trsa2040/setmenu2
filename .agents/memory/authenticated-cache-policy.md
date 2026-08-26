---
name: Authenticated response cache policy
description: Cache separation rule for endpoints with public and authenticated representations.
---

Endpoints that return richer owner/admin data must never mark authenticated responses as publicly cacheable.

**Why:** A shared proxy can replay a cached authenticated response to an unauthenticated caller, leaking protected metadata even if subsequent object downloads remain authorized.

**How to apply:** Use `private, no-store` plus cookie-aware variation for authenticated representations; only stripped public representations may use shared-cache directives.