---
name: Network write safety
description: Reconnection must not silently replay operations or treat an outage as a logout.
---

Do not automatically queue or retry writes after an outage. A response lost after submission means the outcome is unknown, not necessarily that the write failed.

**Why:** Owners and administrators perform financially significant and potentially duplicating operations. The user requested outage testing and protection particularly while saving; repeating a successful but unconfirmed write can be worse than requiring review.

**How to apply:** Keep drafts on failure, distinguish confirmed authorization failures from connectivity/server errors, and instruct the user to inspect the saved record before retrying an uncertain operation. Do not persist passwords, verification codes, or sensitive form contents as an offline draft. This is not a promise of server-side idempotency or full offline operation.
