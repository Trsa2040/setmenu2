import { hasStagedUploadCapability, hasUploadSessionCapability, isPrivateCommercialRegisterUpload } from "./uploadValidation";
import { isManagedPdfObjectPath } from "./pdfUploadValidation";
import { ObjectStorageService } from "./objectStorage";

const storage = new ObjectStorageService();

/** Existing image references remain readable; every replacement must be a staged, validated PDF. */
export async function validateRegulatoryDocument(
  value: unknown, current: string | null | undefined, stagedPaths: string[] = [],
  sessionId?: string,
): Promise<string | null> {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || value.trim().length > 1000) return "رابط المستند النظامي غير صالح";
  const path = value.trim();
  if (!path) return null;
  if (path === current) return null;
  if (!isManagedPdfObjectPath(path)) return "يجب رفع المستند النظامي كملف PDF عبر المنصة";
  if (hasStagedUploadCapability(path, stagedPaths)) return null;
  if (sessionId) {
    try {
      const file = await storage.getObjectEntityFile(path.slice("/api/storage".length));
      const [metadata] = await file.getMetadata();
      if (metadata.contentType === "application/pdf" &&
          isPrivateCommercialRegisterUpload(metadata.metadata) &&
          hasUploadSessionCapability(metadata.metadata, sessionId)) return null;
    } catch {
      // Missing/unreadable objects never authorize a document attachment.
    }
  }
  return "ارفع ملف PDF من هذا الحساب قبل إرفاقه";
}
