import { createInsertSchema } from "drizzle-zod";
import { boolean, date, integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { z } from "zod/v4";

export const citiesTable = pgTable("set_menu_cities", {
  id: serial("id").primaryKey(),
  nameAr: text("name_ar").notNull(),
  nameEn: text("name_en").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const restaurantsTable = pgTable("set_menu_restaurants", {
  id: serial("id").primaryKey(),
  cityId: integer("city_id").notNull().references(() => citiesTable.id),
  kind: text("kind").notNull().default("restaurant"),
  name: text("name").notNull(),
  logoUrl: text("logo_url").notNull(),
  summary: text("summary").notNull(),
  phone: text("phone").notNull(),
  googleMapsUrl: text("google_maps_url").notNull(),
  latitude: text("latitude"),
  longitude: text("longitude"),
  rating: text("rating").notNull().default("0"),
  ratingCount: integer("rating_count").notNull().default(0),
  approvalStatus: text("approval_status").notNull().default("pending"),
  subscriptionStatus: text("subscription_status").notNull().default("active"),
  subscriptionEndsAt: date("subscription_ends_at").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const restaurantImagesTable = pgTable("set_menu_restaurant_images", {
  id: serial("id").primaryKey(),
  restaurantId: integer("restaurant_id").notNull().references(() => restaurantsTable.id),
  imageType: text("image_type").notNull(),
  url: text("url").notNull(),
  alt: text("alt").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const mealPackagesTable = pgTable("set_menu_meal_packages", {
  id: serial("id").primaryKey(),
  restaurantId: integer("restaurant_id").notNull().references(() => restaurantsTable.id),
  mealType: text("meal_type").notNull(),
  title: text("title").notNull(),
  imageUrl: text("image_url").notNull(),
  price: integer("price").notNull(),
  shortDescription: text("short_description").notNull(),
  isActive: boolean("is_active").notNull().default(true),
});

export const menuItemsTable = pgTable("set_menu_menu_items", {
  id: serial("id").primaryKey(),
  restaurantId: integer("restaurant_id").notNull().references(() => restaurantsTable.id),
  category: text("category").notNull().default(""),
  name: text("name").notNull(),
  price: integer("price").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const restaurantAnalyticsTable = pgTable("set_menu_restaurant_analytics", {
  id: serial("id").primaryKey(),
  restaurantId: integer("restaurant_id").notNull().references(() => restaurantsTable.id),
  callClicks: integer("call_clicks").notNull().default(0),
  locationClicks: integer("location_clicks").notNull().default(0),
  shareClicks: integer("share_clicks").notNull().default(0),
});

export const insertCitySchema = createInsertSchema(citiesTable).omit({ id: true, createdAt: true, updatedAt: true });
export const insertRestaurantSchema = createInsertSchema(restaurantsTable).omit({ id: true, createdAt: true, updatedAt: true });
export const insertRestaurantImageSchema = createInsertSchema(restaurantImagesTable).omit({ id: true });
export const insertMealPackageSchema = createInsertSchema(mealPackagesTable).omit({ id: true });
export const insertMenuItemSchema = createInsertSchema(menuItemsTable).omit({ id: true });
export const insertRestaurantAnalyticsSchema = createInsertSchema(restaurantAnalyticsTable).omit({ id: true });

export type City = typeof citiesTable.$inferSelect;
export type InsertCity = z.infer<typeof insertCitySchema>;
export type Restaurant = typeof restaurantsTable.$inferSelect;
export type InsertRestaurant = z.infer<typeof insertRestaurantSchema>;
export type RestaurantImage = typeof restaurantImagesTable.$inferSelect;
export type MealPackage = typeof mealPackagesTable.$inferSelect;
export type MenuItem = typeof menuItemsTable.$inferSelect;
export type RestaurantAnalytics = typeof restaurantAnalyticsTable.$inferSelect;
