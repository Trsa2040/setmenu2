import { Router, type IRouter, type Request } from "express";
import { asc, eq } from "drizzle-orm";
import { countriesTable, db } from "@workspace/db";
import { GetVisitorCurrencyOptionsResponse } from "@workspace/api-zod";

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
  { isoCode: "US", nameAr: "الولايات المتحدة", nameEn: "United States", currencyCode: "USD", currencySymbol: "$", flagEmoji: "🇺🇸", fallbackRateFromUsd: "1" },
  { isoCode: "GB", nameAr: "المملكة المتحدة", nameEn: "United Kingdom", currencyCode: "GBP", currencySymbol: "£", flagEmoji: "🇬🇧", fallbackRateFromUsd: "0.79" },
  { isoCode: "TR", nameAr: "تركيا", nameEn: "Türkiye", currencyCode: "TRY", currencySymbol: "₺", flagEmoji: "🇹🇷", fallbackRateFromUsd: "41.2" },
] as const;

let seeded = false;
let ratesCache: { expiresAt: number; rates: Record<string, number> } | null = null;
const geoCache = new Map<string, { expiresAt: number; countryCode: string }>();

async function ensureCountriesSeeded(): Promise<void> {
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
  const [countries, detectedCountryCode, rates] = await Promise.all([
    db.select().from(countriesTable).where(eq(countriesTable.isActive, true)).orderBy(asc(countriesTable.id)),
    detectCountryCode(req),
    currentRates(),
  ]);
  const availableCountryCodes = new Set(countries.map((country) => country.isoCode));
  res.setHeader("Cache-Control", "private, no-store");
  res.json(GetVisitorCurrencyOptionsResponse.parse({
    detectedCountryCode: availableCountryCodes.has(detectedCountryCode) ? detectedCountryCode : "SA",
    countries: countries.map((country) => ({
      id: country.id,
      isoCode: country.isoCode,
      nameAr: country.nameAr,
      nameEn: country.nameEn,
      currencyCode: country.currencyCode,
      currencySymbol: country.currencySymbol,
      flagEmoji: country.flagEmoji,
      rateFromUsd: rates[country.currencyCode] ?? Number(country.fallbackRateFromUsd),
    })),
  }));
});

export default router;