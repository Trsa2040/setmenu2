import { count, eq } from "drizzle-orm";
import {
  citiesTable,
  db,
  mealPackagesTable,
  restaurantAnalyticsTable,
  restaurantImagesTable,
  restaurantsTable,
} from "@workspace/db";

const svg = (label: string, hue: number) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 700"><defs><linearGradient id="g" x1="0" x2="1" y1="0" y2="1"><stop offset="0%" stop-color="hsl(${hue},70%,78%)"/><stop offset="100%" stop-color="hsl(${hue + 42},68%,38%)"/></linearGradient></defs><rect width="900" height="700" rx="70" fill="url(#g)"/><circle cx="700" cy="110" r="130" fill="rgba(255,255,255,.22)"/><circle cx="180" cy="560" r="170" fill="rgba(0,0,0,.12)"/><rect x="185" y="155" width="530" height="390" rx="54" fill="rgba(255,255,255,.28)"/><text x="450" y="365" text-anchor="middle" font-size="58" font-family="Arial" font-weight="700" fill="#fff">${label}</text></svg>`)}`;

export async function ensureSetMenuSeeded(): Promise<void> {
  const [{ value }] = await db.select({ value: count() }).from(citiesTable);

  if (value > 0) {
    return;
  }

  const [riyadh, makkah, jeddah] = await db
    .insert(citiesTable)
    .values([
      { nameAr: "الرياض", nameEn: "Riyadh", isActive: true },
      { nameAr: "مكة", nameEn: "Makkah", isActive: true },
      { nameAr: "جدة", nameEn: "Jeddah", isActive: true },
    ])
    .returning();

  const [naranj, dar, majlis, roastery, brewLab] = await db
    .insert(restaurantsTable)
    .values([
      {
        cityId: riyadh.id,
        kind: "restaurant",
        name: "نارنج",
        logoUrl: svg("نارنج", 26),
        summary: "مطعم سعودي معاصر يقدّم بكيجات يومية واضحة للعائلات ومجموعات العمل.",
        phone: "+966500111222",
        googleMapsUrl: "https://maps.google.com/?q=Riyadh+restaurant",
        latitude: "24.7136",
        longitude: "46.6753",
        rating: "4.6",
        ratingCount: 312,
        approvalStatus: "approved",
        subscriptionStatus: "active",
        subscriptionEndsAt: "2026-05-16",
      },
      {
        cityId: riyadh.id,
        kind: "restaurant",
        name: "دار الغداء",
        logoUrl: svg("دار", 145),
        summary: "جلسات هادئة وبكيجات غداء متغيرة يومياً لزوار وسط المدينة.",
        phone: "+966500333444",
        googleMapsUrl: "https://maps.google.com/?q=Riyadh+lunch",
        latitude: "24.6877",
        longitude: "46.7219",
        rating: "4.3",
        ratingCount: 198,
        approvalStatus: "approved",
        subscriptionStatus: "active",
        subscriptionEndsAt: "2026-04-22",
      },
      {
        cityId: jeddah.id,
        kind: "restaurant",
        name: "مجلس البحر",
        logoUrl: svg("مجلس", 205),
        summary: "مطعم بحري قريب من الواجهة يقدم عروض عشاء واضحة وسريعة التصفح.",
        phone: "+966500555666",
        googleMapsUrl: "https://maps.google.com/?q=Jeddah+seafood",
        latitude: "21.5810",
        longitude: "39.1653",
        rating: "4.8",
        ratingCount: 524,
        approvalStatus: "approved",
        subscriptionStatus: "active",
        subscriptionEndsAt: "2026-06-10",
      },
      {
        cityId: riyadh.id,
        kind: "cafe",
        name: "محمصة الرياض",
        logoUrl: svg("محمصة", 18),
        summary: "كفيه تخصصي للقهوة المختصة مع عروض يومية للحبوب والمشروبات الباردة.",
        phone: "+966500777888",
        googleMapsUrl: "https://maps.google.com/?q=Riyadh+roastery",
        latitude: "24.7400",
        longitude: "46.6500",
        rating: "4.7",
        ratingCount: 256,
        approvalStatus: "approved",
        subscriptionStatus: "active",
        subscriptionEndsAt: "2026-07-01",
      },
      {
        cityId: jeddah.id,
        kind: "cafe",
        name: "بريو لاب",
        logoUrl: svg("بريو", 195),
        summary: "كفيه عصري على الواجهة البحرية يقدّم عروض مشروبات وحلى يومية.",
        phone: "+966500999000",
        googleMapsUrl: "https://maps.google.com/?q=Jeddah+cafe",
        latitude: "21.5430",
        longitude: "39.1728",
        rating: "4.5",
        ratingCount: 173,
        approvalStatus: "approved",
        subscriptionStatus: "active",
        subscriptionEndsAt: "2026-08-15",
      },
    ])
    .returning();

  const restaurants = [naranj, dar, majlis];
  const cafes = [roastery, brewLab];
  const packageValues = restaurants.flatMap((restaurant, index) => [
    {
      restaurantId: restaurant.id,
      mealType: "breakfast",
      title: "بكيج الفطور",
      imageUrl: svg("فطور", 38 + index * 45),
      price: 39 + index * 8,
      shortDescription: "اختيارات خفيفة وقهوة عربية",
      isActive: true,
    },
    {
      restaurantId: restaurant.id,
      mealType: "lunch",
      title: "بكيج الغداء",
      imageUrl: svg("غداء", 82 + index * 45),
      price: 69 + index * 12,
      shortDescription: "طبق رئيسي ومقبلات ومشروب",
      isActive: true,
    },
    {
      restaurantId: restaurant.id,
      mealType: "dinner",
      title: "بكيج العشاء",
      imageUrl: svg("عشاء", 222 + index * 35),
      price: 89 + index * 14,
      shortDescription: "تجربة مسائية لشخصين",
      isActive: index !== 2,
    },
  ]);

  const cafePackages = cafes.flatMap((cafe, index) => [
    {
      restaurantId: cafe.id,
      mealType: "breakfast",
      title: "عرض الفطور",
      imageUrl: svg("فطور", 28 + index * 60),
      price: 29 + index * 4,
      shortDescription: "كرواسون أو ساندويتش مع مشروب ساخن",
      isActive: true,
    },
    {
      restaurantId: cafe.id,
      mealType: "evening",
      title: "عرض القهوة المساء",
      imageUrl: svg("قهوة مساء", 230 + index * 35),
      price: 35 + index * 5,
      shortDescription: "قهوة مختصة ومشروبات وحلى للمساء",
      isActive: true,
    },
  ]);

  await db.insert(mealPackagesTable).values([...packageValues, ...cafePackages]);

  await db.insert(restaurantImagesTable).values(
    [...restaurants, ...cafes].flatMap((restaurant, index) => [
      { restaurantId: restaurant.id, imageType: "venue", url: svg("الجلسات", 18 + index * 50), alt: `جلسات ${restaurant.name}`, sortOrder: 1 },
      { restaurantId: restaurant.id, imageType: "venue", url: svg("الديكور", 58 + index * 50), alt: `ديكور ${restaurant.name}`, sortOrder: 2 },
      { restaurantId: restaurant.id, imageType: "menu", url: svg("المنيو", 118 + index * 50), alt: `منيو ${restaurant.name}`, sortOrder: 1 },
    ]),
  );

  await db.insert(restaurantAnalyticsTable).values([
    { restaurantId: naranj.id, callClicks: 214, locationClicks: 176, shareClicks: 43 },
    { restaurantId: dar.id, callClicks: 98, locationClicks: 121, shareClicks: 18 },
    { restaurantId: majlis.id, callClicks: 41, locationClicks: 67, shareClicks: 9 },
    { restaurantId: roastery.id, callClicks: 67, locationClicks: 84, shareClicks: 12 },
    { restaurantId: brewLab.id, callClicks: 33, locationClicks: 51, shareClicks: 6 },
  ]);

  await db.update(citiesTable).set({ isActive: true }).where(eq(citiesTable.id, makkah.id));
}
