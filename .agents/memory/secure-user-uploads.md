---
name: Secure user uploads
description: Why Set Menu user images use bounded server-side ingestion and canonical private paths.
---

User-supplied images must use bounded server-side ingestion with raster signature verification; do not restore direct signed PUT uploads for this product.

**Why:** Signed upload URL issuance validates only caller-declared metadata and cannot enforce the actual bytes uploaded, allowing storage exhaustion and executable-content abuse.

**How to apply:** Keep uploads at 5 MiB or less, accept only verified JPEG/PNG/GIF/WebP bytes, store regulated documents as canonical managed private-object paths, and authorize them on download.