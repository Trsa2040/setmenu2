import { asc, eq, inArray } from "drizzle-orm";
import {
  db,
  mealPackagesTable,
  restaurantAnalyticsTable,
  restaurantImagesTable,
  restaurantsTable,
} from "@workspace/db";

export async function getRestaurantForAdmin(id: number) {
  const [restaurant] = await db.select().from(restaurantsTable).where(eq(restaurantsTable.id, id));
  if (!restaurant) {
    return undefined;
  }

  const [packages, images, analyticsRows] = await Promise.all([
    db.select().from(mealPackagesTable).where(eq(mealPackagesTable.restaurantId, id)).orderBy(asc(mealPackagesTable.id)),
    db.select().from(restaurantImagesTable).where(eq(restaurantImagesTable.restaurantId, id)).orderBy(asc(restaurantImagesTable.sortOrder)),
    db.select().from(restaurantAnalyticsTable).where(eq(restaurantAnalyticsTable.restaurantId, id)),
  ]);

  return {
    id: restaurant.id,
    cityId: restaurant.cityId,
    kind: restaurant.kind,
    cuisineType: restaurant.cuisineType,
    name: restaurant.name,
    logoUrl: restaurant.logoUrl,
    summary: restaurant.summary,
    phone: restaurant.phone,
    googleMapsUrl: restaurant.googleMapsUrl,
    approvalStatus: restaurant.approvalStatus,
    rejectionReason: restaurant.rejectionReason ?? null,
    subscriptionStatus: restaurant.subscriptionStatus,
    subscriptionEndsAt: restaurant.subscriptionEndsAt,
    packages,
    venueGallery: images.filter((item) => item.imageType === "venue").map(({ imageType, restaurantId, ...image }) => image),
    menuGallery: images.filter((item) => item.imageType === "menu").map(({ imageType, restaurantId, ...image }) => image),
    analytics: analyticsRows[0] ?? { callClicks: 0, locationClicks: 0, shareClicks: 0 },
  };
}
