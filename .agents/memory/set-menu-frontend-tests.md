---
name: Set Menu frontend tests
description: Run the Set Menu frontend's Vitest checks in this workspace.
---

Run frontend tests with the API server's Vitest dependency, setting the Set Menu artifact root and workflow environment: `PORT=18466 BASE_PATH=/ pnpm --filter @workspace/api-server exec vitest run --root ../set-menu <test files>`.

**Why:** The Set Menu package does not declare Vitest, and its Vite config requires `PORT` when Vitest loads the app config.

**How to apply:** Use this command for frontend tests from the workspace root; choose actual test file paths relative to `artifacts/set-menu`.
