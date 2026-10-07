---
name: Agreement cross-field validation
description: Why agreement link requirements are enforced in the API rather than expressed as generated-schema anyOf rules.
---

Agreement requests expose owner and restaurant links as individually optional fields, while the API route enforces that at least one valid link exists.

**Why:** The current Orval/Zod generation path turns this kind of OpenAPI `anyOf` into an unhelpful unknown intersection and makes the generated request type less usable. The cross-field rule also requires database existence checks, which cannot be expressed by the schema alone.

**How to apply:** Keep the individual field constraints in OpenAPI, describe the cross-field requirement, and validate the final relationship plus linked-record existence in the protected route before writing.