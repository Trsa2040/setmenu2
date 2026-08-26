import { Router, raw as rawBody, type IRouter, type Request, type Response } from "express";
import { Readable } from "stream";
import { and, eq, or } from "drizzle-orm";
import { adminAccountsTable, db, ownerAccountsTable, restaurantsTable, visitorReportsTable } from "@workspace/db";
import { ObjectStorageService, ObjectNotFoundError, detectSafeImageType } from "../lib/objectStorage";
import { allowRequest, ipKey } from "../lib/ipRateLimiter";
import { allowPersistentRequest } from "../lib/persistentRateLimiter";

const router: IRouter = Router();
const objectStorageService = new ObjectStorageService();
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/gif", "image/webp"]);

/**
 * POST /storage/uploads/request-url
 *
 * Request a presigned URL for file upload.
 * The client sends JSON metadata (name, size, contentType) — NOT the file.
 * Then uploads the file directly to the returned presigned URL.
 */
router.post("/storage/uploads/request-url", async (req: Request, res: Response) => {
  const ip = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("storage_upload_url", ip), 20, 60 * 60 * 1000)) {
    res.status(429).json({ error: "تم تجاوز حد رفع الصور. حاول لاحقًا." });
    return;
  }
  res.status(410).json({ error: "تم إيقاف الرفع المباشر. استخدم مسار رفع الصور الآمن." });
});

router.post(
  "/storage/uploads/image",
  rawBody({ type: [...ALLOWED_IMAGE_TYPES], limit: MAX_IMAGE_BYTES }),
  async (req: Request, res: Response) => {
    const ip = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
    if (
      !allowRequest(ipKey("storage_image_upload", ip), 20, 60 * 60 * 1000) ||
      !(await allowPersistentRequest(`storage_image_upload:${ip}`, 20, 60 * 60 * 1000))
    ) {
      res.status(429).json({ error: "تم تجاوز حد رفع الصور. حاول لاحقًا." });
      return;
    }
    const contentType = (req.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (
      body.length < 1 ||
      body.length > MAX_IMAGE_BYTES ||
      !ALLOWED_IMAGE_TYPES.has(contentType) ||
      !detectSafeImageType(body.subarray(0, 32), contentType)
    ) {
      res.status(400).json({ error: "محتوى الصورة غير صالح أو يتجاوز 5 ميجابايت" });
      return;
    }
    try {
      const objectPath = await objectStorageService.uploadPrivateImage(body, contentType);
      res.status(201).json({
        objectPath,
        metadata: {
          name: (req.get("x-file-name") ?? "image").slice(0, 255),
          size: body.length,
          contentType,
        },
      });
    } catch (error) {
      req.log.error({ err: error }, "Error uploading validated image");
      res.status(500).json({ error: "فشل رفع الصورة" });
    }
  },
);

/**
 * GET /storage/public-objects/*
 *
 * Serve public assets from PUBLIC_OBJECT_SEARCH_PATHS.
 * These are unconditionally public — no authentication or ACL checks.
 * IMPORTANT: Always provide this endpoint when object storage is set up.
 */
router.get("/storage/public-objects/*filePath", async (req: Request, res: Response) => {
  try {
    const raw = req.params.filePath;
    const filePath = Array.isArray(raw) ? raw.join("/") : raw;
    const file = await objectStorageService.searchPublicObject(filePath);
    if (!file) {
      res.status(404).json({ error: "File not found" });
      return;
    }

    const response = await objectStorageService.downloadObject(file, 3600, true);

    res.status(response.status);
    response.headers.forEach((value, key) => res.setHeader(key, value));

    if (response.body) {
      const nodeStream = Readable.fromWeb(response.body as ReadableStream<Uint8Array>);
      nodeStream.pipe(res);
    } else {
      res.end();
    }
  } catch (error) {
    req.log.error({ err: error }, "Error serving public object");
    res.status(500).json({ error: "Failed to serve public object" });
  }
});

/**
 * GET /storage/objects/*
 *
 * Serve object entities from PRIVATE_OBJECT_DIR.
 * These are served from a separate path from /public-objects and can optionally
 * be protected with authentication or ACL checks based on the use case.
 */
router.get("/storage/objects/*path", async (req: Request, res: Response) => {
  try {
    const raw = req.params.path;
    const wildcardPath = Array.isArray(raw) ? raw.join("/") : raw;
    const objectPath = `/objects/${wildcardPath}`;
    const objectFile = await objectStorageService.getObjectEntityFile(objectPath);
    const apiPath = `/api/storage/objects/${wildcardPath}`;
    const [[reportReference], [sensitiveRestaurantReference], [sensitiveOwnerReference]] = await Promise.all([
      db.select({ id: visitorReportsTable.id })
        .from(visitorReportsTable)
        .where(eq(visitorReportsTable.imageUrl, apiPath))
        .limit(1),
      db.select({ ownerAccountId: restaurantsTable.ownerAccountId })
        .from(restaurantsTable)
        .where(and(
          or(
            eq(restaurantsTable.commercialRegImageUrl, apiPath),
            eq(restaurantsTable.shopLicenseImageUrl, apiPath),
          ),
        ))
        .limit(1),
      db.select({ ownerAccountId: ownerAccountsTable.id })
        .from(ownerAccountsTable)
        .where(eq(ownerAccountsTable.commercialRegFileUrl, apiPath))
        .limit(1),
    ]);

    if (reportReference || sensitiveRestaurantReference || sensitiveOwnerReference) {
      const adminId = req.session.adminAccountId;
      const [activeAdmin] = adminId
        ? await db.select({ id: adminAccountsTable.id })
            .from(adminAccountsTable)
            .where(and(eq(adminAccountsTable.id, adminId), eq(adminAccountsTable.isActive, true)))
            .limit(1)
        : [];
      const isOwningAccount = Boolean(
        req.session.ownerAccountId &&
        (
          req.session.ownerAccountId === sensitiveRestaurantReference?.ownerAccountId ||
          req.session.ownerAccountId === sensitiveOwnerReference?.ownerAccountId
        ),
      );
      const [activeOwner] = isOwningAccount
        ? await db.select({ id: ownerAccountsTable.id })
            .from(ownerAccountsTable)
            .where(and(
              eq(ownerAccountsTable.id, req.session.ownerAccountId!),
              eq(ownerAccountsTable.isActive, true),
            ))
            .limit(1)
        : [];
      if (!activeAdmin && !activeOwner) {
        res.status(403).json({ error: "ليس لديك صلاحية لعرض هذا الملف" });
        return;
      }
    }

    const response = await objectStorageService.downloadObject(objectFile);

    res.status(response.status);
    response.headers.forEach((value, key) => res.setHeader(key, value));

    if (response.body) {
      const nodeStream = Readable.fromWeb(response.body as ReadableStream<Uint8Array>);
      nodeStream.pipe(res);
    } else {
      res.end();
    }
  } catch (error) {
    if (error instanceof ObjectNotFoundError) {
      req.log.warn({ err: error }, "Object not found");
      res.status(404).json({ error: "Object not found" });
      return;
    }
    req.log.error({ err: error }, "Error serving object");
    res.status(500).json({ error: "Failed to serve object" });
  }
});

export default router;
