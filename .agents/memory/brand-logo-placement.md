---
name: Set Menu brand logo placement and typography
description: Durable rules for keeping the bilingual Set Menu brand lockup identical across Arabic and English views.
---

Keep the bilingual Set Menu brand lockup (`سيت منيو` in `#F59E2D` + `Set Menu` in `#3B2414` with both taglines centered underneath) visually identical across Arabic and English, and keep the visitor desktop header logo fixed on the right side in both languages.

**Why:** In English mode, `index.css` sets `html[data-language="en"] [dir="rtl"] { direction: ltr; }` and switches `--app-font-sans` to `Inter`, while `i18n.tsx` auto-translates `سيت منيو` to `Set Menu`. The user explicitly confirmed keeping the logo fixed on the right side of the header in both languages with optically matched Arabic/Latin heights.

**How to apply:** Mark brand lockup text with `data-no-translate`, set inline `fontFamily: "'Tajawal', sans-serif"` and `direction: "rtl"` on the lockup row, and keep the visitor desktop header grid anchored with `direction: "rtl"` (while keeping `<nav>` in the active language direction).
