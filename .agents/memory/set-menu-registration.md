---
name: Set Menu registration flow
description: The user's account-only registration scope and later establishment onboarding.
---

New owner registration collects the main management account's details and commercial documentation only. Do not request or automatically create a first establishment during registration. Establishments and branches are added later.

The commercial register upload on `/vendor/register` must accept PDF rather than images. The VAT number is omitted from registration, not deleted from existing accounts or unrelated profile/billing forms.

Keep agreement acceptance and email verification. Review must support an owner with no establishments while preserving legacy establishments and their existing approval/subscription behavior.

**Why:** The user explicitly changed the registration scope to simplify it: remove the entire first-establishment section, use PDF for commercial documentation, and remove VAT.

**How to apply:** Treat account registration and establishment creation as separate user actions. Do not reintroduce establishment requirements or remove existing account/branch data when updating registration.

Do not send the vendor inbox receipt “تم استلام طلب تسجيل منشأتك” at registration or branch creation. The owner receives the approval notification after administrative approval; the administration's incoming new-branch alert remains enabled. Legacy receipt messages must not appear or count as unread before branch approval.

**Why:** The user explicitly requested “عدم ارسال تم استلام طلب تسجيل منشأتك في صندوق الوارد إلا بعد الاعتماد”.

**How to apply:** Keep operational/admin alerts and other owner correspondence unchanged. Preserve historical messages instead of deleting them, and apply the visibility rule to both list totals and unread counters.

## Central administration review

Account approval is a separate queue from establishment approval. New account requests become reviewable after email confirmation, including accounts with no establishments. Do not use account activity alone as evidence of registration approval.

**Why:** The user needs a visible new-account notification and a direct pending-account review path instead of manually searching establishments.

**How to apply:** Keep dashboard counts, account filters, and the login approval gate consistent with the latest registration acceptance. Preserve existing review permissions and email-verification requirements.

Registration acceptance review is not a commercial-contract editor. Omit the duplicate representative name, party VAT, representative title, end date, and the billing/renewal/cancellation/obligations/internal-notes section from this review. Label contact details “بريد الشركة” and “رقم التواصل”.

**Why:** The user explicitly requested a simpler registration-review form. Shared commercial-agreement fields and historical acceptance evidence must not be deleted as a side effect.

**How to apply:** Leave retired historical values untouched rather than clearing hidden fields on save. Preserve accepted terms, version, and acceptance metadata; keep unrelated commercial agreements and company settings intact.

Branch setup has three distinct states for central administration: draft means the owner has not submitted the branch; pending means the owner requested approval; approved means the branch is accepted for normal restaurant management. Keep drafts out of management lists and approval counts. Show submitted pending branches only in the approval queue, then include them in the normal management list after approval.

**Why:** The user clarified that an unfinished branch must not appear in restaurant management and should appear there only after the owner submits it and central administration approves it.

**How to apply:** Keep draft, review-queue, and approved-management visibility separate across dashboard lists, counts, filters, and exports.