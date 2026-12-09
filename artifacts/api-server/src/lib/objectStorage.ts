import { Storage, File } from "@google-cloud/storage";
import { Readable } from "stream";
import { randomUUID } from "crypto";
import { validatePdfUpload } from "./pdfUploadValidation";
import {
  ObjectAclPolicy,
  ObjectPermission,
  canAccessObject,
  getObjectAclPolicy,
  setObjectAclPolicy,
} from "./objectAcl";
import {
  createTimestampedImageBasename,
  getCanonicalImageExtension,
  type ImageUploadPurpose,
  MAX_IMAGE_UPLOAD_BYTES,
} from "./uploadValidation";

const REPLIT_SIDECAR_ENDPOINT = "http://127.0.0.1:1106";

export const objectStorageClient = new Storage({
  credentials: {
    audience: "replit",
    subject_token_type: "access_token",
    token_url: `${REPLIT_SIDECAR_ENDPOINT}/token`,
    type: "external_account",
    credential_source: {
      url: `${REPLIT_SIDECAR_ENDPOINT}/credential`,
      format: {
        type: "json",
        subject_token_field_name: "access_token",
      },
    },
    universe_domain: "googleapis.com",
  },
  projectId: "",
});

export class ObjectNotFoundError extends Error {
  constructor() {
    super("Object not found");
    this.name = "ObjectNotFoundError";
    Object.setPrototypeOf(this, ObjectNotFoundError.prototype);
  }
}

export class ObjectStorageService {
  constructor() {}

  getPublicObjectSearchPaths(): Array<string> {
    const pathsStr = process.env.PUBLIC_OBJECT_SEARCH_PATHS || "";
    const paths = Array.from(
      new Set(
        pathsStr
          .split(",")
          .map((path) => path.trim())
          .filter((path) => path.length > 0)
      )
    );
    if (paths.length === 0) {
      throw new Error(
        "PUBLIC_OBJECT_SEARCH_PATHS not set. Create a bucket in 'Object Storage' " +
          "tool and set PUBLIC_OBJECT_SEARCH_PATHS env var (comma-separated paths)."
      );
    }
    return paths;
  }

  getPrivateObjectDir(): string {
    const dir = process.env.PRIVATE_OBJECT_DIR || "";
    if (!dir) {
      throw new Error(
        "PRIVATE_OBJECT_DIR not set. Create a bucket in 'Object Storage' " +
          "tool and set PRIVATE_OBJECT_DIR env var."
      );
    }
    return dir;
  }

  async uploadPrivateImage(
    buffer: Buffer,
    contentType: string,
    purpose: ImageUploadPurpose = "logo",
  ): Promise<string> {
    const validatedType = detectSafeImageType(buffer.subarray(0, 32), contentType);
    if (
      buffer.length < 1 ||
      buffer.length > MAX_IMAGE_UPLOAD_BYTES ||
      !validatedType ||
      !getCanonicalImageExtension(validatedType)
    ) {
      throw new Error("Image bytes do not match a supported image type or size");
    }

    const privateDir = this.getPrivateObjectDir();
    const objectBasename = createTimestampedImageBasename(validatedType);
    const fullPath = `${privateDir}/uploads/${objectBasename}`;
    const { bucketName, objectName } = parseObjectPath(fullPath);
    await objectStorageClient.bucket(bucketName).file(objectName).save(buffer, {
      contentType: validatedType,
      resumable: false,
      validation: "crc32c",
      preconditionOpts: { ifGenerationMatch: 0 },
      metadata: {
        cacheControl: "private, max-age=3600",
        metadata: { setMenuUploadPurpose: purpose },
      },
    });
    return `/objects/uploads/${objectBasename}`;
  }

