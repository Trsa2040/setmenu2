---
name: Owner account profile review
description: Account changes require Super Admin review without changing approved identity immediately.
---

Stage changes to core owner account details for Super Admin approval or rejection. Keep approved account data and login identity unchanged while pending; rejection must not overwrite approved data. Show pending status to the owner and a discoverable request to Super Admin, including owners with no branches.

**Why:** The user explicitly requested successful saves as “قيد الموافقة” with formal approval or rejection instead of profile save errors.

**How to apply:** Do not substitute account deactivation or branch registration approval for profile-change review. Revalidate uniqueness and current approved values when approving, and prevent decisions against an old screen from approving a resubmitted revision. Supporting audit or notification failures must not turn a committed save into a false failure.

Owner ad management must not allow self-approval of pending ads. Pausing/resuming previously approved ads is different from editing their content: content changes require fresh review. Deleting an ad removes it from display without destroying historical paid invoices.

**Why:** The user requested owner-side save, activate/pause and delete controls; financial history and central approval remain protected.

**How to apply:** Preserve invoice references and authorization boundaries across owner and admin views.

Live ad refresh must reconcile each text field independently and save only edited fields; retaining an entire dirty form is not sufficient.

**Why:** Preserving a drafted title while freezing the whole form caused an untouched, stale description to overwrite a newer server description on save.

**How to apply:** Refresh untouched fields, retain genuine local edits, preserve explicit clearing, and exclude unchanged fields from save requests.
