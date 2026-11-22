---
name: Admin CSV spreadsheet compatibility
description: Preserve Arabic, user text, and identifiers in CSV downloads for spreadsheet users.
---

Treat phone and registration numbers as identifiers, not numerical quantities. Use a native file download so the browser receives the UTF-8 BOM unchanged. Use a text marker, not a formula, when preventing a spreadsheet from interpreting an identifier or formula-like text.

**Why:** CSV quoting preserves separators but does not stop formula interpretation or loss of leading zeros. A decoded text response can also strip the BOM before a file is saved.

**How to apply:** Preserve the download bytes, keep real numeric values numeric, and note that generic CSV parsers may retain the leading apostrophe used as the spreadsheet text marker.
