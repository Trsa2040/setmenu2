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

After inserting a new path between existing operations, verify that each operation still belongs to the correct HTTP method and path, including the generated request URL.

**Why:** A misplaced YAML path header can attach an existing POST to a different endpoint while codegen and type checks still pass. This produced a city-creation request to a read-only currency endpoint.

**How to apply:** Check adjacent operations against server routes and keep a request-path regression assertion for affected mutations; successful generation alone does not validate routing.

## Key facts
Binary schemas shared with the server must not rely on browser-only type globals.

**Why:** Orval emits `Blob` aliases for named binary schemas, but the server's shared validation package intentionally excludes DOM libraries.

**How to apply:** Bind generated binary aliases to Node's Blob through the repeatable code-generation pipeline and include the required Node typings; do not add DOM globals or hand-edit generated output.

- orval config is at `lib/api-spec/orval.config.ts`
- Parameters live under `components: parameters:` (e.g. RestaurantId, InvoiceId, OwnerId)
- Schemas live under `components: schemas:`
- Hook names are camelCase of operationId prefixed with `use` (e.g. `changeOwnerPassword` → `useChangeOwnerPassword`)
- QueryKey functions follow pattern: `getList<Name>QueryKey()` or `getGet<Name>QueryKey(id)`
