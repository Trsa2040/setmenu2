import { randomInt } from "crypto";
import bcrypt from "bcrypt";
import { Router, type IRouter, type NextFunction, type Request, type Response } from "express";
import { and, count, desc, eq, gt, isNull, lt, sql } from "drizzle-orm";
import {
  db,
  restaurantsTable,
  visitorAccountsTable,
  visitorFavoritesTable,
  visitorOtpCodesTable,
  visitorReportsTable,
} from "@workspace/db";
import {
  AddVisitorFavoriteParams,
  CreateVisitorReportBody,
  GetVisitorMeResponse,
  ListAdminVisitorReportsQueryParams,
  ListAdminVisitorReportsResponse,
  ListVisitorFavoritesResponse,
  RemoveVisitorFavoriteParams,
  RequestVisitorOtpBody,
  RequestVisitorOtpResponse,
  UpdateAdminVisitorReportBody,
  UpdateAdminVisitorReportParams,
  UpdateAdminVisitorReportResponse,
  VerifyVisitorOtpBody,
  VerifyVisitorOtpResponse,
} from "@workspace/api-zod";
import { allowRequest, ipKey } from "../lib/ipRateLimiter";
import { allowPersistentRequest } from "../lib/persistentRateLimiter";
import { sendVisitorOtpSms } from "../lib/twilioSms";
import { requireAdmin } from "../middlewares/requireAdmin";
import { logAudit } from "../lib/adminAuditLog";

const router: IRouter = Router();
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;

class OtpAlreadyConsumedError extends Error {}

function normalizeSaudiPhone(phone: string): string | null {
  const normalized = phone.trim().replace(/[\s-]/g, "");
  if (/^05\d{8}$/.test(normalized)) return `+966${normalized.slice(1)}`;
  if (/^\+9665\d{8}$/.test(normalized)) return normalized;
  return null;
}

function serializeVisitor(row: typeof visitorAccountsTable.$inferSelect) {
  return {
    id: row.id,
    phone: row.phone,
    verifiedAt: row.verifiedAt.toISOString(),
  };
}

function serializeReport(
  row: typeof visitorReportsTable.$inferSelect,
  restaurantName: string | null,
) {
  return {
    id: row.id,
    visitorId: row.visitorId,
    phone: row.phone,
    restaurantId: row.restaurantId,
    restaurantName,
    reportType: row.reportType,
    subject: row.subject,
    details: row.details,
    imageUrl: row.imageUrl,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function requireVisitor(req: Request, res: Response, next: NextFunction): void {
  if (!req.session.visitorAccountId) {
    res.status(401).json({ error: "يلزم التحقق من رقم الجوال لإكمال هذا الإجراء" });
    return;
  }
  next();
}

router.post("/visitor/otp/request", async (req, res): Promise<void> => {
  const ip = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("visitor_otp", ip), 5, 15 * 60 * 1000)) {
    res.status(429).json({ error: "تم تجاوز عدد طلبات الرمز. حاول مجددًا بعد قليل." });
    return;
  }
  const parsed = RequestVisitorOtpBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "رقم الجوال السعودي غير صالح" });
    return;
  }
  const phone = normalizeSaudiPhone(parsed.data.phone);
  if (!phone) {
    res.status(400).json({ error: "رقم الجوال السعودي غير صالح" });
    return;
  }
  if (!allowRequest(ipKey("visitor_otp_phone", phone), 3, 15 * 60 * 1000)) {
    res.status(429).json({ error: "تم إرسال رموز كثيرة لهذا الرقم. حاول مجددًا بعد قليل." });
    return;
  }
  const persistentIpAllowed = await allowPersistentRequest(`visitor_otp_ip:${ip}`, 5, 15 * 60 * 1000);
  const persistentPhoneAllowed = await allowPersistentRequest(`visitor_otp_phone:${phone}`, 3, 15 * 60 * 1000);
  if (!persistentIpAllowed || !persistentPhoneAllowed) {
    res.status(429).json({ error: "تم تجاوز عدد طلبات الرمز. حاول مجددًا بعد قليل." });
    return;
  }

  const code = String(randomInt(100000, 1_000_000));
  const codeHash = await bcrypt.hash(code, 12);
  const expiresAt = new Date(Date.now() + OTP_TTL_MS);
  const [otpRecord] = await db.transaction(async (tx) => {
    await tx
      .update(visitorOtpCodesTable)
      .set({ consumedAt: new Date() })
      .where(and(eq(visitorOtpCodesTable.phone, phone), isNull(visitorOtpCodesTable.consumedAt)));
    return tx.insert(visitorOtpCodesTable).values({ phone, codeHash, expiresAt, requestIp: ip }).returning();
  });

  try {
    await sendVisitorOtpSms(phone, code);
  } catch (error) {
    await db.update(visitorOtpCodesTable)
      .set({ consumedAt: new Date() })
      .where(eq(visitorOtpCodesTable.id, otpRecord.id));
    req.log.error({ err: error }, "Unable to send visitor OTP");
    res.status(502).json({ error: "تعذّر إرسال رمز التحقق حاليًا. تأكد من إعداد رقم الإرسال في Twilio ثم حاول مجددًا." });
    return;
  }

  res.json(RequestVisitorOtpResponse.parse({ message: "تم إرسال رمز التحقق", expiresIn: OTP_TTL_MS / 1000 }));
});

