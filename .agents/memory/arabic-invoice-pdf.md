---
name: Arabic invoice PDF rendering
description: Arabic shaping and bidi pitfalls found while visually checking downloadable invoices.
---

Verify Arabic PDFs visually, not merely by checking a successful PDF response or its file signature. Contextual glyphs and text direction can be broken in an otherwise valid PDF.

**Why:** The initial embedded-font implementation passed binary checks but rendered missing or widely spaced glyphs. Forcing RTL after jsPDF's Arabic processing then reversed the text twice.

**How to apply:** For the current Amiri/jsPDF renderer, let its Arabic plugin perform contextual shaping and bidi without forcing setR2L(true). Keep Western numeric runs separate. After renderer/font changes, render a sample invoice page and inspect both Arabic labels and numeric calculation lines.

Printable and downloadable invoices show both authored venue names when present. Lay out Arabic and Latin name runs separately so a shared line stays readable. The on-screen document shows the selected language; system notes are localized, duplicate ad-title notes are omitted, and manual Arabic-only notes are not guessed in English.

**Why:** A correct browser preview does not prove that the separate PDF output received both names or that Arabic shaping survived export. Guessing a translation of a financial note could change its meaning.

Keep fixture identifiers and unique test markers before opening native print, and prefer inspecting generated HTML or downloaded PDFs for automated checks.

**Why:** An invoice print-flow browser check stopped responding after issuing an invoice. Cancelling the tester did not undo the completed financial writes or run its planned cleanup.

**How to apply:** If a print check stalls, stop it rather than waiting indefinitely, and remove only the synthetic rows whose identifiers and unique markers were verified. Text extraction can verify currency codes and digits, but does not replace visual Arabic-shaping checks.