  async uploadPrivatePdf(buffer: Buffer, stagingSessionHash?: string): Promise<string> {
    if (!(await validatePdfUpload(buffer))) throw new Error("Invalid PDF document");
    const basename = `${Date.now()}${BigInt(`0x${randomUUID().replaceAll("-", "")}`)}.pdf`;
    const { bucketName, objectName } = parseObjectPath(`${this.getPrivateObjectDir()}/uploads/${basename}`);
    await objectStorageClient.bucket(bucketName).file(objectName).save(buffer, {
      contentType: "application/pdf",
      resumable: false,
      validation: "crc32c",
      preconditionOpts: { ifGenerationMatch: 0 },
      metadata: {
        cacheControl: "private, no-store",
        metadata: {
          setMenuUploadPurpose: "commercial_register",
          ...(stagingSessionHash ? { setMenuStagingSessionHash: stagingSessionHash } : {}),
        },
      },
    });
    return `/objects/uploads/${basename}`;
  }

  async searchPublicObject(filePath: string): Promise<File | null> {
    for (const searchPath of this.getPublicObjectSearchPaths()) {
      const fullPath = `${searchPath}/${filePath}`;

      const { bucketName, objectName } = parseObjectPath(fullPath);
      const bucket = objectStorageClient.bucket(bucketName);
      const file = bucket.file(objectName);

      const [exists] = await file.exists();
      if (exists) {
        return file;
      }
    }

    return null;
  }

  async downloadObject(
    file: File,
    cacheTtlSec: number = 3600,
    trustedPublicObject: boolean = false,
    prefetchedMetadata?: { contentType?: string; size?: string | number; etag?: string; metadata?: Record<string, string | number | boolean | null> },
  ): Promise<Response> {
    const metadata = prefetchedMetadata ?? (await file.getMetadata())[0];
    const rawAcl = metadata.metadata?.["custom:aclPolicy"];
    let aclPolicy: ObjectAclPolicy | null = null;
    if (typeof rawAcl === "string") {
      try {
        aclPolicy = JSON.parse(rawAcl) as ObjectAclPolicy;
      } catch {
        aclPolicy = null;
      }
    }
    const isPublic = aclPolicy?.visibility === "public";
    const declaredContentType = (metadata.contentType as string) || "application/octet-stream";
    const numericSize = Number(metadata.size ?? 0);

    // For normal-sized uploads (<= 2 MB), read once instead of opening two sequential GCS streams.
    if (!trustedPublicObject && numericSize > 0 && numericSize <= 2 * 1024 * 1024) {
      const [buffer] = await file.download();
      const safeInlineType = detectSafeImageType(buffer.subarray(0, 32), declaredContentType);
      const isPrivatePdf = declaredContentType === "application/pdf"
        && buffer.subarray(0, 5).toString("ascii") === "%PDF-";
      const responseContentType = safeInlineType ?? (isPrivatePdf ? "application/pdf" : "application/octet-stream");
      const headers: Record<string, string> = {
        "Content-Type": responseContentType,
        "Cache-Control": `${isPublic ? "public" : "private"}, max-age=${cacheTtlSec}`,
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "Content-Length": String(buffer.length),
      };
      if (metadata.etag) {
        headers["ETag"] = String(metadata.etag);
      }
      if (!safeInlineType) {
        headers["Content-Disposition"] = isPrivatePdf
          ? 'attachment; filename="commercial-register.pdf"'
          : 'attachment; filename="download"';
        headers["Cache-Control"] = "private, no-store";
      }
      return new Response(new Uint8Array(buffer), { headers });
    }

    const prefix = trustedPublicObject ? null : await readObjectPrefix(file, 32);
    const safeInlineType = prefix ? detectSafeImageType(prefix, declaredContentType) : null;
    const isPrivatePdf = !trustedPublicObject && declaredContentType === "application/pdf"
      && prefix?.subarray(0, 5).toString("ascii") === "%PDF-";
    const responseContentType = trustedPublicObject
      ? declaredContentType
      : safeInlineType ?? (isPrivatePdf ? "application/pdf" : "application/octet-stream");

    const nodeStream = file.createReadStream();
    const webStream = Readable.toWeb(nodeStream) as ReadableStream;

    const headers: Record<string, string> = {
      "Content-Type": responseContentType,
      "Cache-Control": `${isPublic ? "public" : "private"}, max-age=${cacheTtlSec}`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    };
    if (metadata.etag) {
      headers["ETag"] = String(metadata.etag);
    }
    if (!trustedPublicObject && !safeInlineType) {
      headers["Content-Disposition"] = isPrivatePdf
        ? 'attachment; filename="commercial-register.pdf"'
        : 'attachment; filename="download"';
      headers["Cache-Control"] = "private, no-store";
    }
    if (metadata.size) {
      headers["Content-Length"] = String(metadata.size);
    }

    return new Response(webStream, { headers });
  }