router.post("/visitor/otp/verify", async (req, res): Promise<void> => {
  const ip = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("visitor_otp_verify", ip), 12, 15 * 60 * 1000)) {
    res.status(429).json({ error: "محاولات كثيرة للتحقق. حاول مجددًا بعد قليل." });
    return;
  }
  const parsed = VerifyVisitorOtpBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "أدخل رقم الجوال والرمز المكوّن من 6 أرقام" });
    return;
  }
  const phone = normalizeSaudiPhone(parsed.data.phone);
  if (!phone) {
    res.status(400).json({ error: "رقم الجوال السعودي غير صالح" });
    return;
  }
  const persistentIpAllowed = await allowPersistentRequest(`visitor_otp_verify_ip:${ip}`, 12, 15 * 60 * 1000);
  const persistentPhoneAllowed = await allowPersistentRequest(`visitor_otp_verify_phone:${phone}`, 8, 15 * 60 * 1000);
  if (!persistentIpAllowed || !persistentPhoneAllowed) {
    res.status(429).json({ error: "محاولات كثيرة للتحقق. حاول مجددًا بعد قليل." });
    return;
  }
  const [otp] = await db
    .select()
    .from(visitorOtpCodesTable)
    .where(and(eq(visitorOtpCodesTable.phone, phone), isNull(visitorOtpCodesTable.consumedAt)))
    .orderBy(desc(visitorOtpCodesTable.createdAt))
    .limit(1);

  if (!otp || otp.expiresAt.getTime() < Date.now()) {
    res.status(400).json({ error: "انتهت صلاحية الرمز. اطلب رمزًا جديدًا." });
    return;
  }
  if (otp.attempts >= OTP_MAX_ATTEMPTS) {
    res.status(429).json({ error: "تم تجاوز عدد محاولات الرمز. اطلب رمزًا جديدًا." });
    return;
  }
  const matches = await bcrypt.compare(parsed.data.code, otp.codeHash);
  if (!matches) {
    const [attempted] = await db
      .update(visitorOtpCodesTable)
      .set({ attempts: sql`${visitorOtpCodesTable.attempts} + 1` })
      .where(and(
        eq(visitorOtpCodesTable.id, otp.id),
        isNull(visitorOtpCodesTable.consumedAt),
        gt(visitorOtpCodesTable.expiresAt, new Date()),
        lt(visitorOtpCodesTable.attempts, OTP_MAX_ATTEMPTS),
      ))
      .returning({ attempts: visitorOtpCodesTable.attempts });
    if (!attempted) {
      res.status(429).json({ error: "تم تجاوز عدد محاولات الرمز. اطلب رمزًا جديدًا." });
      return;
    }
    res.status(400).json({ error: "رمز التحقق غير صحيح" });
    return;
  }

  let visitor: typeof visitorAccountsTable.$inferSelect;
  try {
    visitor = await db.transaction(async (tx) => {
      const [consumed] = await tx
        .update(visitorOtpCodesTable)
        .set({ consumedAt: new Date() })
        .where(and(
          eq(visitorOtpCodesTable.id, otp.id),
          isNull(visitorOtpCodesTable.consumedAt),
          gt(visitorOtpCodesTable.expiresAt, new Date()),
          lt(visitorOtpCodesTable.attempts, OTP_MAX_ATTEMPTS),
        ))
        .returning({ id: visitorOtpCodesTable.id });
      if (!consumed) throw new OtpAlreadyConsumedError();
      const [verifiedVisitor] = await tx
        .insert(visitorAccountsTable)
        .values({ phone, verifiedAt: new Date() })
        .onConflictDoUpdate({
          target: visitorAccountsTable.phone,
          set: { verifiedAt: new Date() },
        })
        .returning();
      return verifiedVisitor;
    });
  } catch (error) {
    if (error instanceof OtpAlreadyConsumedError) {
      res.status(400).json({ error: "تم استخدام الرمز أو انتهت صلاحيته. اطلب رمزًا جديدًا." });
      return;
    }
    throw error;
  }

  const retainedSession = {
    restaurantId: req.session.restaurantId,
    restaurantKind: req.session.restaurantKind,
    restaurantName: req.session.restaurantName,
    ownerAccountId: req.session.ownerAccountId,
    adminAccountId: req.session.adminAccountId,
    adminRole: req.session.adminRole,
    adminName: req.session.adminName,
  };
  await new Promise<void>((resolve, reject) => req.session.regenerate((err) => (err ? reject(err) : resolve())));
  Object.assign(req.session, retainedSession);
  req.session.visitorAccountId = visitor.id;
  res.json(VerifyVisitorOtpResponse.parse(serializeVisitor(visitor)));
});

