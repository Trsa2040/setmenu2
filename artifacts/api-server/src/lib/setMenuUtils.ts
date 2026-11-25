import { asc, eq, inArray } from "drizzle-orm";
import {
  citiesTable,
  db,
  mealPackagesTable,
  menuItemsTable,
  ownerAccountsTable,
  restaurantAnalyticsTable,
  restaurantImagesTable,
  restaurantsTable,
} from "@workspace/db";

export async function getRestaurantForAdmin(id: number) {
  const [row] = await db.select({ restaurant: restaurantsTable, cityNameAr: citiesTable.nameAr, cityNameEn: citiesTable.nameEn })
    .from(restaurantsTable)
    .leftJoin(citiesTable, eq(restaurantsTable.cityId, citiesTable.id))
    .where(eq(restaurantsTable.id, id));
  if (!row) return undefined;
  const restaurant = row.restaurant;

  const [packages, images, analyticsRows, menuItems, ownerRows] = await Promise.all([
    db.select().from(mealPackagesTable).where(eq(mealPackagesTable.restaurantId, id)).orderBy(asc(mealPackagesTable.id)),
    db.select().from(restaurantImagesTable).where(eq(restaurantImagesTable.restaurantId, id)).orderBy(asc(restaurantImagesTable.sortOrder)),
    db.select().from(restaurantAnalyticsTable).where(eq(restaurantAnalyticsTable.restaurantId, id)),
    db.select().from(menuItemsTable).where(eq(menuItemsTable.restaurantId, id)).orderBy(asc(menuItemsTable.sortOrder)),
    restaurant.ownerAccountId
      ? db.select({ id: ownerAccountsTable.id, name: ownerAccountsTable.name, email: ownerAccountsTable.email, phone: ownerAccountsTable.phone, isActive: ownerAccountsTable.isActive }).from(ownerAccountsTable).where(eq(ownerAccountsTable.id, restaurant.ownerAccountId)).limit(1)
      : Promise.resolve([] as { id: number; name: string; email: string; phone: string | null; isActive: boolean }[]),
  ]);

  return {
    id: restaurant.id,
    cityId: restaurant.cityId,
    kind: restaurant.kind,
    cuisineType: restaurant.cuisineType,
    name: restaurant.name,
    nameEn: restaurant.nameEn ?? null,
    summaryEn: restaurant.summaryEn ?? null,
    cuisineTypeEn: restaurant.cuisineTypeEn ?? null,
    cityEn: restaurant.cityEn ?? null,
    cityNameEn: restaurant.cityEn?.trim() || row.cityNameEn || "",
    logoUrl: restaurant.logoUrl,
    summary: restaurant.summary,
    phone: restaurant.phone,
    googleMapsUrl: restaurant.googleMapsUrl,
    latitude: restaurant.latitude,
    longitude: restaurant.longitude,
    rating: restaurant.rating,
    ratingCount: restaurant.ratingCount,
    approvalStatus: restaurant.approvalStatus,
    startDate: restaurant.startDate,
    rejectionReason: restaurant.rejectionReason ?? null,
    subscriptionStatus: restaurant.subscriptionStatus,
    subscriptionEndsAt: restaurant.subscriptionEndsAt,
    createdAt: restaurant.createdAt instanceof Date ? restaurant.createdAt.toISOString() : restaurant.createdAt,
    updatedAt: restaurant.updatedAt instanceof Date ? restaurant.updatedAt.toISOString() : (restaurant.updatedAt ?? null),
    email: restaurant.email ?? null,
    commercialRegImageUrl: restaurant.commercialRegImageUrl ?? null,
    commercialRegNumber: restaurant.commercialRegNumber ?? null,
    commercialRegName: restaurant.commercialRegName ?? null,
    shopLicenseImageUrl: restaurant.shopLicenseImageUrl ?? null,
    adminNotes: restaurant.adminNotes ?? null,
    requiresReApproval: restaurant.requiresReApproval ?? false,
    coverImageUrl: images.filter(i => i.imageType === "venue")[0]?.url ?? null,
    cityNameAr: row.cityNameAr ?? "",
    packages,
    venueGallery: images.filter((item) => item.imageType === "venue").map(({ imageType, restaurantId, ...image }) => image),
    menuGallery: images.filter((item) => item.imageType === "menu").map(({ imageType, restaurantId, ...image }) => image),
    menuItems,
    analytics: analyticsRows[0] ?? { visitClicks: 0, callClicks: 0, locationClicks: 0, shareClicks: 0 },
    owner: ownerRows[0] ?? null,
    recentNotifications: [],
  };
}
