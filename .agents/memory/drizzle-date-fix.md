---
name: Drizzle date serialization
description: Drizzle returns native Date objects; Zod string schemas reject them at runtime.
---

## Rule
Typed Drizzle timestamp projections return `Date` objects, but raw SQL results in this environment may return timestamp strings. Never assume raw result timestamps have `.toISOString()`. Normalize explicit timestamp-string response fields at the boundary, and inspect the generated schema: Orval may use plain strings or coercing dates depending on the declared format. Calendar-only dates must retain their calendar semantics.

**Why:** Both passing native dates to string-only validators and calling Date methods on raw timestamp strings have caused runtime failures despite successful typechecking.

**How to apply:** In every route that calls `SomeZodSchema.parse(rows.map(...))`, destructure and convert all date columns explicitly. Common columns: `createdAt`, `paidAt`, `updatedAt`, `subscriptionEndsAt`.
