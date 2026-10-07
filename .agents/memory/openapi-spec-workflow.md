---
name: OpenAPI spec + codegen workflow
description: How to add new endpoints and regenerate the API client/zod schemas
---

# OpenAPI spec workflow

1. Edit `lib/api-spec/openapi.yaml` — add paths + schemas + parameters
2. Run `cd lib/api-spec && pnpm run codegen`
   - Regenerates `lib/api-client-react/src/generated/api.ts`
   - Regenerates `lib/api-zod/src/generated/api.ts`
   - Also runs `pnpm -w run typecheck:libs` (tsc --build on all libs)

**Why:** Orval generates typed hooks from spec. Missing endpoints in spec = missing hooks in api-client-react = TypeScript errors in frontend components that try to import them.

**How to apply:** Whenever adding a new backend route that the frontend needs to call, add it to the spec first, run codegen, THEN write the frontend code against the generated hook.

## Key facts
- orval config is at `lib/api-spec/orval.config.ts`
- Parameters live under `components: parameters:` (e.g. RestaurantId, InvoiceId, OwnerId)
- Schemas live under `components: schemas:`
- Hook names are camelCase of operationId prefixed with `use` (e.g. `changeOwnerPassword` → `useChangeOwnerPassword`)
- QueryKey functions follow pattern: `getList<Name>QueryKey()` or `getGet<Name>QueryKey(id)`
