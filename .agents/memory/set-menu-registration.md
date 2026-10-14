---
name: Set Menu registration flow
description: The user's account-only registration scope and later establishment onboarding.
---

New owner registration collects the main management account's details and commercial documentation only. Do not request or automatically create a first establishment during registration. Establishments and branches are added later.

The commercial register upload on `/vendor/register` must accept PDF rather than images. The VAT number is omitted from registration, not deleted from existing accounts or unrelated profile/billing forms.

Keep agreement acceptance and email verification. Review must support an owner with no establishments while preserving legacy establishments and their existing approval/subscription behavior.

**Why:** The user explicitly changed the registration scope to simplify it: remove the entire first-establishment section, use PDF for commercial documentation, and remove VAT.

**How to apply:** Treat account registration and establishment creation as separate user actions. Do not reintroduce establishment requirements or remove existing account/branch data when updating registration.