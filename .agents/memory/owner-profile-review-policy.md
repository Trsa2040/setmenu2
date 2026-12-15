---
name: Owner account profile review
description: Account changes require Super Admin review without changing approved identity immediately.
---

Stage changes to core owner account details for Super Admin approval or rejection. Keep approved account data and login identity unchanged while pending; rejection must not overwrite approved data. Show pending status to the owner and a discoverable request to Super Admin, including owners with no branches.

**Why:** The user explicitly requested successful saves as “قيد الموافقة” with formal approval or rejection instead of profile save errors.

**How to apply:** Do not substitute account deactivation or branch registration approval for profile-change review. Revalidate uniqueness and current approved values when approving, and prevent decisions against an old screen from approving a resubmitted revision. Supporting audit or notification failures must not turn a committed save into a false failure.

Every owner account profile-change request must include explicit acceptance of the current registration agreement. Store the exact accepted version, text, and timestamp with the review; show this evidence and the accepted text to Super Admin, and block approval when acceptance is missing. Keep superseded request records so their acceptance evidence remains intact.

**Why:** The user requires agreement acceptance before saving account changes and visible proof of acceptance during Super Admin review.

**How to apply:** Load and display the current agreement in the owner edit flow, require a checkbox before submission, verify the submitted version against the current server-side terms, and persist the acceptance atomically with the pending review.

Owner ad management must not allow self-approval of pending ads. Pausing/resuming previously approved ads is different from editing their content: content changes require fresh review. Deleting an ad removes it from display without destroying historical paid invoices.

**Why:** The user requested owner-side save, activate/pause and delete controls; financial history and central approval remain protected.

**How to apply:** Preserve invoice references and authorization boundaries across owner and admin views.

Live ad refresh must reconcile each text field independently and save only edited fields; retaining an entire dirty form is not sufficient.

**Why:** Preserving a drafted title while freezing the whole form caused an untouched, stale description to overwrite a newer server description on save.

**How to apply:** Refresh untouched fields, retain genuine local edits, preserve explicit clearing, and exclude unchanged fields from save requests.
