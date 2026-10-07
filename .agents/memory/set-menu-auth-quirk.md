---
name: Set Menu auth quirk
description: How owner login/password storage actually works in the Set Menu app — useful before testing or debugging owner auth.
---

- `set_menu_owner_accounts.password_hash` is now **bcrypt-hashed** (cost 12). Registration at `POST /api/owner/register` calls `bcrypt.hash(password, 12)` before insert. Existing plaintext rows were migrated in a one-off script.
- Login uses `verifyOwnerPassword()` in `auth.ts` which transparently handles both bcrypt and legacy plaintext (migrates plaintext on first successful login).
- Login is via `POST /api/auth/login` with `{ email, password }` — **not** phone number. The owner record also has a `phone` field but it is not used for login.

**Why:** discovered while writing/testing an owner-facing feature and needing to authenticate as a seeded owner via curl/e2e — phone-based login attempts 404/400 until you switch to email.

**How to apply:** when writing test plans or debugging owner-auth issues, always use the owner's `email` + their actual password (not the stored hash) as credentials.