router.get("/visitor/me", requireVisitor, async (req, res): Promise<void> => {
  const [visitor] = await db.select().from(visitorAccountsTable).where(eq(visitorAccountsTable.id, req.session.visitorAccountId!)).limit(1);
  if (!visitor) {
    req.session.destroy(() => undefined);
    res.status(401).json({ error: "انتهت جلسة الزائر" });
    return;
  }
  res.json(GetVisitorMeResponse.parse(serializeVisitor(visitor)));
});

router.get("/visitor/favorites", requireVisitor, async (req, res): Promise<void> => {
  const favorites = await db
    .select({ restaurantId: visitorFavoritesTable.restaurantId })
    .from(visitorFavoritesTable)
    .where(eq(visitorFavoritesTable.visitorId, req.session.visitorAccountId!))
    .orderBy(desc(visitorFavoritesTable.createdAt));
  res.json(ListVisitorFavoritesResponse.parse({ restaurantIds: favorites.map((favorite) => favorite.restaurantId) }));
});

router.post("/visitor/favorites/:restaurantId", requireVisitor, async (req, res): Promise<void> => {
  const params = AddVisitorFavoriteParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [restaurant] = await db.select({ id: restaurantsTable.id }).from(restaurantsTable).where(and(eq(restaurantsTable.id, params.data.restaurantId), isNull(restaurantsTable.deletedAt))).limit(1);
  if (!restaurant) {
    res.status(404).json({ error: "المنشأة غير موجودة" });
    return;
  }
  await db
    .insert(visitorFavoritesTable)
    .values({ visitorId: req.session.visitorAccountId!, restaurantId: params.data.restaurantId })
    .onConflictDoNothing();
  res.status(201).json({ restaurantId: params.data.restaurantId, saved: true });
});

router.delete("/visitor/favorites/:restaurantId", requireVisitor, async (req, res): Promise<void> => {
  const params = RemoveVisitorFavoriteParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  await db.delete(visitorFavoritesTable).where(and(eq(visitorFavoritesTable.visitorId, req.session.visitorAccountId!), eq(visitorFavoritesTable.restaurantId, params.data.restaurantId)));
  res.sendStatus(204);
});

