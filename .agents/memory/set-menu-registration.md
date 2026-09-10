---
name: Set Menu registration flow
description: How new owner registration stays coupled to the first establishment and its approval.
---

New owner registration collects both account details and the first establishment's name, city, kind, and logo.

Account creation, agreement acceptance, first-establishment creation, analytics initialization, and default meal-package creation are one database transaction. The establishment stays pending and inactive until the registration agreement is approved.

Approving or rejecting the registration agreement updates the pending first establishment in the same transaction. Approval activates it and creates the initial subscription invoice; rejection keeps it hidden.

**Why:** Creating only an owner account and agreement left approved owners with no establishment or logo to display.

**How to apply:** Keep new-owner registration and registration-agreement decisions coupled to the first establishment; never create or approve one without the other.