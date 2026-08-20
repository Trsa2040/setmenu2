---
name: Registration agreement version history
description: Immutable version-to-text rules for owner registration agreements, including legacy acceptance backfill.
---

Registration-agreement versions are immutable identifiers for their exact text. Never permit one version to be associated with different terms, even after the active agreement changes away and later returns to that version.

**Why:** A registrant may have reviewed an earlier copy of a version. Reusing the version with changed text would make the persisted acceptance snapshot falsely imply acceptance of the newer terms.

**How to apply:** Before changing the active agreement or creating a registration acceptance, backfill the immutable registry from every historical registration acceptance and validate the current mapping inside the same transaction. If historic snapshots or the registry disagree for a version, fail closed and require an explicit data resolution.