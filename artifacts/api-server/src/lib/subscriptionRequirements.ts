import { ObjectStorageService } from "./objectStorage";
import { isManagedPdfObjectPath } from "./pdfUploadValidation";
import { isPrivateCommercialRegisterUpload } from "./uploadValidation";

type Attachments = {
  logoUrl: string | null;
  commercialRegImageUrl: string | null;
  shopLicenseImageUrl: string | null;
};
const storage = new ObjectStorageService();

/** Never activate from filenames alone: the upload must still exist and be a validated private PDF. */
async function isStoredPdf(path: string | null): Promise<boolean> {
  if (!path || !isManagedPdfObjectPath(path)) return false;
  try {
    const file = await storage.getObjectEntityFile(path.slice("/api/storage".length));
    const [metadata] = await file.getMetadata();
    return metadata.contentType === "application/pdf" && isPrivateCommercialRegisterUpload(metadata.metadata);
  } catch {
    return false;
  }
}

export async function subscriptionRequirementsError(branch: Attachments): Promise<string | null> {
  const [cr, license] = await Promise.all([
    isStoredPdf(branch.commercialRegImageUrl), isStoredPdf(branch.shopLicenseImageUrl),
  ]);
  return branch.logoUrl?.trim() && cr && license
    ? null
    : "يرجى رفع الشعار، السجل التجاري (PDF)، ورخصة المحل (PDF) قبل تفعيل الاشتراك.";
}
