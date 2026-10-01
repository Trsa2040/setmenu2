import { describe, expect, it } from "vitest";
import {
  canAccessCommercialRegisterUpload,
  createTimestampedImageBasename,
  hasStagedUploadCapability,
  getCanonicalImageExtension,
  isPrivateCommercialRegisterUpload,
  isManagedPrivateObjectPath,
  MAX_IMAGE_UPLOAD_BYTES,
} from "../lib/uploadValidation";

describe("managed image upload validation", () => {
  it("uses numeric timestamp names and canonical extensions for verified image types", () => {
    const fixedTimestamp = 1_735_689_600_123;
    const first = createTimestampedImageBasename(
      "image/jpeg",
      fixedTimestamp,
      "00000000-0000-4000-8000-000000000001",
    );
    const second = createTimestampedImageBasename(
      "image/jpeg",
      fixedTimestamp,
      "00000000-0000-4000-8000-000000000002",
    );

    expect(first).toMatch(/^\d+\.jpg$/);
    expect(second).toMatch(/^\d+\.jpg$/);
    expect(first).not.toBe(second);
    expect(getCanonicalImageExtension("image/png")).toBe("png");
    expect(getCanonicalImageExtension("image/gif")).toBe("gif");
    expect(getCanonicalImageExtension("image/webp")).toBe("webp");
    expect(getCanonicalImageExtension("image/svg+xml")).toBeNull();
    expect(isManagedPrivateObjectPath(`/api/storage/objects/uploads/${first}`)).toBe(true);
    expect(MAX_IMAGE_UPLOAD_BYTES).toBe(5 * 1024 * 1024);
  });

  it("continues to recognize previously issued UUID private object paths", () => {
    expect(isManagedPrivateObjectPath(
      "/api/storage/objects/uploads/00000000-0000-4000-8000-000000000001",
    )).toBe(true);
    expect(isManagedPrivateObjectPath("/api/storage/objects/uploads/../../private")).toBe(false);
  });

  it("allows only the uploader session to preview before binding and owner/admin after binding", () => {
    const objectPath = "/api/storage/objects/uploads/1735689600123.png";
    const uploaderSessionPaths = [objectPath];
    const otherSessionPaths: string[] = [];

    expect(isPrivateCommercialRegisterUpload({
      setMenuUploadPurpose: "commercial_register",
    })).toBe(true);
    expect(isPrivateCommercialRegisterUpload({
      setMenuUploadPurpose: "logo",
    })).toBe(false);
    expect(hasStagedUploadCapability(objectPath, uploaderSessionPaths)).toBe(true);
    expect(hasStagedUploadCapability(objectPath, otherSessionPaths)).toBe(false);
    expect(canAccessCommercialRegisterUpload({
      isBound: false,
      hasStagingCapability: false,
      hasAuthorizedAccount: false,
    })).toBe(false);
    expect(canAccessCommercialRegisterUpload({
      isBound: false,
      hasStagingCapability: true,
      hasAuthorizedAccount: false,
    })).toBe(true);
    expect(canAccessCommercialRegisterUpload({
      isBound: true,
      hasStagingCapability: true,
      hasAuthorizedAccount: false,
    })).toBe(false);
    expect(canAccessCommercialRegisterUpload({
      isBound: true,
      hasStagingCapability: false,
      hasAuthorizedAccount: true,
    })).toBe(true);
  });
});