import { createHash, randomUUID } from "crypto";

const CANONICAL_IMAGE_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
  "image/webp": "webp",
};

export type ImageUploadPurpose = "logo" | "commercial_register";

export const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024;

export function isImageUploadPurpose(value: string): value is ImageUploadPurpose {
  return value === "logo" || value === "commercial_register";
}

export function getCanonicalImageExtension(contentType: string): string | null {
  return CANONICAL_IMAGE_EXTENSIONS[contentType.trim().toLowerCase()] ?? null;
}

export function isPrivateCommercialRegisterUpload(metadata: unknown): boolean {
  if (!metadata || typeof metadata !== "object") return false;
  return (metadata as Record<string, unknown>).setMenuUploadPurpose === "commercial_register";
}

export function hasStagedUploadCapability(objectPath: string, sessionPaths: string[] = []): boolean {
  return sessionPaths.includes(objectPath);
}

export function getUploadSessionFingerprint(sessionId: string): string {
  return createHash("sha256").update(`set-menu-document:${sessionId}`).digest("hex");
}

/** Object-scoped staging survives concurrent whole-session writes without exposing the session ID. */
export function hasUploadSessionCapability(metadata: unknown, sessionId: string): boolean {
  return Boolean(sessionId && metadata && typeof metadata === "object" &&
    (metadata as Record<string, unknown>).setMenuStagingSessionHash === getUploadSessionFingerprint(sessionId));
}

export function canAccessCommercialRegisterUpload({
  isBound,
  hasStagingCapability,
  hasAuthorizedAccount,
}: {
  isBound: boolean;
  hasStagingCapability: boolean;
  hasAuthorizedAccount: boolean;
}): boolean {
  return isBound ? hasAuthorizedAccount : hasStagingCapability;
}

export function createTimestampedImageBasename(
  contentType: string,
  timestamp = Date.now(),
  uniqueId = randomUUID(),
): string {
  const extension = getCanonicalImageExtension(contentType);
  if (!extension) {
    throw new Error("Unsupported image content type");
  }
  if (!Number.isSafeInteger(timestamp) || timestamp <= 0) {
    throw new Error("Invalid image upload timestamp");
  }

  const compactId = uniqueId.replaceAll("-", "").toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(compactId)) {
    throw new Error("Invalid image upload identifier");
  }

  const numericId = BigInt(`0x${compactId}`).toString(10);
  return `${timestamp}${numericId}.${extension}`;
}

export const isManagedPrivateObjectPath = (value: string): boolean =>
  /^\/api\/storage\/objects\/uploads\/(?:[0-9a-f-]{36}|[0-9]+\.(?:jpg|png|gif|webp))$/i.test(value);

export const isAllowedImageUrl = (value: string): boolean =>
  value.startsWith("https://") || isManagedPrivateObjectPath(value);