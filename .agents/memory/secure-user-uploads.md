---
name: Secure user uploads
description: Why Set Menu user images use bounded server-side ingestion and canonical private paths.
---

User-supplied images must use bounded server-side ingestion with raster signature verification; do not restore direct signed PUT uploads for this product.

**Why:** Signed upload URL issuance validates only caller-declared metadata and cannot enforce the actual bytes uploaded, allowing storage exhaustion and executable-content abuse.

**How to apply:** Keep uploads at 5 MiB or less, accept only verified JPEG/PNG/GIF/WebP bytes, store regulated documents as canonical managed private-object paths, and authorize them on download.

Do not send original filenames in HTTP headers, and use the actual Canvas output MIME type rather than the requested encoding.

**Why:** Browser Fetch rejects Arabic filenames in header values before the request reaches the server; Canvas can fall back from WebP to PNG, causing valid bytes to fail signature/MIME checks if mislabeled.

**How to apply:** Keep user filenames out of transport headers and generate storage names on the server; derive processed file extensions and content types from the resulting blob.

Regulated documents need protection during pre-registration staging, not only after they are linked to an owner or establishment.

**Why:** Database-reference authorization alone leaves freshly uploaded commercial-register images anonymously readable before the registration is submitted.

**How to apply:** Mark document purpose at ingestion, allow only the uploader's scoped staging session to preview unbound documents, and require active owner/admin authorization once bound.