  async getObjectEntityUploadURL(): Promise<string> {
    const privateObjectDir = this.getPrivateObjectDir();
    if (!privateObjectDir) {
      throw new Error(
        "PRIVATE_OBJECT_DIR not set. Create a bucket in 'Object Storage' " +
          "tool and set PRIVATE_OBJECT_DIR env var."
      );
    }

    const objectId = randomUUID();
    const fullPath = `${privateObjectDir}/uploads/${objectId}`;

    const { bucketName, objectName } = parseObjectPath(fullPath);

    return signObjectURL({
      bucketName,
      objectName,
      method: "PUT",
      ttlSec: 900,
    });
  }

  async getObjectEntityFileWithMetadata(objectPath: string): Promise<{
    file: File;
    metadata: { contentType?: string; size?: string | number; etag?: string; metadata?: Record<string, string | number | boolean | null> };
  }> {
    if (!objectPath.startsWith("/objects/")) {
      throw new ObjectNotFoundError();
    }

    const parts = objectPath.slice(1).split("/");
    if (parts.length < 2) {
      throw new ObjectNotFoundError();
    }

    const entityId = parts.slice(1).join("/");
    let entityDir = this.getPrivateObjectDir();
    if (!entityDir.endsWith("/")) {
      entityDir = `${entityDir}/`;
    }
    const objectEntityPath = `${entityDir}${entityId}`;
    const { bucketName, objectName } = parseObjectPath(objectEntityPath);
    const bucket = objectStorageClient.bucket(bucketName);
    const objectFile = bucket.file(objectName);
    try {
      const [metadata] = await objectFile.getMetadata();
      return { file: objectFile, metadata: metadata as { contentType?: string; size?: string | number; etag?: string; metadata?: Record<string, string | number | boolean | null> } };
    } catch (error) {
      const code = (error as { code?: number | string })?.code;
      if (code === 404 || code === "404") {
        throw new ObjectNotFoundError();
      }
      throw error;
    }
  }

  async getObjectEntityFile(objectPath: string): Promise<File> {
    if (!objectPath.startsWith("/objects/")) {
      throw new ObjectNotFoundError();
    }

    const parts = objectPath.slice(1).split("/");
    if (parts.length < 2) {
      throw new ObjectNotFoundError();
    }

    const entityId = parts.slice(1).join("/");
    let entityDir = this.getPrivateObjectDir();
    if (!entityDir.endsWith("/")) {
      entityDir = `${entityDir}/`;
    }
    const objectEntityPath = `${entityDir}${entityId}`;
    const { bucketName, objectName } = parseObjectPath(objectEntityPath);
    const bucket = objectStorageClient.bucket(bucketName);
    const objectFile = bucket.file(objectName);
    const [exists] = await objectFile.exists();
    if (!exists) {
      throw new ObjectNotFoundError();
    }
    return objectFile;
  }

  normalizeObjectEntityPath(rawPath: string): string {
    if (!rawPath.startsWith("https://storage.googleapis.com/")) {
      return rawPath;
    }

    const url = new URL(rawPath);
    const rawObjectPath = url.pathname;

    let objectEntityDir = this.getPrivateObjectDir();
    if (!objectEntityDir.endsWith("/")) {
      objectEntityDir = `${objectEntityDir}/`;
    }

    if (!rawObjectPath.startsWith(objectEntityDir)) {
      return rawObjectPath;
    }

    const entityId = rawObjectPath.slice(objectEntityDir.length);
    return `/objects/${entityId}`;
  }

