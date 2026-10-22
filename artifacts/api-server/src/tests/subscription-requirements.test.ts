import { afterEach, describe, expect, it, vi } from "vitest";
import { ObjectStorageService } from "../lib/objectStorage";
import { subscriptionRequirementsError } from "../lib/subscriptionRequirements";

const cr = "/api/storage/objects/uploads/12345678901.pdf";
const license = "/api/storage/objects/uploads/12345678902.pdf";
const complete = { logoUrl: "https://example.com/logo.jpg", commercialRegImageUrl: cr, shopLicenseImageUrl: license };

function pdfObjects(contentType = "application/pdf", trusted = true) {
  vi.spyOn(ObjectStorageService.prototype, "getObjectEntityFile").mockResolvedValue({
    getMetadata: async () => [{
      contentType, metadata: trusted ? { setMenuUploadPurpose: "commercial_register" } : {},
    }],
  } as unknown as Awaited<ReturnType<ObjectStorageService["getObjectEntityFile"]>>);
}
afterEach(() => vi.restoreAllMocks());

describe("Subscription attachments gate", () => {
  it("permits a logo and two existing validated private PDFs", async () => {
    pdfObjects();
    expect(await subscriptionRequirementsError(complete)).toBeNull();
  });
  it.each(["logoUrl", "commercialRegImageUrl", "shopLicenseImageUrl"] as const)("blocks missing %s", async (field) => {
    pdfObjects();
    expect(await subscriptionRequirementsError({ ...complete, [field]: "" })).toBeTruthy();
  });
  it("rejects legacy image documents and an external .pdf filename", async () => {
    pdfObjects();
    for (const url of ["https://example.com/document.pdf", "/api/storage/objects/uploads/123.jpg"]) {
      expect(await subscriptionRequirementsError({ ...complete, commercialRegImageUrl: url })).toBeTruthy();
    }
  });
  it("rejects wrong MIME types and missing upload provenance", async () => {
    pdfObjects("image/jpeg");
    expect(await subscriptionRequirementsError(complete)).toBeTruthy();
    vi.restoreAllMocks();
    pdfObjects("application/pdf", false);
    expect(await subscriptionRequirementsError(complete)).toBeTruthy();
  });
  it("fails closed when documents are missing or storage is unavailable", async () => {
    vi.spyOn(ObjectStorageService.prototype, "getObjectEntityFile").mockRejectedValue(new Error("unavailable"));
    expect(await subscriptionRequirementsError(complete)).toBeTruthy();
  });
});

