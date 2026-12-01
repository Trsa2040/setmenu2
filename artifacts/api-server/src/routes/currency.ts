import { Router, type IRouter, type Request } from "express";
import { asc, count, eq } from "drizzle-orm";
import { citiesTable, countriesTable, db, visitorCurrencySettingsTable } from "@workspace/db";
import {
  CreateCountryBody,
  GetVisitorCurrencyOptionsResponse,
  ListCountriesResponse,
  UpdateCountryBody,
  UpdateVisitorCurrencySettingsBody,
} from "@workspace/api-zod";
import { visitorCurrencySettings } from "../lib/visitor-currency-settings";
import { requireAdmin } from "../middlewares/requireAdmin";
import { logAudit } from "../lib/adminAuditLog";

const router: IRouter = Router();

const DEFAULT_COUNTRIES = [
  { isoCode: "SA", nameAr: "السعودية", nameEn: "Saudi Arabia", currencyCode: "SAR", currencySymbol: "ر.س", flagEmoji: "🇸🇦", fallbackRateFromUsd: "3.75" },
  { isoCode: "AE", nameAr: "الإمارات", nameEn: "United Arab Emirates", currencyCode: "AED", currencySymbol: "د.إ", flagEmoji: "🇦🇪", fallbackRateFromUsd: "3.6725" },
  { isoCode: "KW", nameAr: "الكويت", nameEn: "Kuwait", currencyCode: "KWD", currencySymbol: "د.ك", flagEmoji: "🇰🇼", fallbackRateFromUsd: "0.307" },
  { isoCode: "BH", nameAr: "البحرين", nameEn: "Bahrain", currencyCode: "BHD", currencySymbol: "د.ب", flagEmoji: "🇧🇭", fallbackRateFromUsd: "0.376" },
  { isoCode: "QA", nameAr: "قطر", nameEn: "Qatar", currencyCode: "QAR", currencySymbol: "ر.ق", flagEmoji: "🇶🇦", fallbackRateFromUsd: "3.64" },
  { isoCode: "OM", nameAr: "عُمان", nameEn: "Oman", currencyCode: "OMR", currencySymbol: "ر.ع", flagEmoji: "🇴🇲", fallbackRateFromUsd: "0.3845" },
  { isoCode: "EG", nameAr: "مصر", nameEn: "Egypt", currencyCode: "EGP", currencySymbol: "ج.م", flagEmoji: "🇪🇬", fallbackRateFromUsd: "50.6" },
  { isoCode: "JO", nameAr: "الأردن", nameEn: "Jordan", currencyCode: "JOD", currencySymbol: "د.أ", flagEmoji: "🇯🇴", fallbackRateFromUsd: "0.709" },
  { isoCode: "US", nameAr: "الولايات المتحدة", nameEn: "United States", currencyCode: "USD", currencySymbol: "USD", flagEmoji: "🇺🇸", fallbackRateFromUsd: "1" },
  { isoCode: "GB", nameAr: "المملكة المتحدة", nameEn: "United Kingdom", currencyCode: "GBP", currencySymbol: "£", flagEmoji: "🇬🇧", fallbackRateFromUsd: "0.79" },
  { isoCode: "TR", nameAr: "تركيا", nameEn: "Türkiye", currencyCode: "TRY", currencySymbol: "₺", flagEmoji: "🇹🇷", fallbackRateFromUsd: "41.2" },
] as const;

let seeded = false;
let ratesCache: { expiresAt: number; rates: Record<string, number> } | null = null;
const geoCache = new Map<string, { expiresAt: number; countryCode: string }>();

export async function ensureCountriesSeeded(): Promise<void> {
  if (seeded) return;
  for (const country of DEFAULT_COUNTRIES) {
    await db
      .insert(countriesTable)
      .values(country)
      .onConflictDoUpdate({
        target: countriesTable.isoCode,
        set: {
          nameAr: country.nameAr,
          nameEn: country.nameEn,
          currencyCode: country.currencyCode,
          currencySymbol: country.currencySymbol,
          flagEmoji: country.flagEmoji,
        },
      });
  }
  seeded = true;
}

router.get("/countries", async (_req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store");
  await ensureCountriesSeeded();
  const rows = await db
    .select({
      id: countriesTable.id,
      isoCode: countriesTable.isoCode,
      nameAr: countriesTable.nameAr,
      nameEn: countriesTable.nameEn,
      currencyCode: countriesTable.currencyCode,
      currencySymbol: countriesTable.currencySymbol,
      flagEmoji: countriesTable.flagEmoji,
      fallbackRateFromUsd: countriesTable.fallbackRateFromUsd,
      isActive: countriesTable.isActive,
      cityCount: count(citiesTable.id),
    })
    .from(countriesTable)
    .leftJoin(citiesTable, eq(citiesTable.countryId, countriesTable.id))
    .groupBy(countriesTable.id)
    .orderBy(asc(countriesTable.id));
  res.json(ListCountriesResponse.parse(rows.map((row) => ({
    ...row,
    fallbackRateFromUsd: Number(row.fallbackRateFromUsd),
    cityCount: Number(row.cityCount),
  }))));
});

