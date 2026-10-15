---
name: Authenticated response cache policy
description: Cache separation rule for endpoints with public and authenticated representations.
---

Endpoints that return richer owner/admin data must never mark authenticated responses as publicly cacheable.

**Why:** A shared proxy can replay a cached authenticated response to an unauthenticated caller, leaking protected metadata even if subsequent object downloads remain authorized.

**How to apply:** Use `private, no-store` plus cookie-aware variation for authenticated representations; only stripped public representations may use shared-cache directives.

Public branch list/detail text should be revalidated before reuse rather than served stale. Preserve conditional HTTP validation, but do not let previously cached visitor responses hide owner edits or translation removal.

**Why:** A returning visitor kept seeing removed English branch text after reload while a fresh browser showed the correct Arabic fallback. The previous freshness window and stale-while-revalidate policy allowed that discrepancy.

**How to apply:** Request revalidation on branch reads, including for clients with an older cached response, and keep public response validation distinct from the private/no-store policy for owner/admin data.