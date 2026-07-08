---
name: Set Menu auth quirk
description: How owner login/password storage actually works in the Set Menu app — useful before testing or debugging owner auth.
---

- `set_menu_owner_accounts.password_hash` stores the password in **plaintext**, not a real hash (registration route does `passwordHash: body.data.password` with no hashing call).
- Login is via `POST /api/auth/login` with `{ email, password }` — **not** phone number. The owner record also has a `phone` field but it is not used for login.

**Why:** discovered while writing/testing an owner-facing feature and needing to authenticate as a seeded owner via curl/e2e — phone-based login attempts 404/400 until you switch to email.

**How to apply:** when writing test plans or debugging owner-auth issues, always use the owner's `email` + the raw value in `password_hash` as credentials.