router.post("/countries", requireAdmin(["super_admin"]), async (req, res): Promise<void> => {
  const parsed = CreateCountryBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const data = parsed.data;
  const isoCode = data.isoCode.trim().toUpperCase();
  const currencyCode = data.currencyCode.trim().toUpperCase();
  const [existing] = await db.select({ id: countriesTable.id }).from(countriesTable).where(eq(countriesTable.isoCode, isoCode)).limit(1);
  if (existing) { res.status(409).json({ error: "الدولة مسجلة بالفعل" }); return; }
  const [country] = await db.insert(countriesTable).values({
    isoCode,
    nameAr: data.nameAr.trim(),
    nameEn: data.nameEn.trim(),
    currencyCode,
    currencySymbol: data.currencySymbol.trim(),
    flagEmoji: data.flagEmoji.trim(),
    fallbackRateFromUsd: String(data.fallbackRateFromUsd),
  }).returning();
  await logAudit(req, "create_country", { targetType: "country", targetId: country.id, targetName: country.nameAr });
  res.status(201).json({ ...country, fallbackRateFromUsd: Number(country.fallbackRateFromUsd), cityCount: 0 });
});

router.patch("/countries/:countryId", requireAdmin(["super_admin"]), async (req, res): Promise<void> => {
  const countryId = Number(req.params.countryId);
  if (!Number.isInteger(countryId)) { res.status(400).json({ error: "معرّف الدولة غير صالح" }); return; }
  const parsed = UpdateCountryBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const data = parsed.data;
  const updates: Partial<typeof countriesTable.$inferInsert> = {};
  if (data.nameAr !== undefined) updates.nameAr = data.nameAr.trim();
  if (data.nameEn !== undefined) updates.nameEn = data.nameEn.trim();
  if (data.currencyCode !== undefined) updates.currencyCode = data.currencyCode.trim().toUpperCase();
  if (data.currencySymbol !== undefined) updates.currencySymbol = data.currencySymbol.trim();
  if (data.flagEmoji !== undefined) updates.flagEmoji = data.flagEmoji.trim();
  if (data.fallbackRateFromUsd !== undefined) updates.fallbackRateFromUsd = String(data.fallbackRateFromUsd);
  if (data.isActive !== undefined) updates.isActive = data.isActive;
  if (!Object.keys(updates).length) { res.status(400).json({ error: "لا توجد بيانات للتحديث" }); return; }
  const [country] = await db.update(countriesTable).set(updates).where(eq(countriesTable.id, countryId)).returning();
  if (!country) { res.status(404).json({ error: "الدولة غير موجودة" }); return; }
  const [{ cityCount }] = await db.select({ cityCount: count(citiesTable.id) }).from(citiesTable).where(eq(citiesTable.countryId, countryId));
  seeded = false;
  await logAudit(req, "update_country", { targetType: "country", targetId: countryId, targetName: country.nameAr });
  res.json({ ...country, fallbackRateFromUsd: Number(country.fallbackRateFromUsd), cityCount: Number(cityCount) });
});

router.delete("/countries/:countryId", requireAdmin(["super_admin"]), async (req, res): Promise<void> => {
  const countryId = Number(req.params.countryId);
  if (!Number.isInteger(countryId)) { res.status(400).json({ error: "معرّف الدولة غير صالح" }); return; }
  const [country] = await db.select().from(countriesTable).where(eq(countriesTable.id, countryId)).limit(1);
  if (!country) { res.status(404).json({ error: "الدولة غير موجودة" }); return; }
  const [{ cityCount }] = await db.select({ cityCount: count(citiesTable.id) }).from(citiesTable).where(eq(citiesTable.countryId, countryId));
  if (Number(cityCount) > 0) { res.status(409).json({ error: "لا يمكن حذف دولة مرتبطة بمدن؛ عطّلها بدلًا من ذلك" }); return; }
  await db.delete(countriesTable).where(eq(countriesTable.id, countryId));
  seeded = false;
  await logAudit(req, "delete_country", { targetType: "country", targetId: countryId, targetName: country.nameAr });
  res.json({ ok: true });
});

function normalizedIp(req: Request): string {
  return String(req.ip ?? req.socket.remoteAddress ?? "").replace(/^::ffff:/, "");
}

