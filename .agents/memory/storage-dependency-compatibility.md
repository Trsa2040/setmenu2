---
name: Storage dependency compatibility
description: Security updates must preserve Replit sidecar authentication and real image delivery
---

Keep the Google Cloud Storage SDK on its maintained v7 line while using the
current Replit sidecar authentication.

**Why:** A security remediation upgrade to v9 passed compilation and API health
checks but broke actual stored-image reads with “Unable to detect a Project Id”.
The App Storage skill explicitly requires v7 for this credential setup.

**How to apply:** Read the App Storage skill before storage dependency upgrades.
Patch vulnerable transitive consumers with narrowly scoped compatible overrides
when the maintained parent has no patched dependency range. Verify a real
existing image request, not only service startup, before declaring success.
