---
name: Orval response schema reuse
description: Why a new OpenAPI operation's response type sometimes doesn't get its own generated Zod/TS name.
---

When multiple OpenAPI operations' responses `$ref` the same schema (or produce structurally identical inline schemas), Orval's codegen does not always emit a new `<OperationId>Response` export for each one — it can dedupe and reuse the name of whichever operation was defined/emitted first.

**Why:** discovered adding `POST /owner/branches/{branchId}/ads` whose response `$ref`'d the existing `Ad` schema (already reused by `POST /admin/ads`); no `CreateOwnerAdResponse` was generated, but `UpdateAdResponse` (first operation to emit that shape) worked as the validator.

**How to apply:** after running codegen for a new endpoint, grep the generated `api.ts` for the expected `<OperationId>...` exports before importing them. If a `*Response`/`*Body` export is missing, search for other exports with the same field shape (often from a sibling operation on the same resource) and reuse that name instead of assuming codegen failed.
