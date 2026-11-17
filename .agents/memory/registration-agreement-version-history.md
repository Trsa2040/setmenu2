---
name: Registration agreement version history
description: Immutable version-to-text rules for owner registration agreements, including legacy acceptance backfill.
---

Registration-agreement versions are immutable identifiers for their exact text. Never permit one version to be associated with different terms, even after the active agreement changes away and later returns to that version.

**Why:** A registrant may have reviewed an earlier copy of a version. Reusing the version with changed text would make the persisted acceptance snapshot falsely imply acceptance of the newer terms.

**How to apply:** Before changing the active agreement or creating a registration acceptance, backfill the immutable registry from every historical registration acceptance and validate the current mapping inside the same transaction. If historic snapshots or the registry disagree for a version, fail closed and require an explicit data resolution.

Registration acceptance records linked to an owner are historical evidence and must not be exposed to the same deletion lifecycle as commercial agreements. Unlinked, incomplete registration attempts may be deleted administratively.

**Why:** Deleting a linked registration acceptance would remove proof of which terms an owner accepted and when. An unlinked attempt proves no completed account relationship and otherwise leaves permanent administrative clutter.

**How to apply:** Permit printing for both record types. Permit permanent deletion for commercial agreements and unlinked registration attempts only; enforce protection of linked acceptances in the API, not just the frontend.

The vendor main dashboard Agreement shortcut shows current registration terms for reading and printing, not agreement PDF uploads or a new acceptance flow.

**Why:** The user explicitly chose “عرض شروط اتفاقية التسجيل” for the dashboard icon and added “مع امكانية طباعتها”.

**How to apply:** Label the displayed terms as current and keep the original legal text unchanged. Opening or printing must never modify the owner's historical acceptance.