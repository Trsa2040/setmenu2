import { count, eq, isNull } from "drizzle-orm";
import {
  citiesTable,
  countriesTable,
  db,
  mealPackagesTable,
  menuItemsTable,
  ownerAccountsTable,
  restaurantAnalyticsTable,
  restaurantImagesTable,
  restaurantsTable,
} from "@workspace/db";

// Dummy hash for seed owner account — never used for real login
const SEED_PW_HASH = "$2b$10$SeedHashNotUsedForLogin.AAAAAAAAAAAAAAAAAAAAAA";

const svg = (label: string, hue: number) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 700"><defs><linearGradient id="g" x1="0" x2="1" y1="0" y2="1"><stop offset="0%" stop-color="hsl(${hue},70%,78%)"/><stop offset="100%" stop-color="hsl(${hue + 42},68%,38%)"/></linearGradient></defs><rect width="900" height="700" rx="70" fill="url(#g)"/><circle cx="700" cy="110" r="130" fill="rgba(255,255,255,.22)"/><circle cx="180" cy="560" r="170" fill="rgba(0,0,0,.12)"/><rect x="185" y="155" width="530" height="390" rx="54" fill="rgba(255,255,255,.28)"/><text x="450" y="365" text-anchor="middle" font-size="58" font-family="Arial" font-weight="700" fill="#fff">${label}</text></svg>`)}`;

export async function ensureSetMenuSeeded(): Promise<void> {
  const [saudiArabia] = await db
    .insert(countriesTable)
    .values({
      isoCode: "SA",
      nameAr: "السعودية",
      nameEn: "Saudi Arabia",
      currencyCode: "SAR",
      currencySymbol: "ر.س",
      flagEmoji: "🇸🇦",
      fallbackRateFromUsd: "3.75",
    })
    .onConflictDoUpdate({
      target: countriesTable.isoCode,
      set: { nameAr: "السعودية", nameEn: "Saudi Arabia" },
    })
    .returning({ id: countriesTable.id });

  // Preserve legacy city IDs and all dependent records during the staged
  // production migration. Only cities without a country are assigned.
  await db
    .update(citiesTable)
    .set({ countryId: saudiArabia.id })
    .where(isNull(citiesTable.countryId));

  const [{ value }] = await db.select({ value: count() }).from(citiesTable);

  if (value > 0) {
    return;
  }

  const [riyadh, makkah, jeddah] = await db
    .insert(citiesTable)
    .values([
      { countryId: saudiArabia.id, nameAr: "الرياض", nameEn: "Riyadh", isActive: true },
      { countryId: saudiArabia.id, nameAr: "مكة", nameEn: "Makkah", isActive: true },
      { countryId: saudiArabia.id, nameAr: "جدة", nameEn: "Jeddah", isActive: true },
    ])
    .returning();

  // Create a seed owner account so restaurants appear in the public list (which inner-joins owners)
  const [seedOwner] = await db
    .insert(ownerAccountsTable)
    .values({ name: "صاحب المنشآت التجريبية", email: "seed-owner@set-menu.internal", passwordHash: SEED_PW_HASH, isActive: true })
    .returning();

  const [naranj, dar, majlis, roastery, brewLab] = await db
    .insert(restaurantsTable)
    .values([
      {
        cityId: riyadh.id,
        ownerAccountId: seedOwner.id,
        kind: "restaurant",
        name: "نارنج",
        cuisineType: "saudi",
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
        ownerAccountId: seedOwner.id,
        kind: "restaurant",
        name: "دار الغداء",
        cuisineType: "gulf",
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
        ownerAccountId: seedOwner.id,
        kind: "restaurant",
        name: "مجلس البحر",
        cuisineType: "seafood",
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
        ownerAccountId: seedOwner.id,
        kind: "cafe",
        name: "محمصة الرياض",
        cuisineType: "specialty",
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
        ownerAccountId: seedOwner.id,
        kind: "cafe",
        name: "بريو لاب",
        cuisineType: "dessert",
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

  const restaurantBreakfasts = [
    { title: "فطور شعبي", desc: "فول مدمس وبيض شكشوكة وخبز تنور وقهوة عربية", price: 35 },
    { title: "فطور كونتيننتال", desc: "كرواسون وبيض مقلي مع جبن وعصير برتقال طازج", price: 45 },
    { title: "فطور عائلي", desc: "تشكيلة مكسرات وعسل وزيت زيتون لشخصين", price: 75 },
  ];
  const restaurantLunches = [
    { title: "كبسة لحم", desc: "أرز بسمتي ولحم ضأن مع سلطة وحساء", price: 79 },
    { title: "مندي دجاج", desc: "نصف دجاجة على أرز مدخن مع زبادي", price: 65 },
    { title: "غداء صحي", desc: "صدر دجاج مشوي مع خضار وأرز بني", price: 59 },
  ];
  const restaurantDinners = [
    { title: "مشاوي مشكل", desc: "كباب وكفتة وشيش طاووق مع خبز ومخللات", price: 95 },
    { title: "بكيج لشخصين", desc: "طبقين رئيسيين ومقبلات وحلى ومشروب", price: 159 },
  ];

  const packageValues = restaurants.flatMap((restaurant, index) => [
    ...restaurantBreakfasts.map((b, i) => ({
      restaurantId: restaurant.id,
      mealType: "breakfast",
      title: b.title,
      imageUrl: svg(b.title, 38 + index * 45 + i * 12),
      price: b.price + index * 4,
      shortDescription: b.desc,
      isActive: true,
    })),
    ...restaurantLunches.map((l, i) => ({
      restaurantId: restaurant.id,
      mealType: "lunch",
      title: l.title,
      imageUrl: svg(l.title, 82 + index * 45 + i * 12),
      price: l.price + index * 6,
      shortDescription: l.desc,
      isActive: true,
    })),
    ...restaurantDinners.map((d, i) => ({
      restaurantId: restaurant.id,
      mealType: "dinner",
      title: d.title,
      imageUrl: svg(d.title, 222 + index * 35 + i * 12),
      price: d.price + index * 8,
      shortDescription: d.desc,
      isActive: true,
    })),
  ]);

  const cafeBreakfasts = [
    { title: "فطور خفيف", desc: "كرواسون مع جبن مع قهوة لاتيه", price: 28 },
    { title: "فطور صحي", desc: "أوتس بالفواكه وعسل مع شاي أخضر", price: 32 },
  ];
  const cafeEvenings = [
    { title: "قهوة مختصة", desc: "اختيار من V60 أو إيروبرس مع تمر", price: 25 },
    { title: "حلى المساء", desc: "تشيز كيك أو براوني مع قهوة سوداء", price: 38 },
  ];

  const cafePackages = cafes.flatMap((cafe, index) => [
    ...cafeBreakfasts.map((b, i) => ({
      restaurantId: cafe.id,
      mealType: "breakfast",
      title: b.title,
      imageUrl: svg(b.title, 28 + index * 60 + i * 18),
      price: b.price + index * 3,
      shortDescription: b.desc,
      isActive: true,
    })),
    ...cafeEvenings.map((e, i) => ({
      restaurantId: cafe.id,
      mealType: "evening",
      title: e.title,
      imageUrl: svg(e.title, 230 + index * 35 + i * 18),
      price: e.price + index * 4,
      shortDescription: e.desc,
      isActive: true,
    })),
  ]);

  await db.insert(mealPackagesTable).values([...packageValues, ...cafePackages]);

  const restaurantMenuItems = [
    { category: "المقبلات", items: [
      { name: "حمص بالطحينة", price: 18 },
      { name: "متبل الباذنجان", price: 18 },
      { name: "تبولة", price: 22 },
      { name: "فتوش", price: 22 },
    ]},
    { category: "الأطباق الرئيسية", items: [
      { name: "كبسة لحم", price: 79 },
      { name: "مندي دجاج", price: 65 },
      { name: "مشاوي مشكل", price: 95 },
      { name: "صياديه سمك", price: 85 },
    ]},
    { category: "المشروبات", items: [
      { name: "قهوة عربية", price: 12 },
      { name: "شاي بالنعناع", price: 10 },
      { name: "عصير ليمون نعناع", price: 18 },
    ]},
    { category: "الحلى", items: [
      { name: "كنافة بالجبن", price: 28 },
      { name: "أم علي", price: 24 },
    ]},
  ];

  const cafeMenuItems = [
    { category: "القهوة الساخنة", items: [
      { name: "إسبريسو", price: 12 },
      { name: "أمريكانو", price: 14 },
      { name: "لاتيه", price: 18 },
      { name: "كابتشينو", price: 18 },
    ]},
    { category: "القهوة الباردة", items: [
      { name: "آيس لاتيه", price: 20 },
      { name: "كولد برو", price: 22 },
    ]},
    { category: "حلى وسناكس", items: [
      { name: "كرواسون", price: 12 },
      { name: "تشيز كيك", price: 26 },
      { name: "براوني", price: 22 },
    ]},
  ];

  const allMenuRows: { restaurantId: number; category: string; name: string; price: number; sortOrder: number }[] = [];
  const buildRows = (restaurantId: number, src: typeof restaurantMenuItems) => {
    let order = 0;
    for (const group of src) {
      for (const item of group.items) {
        allMenuRows.push({ restaurantId, category: group.category, name: item.name, price: item.price, sortOrder: order++ });
      }
    }
  };
  for (const r of restaurants) buildRows(r.id, restaurantMenuItems);
  for (const c of cafes) buildRows(c.id, cafeMenuItems);
  await db.insert(menuItemsTable).values(allMenuRows);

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
