import { createInsertSchema } from "drizzle-zod";
import { sql } from "drizzle-orm";
import { boolean, date, index, integer, jsonb, numeric, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { z } from "zod/v4";

export const ownerAccountsTable = pgTable("set_menu_owner_accounts", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  phone: text("phone"),
  commercialRegNumber: text("commercial_reg_number").unique(),
  vatNumber: text("vat_number"),
  commercialRegFileUrl: text("commercial_reg_file_url"),
  isActive: boolean("is_active").notNull().default(true),
  requiresEmailVerification: boolean("requires_email_verification").notNull().default(false),
  emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
  emailVerificationTokenHash: text("email_verification_token_hash"),
  emailVerificationExpiresAt: timestamp("email_verification_expires_at", { withTimezone: true }),
  emailVerificationSentAt: timestamp("email_verification_sent_at", { withTimezone: true }),
  emailVerificationResendCount: integer("email_verification_resend_count").notNull().default(0),
  emailVerificationResendWindowStartedAt: timestamp("email_verification_resend_window_started_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("idx_owner_accounts_email_verification_token").on(t.emailVerificationTokenHash),
]);

export const countriesTable = pgTable("set_menu_countries", {
  id: serial("id").primaryKey(),
  isoCode: text("iso_code").notNull().unique(),
  nameAr: text("name_ar").notNull(),
  nameEn: text("name_en").notNull(),
  currencyCode: text("currency_code").notNull(),
  currencySymbol: text("currency_symbol").notNull(),
  flagEmoji: text("flag_emoji").notNull(),
  fallbackRateFromUsd: text("fallback_rate_from_usd").notNull().default("1"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (t) => [
  index("idx_countries_iso_code").on(t.isoCode),
  index("idx_countries_currency_code").on(t.currencyCode),
  index("idx_countries_is_active").on(t.isActive),
]);

export const citiesTable = pgTable("set_menu_cities", {
  id: serial("id").primaryKey(),
  // Transitional nullable column: production startup backfills legacy cities to
  // Saudi Arabia. A later schema release can safely enforce NOT NULL.
  countryId: integer("country_id").references(() => countriesTable.id),
  nameAr: text("name_ar").notNull(),
  nameEn: text("name_en").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (t) => [
  index("idx_cities_name_ar").on(t.nameAr),
  index("idx_cities_name_en").on(t.nameEn),
  index("idx_cities_country_id").on(t.countryId),
  index("idx_cities_is_active").on(t.isActive),
]);

export const restaurantsTable = pgTable("set_menu_restaurants", {
  id: serial("id").primaryKey(),
  ownerAccountId: integer("owner_account_id").references(() => ownerAccountsTable.id),
  cityId: integer("city_id").notNull().references(() => citiesTable.id),
  kind: text("kind").notNull().default("restaurant"),
  name: text("name").notNull(),
  logoUrl: text("logo_url").notNull(),
  summary: text("summary").notNull(),
  nameEn: text("name_en"),
  summaryEn: text("summary_en"),
  cuisineTypeEn: text("cuisine_type_en"),
  cityEn: text("city_en"),
  phone: text("phone").notNull(),
  googleMapsUrl: text("google_maps_url").notNull(),
  latitude: text("latitude"),
  longitude: text("longitude"),
  rating: text("rating").notNull().default("0"),
  ratingCount: integer("rating_count").notNull().default(0),
  approvalStatus: text("approval_status").notNull().default("pending"),
  startDate: date("start_date"),
  subscriptionStatus: text("subscription_status").notNull().default("expired"),
  subscriptionEndsAt: date("subscription_ends_at").notNull(),
  cuisineType: text("cuisine_type"),
  email: text("email"),
  passwordHash: text("password_hash"),
  commercialRegImageUrl: text("commercial_reg_image_url"),
  commercialRegName: text("commercial_reg_name"),
  commercialRegNumber: text("commercial_reg_number").unique(),
  shopLicenseNumber: text("shop_license_number"),
  shopLicenseImageUrl: text("shop_license_image_url"),
  agreementFileUrl: text("agreement_file_url"),
  rejectionReason: text("rejection_reason"),
  adminNotes: text("admin_notes"),
  requiresReApproval: boolean("requires_re_approval").notNull().default(false),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (t) => [
  index("idx_restaurants_deleted_at").on(t.deletedAt),
  uniqueIndex("idx_restaurants_active_email_unique").on(t.email).where(sql`${t.deletedAt} IS NULL`),
  index("idx_restaurants_owner_account_id").on(t.ownerAccountId),
  index("idx_restaurants_approval_status").on(t.approvalStatus),
  index("idx_restaurants_subscription_status").on(t.subscriptionStatus),
  index("idx_restaurants_city_id").on(t.cityId),
  index("idx_restaurants_city_approval").on(t.cityId, t.approvalStatus),
  index("idx_restaurants_created_at").on(t.createdAt),
  // Common admin predicate: pending approval where not deleted
  index("idx_restaurants_approval_deleted").on(t.approvalStatus, t.deletedAt),
  // Public list composite: approval + subscription + deleted for the hot listing query
  index("idx_restaurants_approval_sub_deleted").on(t.approvalStatus, t.subscriptionStatus, t.deletedAt),
  // Sorting by popularity (ratingCount) for sort=popular
  index("idx_restaurants_rating_count").on(t.ratingCount),
]);

export const restaurantImagesTable = pgTable("set_menu_restaurant_images", {
  id: serial("id").primaryKey(),
  restaurantId: integer("restaurant_id").notNull().references(() => restaurantsTable.id),
  imageType: text("image_type").notNull(),
  url: text("url").notNull(),
  alt: text("alt").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
}, (t) => [
  index("idx_restaurant_images_restaurant_id").on(t.restaurantId),
]);

export const mealPackagesTable = pgTable("set_menu_meal_packages", {
  id: serial("id").notNull().primaryKey(),
  restaurantId: integer("restaurant_id").notNull().references(() => restaurantsTable.id),
  mealType: text("meal_type").notNull(),
  title: text("title").notNull(),
  titleEn: text("title_en"),
  imageUrl: text("image_url").notNull(),
  price: numeric("price", { precision: 12, scale: 3, mode: "number" }).notNull(),
  currencyCode: text("currency_code").notNull().default("SAR"),
  shortDescription: text("short_description").notNull(),
  shortDescriptionEn: text("short_description_en"),
  ingredients: text("ingredients"),
  ingredientsEn: text("ingredients_en"),
  isActive: boolean("is_active").notNull().default(true),
}, (t) => [
  index("idx_meal_packages_restaurant_id").on(t.restaurantId),
]);

export const menuItemsTable = pgTable("set_menu_menu_items", {
  id: serial("id").primaryKey(),
  restaurantId: integer("restaurant_id").notNull().references(() => restaurantsTable.id),
  category: text("category").notNull().default(""),
  name: text("name").notNull(),
  nameEn: text("name_en"),
  description: text("description"),
  descriptionEn: text("description_en"),
  ingredients: text("ingredients"),
  ingredientsEn: text("ingredients_en"),
  price: numeric("price", { precision: 12, scale: 3, mode: "number" }).notNull(),
  currencyCode: text("currency_code").notNull().default("SAR"),
  sortOrder: integer("sort_order").notNull().default(0),
}, (t) => [
  index("idx_menu_items_restaurant_id").on(t.restaurantId),
]);

export const restaurantAnalyticsTable = pgTable("set_menu_restaurant_analytics", {
  id: serial("id").primaryKey(),
  restaurantId: integer("restaurant_id").notNull().unique().references(() => restaurantsTable.id),
  visitClicks: integer("visit_clicks").notNull().default(0),
  callClicks: integer("call_clicks").notNull().default(0),
  locationClicks: integer("location_clicks").notNull().default(0),
  shareClicks: integer("share_clicks").notNull().default(0),
});

export type AdMediaSlide = {
  imageUrl: string;
  title?: string | null;
  titleEn?: string | null;
  description?: string | null;
  descriptionEn?: string | null;
};

export const adsTable = pgTable("set_menu_ads", {
  placement: text("placement").notNull().default("page"),
  preferredSlot: integer("preferred_slot"),
  mediaSlides: jsonb("media_slides").$type<AdMediaSlide[]>(),
  approvedStartDate: date("approved_start_date"),
  approvedEndDate: date("approved_end_date"),
  currency: text("currency").notNull().default("SAR"),
  id: serial("id").primaryKey(),
  restaurantId: integer("restaurant_id").notNull().references(() => restaurantsTable.id),
  cityId: integer("city_id").notNull().references(() => citiesTable.id),
  kind: text("kind").notNull().default("restaurant"),
  imageUrl: text("image_url").notNull(),
  title: text("title").notNull(),
  titleEn: text("title_en"),
  description: text("description").notNull().default(""),
  descriptionEn: text("description_en"),
  startDate: date("start_date").notNull(),
  endDate: date("end_date").notNull(),
  price: integer("price").notNull().default(0),
  status: text("status").notNull().default("active"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (t) => [
  index("idx_ads_restaurant_id").on(t.restaurantId),
  index("idx_ads_restaurant_status").on(t.restaurantId, t.status),
  index("idx_ads_city_status").on(t.cityId, t.status),
]);

export type StoredInvoiceDiscount = {
  method: "fixed" | "percentage";
  value: number;
  subtotal: number;
  deducted: number;
  total: number;
};

export const adPlacementConfigsTable = pgTable("ad_placement_configs", {
  id: serial("id").primaryKey(),
  placementType: text("placement_type").notNull(), // 'FIRST_APPEARANCE' | 'PAGE'
  placementKey: text("placement_key").notNull(), // e.g. 'city:1:kind:restaurant'
  maxSlots: integer("max_slots").notNull().default(3),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex("uq_ad_placement_configs_type_key").on(t.placementType, t.placementKey),
]);

export const adDailyBookingsTable = pgTable("ad_daily_bookings", {
  id: serial("id").primaryKey(),
  configId: integer("config_id").notNull().references(() => adPlacementConfigsTable.id),
  adId: integer("ad_id").notNull().references(() => adsTable.id, { onDelete: "cascade" }),
  restaurantId: integer("restaurant_id").notNull().references(() => restaurantsTable.id),
  bookingDate: date("booking_date").notNull(),
  slotOrder: integer("slot_order"),
  status: text("status").notNull(), // 'CONFIRMED' | 'WAITLISTED' | 'CANCELLED'
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (t) => [
  index("idx_ad_daily_bookings_config_date_status").on(t.configId, t.bookingDate, t.status),
  index("idx_ad_daily_bookings_ad_id").on(t.adId),
  index("idx_ad_daily_bookings_restaurant_date").on(t.restaurantId, t.bookingDate),
]);

export const adSlotAuditLogsTable = pgTable("ad_slot_audit_logs", {
  id: serial("id").primaryKey(),
  configId: integer("config_id").notNull().references(() => adPlacementConfigsTable.id),
  bookingDate: date("booking_date").notNull(),
  actorId: text("actor_id").notNull(),
  action: text("action").notNull(), // 'AUTO_ASSIGN' | 'PROMOTE_FROM_WAITLIST' | 'CANCEL'
  reason: text("reason"),
  diffJson: jsonb("diff_json").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("idx_ad_slot_audit_logs_config_date").on(t.configId, t.bookingDate),
]);

export const adPricingConfigTable = pgTable("ad_pricing_config", {
  id: integer("id").primaryKey().default(1),
  currency: text("currency").notNull().default("SAR"),
  pricingJson: jsonb("pricing_json").notNull(),
  updatedBy: text("updated_by"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const adInvoicesTable = pgTable("set_menu_ad_invoices", {
  placement: text("placement").notNull().default("page"),
  isComplimentary: boolean("is_complimentary").notNull().default(false),
  currency: text("currency").notNull().default("SAR"),
  id: serial("id").primaryKey(),
  adId: integer("ad_id").notNull().references(() => adsTable.id),
  restaurantId: integer("restaurant_id").notNull().references(() => restaurantsTable.id),
  amount: integer("amount").notNull(),
  discount: jsonb("discount").$type<StoredInvoiceDiscount>(),
  status: text("status").notNull().default("pending"),
  dueDate: date("due_date").notNull(),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("idx_ad_invoices_restaurant_id").on(t.restaurantId),
  index("idx_ad_invoices_restaurant_status").on(t.restaurantId, t.status),
  index("idx_ad_invoices_status").on(t.status),
]);

export const subscriptionInvoicesTable = pgTable("set_menu_subscription_invoices", {
  id: serial("id").primaryKey(),
  restaurantId: integer("restaurant_id").notNull().references(() => restaurantsTable.id),
  amount: numeric("amount", { precision: 14, scale: 2, mode: "number" }).notNull(),
  currency: text("currency").notNull().default("SAR"),
  taxInclusive: boolean("tax_inclusive").notNull().default(true),
  discount: jsonb("discount").$type<StoredInvoiceDiscount>(),
  status: text("status").notNull().default("pending"),
  dueDate: date("due_date").notNull(),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("idx_sub_invoices_restaurant_id").on(t.restaurantId),
  index("idx_sub_invoices_restaurant_status").on(t.restaurantId, t.status),
  index("idx_sub_invoices_status").on(t.status),
]);

export const branchMessagesTable = pgTable("set_menu_branch_messages", {
  id: serial("id").primaryKey(),
  restaurantId: integer("restaurant_id").notNull().references(() => restaurantsTable.id),
  senderAdminId: integer("sender_admin_id").references(() => adminAccountsTable.id, { onDelete: "set null" }),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  isRead: boolean("is_read").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (t) => [
  index("idx_branch_messages_restaurant_id").on(t.restaurantId),
  index("idx_branch_messages_restaurant_unread").on(t.restaurantId, t.isRead),
  index("idx_branch_messages_created_at").on(t.createdAt),
]);

export const ownerToAdminMessagesTable = pgTable("set_menu_owner_to_admin_messages", {
  id: serial("id").primaryKey(),
  restaurantId: integer("restaurant_id").notNull().references(() => restaurantsTable.id),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  isRead: boolean("is_read").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("idx_owner_admin_messages_restaurant_id").on(t.restaurantId),
  index("idx_owner_admin_messages_unread").on(t.isRead),
  index("idx_owner_admin_messages_created_at").on(t.createdAt),
]);

export const restaurantAnalyticsDailyTable = pgTable("set_menu_restaurant_analytics_daily", {
  id: serial("id").primaryKey(),
  restaurantId: integer("restaurant_id").notNull().references(() => restaurantsTable.id),
  day: date("day").notNull(), // YYYY-MM-DD
  visitClicks: integer("visit_clicks").notNull().default(0),
  callClicks: integer("call_clicks").notNull().default(0),
  locationClicks: integer("location_clicks").notNull().default(0),
  shareClicks: integer("share_clicks").notNull().default(0),
}, (t) => [
  index("idx_analytics_daily_restaurant_day").on(t.restaurantId, t.day),
  index("idx_analytics_daily_day").on(t.day),
]);

export const adminAccountsTable = pgTable("set_menu_admin_accounts", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  phone: text("phone"),
  passwordHash: text("password_hash").notNull(),
  role: text("role").notNull().default("support_agent"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

/**
 * Central, platform-level information. This intentionally lives apart from
 * restaurant and owner data, which represent third-party establishments.
 */
export const companySettingsTable = pgTable("set_menu_company_settings", {
  id: serial("id").primaryKey(),
  companyName: text("company_name").notNull().default("سيت منيو"),
  legalName: text("legal_name"),
  commercialRegNumber: text("commercial_reg_number"),
  vatNumber: text("vat_number"),
  generalEmail: text("general_email"),
  technicalEmail: text("technical_email"),
  billingEmail: text("billing_email"),
  phone: text("phone"),
  whatsapp: text("whatsapp"),
  website: text("website"),
  address: text("address"),
  city: text("city"),
  googleMapsUrl: text("google_maps_url"),
  latitude: text("latitude"),
  longitude: text("longitude"),
  registrationAgreementVersion: text("registration_agreement_version").notNull().default("1.0"),
  registrationAgreementText: text("registration_agreement_text").notNull().default(
    "أقر بأن البيانات المقدمة صحيحة، وأوافق على شروط استخدام منصة سيت منيو وسياسة الخصوصية. كما أتعهد بالالتزام بالأنظمة واللوائح ذات الصلة وبسداد الالتزامات المالية المستحقة وفق الاتفاقية.",
  ),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

/**
 * Immutable registry of the exact text associated with every registration
 * agreement version. A version can never be reused with different terms.
 */
export const registrationAgreementVersionsTable = pgTable("set_menu_registration_agreement_versions", {
  id: serial("id").primaryKey(),
  version: text("version").notNull().unique(),
  text: text("text").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Commercial agreements retain party details as a snapshot so the legal record
 * remains useful even if the linked owner or restaurant is later removed.
 */
export const agreementsTable = pgTable("set_menu_agreements", {
  currency: text("currency").notNull().default("SAR"),
  id: serial("id").primaryKey(),
  ownerAccountId: integer("owner_account_id").references(() => ownerAccountsTable.id, { onDelete: "set null" }),
  restaurantId: integer("restaurant_id").references(() => restaurantsTable.id, { onDelete: "set null" }),
  agreementNumber: text("agreement_number").notNull().unique(),
  agreementType: text("agreement_type").notNull().default("subscription"),
  status: text("status").notNull().default("draft"),
  partyName: text("party_name").notNull(),
  partyCommercialRegNumber: text("party_commercial_reg_number"),
  partyVatNumber: text("party_vat_number"),
  representativeName: text("representative_name"),
  representativeTitle: text("representative_title"),
  representativeEmail: text("representative_email"),
  representativePhone: text("representative_phone"),
  startDate: date("start_date").notNull(),
  endDate: date("end_date"),
  subscriptionPlan: text("subscription_plan"),
  amountSar: integer("amount_sar"),
  billingTerms: text("billing_terms"),
  renewalTerms: text("renewal_terms"),
  cancellationTerms: text("cancellation_terms"),
  obligations: text("obligations"),
  notes: text("notes"),
  documentUrl: text("document_url"),
  signedAt: timestamp("signed_at", { withTimezone: true }),
  signedByName: text("signed_by_name"),
  signedByTitle: text("signed_by_title"),
  acceptedTermsVersion: text("accepted_terms_version"),
  acceptedTermsText: text("accepted_terms_text"),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  acceptedIp: text("accepted_ip"),
  acceptedUserAgent: text("accepted_user_agent"),
  createdByAdminId: integer("created_by_admin_id").references(() => adminAccountsTable.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (t) => [
  index("idx_agreements_owner_account_id").on(t.ownerAccountId),
  index("idx_agreements_restaurant_id").on(t.restaurantId),
  index("idx_agreements_status").on(t.status),
  index("idx_agreements_end_date").on(t.endDate),
]);

export const adminAuditLogTable = pgTable("set_menu_admin_audit_log", {
  id: serial("id").primaryKey(),
  adminId: integer("admin_id"),
  adminName: text("admin_name").notNull(),
  adminRole: text("admin_role").notNull(),
  actionType: text("action_type").notNull(),
  targetType: text("target_type"),
  targetId: integer("target_id"),
  targetName: text("target_name"),
  details: text("details"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("idx_audit_log_admin_created").on(t.adminId, t.createdAt),
  index("idx_audit_log_target_id").on(t.targetId),
  index("idx_audit_log_created_at").on(t.createdAt),
]);

export const visitorAccountsTable = pgTable("set_menu_visitor_accounts", {
  id: serial("id").primaryKey(),
  phone: text("phone").notNull().unique(),
  verifiedAt: timestamp("verified_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const visitorOtpCodesTable = pgTable("set_menu_visitor_otp_codes", {
  id: serial("id").primaryKey(),
  phone: text("phone").notNull(),
  codeHash: text("code_hash").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  attempts: integer("attempts").notNull().default(0),
  consumedAt: timestamp("consumed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  requestIp: text("request_ip"),
}, (t) => [
  index("idx_visitor_otp_phone_created").on(t.phone, t.createdAt),
  index("idx_visitor_otp_expires").on(t.expiresAt),
]);

export const persistentRateLimitsTable = pgTable("set_menu_persistent_rate_limits", {
  keyHash: text("key_hash").primaryKey(),
  windowStartedAt: timestamp("window_started_at", { withTimezone: true }).notNull(),
  requestCount: integer("request_count").notNull().default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("idx_persistent_rate_limits_updated").on(t.updatedAt),
]);

export const visitorFavoritesTable = pgTable("set_menu_visitor_favorites", {
  id: serial("id").primaryKey(),
  visitorId: integer("visitor_id").notNull().references(() => visitorAccountsTable.id, { onDelete: "cascade" }),
  restaurantId: integer("restaurant_id").notNull().references(() => restaurantsTable.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("idx_visitor_favorites_visitor").on(t.visitorId),
  index("idx_visitor_favorites_restaurant").on(t.restaurantId),
  uniqueIndex("uq_visitor_favorite").on(t.visitorId, t.restaurantId),
]);

export const visitorRestaurantRatingsTable = pgTable("set_menu_visitor_restaurant_ratings", {
  id: serial("id").primaryKey(),
  visitorId: integer("visitor_id").notNull().references(() => visitorAccountsTable.id, { onDelete: "cascade" }),
  restaurantId: integer("restaurant_id").notNull().references(() => restaurantsTable.id, { onDelete: "cascade" }),
  stars: integer("stars").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("idx_visitor_ratings_restaurant").on(t.restaurantId),
  uniqueIndex("uq_visitor_restaurant_rating").on(t.visitorId, t.restaurantId),
]);

export const visitorReportsTable = pgTable("set_menu_visitor_reports", {
  id: serial("id").primaryKey(),
  visitorId: integer("visitor_id").references(() => visitorAccountsTable.id, { onDelete: "set null" }),
  phone: text("phone").notNull(),
  restaurantId: integer("restaurant_id").references(() => restaurantsTable.id, { onDelete: "set null" }),
  reportType: text("report_type").notNull(),
  subject: text("subject").notNull(),
  details: text("details").notNull(),
  imageUrl: text("image_url"),
  status: text("status").notNull().default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (t) => [
  index("idx_visitor_reports_status_created").on(t.status, t.createdAt),
  index("idx_visitor_reports_restaurant").on(t.restaurantId),
  index("idx_visitor_reports_visitor").on(t.visitorId),
]);

export const insertOwnerAccountSchema = createInsertSchema(ownerAccountsTable).omit({ id: true, createdAt: true });
export const insertCitySchema = createInsertSchema(citiesTable).omit({ id: true, createdAt: true, updatedAt: true });
export const insertRestaurantSchema = createInsertSchema(restaurantsTable).omit({ id: true, createdAt: true, updatedAt: true });
export const insertRestaurantImageSchema = createInsertSchema(restaurantImagesTable).omit({ id: true });
export const insertMealPackageSchema = createInsertSchema(mealPackagesTable).omit({ id: true });
export const insertMenuItemSchema = createInsertSchema(menuItemsTable).omit({ id: true });
export const insertRestaurantAnalyticsSchema = createInsertSchema(restaurantAnalyticsTable).omit({ id: true });
export const insertAdSchema = createInsertSchema(adsTable).omit({ id: true, createdAt: true, updatedAt: true });
export const insertAdInvoiceSchema = createInsertSchema(adInvoicesTable).omit({ id: true, createdAt: true });
export const insertSubscriptionInvoiceSchema = createInsertSchema(subscriptionInvoicesTable).omit({ id: true, createdAt: true });

export type City = typeof citiesTable.$inferSelect;
export type InsertCity = z.infer<typeof insertCitySchema>;
export type Restaurant = typeof restaurantsTable.$inferSelect;
export type InsertRestaurant = z.infer<typeof insertRestaurantSchema>;
export type RestaurantImage = typeof restaurantImagesTable.$inferSelect;
export type MealPackage = typeof mealPackagesTable.$inferSelect;
export type MenuItem = typeof menuItemsTable.$inferSelect;
export type RestaurantAnalytics = typeof restaurantAnalyticsTable.$inferSelect;
export type Ad = typeof adsTable.$inferSelect;
export type InsertAd = z.infer<typeof insertAdSchema>;
export type AdInvoice = typeof adInvoicesTable.$inferSelect;
export type InsertAdInvoice = z.infer<typeof insertAdInvoiceSchema>;
export type SubscriptionInvoice = typeof subscriptionInvoicesTable.$inferSelect;
export type InsertSubscriptionInvoice = z.infer<typeof insertSubscriptionInvoiceSchema>;
export const insertRestaurantAnalyticsDailySchema = createInsertSchema(restaurantAnalyticsDailyTable).omit({ id: true });
export type RestaurantAnalyticsDaily = typeof restaurantAnalyticsDailyTable.$inferSelect;
export type InsertRestaurantAnalyticsDaily = z.infer<typeof insertRestaurantAnalyticsDailySchema>;

export const insertBranchMessageSchema = createInsertSchema(branchMessagesTable).omit({ id: true, createdAt: true });
export type BranchMessage = typeof branchMessagesTable.$inferSelect;
export type InsertBranchMessage = z.infer<typeof insertBranchMessageSchema>;

export const insertOwnerToAdminMessageSchema = createInsertSchema(ownerToAdminMessagesTable).omit({ id: true, createdAt: true });
export type OwnerToAdminMessage = typeof ownerToAdminMessagesTable.$inferSelect;
export type InsertOwnerToAdminMessage = z.infer<typeof insertOwnerToAdminMessageSchema>;

export type AdminAccount = typeof adminAccountsTable.$inferSelect;
export type CompanySettings = typeof companySettingsTable.$inferSelect;
export type Agreement = typeof agreementsTable.$inferSelect;
export type AdminAuditLog = typeof adminAuditLogTable.$inferSelect;
export type VisitorAccount = typeof visitorAccountsTable.$inferSelect;
export type VisitorOtpCode = typeof visitorOtpCodesTable.$inferSelect;
export type VisitorFavorite = typeof visitorFavoritesTable.$inferSelect;
export type VisitorRestaurantRating = typeof visitorRestaurantRatingsTable.$inferSelect;
export type VisitorReport = typeof visitorReportsTable.$inferSelect;
