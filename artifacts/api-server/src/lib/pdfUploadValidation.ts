import { PDFDocument } from "pdf-lib";

export const MAX_PDF_UPLOAD_BYTES = 5 * 1024 * 1024;

export const isManagedPdfObjectPath = (value: string): boolean =>
  /^\/api\/storage\/objects\/uploads\/[0-9]+\.pdf$/.test(value);

/** Parse the bounded document, not just its filename or claimed MIME type. */
export async function validatePdfUpload(buffer: Buffer): Promise<boolean> {
  if (
    buffer.length === 0 ||
    buffer.length > MAX_PDF_UPLOAD_BYTES ||
    !/^%PDF-(?:1\.[0-7]|2\.0)(?:\r|\n|\s)/.test(buffer.subarray(0, 16).toString("ascii")) ||
    !buffer.subarray(-1024).toString("ascii").includes("%%EOF")
  ) return false;
  try {
    const document = await PDFDocument.load(buffer, {
      updateMetadata: false,
      throwOnInvalidObject: true,
    });
    return !document.isEncrypted && document.getPageCount() > 0;
  } catch {
    return false;
  }
}
