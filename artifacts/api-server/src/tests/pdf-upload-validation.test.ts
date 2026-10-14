import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { isManagedPdfObjectPath, MAX_PDF_UPLOAD_BYTES, validatePdfUpload } from "../lib/pdfUploadValidation";

describe("commercial register PDF validation", () => {
  it("accepts a parseable PDF containing a page", async () => {
    const pdf = await PDFDocument.create();
    pdf.addPage();
    expect(await validatePdfUpload(Buffer.from(await pdf.save()))).toBe(true);
  });
  it("rejects images, renamed content and forged PDF headers", async () => {
    for (const value of ["<html>not a PDF</html>", "\x89PNG\r\n", "%PDF-1.7\nnot a document\n%%EOF", ""]) {
      expect(await validatePdfUpload(Buffer.from(value))).toBe(false);
    }
  });
  it("rejects zero-page PDFs and truncated documents", async () => {
    const empty = await PDFDocument.create();
    expect(await validatePdfUpload(Buffer.from(await empty.save({ addDefaultPage: false })))).toBe(false);
    empty.addPage();
    const valid = Buffer.from(await empty.save());
    expect(await validatePdfUpload(valid.subarray(0, valid.length - 64))).toBe(false);
  });
  it("rejects oversized files before parsing", async () => {
    expect(await validatePdfUpload(Buffer.alloc(MAX_PDF_UPLOAD_BYTES + 1))).toBe(false);
  });
  it("recognizes only server-generated PDF paths, not images, external URLs or traversal", () => {
    expect(isManagedPdfObjectPath("/api/storage/objects/uploads/176000001123.pdf")).toBe(true);
    for (const path of ["/api/storage/objects/uploads/123.png", "https://example.com/a.pdf",
      "/api/storage/objects/uploads/../123.pdf", "/api/storage/objects/uploads/123.pdf?x=1"]) {
      expect(isManagedPdfObjectPath(path)).toBe(false);
    }
  });
});