  async trySetObjectEntityAclPolicy(
    rawPath: string,
    aclPolicy: ObjectAclPolicy
  ): Promise<string> {
    const normalizedPath = this.normalizeObjectEntityPath(rawPath);
    if (!normalizedPath.startsWith("/")) {
      return normalizedPath;
    }

    const objectFile = await this.getObjectEntityFile(normalizedPath);
    await setObjectAclPolicy(objectFile, aclPolicy);
    return normalizedPath;
  }

  async canAccessObjectEntity({
    userId,
    objectFile,
    requestedPermission,
  }: {
    userId?: string;
    objectFile: File;
    requestedPermission?: ObjectPermission;
  }): Promise<boolean> {
    return canAccessObject({
      userId,
      objectFile,
      requestedPermission: requestedPermission ?? ObjectPermission.READ,
    });
  }
}

const SAFE_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/gif", "image/webp"]);

async function readObjectPrefix(file: File, maxBytes: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    const stream = file.createReadStream({ start: 0, end: maxBytes - 1 });
    stream.on("data", (chunk: Buffer | Uint8Array) => chunks.push(Buffer.from(chunk)));
    stream.on("end", () => resolve(Buffer.concat(chunks).subarray(0, maxBytes)));
    stream.on("error", reject);
  });
}

export function detectSafeImageType(prefix: Buffer, declaredContentType: string): string | null {
  if (!SAFE_IMAGE_TYPES.has(declaredContentType)) return null;
  if (
    declaredContentType === "image/jpeg" &&
    prefix.length >= 3 &&
    prefix[0] === 0xff &&
    prefix[1] === 0xd8 &&
    prefix[2] === 0xff
  ) return declaredContentType;
  if (
    declaredContentType === "image/png" &&
    prefix.length >= 8 &&
    prefix.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) return declaredContentType;
  if (
    declaredContentType === "image/gif" &&
    prefix.length >= 6 &&
    (prefix.subarray(0, 6).toString("ascii") === "GIF87a" ||
      prefix.subarray(0, 6).toString("ascii") === "GIF89a")
  ) return declaredContentType;
  if (
    declaredContentType === "image/webp" &&
    prefix.length >= 12 &&
    prefix.subarray(0, 4).toString("ascii") === "RIFF" &&
    prefix.subarray(8, 12).toString("ascii") === "WEBP"
  ) return declaredContentType;
  return null;
}

function parseObjectPath(path: string): {
  bucketName: string;
  objectName: string;
} {
  if (!path.startsWith("/")) {
    path = `/${path}`;
  }
  const pathParts = path.split("/");
  if (pathParts.length < 3) {
    throw new Error("Invalid path: must contain at least a bucket name");
  }

  const bucketName = pathParts[1];
  const objectName = pathParts.slice(2).join("/");

  return {
    bucketName,
    objectName,
  };
}

async function signObjectURL({
  bucketName,
  objectName,
  method,
  ttlSec,
}: {
  bucketName: string;
  objectName: string;
  method: "GET" | "PUT" | "DELETE" | "HEAD";
  ttlSec: number;
}): Promise<string> {
  const request = {
    bucket_name: bucketName,
    object_name: objectName,
    method,
    expires_at: new Date(Date.now() + ttlSec * 1000).toISOString(),
  };
  const response = await fetch(
    `${REPLIT_SIDECAR_ENDPOINT}/object-storage/signed-object-url`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(30_000),
    }
  );
  if (!response.ok) {
    throw new Error(
      `Failed to sign object URL, errorcode: ${response.status}, ` +
        `make sure you're running on Replit`
    );
  }

  const data = await response.json() as { signed_url: string };
  return data.signed_url;
}
