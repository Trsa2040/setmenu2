---
name: Language switching stability
description: Why Set Menu reloads the page when changing between Arabic and English.
---

Persist the selected locale and reload the page when the user switches languages.

**Why:** The English compatibility layer translates existing Arabic DOM text. Trying to restore that text live can race with React rendering and prevent a reliable return to Arabic.

**How to apply:** Keep language changes routed through the shared language provider. If a language query parameter is present, update it before reloading so it does not override the stored selection.