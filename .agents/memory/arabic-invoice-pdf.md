---
name: Arabic invoice PDF rendering
description: Arabic shaping and bidi pitfalls found while visually checking downloadable invoices.
---

Verify Arabic PDFs visually, not merely by checking a successful PDF response or its file signature. Contextual glyphs and text direction can be broken in an otherwise valid PDF.

**Why:** The initial embedded-font implementation passed binary checks but rendered missing or widely spaced glyphs. Forcing RTL after jsPDF's Arabic processing then reversed the text twice.

**How to apply:** For the current Amiri/jsPDF renderer, let its Arabic plugin perform contextual shaping and bidi without forcing setR2L(true). Keep Western numeric runs separate. After renderer/font changes, render a sample invoice page and inspect both Arabic labels and numeric calculation lines.