function isPublicIp(ip: string): boolean {
  if (!ip || ip === "::1" || ip === "127.0.0.1") return false;
  if (/^10\./.test(ip) || /^192\.168\./.test(ip) || /^169\.254\./.test(ip)) return false;
  const match = ip.match(/^172\.(\d+)\./);
  if (match && Number(match[1]) >= 16 && Number(match[1]) <= 31) return false;
  return true;
}

async function detectCountryCode(req: Request): Promise<string> {
  const ip = normalizedIp(req);
  if (!isPublicIp(ip)) return "SA";
  const cached = geoCache.get(ip);
  if (cached && cached.expiresAt > Date.now()) return cached.countryCode;
  try {
    const response = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, {
      signal: AbortSignal.timeout(2500),
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return "SA";
    const payload = await response.json() as { success?: boolean; country_code?: string };
    const countryCode = payload.success === false ? "SA" : String(payload.country_code ?? "SA").toUpperCase();
    geoCache.set(ip, { countryCode, expiresAt: Date.now() + 24 * 60 * 60 * 1000 });
    if (geoCache.size > 5000) geoCache.clear();
    return countryCode;
  } catch {
    return "SA";
  }
}

async function currentRates(): Promise<Record<string, number>> {
  if (ratesCache && ratesCache.expiresAt > Date.now()) return ratesCache.rates;
  try {
    const response = await fetch("https://open.er-api.com/v6/latest/USD", {
      signal: AbortSignal.timeout(3000),
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return {};
    const payload = await response.json() as { result?: string; rates?: Record<string, number> };
    if (payload.result !== "success" || !payload.rates) return {};
    ratesCache = { rates: payload.rates, expiresAt: Date.now() + 6 * 60 * 60 * 1000 };
    return payload.rates;
  } catch {
    return {};
  }
}

router.get("/visitor/currency-options", async (req, res): Promise<void> => {
  await ensureCountriesSeeded();
  const [countries, detectedCountryCode, settings] = await Promise.all([
    db.select().from(countriesTable).orderBy(asc(countriesTable.id)),
    detectCountryCode(req),
    visitorCurrencySettings(),
  ]);
  const rates = await currentRates();
  res.setHeader("Cache-Control", "private, no-store");
  res.json(GetVisitorCurrencyOptionsResponse.parse({
    selectorVisible: settings.selectorVisible,
    defaultCurrencyCode: "SAR",
    availableCurrencyCodes: settings.currencies.filter(c => c.enabled).map(c => c.code),
    detectedCountryCode,
    // Include disabled currencies as source rates for existing prices, never as selectable options.
    countries: settings.currencies.map((currency, index) => {
      const country = countries.find(c => c.currencyCode === currency.code);
      return {
        id: country?.id ?? -(index + 1),
        isoCode: country?.isoCode ?? String(index).padStart(2, "0"),
        nameAr: currency.nameAr, nameEn: currency.nameEn,
        currencyCode: currency.code, currencySymbol: currency.code,
        flagEmoji: country?.flagEmoji ?? "",
        rateFromUsd: rates[currency.code] ?? currency.rateFromUsd,
      };
    }),
  }));
});

router.get("/admin/visitor-currencies", requireAdmin(["super_admin"]), async (_req, res): Promise<void> => {
  await ensureCountriesSeeded();
  res.setHeader("Cache-Control", "private, no-store");
  res.json(await visitorCurrencySettings());
});

router.patch("/admin/visitor-currencies", requireAdmin(["super_admin"]), async (req, res): Promise<void> => {
  const parsed = UpdateVisitorCurrencySettingsBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const settings = parsed.data;
  if (new Set(settings.currencies.map(c => c.code)).size !== settings.currencies.length ||
      !settings.currencies.some(c => c.code === "SAR" && c.rateFromUsd > 0) ||
      settings.currencies.some(c => !c.nameAr.trim() || !c.nameEn.trim() || !Number.isFinite(c.rateFromUsd))) {
    res.status(400).json({ error: "تأكد من عدم تكرار العملات ووجود SAR وأسماء صحيحة" }); return;
  }
  await ensureCountriesSeeded();
  const previous = await visitorCurrencySettings();
  // Retain source rates used by old prices; hiding a currency is not deletion.
  if (previous.currencies.some(c => !settings.currencies.some(next => next.code === c.code))) {
    res.status(400).json({ error: "أخفِ العملة بدلاً من حذفها للحفاظ على الأسعار القديمة" }); return;
  }
  await db.update(visitorCurrencySettingsTable).set(settings).where(eq(visitorCurrencySettingsTable.id, 1));
  await logAudit(req, "update_visitor_currencies", { targetType: "settings", targetId: 1 });
  res.json(settings);
});

export default router;