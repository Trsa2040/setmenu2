import { asc, eq, inArray } from "drizzle-orm";
import {
  db,
  mealPackagesTable,
  menuItemsTable,
  restaurantAnalyticsTable,
  restaurantImagesTable,
  restaurantsTable,
} from "@workspace/db";

export async function getRestaurantForAdmin(id: number) {
  const [restaurant] = await db.select().from(restaurantsTable).where(eq(restaurantsTable.id, id));
  if (!restaurant) {
    return undefined;
  }

  const [packages, images, analyticsRows, menuItems] = await Promise.all([
    db.select().from(mealPackagesTable).where(eq(mealPackagesTable.restaurantId, id)).orderBy(asc(mealPackagesTable.id)),
    db.select().from(restaurantImagesTable).where(eq(restaurantImagesTable.restaurantId, id)).orderBy(asc(restaurantImagesTable.sortOrder)),
    db.select().from(restaurantAnalyticsTable).where(eq(restaurantAnalyticsTable.restaurantId, id)),
    db.select().from(menuItemsTable).where(eq(menuItemsTable.restaurantId, id)).orderBy(asc(menuItemsTable.sortOrder)),
  ]);

  return {
    id: restaurant.id,
    cityId: restaurant.cityId,
    kind: restaurant.kind,
    cuisineType: restaurant.cuisineType,
    venueType: restaurant.venueType,
    name: restaurant.name,
    logoUrl: restaurant.logoUrl,
    summary: restaurant.summary,
    phone: restaurant.phone,
    googleMapsUrl: restaurant.googleMapsUrl,
    latitude: restaurant.latitude,
    longitude: restaurant.longitude,
    rating: restaurant.rating,
    ratingCount: restaurant.ratingCount,
    approvalStatus: restaurant.approvalStatus,
    rejectionReason: restaurant.rejectionReason ?? null,
    subscriptionStatus: restaurant.subscriptionStatus,
    subscriptionEndsAt: restaurant.subscriptionEndsAt,
    packages,
    venueGallery: images.filter((item) => item.imageType === "venue").map(({ imageType, restaurantId, ...image }) => image),
    menuGallery: images.filter((item) => item.imageType === "menu").map(({ imageType, restaurantId, ...image }) => image),
    menuItems: menuItems.map(({ restaurantId, ...item }) => item),
    analytics: analyticsRows[0] ?? { callClicks: 0, locationClicks: 0, shareClicks: 0 },
  };
}