router.post("/visitor/reports", requireVisitor, async (req, res): Promise<void> => {
  const ip = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("visitor_report", ip), 8, 60 * 60 * 1000)) {
    res.status(429).json({ error: "تم تجاوز الحد المسموح للبلاغات. حاول لاحقًا." });
    return;
  }
  const parsed = CreateVisitorReportBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  if (parsed.data.imageUrl && !parsed.data.imageUrl.startsWith("/api/storage/objects/")) {
    res.status(400).json({ error: "رابط الصورة غير صالح" });
    return;
  }
  if (parsed.data.restaurantId) {
    const [restaurant] = await db.select({ id: restaurantsTable.id }).from(restaurantsTable).where(eq(restaurantsTable.id, parsed.data.restaurantId)).limit(1);
    if (!restaurant) {
      res.status(404).json({ error: "المنشأة غير موجودة" });
      return;
    }
  }
  const [visitor] = await db.select().from(visitorAccountsTable).where(eq(visitorAccountsTable.id, req.session.visitorAccountId!)).limit(1);
  if (!visitor) {
    res.status(401).json({ error: "انتهت جلسة الزائر" });
    return;
  }
  const [report] = await db.insert(visitorReportsTable).values({
    visitorId: visitor.id,
    phone: visitor.phone,
    restaurantId: parsed.data.restaurantId ?? null,
    reportType: parsed.data.reportType,
    subject: parsed.data.subject.trim(),
    details: parsed.data.details.trim(),
    imageUrl: parsed.data.imageUrl ?? null,
  }).returning();
  res.status(201).json(serializeReport(report, null));
});

router.get("/admin/visitor-reports", requireAdmin(["super_admin", "verifier", "support_agent"]), async (req, res): Promise<void> => {
  const query = ListAdminVisitorReportsQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }
  const limit = Math.min(query.data.limit ?? 50, 200);
  const offset = query.data.offset ?? 0;
  const filters = query.data.status ? [eq(visitorReportsTable.status, query.data.status)] : [];
  const where = filters.length ? and(...filters) : undefined;
  const [rows, totals] = await Promise.all([
    db.select({ report: visitorReportsTable, restaurantName: restaurantsTable.name })
      .from(visitorReportsTable)
      .leftJoin(restaurantsTable, eq(visitorReportsTable.restaurantId, restaurantsTable.id))
      .where(where)
      .orderBy(desc(visitorReportsTable.createdAt))
      .limit(limit)
      .offset(offset),
    db.select({ total: count() }).from(visitorReportsTable).where(where),
  ]);
  res.setHeader("X-Total-Count", totals[0]?.total ?? 0);
  res.json(ListAdminVisitorReportsResponse.parse(rows.map((row) => serializeReport(row.report, row.restaurantName))));
});

router.patch("/admin/visitor-reports/:reportId", requireAdmin(["super_admin", "verifier", "support_agent"]), async (req, res): Promise<void> => {
  const params = UpdateAdminVisitorReportParams.safeParse(req.params);
  const body = UpdateAdminVisitorReportBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: params.success ? body.error?.message ?? "بيانات غير صالحة" : params.error.message });
    return;
  }
  const [updated] = await db.update(visitorReportsTable).set({ status: body.data.status }).where(eq(visitorReportsTable.id, params.data.reportId)).returning();
  if (!updated) {
    res.status(404).json({ error: "البلاغ غير موجود" });
    return;
  }
  await logAudit(req, "update_visitor_report", { targetType: "visitor_report", targetId: updated.id, targetName: updated.subject, details: `تحديث حالة البلاغ إلى ${updated.status}` });
  const [restaurant] = updated.restaurantId
    ? await db.select({ name: restaurantsTable.name }).from(restaurantsTable).where(eq(restaurantsTable.id, updated.restaurantId)).limit(1)
    : [];
  res.json(UpdateAdminVisitorReportResponse.parse(serializeReport(updated, restaurant?.name ?? null)));
});

export default router;