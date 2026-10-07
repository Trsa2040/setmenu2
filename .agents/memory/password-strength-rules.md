---
name: Password strength rules
description: Password requirements applied to staff/admin account credentials.
---

Staff/admin passwords must be 8–128 characters and include at least one ASCII
uppercase letter, one digit, and one special character. The same policy should
be reused for account creation and every staff password-change path.

**Why:** Weak staff credentials can provide direct access to the administration
panel; consistent validation prevents one password-setting route from becoming
an exception.

**How to apply:** Use the shared password-policy validation for staff/admin
creation and password updates. Do not broaden the rule to unrelated account
types without an explicit product decision.