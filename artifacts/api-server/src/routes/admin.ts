import { subscriptionRequirementsError } from "../lib/subscriptionRequirements";
import { Router, type IRouter } from "express";
import { PACKAGE_TEXT_LIMITS, parseOptionalMenuText } from "../lib/menuTranslations";
import { validatePriceCurrency } from "../lib/priceCurrency";
import { and, asc, count, desc, eq, gte, inArray, isNull, isNotNull, lte, ne, or, sql, type SQL } from "drizzle-orm";
import {
  adminAccountsTable,
  adInvoicesTable,
  adsTable,
  branchMessagesTable,
  citiesTable,
  companySettingsTable,
  db,
  agreementsTable,
  mealPackagesTable,
  menuItemsTable,
  ownerAccountsTable,
  ownerToAdminMessagesTable,
  restaurantAnalyticsTable,
  restaurantAnalyticsDailyTable,
  restaurantImagesTable,
  restaurantsTable,
  monthlyBillingInvoicesTable,
  billingSessionsTable,
  subscriptionInvoicesTable,
} from "@workspace/db";
import { DAILY_SUBSCRIPTION_PRICE_USD, firstOfNextMonth } from "../lib/billingCron";
import { isLocked, recordFailure } from "../lib/loginRateLimiter";
import { allowRequest, ipKey } from "../lib/ipRateLimiter";
import {
  DeleteRestaurantParams,
  GetAdminOverviewResponse,
  GetAdminRestaurantFullResponse,
  GetArchivedRestaurantsResponse,
  CreateAdminAgreementBody,
  ListAdminAgreementsQueryParams,
  UpdateRestaurantApprovalBody,
  UpdateRestaurantApprovalParams,
  UpdateRestaurantApprovalResponse,
  UpdateRestaurantSubscriptionBody,
  UpdateRestaurantSubscriptionParams,
  UpdateRestaurantSubscriptionResponse,
  UpdateAdminAgreementBody,
  UpdateAdminAgreementParams,
  DeleteAdminAgreementParams,
  UpdateAdminCompanySettingsBody,
} from "@workspace/api-zod";
import { ensureSetMenuSeeded } from "../lib/setMenuSeed";
import { getRestaurantForAdmin } from "../lib/setMenuUtils";
import { requireAdmin } from "../middlewares/requireAdmin";
import { logAudit } from "../lib/adminAuditLog";
import { pendingOwnerRegistration, registrationReviewError } from "../lib/pendingOwnerRegistration";
import { isAllowedImageUrl, isManagedPrivateObjectPath } from "../lib/uploadValidation";
import {
  assertRegistrationAgreementVersionMapping,
  backfillRegistrationAgreementHistory,
  RegistrationAgreementHistoryConflictError,
} from "../lib/registrationAgreementHistory";
import { sendOwnerRegistrationDecisionEmail } from "../lib/ownerRegistrationDecisionEmail";
import { adminCsv, sendAdminCsv } from "../lib/admin-csv";
import { calculateInvoiceDiscount, effectiveInvoiceAmount, invoiceAmount, pendingInvoiceUpdate } from "../lib/invoice-discounts";
import { UpdateAdminInvoiceDiscountBody, UpdateAdminInvoiceDiscountParams } from "@workspace/api-zod";

function lastOfCurrentMonth(): string {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).toISOString().slice(0, 10);
}

const AGREEMENT_STATUSES = ["draft", "pending_signature", "active", "expired", "cancelled"] as const;

function toDateOnly(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
}

function toDateTime(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : String(value);
}

function isSecureUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

function cleanOptionalString(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  return typeof value === "string" ? value.trim() || null : undefined;
}

function serializeCompanySettings(row: typeof companySettingsTable.$inferSelect) {
  return {
    ...row,
    updatedAt: toDateTime(row.updatedAt),
  };
}

function serializeAgreement(
  row: typeof agreementsTable.$inferSelect,
  ownerName?: string | null,
  restaurantName?: string | null,
) {
  return {
    ...row,
    ownerName: ownerName ?? null,
    restaurantName: restaurantName ?? null,
    startDate: toDateOnly(row.startDate) ?? "",
    endDate: toDateOnly(row.endDate),
    signedAt: toDateTime(row.signedAt),
    acceptedAt: toDateTime(row.acceptedAt),
    createdAt: toDateTime(row.createdAt) ?? "",
    updatedAt: toDateTime(row.updatedAt) ?? "",
  };
}

async function getAgreementForAdmin(agreementId: number) {
  const [result] = await db
    .select({
      agreement: agreementsTable,
      ownerName: ownerAccountsTable.name,
      restaurantName: restaurantsTable.name,
    })
    .from(agreementsTable)
    .leftJoin(ownerAccountsTable, eq(ownerAccountsTable.id, agreementsTable.ownerAccountId))
    .leftJoin(restaurantsTable, eq(restaurantsTable.id, agreementsTable.restaurantId))
    .where(eq(agreementsTable.id, agreementId))
    .limit(1);
  return result ? serializeAgreement(result.agreement, result.ownerName, result.restaurantName) : null;
}

const router: IRouter = Router();

// Protect all admin routes — must be logged in as admin
router.use(requireAdmin());

// Legacy owners (requiresEmailVerification=false) and admin-created restaurants
// (no owner account) remain eligible. New registration owners must verify first.
const reviewEmailEligibility = sql`(${ownerAccountsTable.id} IS NULL OR ${ownerAccountsTable.requiresEmailVerification} = false OR ${ownerAccountsTable.emailVerifiedAt} IS NOT NULL)`;
// Registration agreements can be linked to an owner directly or only through a restaurant.
const registrationAgreementEmailEligibility = sql`(
  ${agreementsTable.agreementType} <> 'registration_acceptance'
  OR ${agreementsTable.status} <> 'pending_signature'
  OR (
    NOT EXISTS (
      SELECT 1
      FROM set_menu_owner_accounts direct_owner
      WHERE direct_owner.id = ${agreementsTable.ownerAccountId}
        AND direct_owner.requires_email_verification = true
        AND direct_owner.email_verified_at IS NULL
    )
    AND NOT EXISTS (
      SELECT 1
      FROM set_menu_restaurants linked_restaurant
      INNER JOIN set_menu_owner_accounts restaurant_owner
        ON restaurant_owner.id = linked_restaurant.owner_account_id
      WHERE linked_restaurant.id = ${agreementsTable.restaurantId}
        AND restaurant_owner.requires_email_verification = true
        AND restaurant_owner.email_verified_at IS NULL
    )
  )
)`;

router.get("/admin/overview", async (req, res): Promise<void> => {
  const ovIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_overview", ovIp), 120, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  await ensureSetMenuSeeded();
  const filterApproval = typeof req.query.approvalStatus === "string" && req.query.approvalStatus.trim()
    ? req.query.approvalStatus.trim()
    : null;
  const filterName = typeof req.query.name === "string" && req.query.name.trim() ? req.query.name.trim() : null;
  const escapedName = filterName ? filterName.replace(/[%_\\]/g, "\\$&") : null;
  const filterRequiresReApproval = req.query.requiresReApproval === "true" ? true : req.query.requiresReApproval === "false" ? false : null;
  const validApprovalStatuses = ["draft", "pending", "approved", "rejected"];
  if (filterApproval && !validApprovalStatuses.includes(filterApproval)) {
    res.status(400).json({ error: "approvalStatus غير صالح" }); return;
  }
  const overviewConditions = [isNull(restaurantsTable.deletedAt)];
  if (filterApproval) overviewConditions.push(eq(restaurantsTable.approvalStatus, filterApproval as "draft" | "pending" | "approved" | "rejected"));
  if (filterRequiresReApproval === true) overviewConditions.push(eq(restaurantsTable.requiresReApproval, true));
  if (filterRequiresReApproval === false) overviewConditions.push(eq(restaurantsTable.requiresReApproval, false));
  if (escapedName) overviewConditions.push(sql`${restaurantsTable.name} ilike ${"%" + escapedName + "%"} ESCAPE '\\'`);
  // Exclude branches of deactivated owners (owner isActive filter applied on leftJoin result)
  overviewConditions.push(sql`(${ownerAccountsTable.id} IS NULL OR ${ownerAccountsTable.isActive} = true)`);
  // Pending/draft registration requests stay out of the review list until any
  // owner who requires email verification has completed it.
  overviewConditions.push(or(
    sql`${restaurantsTable.approvalStatus} NOT IN ('pending', 'draft')`,
    reviewEmailEligibility,
  )!);
  const [rows, [{ dbTotal }]] = await Promise.all([
    db
      .select({
        id: restaurantsTable.id,
        name: restaurantsTable.name,
        kind: restaurantsTable.kind,
        cuisineType: restaurantsTable.cuisineType,
        email: restaurantsTable.email,
        commercialRegImageUrl: restaurantsTable.commercialRegImageUrl,
        cityId: restaurantsTable.cityId,
        cityNameAr: citiesTable.nameAr,
        approvalStatus: restaurantsTable.approvalStatus,
        subscriptionStatus: restaurantsTable.subscriptionStatus,
        subscriptionEndsAt: restaurantsTable.subscriptionEndsAt,
        visitClicks: restaurantAnalyticsTable.visitClicks,
        callClicks: restaurantAnalyticsTable.callClicks,
        locationClicks: restaurantAnalyticsTable.locationClicks,
        shareClicks: restaurantAnalyticsTable.shareClicks,
        ownerName: ownerAccountsTable.name,
        ownerEmail: ownerAccountsTable.email,
        ownerPhone: ownerAccountsTable.phone,
        requiresReApproval: restaurantsTable.requiresReApproval,
        createdAt: restaurantsTable.createdAt,
        phone: restaurantsTable.phone,
        commercialRegNumber: restaurantsTable.commercialRegNumber,
        commercialRegName: restaurantsTable.commercialRegName,
        adminNotes: restaurantsTable.adminNotes,
        rating: restaurantsTable.rating,
        ratingCount: restaurantsTable.ratingCount,
        unreadMessageCount: sql<number>`(SELECT COUNT(*) FROM set_menu_branch_messages WHERE restaurant_id = ${restaurantsTable.id} AND is_read = false)`,
      })
      .from(restaurantsTable)
      .innerJoin(citiesTable, eq(citiesTable.id, restaurantsTable.cityId))
      .leftJoin(restaurantAnalyticsTable, eq(restaurantAnalyticsTable.restaurantId, restaurantsTable.id))
      .leftJoin(ownerAccountsTable, eq(ownerAccountsTable.id, restaurantsTable.ownerAccountId))
      .where(and(...overviewConditions))
      .orderBy(desc(restaurantsTable.updatedAt), asc(restaurantsTable.id))
      .limit(2000),
    db
      .select({ dbTotal: count() })
      .from(restaurantsTable)
      .innerJoin(citiesTable, eq(citiesTable.id, restaurantsTable.cityId))
      .leftJoin(ownerAccountsTable, eq(ownerAccountsTable.id, restaurantsTable.ownerAccountId))
      .where(and(...overviewConditions)),
  ]);

  const today = new Date().toISOString().split("T")[0];
  const [activeAdsRow] = await db
    .select({ cnt: count() })
    .from(adsTable)
    .where(sql`${adsTable.status} = 'active' AND ${adsTable.startDate} <= ${today} AND ${adsTable.endDate} >= ${today}`);

  const todayOverdue = new Date().toISOString().slice(0, 10);

  const [[pendingSubRow], [pendingAdInvRow], [overdueSubRow], [overdueAdRow]] = await Promise.all([
    db.select({ cnt: count() })
      .from(subscriptionInvoicesTable)
      .innerJoin(restaurantsTable, eq(restaurantsTable.id, subscriptionInvoicesTable.restaurantId))
      .where(and(eq(subscriptionInvoicesTable.status, "pending"), isNull(restaurantsTable.deletedAt))),
    db.select({ cnt: count() })
      .from(adInvoicesTable)
      .innerJoin(restaurantsTable, eq(restaurantsTable.id, adInvoicesTable.restaurantId))
      .where(and(eq(adInvoicesTable.status, "pending"), isNull(restaurantsTable.deletedAt))),
    db.select({ cnt: count() })
      .from(subscriptionInvoicesTable)
      .innerJoin(restaurantsTable, eq(restaurantsTable.id, subscriptionInvoicesTable.restaurantId))
      .where(and(eq(subscriptionInvoicesTable.status, "pending"), isNull(restaurantsTable.deletedAt), sql`${subscriptionInvoicesTable.dueDate}::date < ${todayOverdue}::date`)),
    db.select({ cnt: count() })
      .from(adInvoicesTable)
      .innerJoin(restaurantsTable, eq(restaurantsTable.id, adInvoicesTable.restaurantId))
      .where(and(eq(adInvoicesTable.status, "pending"), isNull(restaurantsTable.deletedAt), sql`${adInvoicesTable.dueDate}::date < ${todayOverdue}::date`)),
  ]);

  const [unreadMsgRow] = await db
    .select({ cnt: count() })
    .from(ownerToAdminMessagesTable)
    .innerJoin(restaurantsTable, eq(restaurantsTable.id, ownerToAdminMessagesTable.restaurantId))
    .where(and(eq(ownerToAdminMessagesTable.isRead, false), isNull(restaurantsTable.deletedAt)));

  const restaurants = rows.map((row) => ({
    id: row.id,
    name: row.name,
    kind: row.kind,
    cuisineType: row.cuisineType ?? null,
    email: row.email ?? null,
    commercialRegImageUrl: row.commercialRegImageUrl ?? null,
    cityId: row.cityId,
    cityNameAr: row.cityNameAr,
    approvalStatus: row.approvalStatus,
    subscriptionStatus: row.subscriptionStatus,
    subscriptionEndsAt: row.subscriptionEndsAt,
    analytics: {
      visitClicks: row.visitClicks ?? 0,
      callClicks: row.callClicks ?? 0,
      locationClicks: row.locationClicks ?? 0,
      shareClicks: row.shareClicks ?? 0,
    },
    ownerName: row.ownerName ?? null,
    ownerEmail: row.ownerEmail ?? null,
    ownerPhone: row.ownerPhone ?? null,
    requiresReApproval: row.requiresReApproval ?? false,
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
    phone: row.phone ?? null,
    commercialRegNumber: row.commercialRegNumber ?? null,
    commercialRegName: row.commercialRegName ?? null,
    adminNotes: row.adminNotes ?? null,
    rating: Number(row.rating ?? 0),
    ratingCount: row.ratingCount ?? 0,
    unreadMessageCount: Number(row.unreadMessageCount) || 0,
  }));

  // Daily sign-up trend: last 30 days
  // Per-city restaurant distribution (non-deleted, approved)
  const restaurantsByCityRows = await db
    .select({
      cityNameAr: citiesTable.nameAr,
      count: count(),
      activeCount: sql<number>`COUNT(*) FILTER (WHERE ${restaurantsTable.subscriptionStatus} = 'active')`,
    })
    .from(restaurantsTable)
    .innerJoin(citiesTable, eq(citiesTable.id, restaurantsTable.cityId))
    .where(and(isNull(restaurantsTable.deletedAt), eq(restaurantsTable.approvalStatus, "approved")))
    .groupBy(citiesTable.nameAr)
    .orderBy(sql`count(*) DESC`);

  // Daily sign-up trend: last 30 days
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 29);
  const thirtyDaysAgoStr = thirtyDaysAgo.toISOString().split("T")[0];
  const [signupTrendRows, ownerTrendRows] = await Promise.all([
    db.select({
      day: sql<string>`TO_CHAR(DATE(${restaurantsTable.createdAt}), 'YYYY-MM-DD')`,
      count: count(),
    })
    .from(restaurantsTable)
    // Include ALL signups (including later-deleted restaurants) for accurate historical trends
    .where(sql`DATE(${restaurantsTable.createdAt}) >= ${thirtyDaysAgoStr}::date`)
    .groupBy(sql`DATE(${restaurantsTable.createdAt})`)
    .orderBy(sql`DATE(${restaurantsTable.createdAt})`),
    db.select({
      day: sql<string>`TO_CHAR(DATE(${ownerAccountsTable.createdAt}), 'YYYY-MM-DD')`,
      owners: count(),
    })
    .from(ownerAccountsTable)
    .where(sql`DATE(${ownerAccountsTable.createdAt}) >= ${thirtyDaysAgoStr}::date`)
    .groupBy(sql`DATE(${ownerAccountsTable.createdAt})`)
    .orderBy(sql`DATE(${ownerAccountsTable.createdAt})`),
  ]);

  // Total revenue: sum of all paid subscription + ad invoices
  // Analytics totals: DB-level SUM to avoid 2000-row in-memory cap
  const [[revenueRow], [adRevenueRow], [pendingSubRevRow], [analyticsRow], [menuItemsCountRow]] = await Promise.all([
    db.select({ total: sql<string>`COALESCE(SUM(${effectiveInvoiceAmount(subscriptionInvoicesTable)}), 0)` })
      .from(subscriptionInvoicesTable)
      .where(eq(subscriptionInvoicesTable.status, "paid")),
    db.select({ total: sql<string>`COALESCE(SUM(${effectiveInvoiceAmount(adInvoicesTable)}), 0)` })
      .from(adInvoicesTable)
      .where(eq(adInvoicesTable.status, "paid")),
    db.select({ total: sql<string>`COALESCE(SUM(${effectiveInvoiceAmount(subscriptionInvoicesTable)}), 0)` })
      .from(subscriptionInvoicesTable)
      .where(eq(subscriptionInvoicesTable.status, "pending")),
    db.select({
      visitClicks:    sql<string>`COALESCE(SUM(${restaurantAnalyticsTable.visitClicks}), 0)`,
      callClicks:     sql<string>`COALESCE(SUM(${restaurantAnalyticsTable.callClicks}), 0)`,
      locationClicks: sql<string>`COALESCE(SUM(${restaurantAnalyticsTable.locationClicks}), 0)`,
      shareClicks:    sql<string>`COALESCE(SUM(${restaurantAnalyticsTable.shareClicks}), 0)`,
    }).from(restaurantAnalyticsTable)
      .innerJoin(restaurantsTable, eq(restaurantsTable.id, restaurantAnalyticsTable.restaurantId))
      .where(isNull(restaurantsTable.deletedAt)),
    db.select({ cnt: count() }).from(menuItemsTable)
      .innerJoin(restaurantsTable, eq(restaurantsTable.id, menuItemsTable.restaurantId))
      .where(isNull(restaurantsTable.deletedAt)),
  ]);

  const todayDateStr = new Date().toISOString().slice(0, 10);
  const endOfMonthStr = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).toISOString().slice(0, 10);

  const startOfMonthStr = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10);

  const [[deletedRow], [ownerAccountsCountRow], [activeOwnerAccountsCountRow], [deletedOwnerAccountsRow], [citiesCountRow], [pendingApprovalsRow], [pendingReApprovalsRow], [activeSubsRow], [expiredSubsRow], [expiredOnlyRow], [hiddenRow], [expiringThisMonthRow], [newRestaurantsThisMonthRow], [newOwnersThisMonthRow], [revSubThisMonthRow], [revAdThisMonthRow], [todayEventsRow], [expiring7DaysRow], [churnedThisMonthRow]] = await Promise.all([
    db.select({ cnt: count() }).from(restaurantsTable).where(isNotNull(restaurantsTable.deletedAt)),
    db.select({ cnt: count() }).from(ownerAccountsTable),
    db.select({ cnt: count() }).from(ownerAccountsTable).where(eq(ownerAccountsTable.isActive, true as unknown as boolean)),
    db.select({ cnt: count() }).from(ownerAccountsTable).where(eq(ownerAccountsTable.isActive, false as unknown as boolean)),
    db.select({ cnt: count() }).from(citiesTable),
    // Count pending approvals (pending + draft) from DB directly to avoid the 2000-row cap
    db.select({ cnt: count() }).from(restaurantsTable)
      .leftJoin(ownerAccountsTable, eq(ownerAccountsTable.id, restaurantsTable.ownerAccountId))
      .where(and(isNull(restaurantsTable.deletedAt), sql`${restaurantsTable.approvalStatus} IN ('pending', 'draft')`, reviewEmailEligibility)),
    // Count restaurants that need re-approval review: approved+requiresReApproval OR draft+requiresReApproval
    db.select({ cnt: count() }).from(restaurantsTable)
      .leftJoin(ownerAccountsTable, eq(ownerAccountsTable.id, restaurantsTable.ownerAccountId))
      .where(and(isNull(restaurantsTable.deletedAt), eq(restaurantsTable.requiresReApproval, true), sql`${restaurantsTable.approvalStatus} IN ('approved', 'draft')`, reviewEmailEligibility)),
    // Active subscriptions: approved + status=active AND endDate >= today (DB count — avoids 2000-row cap)
    db.select({ cnt: count() }).from(restaurantsTable).where(and(
      isNull(restaurantsTable.deletedAt),
      eq(restaurantsTable.approvalStatus, "approved"),
      eq(restaurantsTable.subscriptionStatus, "active"),
      sql`(${restaurantsTable.subscriptionEndsAt} IS NULL OR ${restaurantsTable.subscriptionEndsAt}::date >= ${todayDateStr}::date)`,
    )),
    // Expired or inactive subscriptions (approved restaurants only): status != active OR endDate < today
    db.select({ cnt: count() }).from(restaurantsTable).where(and(
      isNull(restaurantsTable.deletedAt),
      eq(restaurantsTable.approvalStatus, "approved"),
      or(
        sql`${restaurantsTable.subscriptionStatus} != 'active'`,
        sql`(${restaurantsTable.subscriptionEndsAt} IS NOT NULL AND ${restaurantsTable.subscriptionEndsAt}::date < ${todayDateStr}::date)`,
      ),
    )),
    // Expired specifically (approved restaurants only): subscriptionStatus = 'expired'
    db.select({ cnt: count() }).from(restaurantsTable).where(and(
      isNull(restaurantsTable.deletedAt),
      eq(restaurantsTable.approvalStatus, "approved"),
      eq(restaurantsTable.subscriptionStatus, "expired"),
    )),
    // Hidden restaurants: approvalStatus = 'hidden'
    db.select({ cnt: count() }).from(restaurantsTable).where(and(
      isNull(restaurantsTable.deletedAt),
      eq(restaurantsTable.approvalStatus, "hidden"),
    )),
    // Expiring this month: active AND endDate between today and end of month
    db.select({ cnt: count() }).from(restaurantsTable).where(and(
      isNull(restaurantsTable.deletedAt),
      eq(restaurantsTable.subscriptionStatus, "active"),
      sql`${restaurantsTable.subscriptionEndsAt}::date BETWEEN ${todayDateStr}::date AND ${endOfMonthStr}::date`,
    )),
    // New restaurants this calendar month (non-deleted)
    db.select({ cnt: count() }).from(restaurantsTable).where(and(
      isNull(restaurantsTable.deletedAt),
      sql`${restaurantsTable.createdAt}::date >= ${startOfMonthStr}::date`,
    )),
    // New owner accounts this calendar month
    db.select({ cnt: count() }).from(ownerAccountsTable).where(
      sql`${ownerAccountsTable.createdAt}::date >= ${startOfMonthStr}::date`,
    ),
    // Revenue from subscription invoices paid this month
    db.select({ total: sql<string>`COALESCE(SUM(${effectiveInvoiceAmount(subscriptionInvoicesTable)}), 0)` })
      .from(subscriptionInvoicesTable)
      .where(and(
        eq(subscriptionInvoicesTable.status, "paid"),
        sql`${subscriptionInvoicesTable.paidAt}::date >= ${startOfMonthStr}::date`,
      )),
    // Revenue from ad invoices paid this month
    db.select({ total: sql<string>`COALESCE(SUM(${effectiveInvoiceAmount(adInvoicesTable)}), 0)` })
      .from(adInvoicesTable)
      .where(and(
        eq(adInvoicesTable.status, "paid"),
        sql`${adInvoicesTable.paidAt}::date >= ${startOfMonthStr}::date`,
      )),
    // Analytics events tracked today (sum of all event types recorded today)
    db.select({ total: sql<string>`COALESCE(SUM(visit_clicks + call_clicks + location_clicks + share_clicks), 0)` })
      .from(restaurantAnalyticsDailyTable)
      .where(sql`${restaurantAnalyticsDailyTable.day}::date = ${todayDateStr}::date`),
    // Active subscriptions expiring within 7 days from today
    db.select({ cnt: count() }).from(restaurantsTable).where(and(
      isNull(restaurantsTable.deletedAt),
      eq(restaurantsTable.subscriptionStatus, "active"),
      sql`${restaurantsTable.subscriptionEndsAt}::date BETWEEN ${todayDateStr}::date AND (${todayDateStr}::date + INTERVAL '7 days')`,
    )),
    // Churned this month: subscription ended (status=expired) with endDate in current month
    db.select({ cnt: count() }).from(restaurantsTable).where(and(
      isNull(restaurantsTable.deletedAt),
      eq(restaurantsTable.subscriptionStatus, "expired"),
      sql`${restaurantsTable.subscriptionEndsAt}::date >= ${startOfMonthStr}::date`,
      sql`${restaurantsTable.subscriptionEndsAt}::date <= ${todayDateStr}::date`,
    )),
  ]);

  const overview = {
    pendingOwnerApprovals: Number((await db.select({ cnt: count() })
      .from(ownerAccountsTable).where(pendingOwnerRegistration))[0]?.cnt ?? 0),
    totalRestaurants: Number(dbTotal ?? restaurants.length),
    totalOwnerAccounts: Number(ownerAccountsCountRow?.cnt ?? 0),
    activeOwnerAccounts: Number(activeOwnerAccountsCountRow?.cnt ?? 0),
    inactiveOwnerAccounts: Number(deletedOwnerAccountsRow?.cnt ?? 0),
    totalCities: Number(citiesCountRow?.cnt ?? 0),
    deletedRestaurants: Number(deletedRow?.cnt ?? 0),
    activeSubscriptions: Number(activeSubsRow?.cnt ?? 0),
    expiredOrInactiveSubscriptions: Number(expiredSubsRow?.cnt ?? 0),
    expiredRestaurantsCount: Number(expiredOnlyRow?.cnt ?? 0),
    hiddenRestaurantsCount: Number(hiddenRow?.cnt ?? 0),
    expiringThisMonth: Number(expiringThisMonthRow?.cnt ?? 0),
    pendingApprovals: Number(pendingApprovalsRow?.cnt ?? 0),
    pendingReApprovals: Number(pendingReApprovalsRow?.cnt ?? 0),
    pendingSubscriptionRequests: Number(pendingSubRow?.cnt ?? 0),
    pendingAdInvoices: Number(pendingAdInvRow?.cnt ?? 0),
    overdueSubscriptionInvoicesCount: Number(overdueSubRow?.cnt ?? 0),
    overdueAdInvoicesCount: Number(overdueAdRow?.cnt ?? 0),
    unreadMessages: Number(unreadMsgRow?.cnt ?? 0),
    totalVisitClicks: Number(analyticsRow?.visitClicks ?? 0),
    totalCallClicks: Number(analyticsRow?.callClicks ?? 0),
    totalLocationClicks: Number(analyticsRow?.locationClicks ?? 0),
    totalShareClicks: Number(analyticsRow?.shareClicks ?? 0),
    totalActiveAds: activeAdsRow?.cnt ?? 0,
    totalRevenue: Number(revenueRow?.total ?? 0) + Number(adRevenueRow?.total ?? 0),
    revenueBreakdown: {
      subscriptions: Number(revenueRow?.total ?? 0),
      ads: Number(adRevenueRow?.total ?? 0),
    },
    newRestaurantsThisMonth: Number(newRestaurantsThisMonthRow?.cnt ?? 0),
    newOwnersThisMonth: Number(newOwnersThisMonthRow?.cnt ?? 0),
    totalRevenueThisMonth: Number(revSubThisMonthRow?.total ?? 0) + Number(revAdThisMonthRow?.total ?? 0),
    revenueThisMonthBreakdown: {
      subscriptions: Number(revSubThisMonthRow?.total ?? 0),
      ads: Number(revAdThisMonthRow?.total ?? 0),
    },
    totalMenuItems: Number(menuItemsCountRow?.cnt ?? 0),
    todayEvents: Number(todayEventsRow?.total ?? 0),
    subscriptionPriceUsd: DAILY_SUBSCRIPTION_PRICE_USD,
    expiring7DaysCount: Number(expiring7DaysRow?.cnt ?? 0),
    churnedThisMonth: Number(churnedThisMonthRow?.cnt ?? 0),
    pendingSubscriptionRevenue: Number(pendingSubRevRow?.total ?? 0),
    signupTrend: signupTrendRows.map((r) => {
      const ownerRow = ownerTrendRows.find((o) => o.day === r.day);
      return { day: r.day, count: Number(r.count), owners: Number(ownerRow?.owners ?? 0) };
    }),
    restaurantsByCity: restaurantsByCityRows.map((r) => ({ cityNameAr: r.cityNameAr, count: Number(r.count), activeCount: Number(r.activeCount ?? 0) })),
    topRestaurantsByVisits: restaurants
      .filter((r) => (r.analytics?.visitClicks ?? 0) > 0)
      .sort((a, b) => (b.analytics?.visitClicks ?? 0) - (a.analytics?.visitClicks ?? 0))
      .slice(0, 10)
      .map((r) => ({ id: r.id, name: r.name, visitClicks: r.analytics?.visitClicks ?? 0, callClicks: r.analytics?.callClicks ?? 0, cityNameAr: r.cityNameAr ?? "" })),
    recentlyRegistered: restaurants
      .slice()
      .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""))
      .slice(0, 8)
      .map((r) => ({ id: r.id, name: r.name, approvalStatus: r.approvalStatus, cityNameAr: r.cityNameAr ?? "", createdAt: r.createdAt ?? "" })),
    restaurants,
  };

  // Expose true DB total so clients can detect when the 2000-row hard cap is hit
  res.setHeader("X-Total-Count", String(Number(dbTotal ?? restaurants.length)));
  res.json(GetAdminOverviewResponse.parse(overview));
});

/* ── Platform-wide daily analytics ── */
router.get("/admin/analytics", requireAdmin(), async (req, res): Promise<void> => {
  const analyticsRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_analytics", analyticsRlIp), 60, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }

  const isValidDateStr = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));
  const rawFrom = typeof req.query.from === "string" ? req.query.from.trim() : "";
  const rawTo   = typeof req.query.to   === "string" ? req.query.to.trim()   : "";
  if (rawFrom && !isValidDateStr(rawFrom)) { res.status(400).json({ error: "from يجب أن يكون بصيغة YYYY-MM-DD" }); return; }
  if (rawTo   && !isValidDateStr(rawTo))   { res.status(400).json({ error: "to يجب أن يكون بصيغة YYYY-MM-DD" });   return; }
  if (rawFrom && rawTo && rawFrom > rawTo) { res.status(400).json({ error: "تاريخ البداية يجب أن يكون قبل تاريخ النهاية" }); return; }
  if (rawFrom && rawTo) {
    const diffMs = Date.parse(rawTo) - Date.parse(rawFrom);
    if (diffMs > 366 * 24 * 60 * 60 * 1000) { res.status(400).json({ error: "نطاق التاريخ لا يتجاوز 366 يوماً" }); return; }
  }

  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const fromDate = rawFrom || thirtyDaysAgo.toISOString().slice(0, 10);
  const todayStr = new Date().toISOString().slice(0, 10);

  const dailyRows = await db.select({
    day: restaurantAnalyticsDailyTable.day,
    visitClicks: sql<number>`COALESCE(SUM(${restaurantAnalyticsDailyTable.visitClicks}), 0)`,
    callClicks: sql<number>`COALESCE(SUM(${restaurantAnalyticsDailyTable.callClicks}), 0)`,
    locationClicks: sql<number>`COALESCE(SUM(${restaurantAnalyticsDailyTable.locationClicks}), 0)`,
    shareClicks: sql<number>`COALESCE(SUM(${restaurantAnalyticsDailyTable.shareClicks}), 0)`,
  })
    .from(restaurantAnalyticsDailyTable)
    .innerJoin(restaurantsTable, and(eq(restaurantsTable.id, restaurantAnalyticsDailyTable.restaurantId), isNull(restaurantsTable.deletedAt)))
    .where(and(
      gte(restaurantAnalyticsDailyTable.day, fromDate),
      ...(rawTo ? [lte(restaurantAnalyticsDailyTable.day, rawTo)] : []),
    ))
    .groupBy(restaurantAnalyticsDailyTable.day)
    .orderBy(asc(restaurantAnalyticsDailyTable.day));

  res.json({
    from: fromDate,
    to: rawTo || todayStr,
    daily: dailyRows.map((r) => ({
      day: typeof r.day === "string" ? r.day : (r.day as Date).toISOString().slice(0, 10),
      visitClicks: Number(r.visitClicks),
      callClicks: Number(r.callClicks),
      locationClicks: Number(r.locationClicks),
      shareClicks: Number(r.shareClicks),
    })),
  });
});

/* ── Paginated restaurant list (admin) ── */
router.get("/admin/restaurants", requireAdmin(), async (req, res): Promise<void> => {
  const rListIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_restaurants_list", rListIp), 120, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const rawLimit  = parseInt(String(req.query.limit  ?? "50"),  10);
  const rawOffset = parseInt(String(req.query.offset ?? "0"),   10);
  const limit  = Number.isFinite(rawLimit)  && rawLimit  > 0 ? Math.min(rawLimit, 500) : 50;
  const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;

  const filterApproval       = typeof req.query.approvalStatus === "string" && req.query.approvalStatus.trim() ? req.query.approvalStatus.trim() : null;
  const filterSub            = typeof req.query.subscriptionStatus === "string" && req.query.subscriptionStatus.trim() ? req.query.subscriptionStatus.trim() : null;
  const rawSearch            = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const filterOwnerName      = typeof req.query.ownerName === "string" ? req.query.ownerName.trim() : "";
  const filterOwnerEmail     = typeof req.query.ownerEmail === "string" ? req.query.ownerEmail.trim() : "";
  const filterCityId         = req.query.cityId ? parseInt(String(req.query.cityId), 10) : null;
  const isValidDateAdminList = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));
  const rawCreatedFrom       = typeof req.query.createdFrom === "string" ? req.query.createdFrom.trim() : "";
  const rawCreatedTo         = typeof req.query.createdTo   === "string" ? req.query.createdTo.trim()   : "";
  if (rawCreatedFrom && !isValidDateAdminList(rawCreatedFrom)) { res.status(400).json({ error: "createdFrom يجب أن يكون بصيغة YYYY-MM-DD" }); return; }
  if (rawCreatedTo   && !isValidDateAdminList(rawCreatedTo))   { res.status(400).json({ error: "createdTo يجب أن يكون بصيغة YYYY-MM-DD" });   return; }
  const filterCreatedFrom    = rawCreatedFrom || null;
  const filterCreatedTo      = rawCreatedTo   || null;
  const filterReApproval     = req.query.requiresReApproval === "true" ? true : req.query.requiresReApproval === "false" ? false : null;
  const filterHasUnread      = req.query.hasUnreadMessages === "true" ? true : null;
  const rawOwnerAccountId    = req.query.ownerAccountId ? parseInt(String(req.query.ownerAccountId), 10) : null;
  const filterOwnerAccountId = rawOwnerAccountId !== null && Number.isFinite(rawOwnerAccountId) && rawOwnerAccountId > 0 ? rawOwnerAccountId : null;
  const rawSortParam         = typeof req.query.sort === "string" ? req.query.sort.trim() : "";
  const validSorts           = { updatedAt: [desc(restaurantsTable.updatedAt), asc(restaurantsTable.id)], createdAt: [desc(restaurantsTable.createdAt), asc(restaurantsTable.id)], name: [asc(restaurantsTable.name), asc(restaurantsTable.id)], rating: [sql`CAST(${restaurantsTable.rating} AS NUMERIC) DESC NULLS LAST`, asc(restaurantsTable.id)], ratingCount: [sql`${restaurantsTable.ratingCount} DESC NULLS LAST`, asc(restaurantsTable.id)], subscriptionStatus: [asc(restaurantsTable.subscriptionStatus), asc(restaurantsTable.id)], ownerName: [asc(ownerAccountsTable.name), asc(restaurantsTable.id)], city: [asc(citiesTable.nameAr), asc(restaurantsTable.id)] };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const orderByClause: any[] = (rawSortParam && rawSortParam in validSorts) ? validSorts[rawSortParam as keyof typeof validSorts] : validSorts.updatedAt;
  const rawMinRating         = req.query.minRating ? parseFloat(String(req.query.minRating)) : null;
  const rawMaxRating         = req.query.maxRating ? parseFloat(String(req.query.maxRating)) : null;
  const filterMinRating      = rawMinRating !== null && Number.isFinite(rawMinRating) && rawMinRating >= 0 && rawMinRating <= 5 ? rawMinRating : null;
  const filterMaxRating      = rawMaxRating !== null && Number.isFinite(rawMaxRating) && rawMaxRating >= 0 && rawMaxRating <= 5 ? rawMaxRating : null;
  const rawKind              = typeof req.query.kind === "string" ? req.query.kind.trim() : "";
  const validKinds           = ["restaurant", "cafe", "both"] as const;
  if (rawKind && !validKinds.includes(rawKind as typeof validKinds[number])) {
    res.status(400).json({ error: "kind يجب أن يكون restaurant أو cafe أو both" }); return;
  }
  const filterKind           = validKinds.includes(rawKind as typeof validKinds[number]) ? rawKind as typeof validKinds[number] : null;
  const rawExpireDays        = req.query.subscriptionExpiringSoon ? parseInt(String(req.query.subscriptionExpiringSoon), 10) : null;
  const filterExpireDays     = rawExpireDays !== null && Number.isFinite(rawExpireDays) && rawExpireDays > 0 ? rawExpireDays : null;

  const conditions = [
    isNull(restaurantsTable.deletedAt),
    sql`(${ownerAccountsTable.id} IS NULL OR ${ownerAccountsTable.isActive} = true)`,
    or(sql`${restaurantsTable.approvalStatus} NOT IN ('pending', 'draft')`, reviewEmailEligibility)!,
  ];
  if (filterApproval) conditions.push(eq(restaurantsTable.approvalStatus, filterApproval as "draft" | "pending" | "approved" | "rejected" | "hidden"));
  if (filterSub) conditions.push(eq(restaurantsTable.subscriptionStatus, filterSub as "active" | "expired" | "inactive"));
  if (filterKind) conditions.push(eq(restaurantsTable.kind, filterKind));
  if (filterExpireDays !== null) conditions.push(sql`${restaurantsTable.subscriptionEndsAt}::date BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '1 day' * ${filterExpireDays}`);
  if (filterCityId && !isNaN(filterCityId)) conditions.push(eq(restaurantsTable.cityId, filterCityId));
  if (filterReApproval !== null) conditions.push(eq(restaurantsTable.requiresReApproval, filterReApproval));
  if (filterHasUnread) conditions.push(sql`(SELECT COUNT(*) FROM set_menu_branch_messages WHERE restaurant_id = ${restaurantsTable.id} AND is_read = false) > 0`);
  if (filterOwnerAccountId !== null) conditions.push(eq(restaurantsTable.ownerAccountId, filterOwnerAccountId));
  if (req.query.hasAdminNotes === "true")  conditions.push(sql`${restaurantsTable.adminNotes} IS NOT NULL AND TRIM(${restaurantsTable.adminNotes}) <> ''`);
  if (req.query.hasAdminNotes === "false") conditions.push(sql`(${restaurantsTable.adminNotes} IS NULL OR TRIM(${restaurantsTable.adminNotes}) = '')`);
  if (rawSearch) {
    const q = `%${rawSearch.replace(/[%_\\]/g, "\\$&")}%`;
    conditions.push(sql`(${restaurantsTable.name} ilike ${q} ESCAPE '\\' OR ${restaurantsTable.email} ilike ${q} ESCAPE '\\' OR ${restaurantsTable.phone} ilike ${q} ESCAPE '\\' OR ${restaurantsTable.cuisineType} ilike ${q} ESCAPE '\\' OR ${restaurantsTable.commercialRegNumber} ilike ${q} ESCAPE '\\' OR ${restaurantsTable.commercialRegName} ilike ${q} ESCAPE '\\' OR ${restaurantsTable.adminNotes} ilike ${q} ESCAPE '\\' OR ${ownerAccountsTable.name} ilike ${q} ESCAPE '\\' OR ${ownerAccountsTable.email} ilike ${q} ESCAPE '\\' OR ${ownerAccountsTable.phone} ilike ${q} ESCAPE '\\')`);
  }
  if (filterOwnerName) {
    const q = `%${filterOwnerName.replace(/[%_\\]/g, "\\$&")}%`;
    conditions.push(sql`${ownerAccountsTable.name} ilike ${q} ESCAPE '\\'`);
  }
  if (filterOwnerEmail) {
    const q = `%${filterOwnerEmail.replace(/[%_\\]/g, "\\$&")}%`;
    conditions.push(sql`${ownerAccountsTable.email} ilike ${q} ESCAPE '\\'`);
  }
  if (filterCreatedFrom) conditions.push(sql`${restaurantsTable.createdAt} >= ${filterCreatedFrom}::timestamptz`);
  if (filterCreatedTo)   conditions.push(sql`${restaurantsTable.createdAt} < (${filterCreatedTo}::date + interval '1 day')`);
  if (filterMinRating !== null) conditions.push(sql`CAST(${restaurantsTable.rating} AS NUMERIC) >= ${filterMinRating}`);
  if (filterMaxRating !== null) conditions.push(sql`CAST(${restaurantsTable.rating} AS NUMERIC) <= ${filterMaxRating}`);

  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: restaurantsTable.id,
        name: restaurantsTable.name,
        kind: restaurantsTable.kind,
        cuisineType: restaurantsTable.cuisineType,
        email: restaurantsTable.email,
        commercialRegImageUrl: restaurantsTable.commercialRegImageUrl,
        cityNameAr: citiesTable.nameAr,
        cityNameEn: citiesTable.nameEn,
        approvalStatus: restaurantsTable.approvalStatus,
        subscriptionStatus: restaurantsTable.subscriptionStatus,
        subscriptionEndsAt: restaurantsTable.subscriptionEndsAt,
        requiresReApproval: restaurantsTable.requiresReApproval,
        visitClicks: restaurantAnalyticsTable.visitClicks,
        callClicks: restaurantAnalyticsTable.callClicks,
        locationClicks: restaurantAnalyticsTable.locationClicks,
        shareClicks: restaurantAnalyticsTable.shareClicks,
        ownerName: ownerAccountsTable.name,
        ownerEmail: ownerAccountsTable.email,
        ownerPhone: ownerAccountsTable.phone,
        ownerAccountId: restaurantsTable.ownerAccountId,
        createdAt: restaurantsTable.createdAt,
        commercialRegNumber: restaurantsTable.commercialRegNumber,
        phone: restaurantsTable.phone,
        summary: restaurantsTable.summary,
        commercialRegName: restaurantsTable.commercialRegName,
        logoUrl: restaurantsTable.logoUrl,
        restaurantRating: restaurantsTable.rating,
        restaurantRatingCount: restaurantsTable.ratingCount,
        updatedAt: restaurantsTable.updatedAt,
        adminNotes: restaurantsTable.adminNotes,
        cityId: restaurantsTable.cityId,
        latitude: restaurantsTable.latitude,
        longitude: restaurantsTable.longitude,
        googleMapsUrl: restaurantsTable.googleMapsUrl,
        coverImageUrl: sql<string | null>`(SELECT url FROM set_menu_restaurant_images WHERE restaurant_id = ${restaurantsTable.id} AND image_type = 'venue' ORDER BY sort_order ASC LIMIT 1)`,
        unreadMessageCount: sql<number>`(SELECT COUNT(*) FROM set_menu_branch_messages WHERE restaurant_id = ${restaurantsTable.id} AND is_read = false)`,
      })
      .from(restaurantsTable)
      .innerJoin(citiesTable, eq(citiesTable.id, restaurantsTable.cityId))
      .leftJoin(restaurantAnalyticsTable, eq(restaurantAnalyticsTable.restaurantId, restaurantsTable.id))
      .leftJoin(ownerAccountsTable, eq(ownerAccountsTable.id, restaurantsTable.ownerAccountId))
      .where(and(...conditions))
      .orderBy(...orderByClause)
      .limit(limit)
      .offset(offset),
    db.select({ total: count() }).from(restaurantsTable)
      .innerJoin(citiesTable, eq(citiesTable.id, restaurantsTable.cityId))
      .leftJoin(ownerAccountsTable, eq(ownerAccountsTable.id, restaurantsTable.ownerAccountId))
      .where(and(...conditions)),
  ]);

  res.setHeader("X-Total-Count", String(total));
  res.setHeader("X-Limit", limit);
  res.setHeader("X-Offset", offset);
  res.json(rows.map((row) => ({
    id: row.id,
    name: row.name,
    kind: row.kind,
    cuisineType: row.cuisineType ?? null,
    email: row.email ?? null,
    commercialRegImageUrl: row.commercialRegImageUrl ?? null,
    cityId: row.cityId,
    cityNameAr: row.cityNameAr,
    cityNameEn: row.cityNameEn ?? null,
    approvalStatus: row.approvalStatus,
    subscriptionStatus: row.subscriptionStatus,
    subscriptionEndsAt: row.subscriptionEndsAt ? String(row.subscriptionEndsAt) : null,
    requiresReApproval: row.requiresReApproval ?? false,
    analytics: {
      visitClicks: row.visitClicks ?? 0,
      callClicks: row.callClicks ?? 0,
      locationClicks: row.locationClicks ?? 0,
      shareClicks: row.shareClicks ?? 0,
    },
    ownerName: row.ownerName ?? null,
    ownerEmail: row.ownerEmail ?? null,
    ownerPhone: row.ownerPhone ?? null,
    ownerAccountId: row.ownerAccountId ?? null,
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
    commercialRegNumber: row.commercialRegNumber ?? null,
    phone: row.phone ?? null,
    summary: row.summary ?? null,
    commercialRegName: row.commercialRegName ?? null,
    logoUrl: row.logoUrl ?? null,
    rating: row.restaurantRating != null ? parseFloat(String(row.restaurantRating)) : null,
    ratingCount: row.restaurantRatingCount ?? null,
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : row.updatedAt,
    adminNotes: row.adminNotes ?? null,
    latitude: row.latitude != null ? parseFloat(String(row.latitude)) : null,
    longitude: row.longitude != null ? parseFloat(String(row.longitude)) : null,
    googleMapsUrl: row.googleMapsUrl ?? null,
    coverImageUrl: row.coverImageUrl ?? null,
    unreadMessageCount: Number(row.unreadMessageCount) || 0,
  })));
});

/* ── Admin create restaurant ── */
router.post("/admin/restaurants", requireAdmin(["super_admin"]), async (req, res): Promise<void> => {
  const adminPostRestRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_post_restaurant", adminPostRestRlIp), 20, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const {
    cityId: rawCityId, name: rawName, phone: rawPhone, googleMapsUrl: rawMaps,
    logoUrl: rawLogo, summary: rawSummary, subscriptionEndsAt: rawSubEnds,
    kind: rawKind, cuisineType: rawCuisineType,
    email: rawEmail, ownerAccountId: rawOwnerId,
    commercialRegImageUrl: rawCrImg, commercialRegNumber: rawCrNum, commercialRegName: rawCrName,
    shopLicenseImageUrl: rawShopLic, adminNotes: rawAdminNotes,
    approvalStatus: rawApproval, subscriptionStatus: rawSubStatus,
  } = req.body as Record<string, unknown>;

  // Required fields
  const cityId = typeof rawCityId === "number" ? rawCityId : parseInt(String(rawCityId ?? ""), 10);
  if (!Number.isFinite(cityId) || cityId <= 0) { res.status(400).json({ error: "cityId مطلوب ويجب أن يكون رقماً موجباً" }); return; }
  const name = typeof rawName === "string" ? rawName.trim() : "";
  if (!name || name.length > 100) { res.status(400).json({ error: "name مطلوب ولا يتجاوز 100 حرف" }); return; }
  const phone = typeof rawPhone === "string" ? rawPhone.trim().replace(/\s/g, "") : "";
  if (!phone || !/^(05\d{8}|\+9665\d{8})$/.test(phone)) { res.status(400).json({ error: "phone مطلوب ويجب أن يكون رقماً سعودياً صالحاً" }); return; }
  const googleMapsUrl = typeof rawMaps === "string" ? rawMaps.trim() : "";
  if (!googleMapsUrl || !googleMapsUrl.startsWith("https://") || googleMapsUrl.length > 500) { res.status(400).json({ error: "googleMapsUrl مطلوب ويجب أن يبدأ بـ https:// ولا يتجاوز 500 حرف" }); return; }
  const logoUrl = typeof rawLogo === "string" ? rawLogo.trim() : "";
  if (!logoUrl || !isAllowedImageUrl(logoUrl) || logoUrl.length > 1000) { res.status(400).json({ error: "logoUrl مطلوب ويجب أن يكون رابط صورة صالحاً ولا يتجاوز 1000 حرف" }); return; }
  const summary = typeof rawSummary === "string" ? rawSummary.trim() : "";
  if (!summary) { res.status(400).json({ error: "summary مطلوب" }); return; }
  const subEndsAt = typeof rawSubEnds === "string" ? rawSubEnds.trim() : "";
  if (!subEndsAt || !/^\d{4}-\d{2}-\d{2}$/.test(subEndsAt) || isNaN(Date.parse(subEndsAt))) {
    res.status(400).json({ error: "subscriptionEndsAt مطلوب بصيغة YYYY-MM-DD" }); return;
  }

  // Optional validated fields
  const validKinds = ["restaurant", "cafe"] as const;
  const kind = typeof rawKind === "string" && validKinds.includes(rawKind as typeof validKinds[number]) ? rawKind as typeof validKinds[number] : "restaurant";
  const cuisineType = typeof rawCuisineType === "string" ? rawCuisineType.trim().slice(0, 100) || null : null;
  const email = typeof rawEmail === "string" && rawEmail.trim() ? rawEmail.trim().toLowerCase() : null;
  if (email && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)) {
    res.status(400).json({ error: "البريد الإلكتروني غير صالح" }); return;
  }
  const ownerId = typeof rawOwnerId === "number" ? rawOwnerId : (rawOwnerId ? parseInt(String(rawOwnerId), 10) : null);
  if (ownerId !== null && (!Number.isFinite(ownerId) || ownerId <= 0)) {
    res.status(400).json({ error: "ownerAccountId غير صالح" }); return;
  }
  const commercialRegImageUrl = typeof rawCrImg === "string" ? rawCrImg.trim() || null : null;
  const commercialRegNumber   = typeof rawCrNum === "string" ? rawCrNum.trim().slice(0, 10) || null : null;
  const commercialRegName     = typeof rawCrName === "string" ? rawCrName.trim().slice(0, 100) || null : null;
  const shopLicenseImageUrl   = typeof rawShopLic === "string" ? rawShopLic.trim() || null : null;
  if (commercialRegImageUrl && !isManagedPrivateObjectPath(commercialRegImageUrl)) { res.status(400).json({ error: "يجب رفع السجل التجاري عبر المنصة" }); return; }
  if (shopLicenseImageUrl && !isManagedPrivateObjectPath(shopLicenseImageUrl)) { res.status(400).json({ error: "يجب رفع رخصة المحل عبر المنصة" }); return; }
  const adminNotes            = typeof rawAdminNotes === "string" ? rawAdminNotes.trim().slice(0, 2000) || null : null;
  const validApprovals = ["draft", "pending", "approved", "rejected", "hidden"] as const;
  const approvalStatus = typeof rawApproval === "string" && validApprovals.includes(rawApproval as typeof validApprovals[number]) ? rawApproval as typeof validApprovals[number] : "approved";
  const validSubStatuses = ["active", "inactive"] as const;
  const subscriptionStatus = typeof rawSubStatus === "string" && validSubStatuses.includes(rawSubStatus as typeof validSubStatuses[number]) ? rawSubStatus as typeof validSubStatuses[number] : "active";

  // Validate city exists
  const [city] = await db.select({ id: citiesTable.id }).from(citiesTable).where(eq(citiesTable.id, cityId)).limit(1);
  if (!city) { res.status(404).json({ error: "المدينة غير موجودة" }); return; }

  // Validate owner exists and is active if provided
  if (ownerId !== null) {
    const [owner] = await db.select({ id: ownerAccountsTable.id, isActive: ownerAccountsTable.isActive }).from(ownerAccountsTable).where(eq(ownerAccountsTable.id, ownerId)).limit(1);
    if (!owner) { res.status(404).json({ error: "حساب المالك غير موجود" }); return; }
    if (!owner.isActive) { res.status(422).json({ error: "حساب المالك غير نشط — لا يمكن إسناد منشأة إلى حساب معطّل" }); return; }
  }

  // Check phone and name uniqueness (same city)
  const [phoneConflict] = await db.select({ id: restaurantsTable.id }).from(restaurantsTable)
    .where(and(eq(restaurantsTable.phone, phone), isNull(restaurantsTable.deletedAt))).limit(1);
  if (phoneConflict) { res.status(409).json({ error: "رقم الجوال مستخدم من منشأة أخرى" }); return; }
  const [nameConflict] = await db.select({ id: restaurantsTable.id }).from(restaurantsTable)
    .where(and(sql`LOWER(TRIM(${restaurantsTable.name})) = LOWER(TRIM(${name}))`, isNull(restaurantsTable.deletedAt))).limit(1);
  if (nameConflict) { res.status(409).json({ error: "توجد منشأة بهذا الاسم مسبقاً" }); return; }
  if (commercialRegNumber) {
    const [crConflict] = await db.select({ id: restaurantsTable.id }).from(restaurantsTable)
      .where(and(eq(restaurantsTable.commercialRegNumber, commercialRegNumber), isNull(restaurantsTable.deletedAt))).limit(1);
    if (crConflict) { res.status(409).json({ error: "رقم السجل التجاري مسجّل مسبقاً لمنشأة أخرى" }); return; }
  }

  const [restaurant] = await db.insert(restaurantsTable).values({
    cityId, name, phone, googleMapsUrl, logoUrl, summary, kind,
    cuisineType, email: email ?? null, ownerAccountId: ownerId,
    commercialRegImageUrl, commercialRegNumber, commercialRegName,
    shopLicenseImageUrl, adminNotes,
    approvalStatus, subscriptionStatus, subscriptionEndsAt: subEndsAt,
  }).returning();

  // Create analytics row
  await db.insert(restaurantAnalyticsTable).values({ restaurantId: restaurant.id }).onConflictDoNothing();

  await logAudit(req, "create_restaurant", {
    targetType: "restaurant",
    targetId: restaurant.id,
    targetName: name,
    details: `إنشاء منشأة جديدة من لوحة الإدارة — cityId: ${cityId}${ownerId ? ` — ownerId: ${ownerId}` : ""}`,
  });

  res.status(201).json({
    ...restaurant,
    createdAt: restaurant.createdAt instanceof Date ? restaurant.createdAt.toISOString() : restaurant.createdAt,
    updatedAt: restaurant.updatedAt instanceof Date ? restaurant.updatedAt.toISOString() : restaurant.updatedAt,
  });
});

router.delete("/admin/restaurants/:restaurantId/permanent", requireAdmin(["super_admin"]), async (req, res): Promise<void> => {
  const permDelRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_perm_delete", permDelRlIp), 10, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const params = DeleteRestaurantParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }

  const id = params.data.restaurantId;

  // Permanent delete is only allowed for already soft-deleted (archived) restaurants
  const [row] = await db.select({ id: restaurantsTable.id, name: restaurantsTable.name, ownerAccountId: restaurantsTable.ownerAccountId, deletedAt: restaurantsTable.deletedAt }).from(restaurantsTable)
    .where(eq(restaurantsTable.id, id));

  if (!row) { res.status(404).json({ error: "not found" }); return; }
  if (!row.deletedAt) {
    res.status(409).json({ error: "يجب أرشفة المنشأة أولاً قبل الحذف النهائي. استخدم حذف ناعم أولاً." });
    return;
  }

  // Delete all child rows first (respecting FK order) before removing the restaurant
  await db.delete(adInvoicesTable).where(eq(adInvoicesTable.restaurantId, id));
  await db.delete(adsTable).where(eq(adsTable.restaurantId, id));
  await db.delete(subscriptionInvoicesTable).where(eq(subscriptionInvoicesTable.restaurantId, id));
  await db.delete(branchMessagesTable).where(eq(branchMessagesTable.restaurantId, id));
  await db.delete(ownerToAdminMessagesTable).where(eq(ownerToAdminMessagesTable.restaurantId, id));
  await db.delete(restaurantAnalyticsTable).where(eq(restaurantAnalyticsTable.restaurantId, id));
  await db.delete(restaurantAnalyticsDailyTable).where(eq(restaurantAnalyticsDailyTable.restaurantId, id));
  await db.delete(menuItemsTable).where(eq(menuItemsTable.restaurantId, id));
  await db.delete(mealPackagesTable).where(eq(mealPackagesTable.restaurantId, id));
  await db.delete(restaurantImagesTable).where(eq(restaurantImagesTable.restaurantId, id));
  await db.delete(restaurantsTable).where(eq(restaurantsTable.id, id));

  await logAudit(req, "permanent_delete_restaurant", {
    targetType: "restaurant",
    targetId: id,
    targetName: row.name,
    details: `حذف نهائي للمنشأة وجميع بياناتها — معرّف المالك: ${row.ownerAccountId ?? "غير معروف"}`,
  });

  res.json({ ok: true });
});

router.get("/admin/restaurants/:restaurantId/full", requireAdmin(), async (req, res): Promise<void> => {
  const fullRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_restaurant_full", fullRlIp), 120, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const params = DeleteRestaurantParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }

  const [row] = await db
    .select({
      id: restaurantsTable.id,
      name: restaurantsTable.name,
      email: restaurantsTable.email,
      phone: restaurantsTable.phone,
      cityId: restaurantsTable.cityId,
      cityNameAr: citiesTable.nameAr,
      kind: restaurantsTable.kind,
      cuisineType: restaurantsTable.cuisineType,
      summary: restaurantsTable.summary,
      googleMapsUrl: restaurantsTable.googleMapsUrl,
      logoUrl: restaurantsTable.logoUrl,
      rating: restaurantsTable.rating,
      ratingCount: restaurantsTable.ratingCount,
      approvalStatus: restaurantsTable.approvalStatus,
      rejectionReason: restaurantsTable.rejectionReason,
      adminNotes: restaurantsTable.adminNotes,
      subscriptionStatus: restaurantsTable.subscriptionStatus,
      subscriptionEndsAt: restaurantsTable.subscriptionEndsAt,
      commercialRegImageUrl: restaurantsTable.commercialRegImageUrl,
      commercialRegNumber: restaurantsTable.commercialRegNumber,
      commercialRegName: restaurantsTable.commercialRegName,
      shopLicenseImageUrl: restaurantsTable.shopLicenseImageUrl,
      requiresReApproval: restaurantsTable.requiresReApproval,
      createdAt: restaurantsTable.createdAt,
      updatedAt: restaurantsTable.updatedAt,
      ownerAccountId: restaurantsTable.ownerAccountId,
      ownerName: ownerAccountsTable.name,
      ownerEmail: ownerAccountsTable.email,
      ownerPhone: ownerAccountsTable.phone,
      ownerIsActive: ownerAccountsTable.isActive,
      ownerCommercialRegNumber: ownerAccountsTable.commercialRegNumber,
    })
    .from(restaurantsTable)
    .innerJoin(citiesTable, eq(citiesTable.id, restaurantsTable.cityId))
    .leftJoin(ownerAccountsTable, eq(ownerAccountsTable.id, restaurantsTable.ownerAccountId))
    .where(and(eq(restaurantsTable.id, params.data.restaurantId), isNull(restaurantsTable.deletedAt)));

  if (!row) { res.status(404).json({ error: "not found" }); return; }

  const [packages, images, analyticsRows, menuItemsRows, branchNotifications, branchAds, [paidRevenueRow], siblingCountRows, dailyAnalyticsRows] = await Promise.all([
    db.select().from(mealPackagesTable).where(eq(mealPackagesTable.restaurantId, row.id)).orderBy(asc(mealPackagesTable.id)),
    db.select().from(restaurantImagesTable).where(eq(restaurantImagesTable.restaurantId, row.id)).orderBy(asc(restaurantImagesTable.sortOrder)),
    db.select().from(restaurantAnalyticsTable).where(eq(restaurantAnalyticsTable.restaurantId, row.id)),
    db.select().from(menuItemsTable).where(eq(menuItemsTable.restaurantId, row.id)).orderBy(asc(menuItemsTable.sortOrder)),
    // Production message tables may predate the optional updated_at column.
    // Select only columns shared by the current and legacy schemas.
    db.select({
      id: branchMessagesTable.id,
      restaurantId: branchMessagesTable.restaurantId,
      subject: branchMessagesTable.subject,
      body: branchMessagesTable.body,
      isRead: branchMessagesTable.isRead,
      createdAt: branchMessagesTable.createdAt,
    }).from(branchMessagesTable).where(eq(branchMessagesTable.restaurantId, row.id)).orderBy(desc(branchMessagesTable.createdAt)).limit(20),
    db.select().from(adsTable).where(eq(adsTable.restaurantId, row.id)).orderBy(desc(adsTable.createdAt)).limit(50),
    db.select({ total: sql<string>`COALESCE(SUM(${effectiveInvoiceAmount(subscriptionInvoicesTable)}), 0)` }).from(subscriptionInvoicesTable).where(and(eq(subscriptionInvoicesTable.restaurantId, row.id), eq(subscriptionInvoicesTable.status, "paid"))),
    row.ownerAccountId
      ? db.select({ cnt: count() }).from(restaurantsTable).where(and(eq(restaurantsTable.ownerAccountId, row.ownerAccountId), isNull(restaurantsTable.deletedAt)))
      : Promise.resolve([{ cnt: 0 }]),
    db.select({
      day: sql<string>`${restaurantAnalyticsDailyTable.day}::date`,
      visitClicks: restaurantAnalyticsDailyTable.visitClicks,
      callClicks: restaurantAnalyticsDailyTable.callClicks,
      locationClicks: restaurantAnalyticsDailyTable.locationClicks,
      shareClicks: restaurantAnalyticsDailyTable.shareClicks,
    }).from(restaurantAnalyticsDailyTable)
      .where(and(
        eq(restaurantAnalyticsDailyTable.restaurantId, row.id),
        sql`${restaurantAnalyticsDailyTable.day}::date >= CURRENT_DATE - INTERVAL '30 days'`,
      ))
      .orderBy(asc(restaurantAnalyticsDailyTable.day))
      .limit(31),
  ]);

  const owner = row.ownerAccountId && row.ownerName
    ? { id: row.ownerAccountId, name: row.ownerName, email: row.ownerEmail!, phone: row.ownerPhone ?? null, isActive: row.ownerIsActive!, commercialRegNumber: row.ownerCommercialRegNumber ?? null }
    : null;

  await logAudit(req, "view_restaurant_detail", {
    targetType: "restaurant",
    targetId: row.id,
    targetName: row.name,
    details: "admin viewed full restaurant detail",
  });

  const toIso = (v: unknown) => v instanceof Date ? v.toISOString() : (v ? String(v) : null);
  const venueImages = images.filter(i => i.imageType === "venue");
  res.json(GetAdminRestaurantFullResponse.parse({
    ...row,
    createdAt: toIso(row.createdAt),
    updatedAt: row.updatedAt ? toIso(row.updatedAt) : null,
    subscriptionEndsAt: toIso(row.subscriptionEndsAt),
    owner,
    packages,
    coverImageUrl: venueImages[0]?.url ?? null,
    totalPaidRevenue: Number(paidRevenueRow?.total ?? 0),
    siblingRestaurantsCount: Number(siblingCountRows[0]?.cnt ?? 0),
    dailyAnalytics: dailyAnalyticsRows.map((d) => ({
      day: String(d.day),
      visitClicks: Number(d.visitClicks ?? 0),
      callClicks: Number(d.callClicks ?? 0),
      locationClicks: Number(d.locationClicks ?? 0),
      shareClicks: Number(d.shareClicks ?? 0),
    })),
    venueGallery: venueImages.map(({ imageType, restaurantId, ...img }) => img),
    menuGallery: images.filter(i => i.imageType === "menu").map(({ imageType, restaurantId, ...img }) => img),
    menuItems: menuItemsRows,
    analytics: analyticsRows[0] ?? { visitClicks: 0, callClicks: 0, locationClicks: 0, shareClicks: 0 },
    ads: branchAds.map((a) => {
      const toDateStr = (v: unknown) => v instanceof Date ? v.toISOString().slice(0, 10) : String(v);
      const toIsoStr = (v: unknown) => v instanceof Date ? v.toISOString() : String(v);
      return { ...a, startDate: toDateStr(a.startDate), endDate: toDateStr(a.endDate), createdAt: toIsoStr(a.createdAt), updatedAt: toIsoStr(a.updatedAt) };
    }),
    recentNotifications: branchNotifications.map((n) => ({
      id: n.id,
      subject: n.subject,
      body: n.body,
      isRead: n.isRead,
      createdAt: n.createdAt instanceof Date ? n.createdAt.toISOString() : n.createdAt,
    })),
  }));
});

/* ── Admin: package management for a restaurant ── */

router.post("/admin/restaurants/:restaurantId/packages", requireAdmin(["super_admin", "verifier"]), async (req, res): Promise<void> => {
  const pkgAdminIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_pkg_create", pkgAdminIp), 60, 60 * 1000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const restaurantId = parseInt(String(req.params.restaurantId), 10);
  if (isNaN(restaurantId)) { res.status(400).json({ error: "معرّف المنشأة غير صالح" }); return; }

  const [restaurant] = await db.select({ id: restaurantsTable.id, name: restaurantsTable.name }).from(restaurantsTable).where(and(eq(restaurantsTable.id, restaurantId), isNull(restaurantsTable.deletedAt))).limit(1);
  if (!restaurant) { res.status(404).json({ error: "المنشأة غير موجودة" }); return; }

  const { mealType, title, imageUrl, price, shortDescription, isActive } = req.body as Record<string, unknown>;
  const trimTitle = typeof title === "string" ? title.trim() : "";
  const trimDesc  = typeof shortDescription === "string" ? shortDescription.trim() : "";
  const text = parseOptionalMenuText(req.body, PACKAGE_TEXT_LIMITS);
  if (!text.data) { res.status(400).json({ error: text.error }); return; }
  const pkgPrice  = typeof price === "number" ? price : Number(price ?? 0);
  const pkgActive = typeof isActive === "boolean" ? isActive : false;
  const validMealTypes = ["breakfast", "lunch", "dinner", "general"];
  const mealTypeVal = validMealTypes.includes(String(mealType)) ? (mealType as string) : "general";

  if (!trimTitle) { res.status(400).json({ error: "عنوان الباقة مطلوب" }); return; }
  if (trimTitle.length > 100) { res.status(400).json({ error: "عنوان الباقة لا يتجاوز 100 حرف" }); return; }
  if (trimDesc.length > 300) { res.status(400).json({ error: "وصف الباقة لا يتجاوز 300 حرف" }); return; }
  if (req.body.currencyCode !== undefined && typeof req.body.currencyCode !== "string") {
    res.status(400).json({ error: "رمز العملة غير صالح" }); return;
  }
  const currencyCode = req.body.currencyCode ?? "USD";
  const currencyError = await validatePriceCurrency(currencyCode, pkgPrice);
  if (currencyError) { res.status(400).json({ error: currencyError }); return; }
  if (typeof imageUrl === "string" && imageUrl && !isAllowedImageUrl(imageUrl)) { res.status(400).json({ error: "رابط صورة الباقة غير صالح" }); return; }
  if (typeof imageUrl === "string" && imageUrl.length > 1000) { res.status(400).json({ error: "رابط صورة الباقة طويل جداً" }); return; }

  const [pkg] = await db.insert(mealPackagesTable).values({
    restaurantId,
    mealType: mealTypeVal,
    title: trimTitle,
    imageUrl: typeof imageUrl === "string" ? imageUrl : "",
    price: pkgPrice,
    currencyCode,
    shortDescription: trimDesc,
    ...text.data,
    isActive: pkgActive,
  }).returning();

  await logAudit(req, "admin_create_package", { targetType: "restaurant", targetId: restaurantId, targetName: restaurant.name, details: `إنشاء باقة "${trimTitle}"` });
  res.status(201).json(pkg);
});

router.patch("/admin/restaurants/:restaurantId/packages/:packageId", requireAdmin(["super_admin", "verifier"]), async (req, res): Promise<void> => {
  const pkgPatchAdminIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_pkg_patch", pkgPatchAdminIp), 60, 60 * 1000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const restaurantId = parseInt(String(req.params.restaurantId), 10);
  const packageId    = parseInt(String(req.params.packageId), 10);
  if (isNaN(restaurantId) || isNaN(packageId)) { res.status(400).json({ error: "معرّفات غير صالحة" }); return; }

  const [pkg] = await db.select().from(mealPackagesTable).where(and(eq(mealPackagesTable.id, packageId), eq(mealPackagesTable.restaurantId, restaurantId))).limit(1);
  if (!pkg) { res.status(404).json({ error: "الباقة غير موجودة" }); return; }

  const { mealType, title, imageUrl, price, shortDescription, isActive } = req.body as Record<string, unknown>;
  const updates: Partial<typeof mealPackagesTable.$inferInsert> = {};
  const text = parseOptionalMenuText(req.body, PACKAGE_TEXT_LIMITS);
  if (!text.data) { res.status(400).json({ error: text.error }); return; }
  Object.assign(updates, text.data);

  if (typeof title === "string") {
    const t = title.trim();
    if (!t) { res.status(400).json({ error: "عنوان الباقة لا يمكن أن يكون فارغاً" }); return; }
    if (t.length > 100) { res.status(400).json({ error: "عنوان الباقة لا يتجاوز 100 حرف" }); return; }
    updates.title = t;
  }
  if (typeof shortDescription === "string") {
    if (shortDescription.trim().length > 300) { res.status(400).json({ error: "وصف الباقة لا يتجاوز 300 حرف" }); return; }
    updates.shortDescription = shortDescription.trim();
  }
  if (typeof imageUrl === "string") {
    if (imageUrl && !isAllowedImageUrl(imageUrl)) { res.status(400).json({ error: "رابط صورة الباقة غير صالح" }); return; }
    if (imageUrl.length > 1000) { res.status(400).json({ error: "رابط صورة الباقة طويل جداً" }); return; }
    updates.imageUrl = imageUrl;
  }
  if (price !== undefined) {
    const p = Number(price);
    updates.price = p;
  }
  if (req.body.currencyCode !== undefined && typeof req.body.currencyCode !== "string") {
    res.status(400).json({ error: "رمز العملة غير صالح" }); return;
  }
  if (price !== undefined || req.body.currencyCode !== undefined) {
    const code = req.body.currencyCode ?? pkg.currencyCode;
    const currencyError = await validatePriceCurrency(code, updates.price ?? pkg.price);
    if (currencyError) { res.status(400).json({ error: currencyError }); return; }
    updates.currencyCode = code;
  }
  if (typeof isActive === "boolean") updates.isActive = isActive;
  if (typeof mealType === "string") {
    const validMealTypes = ["breakfast", "lunch", "dinner", "general"];
    if (!validMealTypes.includes(mealType)) { res.status(400).json({ error: "نوع الوجبة غير صالح" }); return; }
    updates.mealType = mealType;
  }
  if (Object.keys(updates).length === 0) { res.status(400).json({ error: "لا يوجد بيانات للتحديث" }); return; }

  const [updated] = await db.update(mealPackagesTable).set(updates).where(eq(mealPackagesTable.id, packageId)).returning();
  const [restaurant] = await db.select({ name: restaurantsTable.name }).from(restaurantsTable).where(eq(restaurantsTable.id, restaurantId)).limit(1);
  await logAudit(req, "admin_update_package", { targetType: "restaurant", targetId: restaurantId, targetName: restaurant?.name ?? "", details: `تعديل باقة #${packageId}` });
  res.json(updated);
});

router.delete("/admin/restaurants/:restaurantId/packages/:packageId", requireAdmin(["super_admin"]), async (req, res): Promise<void> => {
  const pkgDelAdminIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_pkg_delete", pkgDelAdminIp), 30, 60 * 1000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const restaurantId = parseInt(String(req.params.restaurantId), 10);
  const packageId    = parseInt(String(req.params.packageId), 10);
  if (isNaN(restaurantId) || isNaN(packageId)) { res.status(400).json({ error: "معرّفات غير صالحة" }); return; }

  const [deleted] = await db.delete(mealPackagesTable).where(and(eq(mealPackagesTable.id, packageId), eq(mealPackagesTable.restaurantId, restaurantId))).returning();
  if (!deleted) { res.status(404).json({ error: "الباقة غير موجودة" }); return; }

  const [restaurant] = await db.select({ name: restaurantsTable.name }).from(restaurantsTable).where(eq(restaurantsTable.id, restaurantId)).limit(1);
  await logAudit(req, "admin_delete_package", { targetType: "restaurant", targetId: restaurantId, targetName: restaurant?.name ?? "", details: `حذف باقة #${packageId}` });
  res.json({ ok: true });
});

router.delete("/admin/restaurants/:restaurantId", requireAdmin(["super_admin"]), async (req, res): Promise<void> => {
  const softDelRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_soft_delete", softDelRlIp), 15, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const params = DeleteRestaurantParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [existing] = await db
    .select({ id: restaurantsTable.id, name: restaurantsTable.name, approvalStatus: restaurantsTable.approvalStatus, subscriptionStatus: restaurantsTable.subscriptionStatus, subscriptionEndsAt: restaurantsTable.subscriptionEndsAt, ownerAccountId: restaurantsTable.ownerAccountId })
    .from(restaurantsTable)
    .where(and(eq(restaurantsTable.id, params.data.restaurantId), isNull(restaurantsTable.deletedAt)))
    .limit(1);

  if (!existing) {
    res.status(404).json({ error: "المطعم غير موجود أو تم حذفه مسبقاً" });
    return;
  }

  const force = req.query.force === "true";
  // An explicit archive confirmation is not an approval/rejection decision.
  if (existing.approvalStatus === "pending" && !force) {
    res.status(409).json({ error: "هذه المنشأة قيد المراجعة. يجب تأكيد الأرشفة لإيقاف طلبها دون اعتمادها أو رفضها.", requiresForce: true });
    return;
  }

  // Warn (but allow) if deleting an approved+active restaurant with a still-valid subscription
  // — admins must acknowledge this intentional action via the force=true query param
  const isActiveWithSub = existing.approvalStatus === "approved"
    && existing.subscriptionStatus === "active"
    && existing.subscriptionEndsAt != null
    && String(existing.subscriptionEndsAt).slice(0, 10) >= new Date().toISOString().slice(0, 10);
  if (isActiveWithSub && !force) {
    res.status(409).json({
      error: "هذه المنشأة نشطة ومشتركة حالياً. أضف force=true لتأكيد الحذف.",
      requiresForce: true,
    });
    return;
  }

  await Promise.all([
    db.update(restaurantsTable)
      .set({ deletedAt: new Date(), subscriptionStatus: "inactive" })
      .where(eq(restaurantsTable.id, params.data.restaurantId)),
    db.update(subscriptionInvoicesTable)
      .set({ status: "cancelled" })
      .where(and(eq(subscriptionInvoicesTable.restaurantId, params.data.restaurantId), eq(subscriptionInvoicesTable.status, "pending"))),
    db.update(adInvoicesTable)
      .set({ status: "cancelled" })
      .where(and(eq(adInvoicesTable.restaurantId, params.data.restaurantId), eq(adInvoicesTable.status, "pending"))),
    db.update(adsTable)
      .set({ status: "ended", endDate: new Date().toISOString().slice(0, 10) })
      .where(and(eq(adsTable.restaurantId, params.data.restaurantId), sql`${adsTable.status} IN ('active', 'paused')`)),
  ]);

  await Promise.all([
    logAudit(req, "delete_restaurant", {
      targetType: "restaurant",
      targetId: existing.id,
      targetName: existing.name,
      details: "تم حذف المطعم (حذف ناعم)",
    }),
    db.execute(sql`INSERT INTO ${branchMessagesTable}
      (restaurant_id, subject, body, is_read)
      VALUES (${existing.id}, ${"تحديث بشأن حساب منشأتك"},
        ${`مرحباً،\n\nنودّ إعلامك بأن منشأتك «${existing.name}» قد تمت إزالتها من منصة سيت منيو.\n\nإذا كنت تعتقد أن هذا حدث بشكل خاطئ، يرجى التواصل مع فريق الدعم.`}, false)`),
  ]);

  res.status(204).end();
});

router.patch("/admin/restaurants/:restaurantId/restore", requireAdmin(["super_admin"]), async (req, res): Promise<void> => {
  const restoreRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_restore_restaurant", restoreRlIp), 15, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const restaurantId = Number(req.params.restaurantId);
  if (isNaN(restaurantId)) { res.status(400).json({ error: "معرّف غير صالح" }); return; }

  const [existing] = await db
    .select({ id: restaurantsTable.id, name: restaurantsTable.name, email: restaurantsTable.email, deletedAt: restaurantsTable.deletedAt })
    .from(restaurantsTable)
    .where(and(eq(restaurantsTable.id, restaurantId), isNotNull(restaurantsTable.deletedAt)))
    .limit(1);

  if (!existing) { res.status(404).json({ error: "المنشأة غير موجودة في الأرشيف" }); return; }

  if (existing.email) {
    const [conflict] = await db.select({ id: restaurantsTable.id }).from(restaurantsTable)
      .where(and(eq(restaurantsTable.email, existing.email), isNull(restaurantsTable.deletedAt)))
      .limit(1);
    if (conflict) {
      res.status(409).json({ error: "تعذرت الاستعادة: البريد مرتبط بمنشأة غير مؤرشفة. عدّل البريد المتعارض أولاً." }); return;
    }
  }

  // Restore only the specific restaurant (admin must restore sibling branches individually if needed)
  await db.update(restaurantsTable)
    .set({ deletedAt: null, subscriptionStatus: "expired" })
    .where(eq(restaurantsTable.id, restaurantId));
  await logAudit(req, "restore_restaurant", { targetType: "restaurant", targetId: restaurantId, targetName: existing.name, details: "استعادة منشأة من الأرشيف — الاشتراك مُعلَّق، يلزم إعادة التفعيل" });

  res.json({ id: restaurantId, name: existing.name });
});

router.get("/admin/restaurants/archived", requireAdmin(), async (req, res): Promise<void> => {
  const archRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_archived_list", archRlIp), 120, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const rawLimit = parseInt(String(req.query.limit ?? "100"), 10);
  const rawOffset = parseInt(String(req.query.offset ?? "0"), 10);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 500) : 100;
  const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;

  const rawSearchArch = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const filterCityIdArch = req.query.cityId ? parseInt(String(req.query.cityId), 10) : null;
  const filterApprovalArch = typeof req.query.approvalStatus === "string" && req.query.approvalStatus.trim() ? req.query.approvalStatus.trim() : null;
  const filterKindArch = typeof req.query.kind === "string" && ["restaurant", "cafe", "both"].includes(req.query.kind.trim()) ? req.query.kind.trim() as "restaurant" | "cafe" | "both" : null;
  const filterSubArch = typeof req.query.subscriptionStatus === "string" && ["active", "expired", "inactive"].includes(req.query.subscriptionStatus.trim()) ? req.query.subscriptionStatus.trim() as "active" | "expired" | "inactive" : null;
  const isValidDateArch = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));
  const rawDateFromArch = typeof req.query.dateFrom === "string" ? req.query.dateFrom.trim() : "";
  const rawDateToArch   = typeof req.query.dateTo   === "string" ? req.query.dateTo.trim()   : "";
  if (rawDateFromArch && !isValidDateArch(rawDateFromArch)) { res.status(400).json({ error: "dateFrom يجب أن يكون بصيغة YYYY-MM-DD" }); return; }
  if (rawDateToArch   && !isValidDateArch(rawDateToArch))   { res.status(400).json({ error: "dateTo يجب أن يكون بصيغة YYYY-MM-DD" });   return; }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const archConditions: any[] = [isNotNull(restaurantsTable.deletedAt)];
  if (rawSearchArch) {
    const q = `%${rawSearchArch.replace(/[%_\\]/g, "\\$&")}%`;
    archConditions.push(sql`(${restaurantsTable.name} ILIKE ${q} ESCAPE '\\' OR ${restaurantsTable.email} ILIKE ${q} ESCAPE '\\')`);
  }
  if (filterCityIdArch && !isNaN(filterCityIdArch)) archConditions.push(eq(restaurantsTable.cityId, filterCityIdArch));
  if (filterApprovalArch) archConditions.push(eq(restaurantsTable.approvalStatus, filterApprovalArch as "draft" | "pending" | "approved" | "rejected" | "hidden"));
  if (filterKindArch) archConditions.push(eq(restaurantsTable.kind, filterKindArch));
  if (filterSubArch) archConditions.push(eq(restaurantsTable.subscriptionStatus, filterSubArch));
  if (rawDateFromArch) archConditions.push(sql`${restaurantsTable.deletedAt} >= ${rawDateFromArch}::timestamptz`);
  if (rawDateToArch)   archConditions.push(sql`${restaurantsTable.deletedAt} < (${rawDateToArch}::date + interval '1 day')`);
  const archWhere = and(...archConditions);

  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: restaurantsTable.id,
        name: restaurantsTable.name,
        kind: restaurantsTable.kind,
        cuisineType: restaurantsTable.cuisineType,
        email: restaurantsTable.email,
        cityNameAr: citiesTable.nameAr,
        deletedAt: restaurantsTable.deletedAt,
        subscriptionStatus: restaurantsTable.subscriptionStatus,
        subscriptionEndsAt: restaurantsTable.subscriptionEndsAt,
        ownerName: ownerAccountsTable.name,
        ownerEmail: ownerAccountsTable.email,
        rating: restaurantsTable.rating,
        ratingCount: restaurantsTable.ratingCount,
      })
      .from(restaurantsTable)
      .innerJoin(citiesTable, eq(citiesTable.id, restaurantsTable.cityId))
      .leftJoin(ownerAccountsTable, eq(ownerAccountsTable.id, restaurantsTable.ownerAccountId))
      .where(archWhere)
      .orderBy(asc(restaurantsTable.deletedAt))
      .limit(limit)
      .offset(offset),
    db.select({ total: count() }).from(restaurantsTable).where(archWhere),
  ]);

  res.setHeader("X-Total-Count", total);
  res.setHeader("X-Limit", limit);
  res.setHeader("X-Offset", offset);
  res.json(rows.map(r => ({
    ...r,
    cuisineType: r.cuisineType ?? null,
    subscriptionStatus: r.subscriptionStatus,
    subscriptionEndsAt: r.subscriptionEndsAt ? String(r.subscriptionEndsAt) : null,
    deletedAt: r.deletedAt instanceof Date ? r.deletedAt.toISOString() : r.deletedAt,
    rating: r.rating ?? "0",
    ratingCount: r.ratingCount ?? 0,
  })));
});

router.patch("/admin/restaurants/:restaurantId/approval", requireAdmin(["super_admin", "verifier"]), async (req, res): Promise<void> => {
  const approvalRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_approval", approvalRlIp), 30, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const params = UpdateRestaurantApprovalParams.safeParse(req.params);
  const body = UpdateRestaurantApprovalBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: params.success ? body.error?.message ?? "Invalid body" : params.error.message });
    return;
  }

  const restaurantId = params.data.restaurantId;
  const isApproving = body.data.approvalStatus === "approved";

  // Validate optional adminNotes that can be set in the same approval call
  const approvalAdminNotes = typeof (req.body as Record<string, unknown>).adminNotes === "string"
    ? ((req.body as Record<string, unknown>).adminNotes as string).trim().slice(0, 2000) || null
    : undefined; // undefined = not provided, do not update

  // Require a rejection reason when rejecting
  if (body.data.approvalStatus === "rejected" && !body.data.rejectionReason?.trim()) {
    res.status(400).json({ error: "يجب تحديد سبب الرفض عند رفض المنشأة" }); return;
  }
  if (body.data.rejectionReason && body.data.rejectionReason.length > 500) {
    res.status(400).json({ error: "سبب الرفض لا يتجاوز 500 حرف" }); return;
  }

  const [beforeUpdate] = await db.select({
    name: restaurantsTable.name,
    logoUrl: restaurantsTable.logoUrl,
    commercialRegImageUrl: restaurantsTable.commercialRegImageUrl,
    shopLicenseImageUrl: restaurantsTable.shopLicenseImageUrl,
    deletedAt: restaurantsTable.deletedAt,
    approvalStatus: restaurantsTable.approvalStatus,
    subscriptionStatus: restaurantsTable.subscriptionStatus,
    subscriptionEndsAt: restaurantsTable.subscriptionEndsAt,
    ownerRequiresEmailVerification: ownerAccountsTable.requiresEmailVerification,
    ownerEmailVerifiedAt: ownerAccountsTable.emailVerifiedAt,
  }).from(restaurantsTable)
    .leftJoin(ownerAccountsTable, eq(ownerAccountsTable.id, restaurantsTable.ownerAccountId))
    .where(eq(restaurantsTable.id, restaurantId))
    .limit(1);
  if (!beforeUpdate || beforeUpdate.deletedAt) {
    res.status(404).json({ error: "المنشأة غير موجودة" }); return;
  }
  if (beforeUpdate.ownerRequiresEmailVerification && !beforeUpdate.ownerEmailVerifiedAt) {
    res.status(403).json({ error: "يجب تأكيد البريد الإلكتروني قبل مراجعة طلب المنشأة" }); return;
  }

  // Only activate/reset subscription when approving an inactive/expired restaurant
  const alreadyActive = beforeUpdate.subscriptionStatus === "active";
  if (isApproving && !alreadyActive) {
    const attachmentsError = await subscriptionRequirementsError(beforeUpdate);
    if (attachmentsError) { res.status(400).json({ error: attachmentsError }); return; }
  }
  await db.update(restaurantsTable).set({
    approvalStatus: body.data.approvalStatus,
    rejectionReason: body.data.approvalStatus === "rejected" ? (body.data.rejectionReason ?? null) : null,
    ...(approvalAdminNotes !== undefined ? { adminNotes: approvalAdminNotes } : {}),
    requiresReApproval: false, // always clear the flag when admin takes any approval action
    updatedAt: new Date(),
    ...(isApproving && !alreadyActive
      ? { subscriptionStatus: "active" as const, subscriptionEndsAt: lastOfCurrentMonth() }
      : !isApproving
        ? { subscriptionStatus: "expired" as const }
        : {}),
  }).where(eq(restaurantsTable.id, restaurantId));

  const statusLabels: Record<string, string> = {
    approved: "قبول واعتماد",
    rejected: "رفض",
    pending: "تعليق",
    hidden: "إخفاء",
    draft: "مسودة",
  };
  const detailParts: string[] = [`${beforeUpdate.approvalStatus} → ${body.data.approvalStatus}`, statusLabels[body.data.approvalStatus]];
  if (body.data.approvalStatus === "rejected" && body.data.rejectionReason) detailParts.push(`السبب: ${body.data.rejectionReason}`);
  if (approvalAdminNotes !== undefined) detailParts.push("تم تحديث الملاحظات الإدارية");
  detailParts.push("requiresReApproval → false");
  const details = detailParts.filter(Boolean).join(" — ");
  // Notify the restaurant owner via an in-app branch message
  // For re-approval of already-active branches, fetch current subscription dates
  const effectiveStartsAt = new Date().toISOString().slice(0, 10);
  const effectiveEndsAt = alreadyActive
    ? (beforeUpdate as { subscriptionEndsAt?: string | Date }).subscriptionEndsAt
      ? String((beforeUpdate as { subscriptionEndsAt?: string | Date }).subscriptionEndsAt).slice(0, 10)
      : lastOfCurrentMonth()
    : lastOfCurrentMonth();
  const notifyBody = isApproving
    ? alreadyActive
      ? `مرحباً،\n\nتم تحديث بيانات منشأتك «${beforeUpdate.name}» والموافقة عليها مجدداً في منصة سيت منيو.\n\nاشتراكك ساري حتى: ${effectiveEndsAt}\n\nشكراً لثقتك بنا.`
      : `مرحباً،\n\nيسعدنا إخبارك بأن منشأتك «${beforeUpdate.name}» قد تمت الموافقة عليها واعتمادها في منصة سيت منيو.\n\nتاريخ بداية الاشتراك: ${effectiveStartsAt}\nتاريخ انتهاء الاشتراك: ${effectiveEndsAt}\n\nيمكنك الآن الاستفادة من جميع خدمات المنصة.\n\nشكراً لثقتك بنا.`
    : `مرحباً،\n\nنأسف لإخبارك بأن منشأتك «${beforeUpdate.name}» لم تستوفِ متطلبات الاعتماد حالياً.${body.data.rejectionReason ? `\n\nسبب الرفض: ${body.data.rejectionReason}` : ""}\n\nيرجى التواصل معنا لمزيد من التفاصيل.`;
  const notifySubject = isApproving ? "تمت الموافقة على منشأتك ✅" : "تحديث حالة منشأتك ❌";
  await Promise.all([
    logAudit(req, `approval_${body.data.approvalStatus}`, {
      targetType: "restaurant",
      targetId: restaurantId,
      targetName: beforeUpdate?.name,
      details,
    }),
    // Target shared columns explicitly: older databases do not have updated_at.
    db.execute(sql`INSERT INTO ${branchMessagesTable}
      (restaurant_id, subject, body, is_read)
      VALUES (${restaurantId}, ${notifySubject}, ${notifyBody}, false)`),
  ]);

  // Cancel any pending invoices (subscription + ad) when rejecting/hiding/suspending
  // Also expire the subscription status so the branch is no longer shown as active
  if (!isApproving) {
    await Promise.all([
      db.update(subscriptionInvoicesTable)
        .set({ status: "cancelled" })
        .where(and(
          eq(subscriptionInvoicesTable.restaurantId, restaurantId),
          eq(subscriptionInvoicesTable.status, "pending"),
        )),
      db.update(adInvoicesTable)
        .set({ status: "cancelled" })
        .where(and(
          eq(adInvoicesTable.restaurantId, restaurantId),
          eq(adInvoicesTable.status, "pending"),
        )),
      db.update(restaurantsTable)
        .set({ subscriptionStatus: "inactive" })
        .where(and(
          eq(restaurantsTable.id, restaurantId),
          eq(restaurantsTable.subscriptionStatus, "active"),
        )),
    ]);
  }

  // Auto-create a pending subscription invoice when approving,
  // unless one already exists as pending for the current billing period.
  if (isApproving && DAILY_SUBSCRIPTION_PRICE_USD > 0) {
    const dueDate = firstOfNextMonth();
    const existing = await db
      .select({ id: subscriptionInvoicesTable.id })
      .from(subscriptionInvoicesTable)
      .where(
        and(
          eq(subscriptionInvoicesTable.restaurantId, restaurantId),
          eq(subscriptionInvoicesTable.dueDate, dueDate),
        )
      )
      .limit(1);

    if (existing.length === 0) {
      const todayStr = new Date().toISOString().slice(0, 10);
      const monthlyRateUSD = parseFloat(process.env.SUBSCRIPTION_MONTHLY_RATE_USD ?? process.env.SUBSCRIPTION_MONTHLY_RATE_SAR ?? "0");
      const invoiceAmount = Number.isFinite(monthlyRateUSD) && monthlyRateUSD > 0 ? monthlyRateUSD : 0;
      await db.insert(subscriptionInvoicesTable).values({
        restaurantId,
        amount: invoiceAmount,
        dueDate,
        status: "pending",
        notes: `فاتورة تلقائية عند الاعتماد | تاريخ الاعتماد: ${todayStr}`,
      });
    }
  }

  const detail = await getRestaurantForAdmin(restaurantId);
  res.json(UpdateRestaurantApprovalResponse.parse(detail));
});

/* ── Set requiresReApproval=true (flag restaurant for re-review) ── */
router.patch("/admin/restaurants/:restaurantId/set-reapproval", requireAdmin(["super_admin", "verifier"]), async (req, res): Promise<void> => {
  const setRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_set_reapproval", setRlIp), 30, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const restaurantId = Number(req.params.restaurantId);
  if (!Number.isInteger(restaurantId) || restaurantId <= 0) { res.status(400).json({ error: "معرّف المنشأة غير صالح" }); return; }
  const [existing] = await db.select({ id: restaurantsTable.id, name: restaurantsTable.name, deletedAt: restaurantsTable.deletedAt, requiresReApproval: restaurantsTable.requiresReApproval })
    .from(restaurantsTable).where(eq(restaurantsTable.id, restaurantId)).limit(1);
  if (!existing || existing.deletedAt) { res.status(404).json({ error: "المنشأة غير موجودة" }); return; }
  if (existing.requiresReApproval) { res.json({ ok: true }); return; } // already flagged
  await db.update(restaurantsTable).set({ requiresReApproval: true, updatedAt: new Date() }).where(eq(restaurantsTable.id, restaurantId));
  await logAudit(req, "set_reapproval", { targetType: "restaurant", targetId: restaurantId, targetName: existing.name, details: "تم وضع علامة إعادة المراجعة على المنشأة" });
  res.json({ ok: true });
});

/* ── Clear requiresReApproval flag without changing approval status ── */
router.patch("/admin/restaurants/:restaurantId/clear-reapproval", requireAdmin(["super_admin", "verifier"]), async (req, res): Promise<void> => {
  const clearRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_clear_reapproval", clearRlIp), 30, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const restaurantId = Number(req.params.restaurantId);
  if (!Number.isInteger(restaurantId) || restaurantId <= 0) { res.status(400).json({ error: "معرّف المنشأة غير صالح" }); return; }

  const [existing] = await db.select({ id: restaurantsTable.id, name: restaurantsTable.name, deletedAt: restaurantsTable.deletedAt, requiresReApproval: restaurantsTable.requiresReApproval })
    .from(restaurantsTable).where(eq(restaurantsTable.id, restaurantId)).limit(1);
  if (!existing || existing.deletedAt) { res.status(404).json({ error: "المنشأة غير موجودة" }); return; }

  await db.update(restaurantsTable).set({ requiresReApproval: false, updatedAt: new Date() }).where(eq(restaurantsTable.id, restaurantId));

  await logAudit(req, "clear_reapproval", { targetType: "restaurant", targetId: restaurantId, targetName: existing.name, details: "تم إقرار مراجعة التغييرات وإغلاق علامة إعادة المراجعة" });

  res.json({ ok: true });
});

/* ── Admin restaurant profile update ── */
router.patch("/admin/restaurants/:restaurantId/profile", requireAdmin(["super_admin"]), async (req, res): Promise<void> => {
  const adminProfRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_restaurant_profile", adminProfRlIp), 30, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const restaurantId = Number(req.params.restaurantId);
  if (!Number.isInteger(restaurantId) || restaurantId <= 0) {
    res.status(400).json({ error: "معرّف المنشأة غير صالح" }); return;
  }
  const [existing] = await db
    .select({ id: restaurantsTable.id, name: restaurantsTable.name, email: restaurantsTable.email, phone: restaurantsTable.phone, commercialRegNumber: restaurantsTable.commercialRegNumber, deletedAt: restaurantsTable.deletedAt, ownerAccountId: restaurantsTable.ownerAccountId })
    .from(restaurantsTable)
    .where(eq(restaurantsTable.id, restaurantId))
    .limit(1);
  if (!existing || existing.deletedAt) { res.status(404).json({ error: "المنشأة غير موجودة" }); return; }

  const b = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const updates: Record<string, any> = {};

  // name
  if (typeof b.name === "string") {
    const trimmedName = b.name.trim();
    if (!trimmedName) { res.status(400).json({ error: "الاسم لا يمكن أن يكون فارغاً" }); return; }
    if (trimmedName.length > 100) { res.status(400).json({ error: "الاسم لا يتجاوز 100 حرف" }); return; }
    if (trimmedName !== existing.name) {
      const [nameDup] = await db.select({ id: restaurantsTable.id }).from(restaurantsTable)
        .where(and(isNull(restaurantsTable.deletedAt), sql`LOWER(TRIM(${restaurantsTable.name})) = LOWER(TRIM(${trimmedName}))`, sql`${restaurantsTable.id} != ${restaurantId}`)).limit(1);
      if (nameDup) { res.status(409).json({ error: "هذا الاسم مستخدم من قِبل منشأة أخرى" }); return; }
      updates.name = trimmedName;
    }
  }
  // email
  if (typeof b.email === "string") {
    const trimmedEmail = b.email.trim().toLowerCase();
    if (!trimmedEmail) { res.status(400).json({ error: "البريد لا يمكن أن يكون فارغاً" }); return; }
    if (trimmedEmail.length > 254) { res.status(400).json({ error: "البريد لا يتجاوز 254 حرفاً" }); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) { res.status(400).json({ error: "البريد الإلكتروني غير صالح" }); return; }
    if (trimmedEmail !== existing.email?.toLowerCase()) {
      const [emailDup] = await db.select({ id: restaurantsTable.id }).from(restaurantsTable)
        .where(and(eq(restaurantsTable.email, trimmedEmail), isNull(restaurantsTable.deletedAt), sql`${restaurantsTable.id} != ${restaurantId}`)).limit(1);
      if (emailDup) { res.status(409).json({ error: "هذا البريد مستخدم من قِبل منشأة أخرى" }); return; }
      updates.email = trimmedEmail;
    }
  }
  // phone
  if (typeof b.phone === "string") {
    const trimmedPhone = b.phone.trim();
    if (trimmedPhone && !/^(05\d{8}|\+9665\d{8})$/.test(trimmedPhone)) {
      res.status(400).json({ error: "رقم الجوال يجب أن يكون بصيغة سعودية صحيحة" }); return;
    }
    if (trimmedPhone && trimmedPhone !== existing.phone) {
      const [phoneConflictAdmin] = await db.select({ id: restaurantsTable.id }).from(restaurantsTable)
        .where(and(eq(restaurantsTable.phone, trimmedPhone), isNull(restaurantsTable.deletedAt), ne(restaurantsTable.id, restaurantId))).limit(1);
      if (phoneConflictAdmin) { res.status(409).json({ error: "رقم الهاتف مستخدم من قِبَل منشأة أخرى" }); return; }
    }
    updates.phone = trimmedPhone || null;
  }
  // summary
  if (typeof b.summary === "string") {
    const s = b.summary.trim();
    if (s.length > 500) { res.status(400).json({ error: "النبذة التعريفية لا تتجاوز 500 حرف" }); return; }
    updates.summary = s || null;
  }
  // commercialRegName
  if (typeof b.commercialRegName === "string") {
    const crn = b.commercialRegName.trim();
    if (crn.length > 200) { res.status(400).json({ error: "اسم السجل التجاري لا يتجاوز 200 حرف" }); return; }
    updates.commercialRegName = crn || null;
  }
  // commercialRegNumber
  if (typeof b.commercialRegNumber === "string") {
    const cr = b.commercialRegNumber.trim();
    if (cr && !/^\d{10}$/.test(cr)) { res.status(400).json({ error: "رقم السجل التجاري يجب أن يكون 10 أرقام" }); return; }
    if (cr && cr !== existing.commercialRegNumber) {
      const [crDup] = await db.select({ id: restaurantsTable.id }).from(restaurantsTable)
        .where(and(eq(restaurantsTable.commercialRegNumber, cr), isNull(restaurantsTable.deletedAt), ne(restaurantsTable.id, restaurantId))).limit(1);
      if (crDup) { res.status(409).json({ error: "رقم السجل التجاري مسجل مسبقاً" }); return; }
    }
    updates.commercialRegNumber = cr || null;
  }
  // logoUrl (null explicitly clears the field)
  if (b.logoUrl === null) {
    updates.logoUrl = null;
  } else if (typeof b.logoUrl === "string") {
    const v = b.logoUrl.trim();
    if (v && (!isAllowedImageUrl(v) || v.length > 1000)) { res.status(400).json({ error: "logoUrl غير صالح أو يتجاوز 1000 حرف" }); return; }
    updates.logoUrl = v || null;
  }
  // commercialRegImageUrl (null explicitly clears the field)
  if (b.commercialRegImageUrl === null) {
    updates.commercialRegImageUrl = null;
  } else if (typeof b.commercialRegImageUrl === "string") {
    const v = b.commercialRegImageUrl.trim();
    if (v && (!isManagedPrivateObjectPath(v) || v.length > 1000)) { res.status(400).json({ error: "يجب رفع السجل التجاري عبر المنصة" }); return; }
    updates.commercialRegImageUrl = v || null;
  }
  // shopLicenseImageUrl (null explicitly clears the field)
  if (b.shopLicenseImageUrl === null) {
    updates.shopLicenseImageUrl = null;
  } else if (typeof b.shopLicenseImageUrl === "string") {
    const v = b.shopLicenseImageUrl.trim();
    if (v && (!isManagedPrivateObjectPath(v) || v.length > 1000)) { res.status(400).json({ error: "يجب رفع رخصة المحل عبر المنصة" }); return; }
    updates.shopLicenseImageUrl = v || null;
  }
  // googleMapsUrl (null explicitly clears the field)
  if (b.googleMapsUrl === null) {
    updates.googleMapsUrl = null;
  } else if (typeof b.googleMapsUrl === "string") {
    const v = b.googleMapsUrl.trim();
    if (v && (!v.startsWith("https://") || v.length > 500)) { res.status(400).json({ error: "googleMapsUrl يجب أن يبدأ بـ https:// ولا يتجاوز 500 حرف" }); return; }
    updates.googleMapsUrl = v || null;
  }
  // kind
  if (typeof b.kind === "string") {
    if (!["restaurant", "cafe"].includes(b.kind)) { res.status(400).json({ error: "kind يجب أن يكون restaurant أو cafe" }); return; }
    updates.kind = b.kind as "restaurant" | "cafe";
  }
  // cuisineType
  if (typeof b.cuisineType === "string") {
    updates.cuisineType = b.cuisineType.trim().slice(0, 100) || null;
  }
  // cityId
  if (b.cityId != null) {
    const cid = typeof b.cityId === "number" ? b.cityId : Number(b.cityId);
    if (!Number.isInteger(cid) || cid <= 0) { res.status(400).json({ error: "معرّف المدينة غير صالح" }); return; }
    const [city] = await db.select({ id: citiesTable.id, isActive: citiesTable.isActive }).from(citiesTable).where(eq(citiesTable.id, cid)).limit(1);
    if (!city) { res.status(400).json({ error: "المدينة غير موجودة" }); return; }
    if (!city.isActive) { res.status(400).json({ error: "المدينة المختارة غير متاحة" }); return; }
    updates.cityId = cid;
  }
  // ownerAccountId — link or unlink an owner
  if ("ownerAccountId" in b) {
    if (b.ownerAccountId === null) {
      updates.ownerAccountId = null;
    } else {
      const oid = typeof b.ownerAccountId === "number" ? b.ownerAccountId : Number(b.ownerAccountId);
      if (!Number.isInteger(oid) || oid <= 0) { res.status(400).json({ error: "معرّف المالك غير صالح" }); return; }
      const [owner] = await db.select({ id: ownerAccountsTable.id, isActive: ownerAccountsTable.isActive }).from(ownerAccountsTable).where(eq(ownerAccountsTable.id, oid)).limit(1);
      if (!owner) { res.status(404).json({ error: "حساب المالك غير موجود" }); return; }
      if (!owner.isActive) { res.status(422).json({ error: "حساب المالك غير نشط" }); return; }
      updates.ownerAccountId = oid;
    }
  }
  // latitude (null explicitly clears the field)
  if (b.latitude === null) {
    updates.latitude = null;
  } else if (b.latitude != null) {
    const lat = typeof b.latitude === "number" ? b.latitude : parseFloat(String(b.latitude));
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) { res.status(400).json({ error: "خط العرض يجب أن يكون بين -90 و 90" }); return; }
    updates.latitude = String(lat);
  }
  // longitude (null explicitly clears the field)
  if (b.longitude === null) {
    updates.longitude = null;
  } else if (b.longitude != null) {
    const lon = typeof b.longitude === "number" ? b.longitude : parseFloat(String(b.longitude));
    if (!Number.isFinite(lon) || lon < -180 || lon > 180) { res.status(400).json({ error: "خط الطول يجب أن يكون بين -180 و 180" }); return; }
    updates.longitude = String(lon);
  }

  // subscriptionEndsAt — super_admin can extend/shorten subscription end date
  if (typeof b.subscriptionEndsAt === "string") {
    const dateStr = b.subscriptionEndsAt.trim();
    if (dateStr === "") {
      // ignore empty string — no change
    } else {
      const parsed = new Date(dateStr);
      if (isNaN(parsed.getTime())) { res.status(400).json({ error: "subscriptionEndsAt تاريخ غير صالح" }); return; }
      const year = parsed.getFullYear();
      if (year < 2020 || year > 2100) { res.status(400).json({ error: "subscriptionEndsAt خارج النطاق المقبول" }); return; }
      updates.subscriptionEndsAt = parsed;
    }
  }

  if (Object.keys(updates).length === 0) {
    res.status(400).json({ error: "لم يتم توفير أي حقول للتحديث" }); return;
  }
  updates.updatedAt = new Date();

  await db.update(restaurantsTable).set(updates).where(eq(restaurantsTable.id, restaurantId));
  const ownerAuditNote = "ownerAccountId" in updates
    ? updates.ownerAccountId === null
      ? ` | owner unlinked (was id=${existing.ownerAccountId ?? "none"})`
      : ` | owner linked → id=${updates.ownerAccountId} (was id=${existing.ownerAccountId ?? "none"})`
    : "";
  await logAudit(req, "admin_profile_update", { targetType: "restaurant", targetId: restaurantId, details: `Updated fields: ${Object.keys(updates).filter(k => k !== "updatedAt").join(", ")}${ownerAuditNote}` });

  const detail = await getRestaurantForAdmin(restaurantId);
  res.json(detail);
});

/* ── Admin internal notes ── */
router.patch("/admin/restaurants/:restaurantId/notes", requireAdmin(["super_admin", "verifier"]), async (req, res): Promise<void> => {
  const notesRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_notes", notesRlIp), 30, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const restaurantId = Number(req.params.restaurantId);
  if (!Number.isInteger(restaurantId) || restaurantId <= 0) {
    res.status(400).json({ error: "معرّف المنشأة غير صالح" }); return;
  }
  const { adminNotes, rejectionReason } = req.body as { adminNotes?: unknown; rejectionReason?: unknown };
  if (adminNotes !== null && adminNotes !== undefined && typeof adminNotes !== "string") {
    res.status(400).json({ error: "adminNotes يجب أن يكون نصاً أو null" }); return;
  }
  if (rejectionReason !== null && rejectionReason !== undefined && typeof rejectionReason !== "string") {
    res.status(400).json({ error: "rejectionReason يجب أن يكون نصاً أو null" }); return;
  }
  const trimmedNotes = typeof adminNotes === "string" ? adminNotes.trim().slice(0, 5000) : null;
  const trimmedRejection = typeof rejectionReason === "string" ? rejectionReason.trim().slice(0, 2000) : null;

  const [restaurant] = await db
    .select({ id: restaurantsTable.id, name: restaurantsTable.name })
    .from(restaurantsTable)
    .where(and(eq(restaurantsTable.id, restaurantId), isNull(restaurantsTable.deletedAt)))
    .limit(1);
  if (!restaurant) { res.status(404).json({ error: "المنشأة غير موجودة" }); return; }

  const updateFields: Record<string, unknown> = { updatedAt: new Date() };
  if (adminNotes !== undefined) updateFields.adminNotes = trimmedNotes;
  if (rejectionReason !== undefined) updateFields.rejectionReason = trimmedRejection;

  const [updated] = await db
    .update(restaurantsTable)
    .set(updateFields)
    .where(eq(restaurantsTable.id, restaurantId))
    .returning({ adminNotes: restaurantsTable.adminNotes, rejectionReason: restaurantsTable.rejectionReason });

  await logAudit(req, "update_admin_notes", {
    targetType: "restaurant",
    targetId: restaurantId,
    targetName: restaurant.name,
    details: [adminNotes !== undefined && "ملاحظات داخلية", rejectionReason !== undefined && "سبب الرفض"].filter(Boolean).join(" + ") || "تحديث",
  });

  res.json({ ok: true, adminNotes: updated?.adminNotes ?? null, rejectionReason: updated?.rejectionReason ?? null });
});

router.patch("/admin/restaurants/:restaurantId/subscription", requireAdmin(["super_admin", "finance_manager"]), async (req, res): Promise<void> => {
  const subRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_subscription", subRlIp), 30, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const params = UpdateRestaurantSubscriptionParams.safeParse(req.params);
  const body = UpdateRestaurantSubscriptionBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: params.success ? body.error?.message ?? "Invalid body" : params.error.message });
    return;
  }

  // subscriptionMonths: if provided, compute end date from today (or current end date if active+future)
  const rawMonths = (req.body as Record<string, unknown>).subscriptionMonths;
  const subscriptionMonths = rawMonths !== undefined && rawMonths !== null ? parseInt(String(rawMonths), 10) : null;
  if (subscriptionMonths !== null && (!Number.isInteger(subscriptionMonths) || subscriptionMonths < 1 || subscriptionMonths > 24)) {
    res.status(400).json({ error: "subscriptionMonths يجب أن يكون بين 1 و 24" }); return;
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  const requestedEndsAt = body.data.subscriptionEndsAt;
  const requestedStatus = body.data.subscriptionStatus;

  // Must provide either subscriptionMonths or (subscriptionStatus + subscriptionEndsAt)
  if (subscriptionMonths === null && (requestedStatus === undefined || requestedEndsAt === undefined)) {
    res.status(400).json({ error: "يجب توفير (subscriptionStatus + subscriptionEndsAt) أو subscriptionMonths" }); return;
  }

  const endsAtStr = requestedEndsAt ? requestedEndsAt.toISOString().slice(0, 10) : todayStr;

  // When activating with explicit date (no months), the end date must be strictly in the future
  if (requestedStatus === "active" && requestedEndsAt && endsAtStr <= todayStr && subscriptionMonths === null) {
    res.status(400).json({ error: "تاريخ انتهاء الاشتراك يجب أن يكون في المستقبل عند التفعيل" });
    return;
  }

  const [subRestaurant] = await db.select().from(restaurantsTable).where(eq(restaurantsTable.id, params.data.restaurantId)).limit(1);
  if (!subRestaurant) {
    res.status(404).json({ error: "المنشأة غير موجودة" });
    return;
  }

  // Derive effective status: prefer request value; for month-only requests default to "active"
  const effectiveStatus = requestedStatus ?? "active";
  const [usageBillingSession] = await db.select({ id: billingSessionsTable.id }).from(billingSessionsTable)
    .where(eq(billingSessionsTable.branchId, params.data.restaurantId)).limit(1);
  if (effectiveStatus === "active" && usageBillingSession) {
    res.status(409).json({ error: "هذا الفرع يستخدم الفوترة حسب الاستخدام. يُدار التفعيل ونمط الفوترة من إعدادات فوترة الفرع، وليس بتمديد اشتراك مدفوع مقدمًا." }); return;
  }
  if (effectiveStatus === "active") {
    const attachmentsError = await subscriptionRequirementsError(subRestaurant);
    if (attachmentsError) { res.status(400).json({ error: attachmentsError }); return; }
  }

  // Prevent activating subscription for unapproved restaurants
  if (effectiveStatus === "active" && subRestaurant.approvalStatus !== "approved") {
    res.status(409).json({ error: "لا يمكن تفعيل الاشتراك قبل الموافقة على المنشأة" });
    return;
  }

  const prevEndsAtRaw = subRestaurant.subscriptionEndsAt as unknown;
  const prevEndsAt = prevEndsAtRaw instanceof Date
    ? prevEndsAtRaw.toISOString().slice(0, 10)
    : typeof prevEndsAtRaw === "string" ? prevEndsAtRaw.slice(0, 10) : "—";

  // Compute effective end date, considering subscriptionMonths extension
  let effectiveEndsAt = endsAtStr;
  if (subscriptionMonths !== null) {
    // Base: use the later of today and current subscription end (if active and in future)
    const existingEndsAt = prevEndsAtRaw instanceof Date
      ? prevEndsAtRaw.toISOString().slice(0, 10)
      : typeof prevEndsAtRaw === "string" ? prevEndsAtRaw.slice(0, 10) : null;
    const baseDate = (subRestaurant.subscriptionStatus === "active" && existingEndsAt && existingEndsAt > todayStr)
      ? existingEndsAt
      : todayStr;
    // Use day-clamped month addition to avoid rollover (e.g. Jan 31 + 1 month = Feb 28, not Mar 3)
    const [by, bm, bd] = baseDate.split("-").map(Number);
    const targetYear = by + Math.floor((bm - 1 + subscriptionMonths) / 12);
    const targetMonth = ((bm - 1 + subscriptionMonths) % 12) + 1;
    const maxDay = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
    const clampedDay = Math.min(bd, maxDay);
    effectiveEndsAt = `${targetYear}-${String(targetMonth).padStart(2, "0")}-${String(clampedDay).padStart(2, "0")}`;
  } else if (effectiveStatus === "active" && subRestaurant.subscriptionStatus === "active") {
    // When activating from an already-active state, extend from the later of existing end date vs. requested date
    const existingEndsAt = prevEndsAtRaw instanceof Date
      ? prevEndsAtRaw.toISOString().slice(0, 10)
      : typeof prevEndsAtRaw === "string" ? prevEndsAtRaw.slice(0, 10) : null;
    if (existingEndsAt && existingEndsAt > endsAtStr) {
      effectiveEndsAt = existingEndsAt; // keep the later date
    }
  }
  await db
    .update(restaurantsTable)
    .set({ subscriptionStatus: effectiveStatus, subscriptionEndsAt: effectiveEndsAt, updatedAt: new Date() })
    .where(eq(restaurantsTable.id, params.data.restaurantId));

  const actionLabel = effectiveStatus === "active" ? "تفعيل إداري" : "إيقاف إداري";
  const notifySubject = effectiveStatus === "active"
    ? "✅ تم تفعيل اشتراكك"
    : "⚠️ تم إيقاف اشتراكك";
  const notifyBody = effectiveStatus === "active"
    ? `تهانينا! تم تفعيل اشتراك منشأتك "${subRestaurant.name}" حتى تاريخ ${effectiveEndsAt}.`
    : `تم إيقاف اشتراك منشأتك "${subRestaurant.name}" بواسطة الإدارة بتاريخ ${todayStr}.`;

  // When deactivating, cancel any outstanding pending invoices for this restaurant
  if (effectiveStatus !== "active") {
    await db.update(subscriptionInvoicesTable)
      .set({ status: "cancelled" })
      .where(and(
        eq(subscriptionInvoicesTable.restaurantId, params.data.restaurantId),
        eq(subscriptionInvoicesTable.status, "pending"),
        sql`NOT EXISTS (SELECT 1 FROM set_menu_monthly_billing_invoices mb WHERE mb.invoice_id = ${subscriptionInvoicesTable.id})`,
      ));
  }

  // Record admin subscription change in invoice audit trail
  // For month extensions: create one paid invoice per month; for activate/deactivate: one audit invoice
  const newInvoiceStatus = effectiveStatus === "active" ? "paid" : "cancelled";
  const invoicesToCreate: Array<{ amount: number; dueDate: string; notes: string; status: "paid" | "cancelled" | "pending" }> = [];

  if (subscriptionMonths && subscriptionMonths > 0 && effectiveStatus === "active") {
    // One invoice per extended month for clear billing transparency
    const baseDate = effectiveEndsAt; // end of new subscription
    for (let m = subscriptionMonths; m >= 1; m--) {
      // dueDate: 1st of the month that is (subscriptionMonths - m) months after today
      const d = new Date();
      d.setDate(1);
      d.setMonth(d.getMonth() + (subscriptionMonths - m + 1));
      const invoiceDueDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
      const monthLabel = d.toLocaleDateString("ar-SA", { year: "numeric", month: "long" });
      invoicesToCreate.push({
        amount: DAILY_SUBSCRIPTION_PRICE_USD * 30,
        dueDate: invoiceDueDate,
        notes: `${actionLabel} (شهر ${subscriptionMonths - m + 1}/${subscriptionMonths}) — ${monthLabel} | ينتهي: ${baseDate}`,
        status: "paid",
      });
    }
  } else {
    // Single audit invoice for status changes
    const [existingTodayAudit] = await db
      .select({ id: subscriptionInvoicesTable.id })
      .from(subscriptionInvoicesTable)
      .where(and(
        eq(subscriptionInvoicesTable.restaurantId, params.data.restaurantId),
        eq(subscriptionInvoicesTable.status, newInvoiceStatus),
        sql`DATE(${subscriptionInvoicesTable.createdAt}) = CURRENT_DATE`,
        sql`${subscriptionInvoicesTable.notes} LIKE ${"%" + actionLabel + "%"}`,
      ))
      .limit(1);
    if (!existingTodayAudit) {
      invoicesToCreate.push({
        amount: DAILY_SUBSCRIPTION_PRICE_USD * Math.max(1, Math.ceil((Date.parse(`${effectiveEndsAt}T00:00:00Z`) - Date.parse(`${todayStr}T00:00:00Z`)) / 86_400_000) + 1),
        dueDate: firstOfNextMonth(),
        notes: `${actionLabel} | تاريخ التعديل: ${todayStr} | ينتهي: ${effectiveEndsAt}`,
        status: newInvoiceStatus,
      });
    }
  }

  if (DAILY_SUBSCRIPTION_PRICE_USD > 0 && invoicesToCreate.length > 0 && !usageBillingSession) {
    await db.insert(subscriptionInvoicesTable).values(
      invoicesToCreate.map((inv) => ({ restaurantId: params.data.restaurantId, ...inv }))
    );
  }

  // Audit and owner notification are secondary effects. They must run only
  // after the subscription and invoice are saved, and must not turn a
  // successful financial update into a false failure response.
  const secondaryResults = await Promise.allSettled([
    logAudit(req, effectiveStatus === "active" ? "subscription_activate" : "subscription_deactivate", {
      targetType: "restaurant",
      targetId: params.data.restaurantId,
      targetName: subRestaurant?.name,
      details: `${actionLabel} — من: ${prevEndsAt} → إلى: ${effectiveEndsAt}`,
    }),
    // Production message tables may predate the optional updated_at column.
    // Insert only columns shared by the current and legacy schemas.
    db.execute(sql`
      INSERT INTO set_menu_branch_messages (restaurant_id, subject, body, is_read)
      VALUES (${params.data.restaurantId}, ${notifySubject}, ${notifyBody}, false)
    `),
  ]);
  secondaryResults.forEach((result, index) => {
    if (result.status === "rejected") {
      console.error(index === 0 ? "Subscription audit log failed" : "Subscription owner notification failed", result.reason);
    }
  });

  const detail = await getRestaurantForAdmin(params.data.restaurantId);
  res.json(UpdateRestaurantSubscriptionResponse.parse(detail));
});

/* ── Messages (owner → admin inbox) ── */

router.get("/admin/messages/inbox", requireAdmin(), async (req, res): Promise<void> => {
  const inboxRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_inbox", inboxRlIp), 120, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const rawLimit  = parseInt(String(req.query.limit  ?? "200"), 10);
  const rawOffset = parseInt(String(req.query.offset ?? "0"),   10);
  const limit  = Number.isFinite(rawLimit)  && rawLimit  > 0 ? Math.min(rawLimit, 500) : 200;
  const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;
  const rawSearch = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const unreadOnly = req.query.unread === "true";
  const filterRestaurantId = req.query.restaurantId ? parseInt(String(req.query.restaurantId), 10) : null;

  const escapedSearch = rawSearch ? rawSearch.replace(/[%_\\]/g, "\\$&") : "";
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const conditions: any[] = [isNull(restaurantsTable.deletedAt)];
  if (escapedSearch) {
    conditions.push(sql`(${ownerToAdminMessagesTable.subject} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\' OR ${ownerToAdminMessagesTable.body} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\' OR ${restaurantsTable.name} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\')`);
  }
  if (unreadOnly) conditions.push(eq(ownerToAdminMessagesTable.isRead, false));
  if (filterRestaurantId !== null && !isNaN(filterRestaurantId)) conditions.push(eq(ownerToAdminMessagesTable.restaurantId, filterRestaurantId));
  const isValidInboxDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));
  const rawInboxDateFrom = typeof req.query.dateFrom === "string" ? req.query.dateFrom.trim() : "";
  const rawInboxDateTo   = typeof req.query.dateTo   === "string" ? req.query.dateTo.trim()   : "";
  if (rawInboxDateFrom && !isValidInboxDate(rawInboxDateFrom)) { res.status(400).json({ error: "dateFrom يجب أن يكون بصيغة YYYY-MM-DD" }); return; }
  if (rawInboxDateTo   && !isValidInboxDate(rawInboxDateTo))   { res.status(400).json({ error: "dateTo يجب أن يكون بصيغة YYYY-MM-DD" });   return; }
  if (rawInboxDateFrom) conditions.push(sql`${ownerToAdminMessagesTable.createdAt} >= ${rawInboxDateFrom}::timestamptz`);
  if (rawInboxDateTo)   conditions.push(sql`${ownerToAdminMessagesTable.createdAt} < (${rawInboxDateTo}::date + interval '1 day')`);
  const whereClause = and(...conditions);

  const [messages, [{ total }]] = await Promise.all([
    db
      .select({
        id: ownerToAdminMessagesTable.id,
        restaurantId: ownerToAdminMessagesTable.restaurantId,
        restaurantName: restaurantsTable.name,
        ownerName: ownerAccountsTable.name,
        ownerEmail: ownerAccountsTable.email,
        subject: ownerToAdminMessagesTable.subject,
        body: ownerToAdminMessagesTable.body,
        isRead: ownerToAdminMessagesTable.isRead,
        createdAt: ownerToAdminMessagesTable.createdAt,
      })
      .from(ownerToAdminMessagesTable)
      .innerJoin(restaurantsTable, eq(restaurantsTable.id, ownerToAdminMessagesTable.restaurantId))
      .leftJoin(ownerAccountsTable, eq(ownerAccountsTable.id, restaurantsTable.ownerAccountId))
      .where(whereClause)
      .orderBy(desc(ownerToAdminMessagesTable.createdAt))
      .limit(limit)
      .offset(offset),
    db
      .select({ total: count() })
      .from(ownerToAdminMessagesTable)
      .innerJoin(restaurantsTable, eq(restaurantsTable.id, ownerToAdminMessagesTable.restaurantId))
      .where(whereClause),
  ]);

  res.setHeader("X-Total-Count", String(total));
  res.setHeader("X-Limit", limit);
  res.setHeader("X-Offset", offset);
  res.json(messages.map((m) => ({
    ...m,
    createdAt: m.createdAt instanceof Date ? m.createdAt.toISOString() : m.createdAt,
  })));
});

/* Bulk mark ALL unread inbox messages as read — must be BEFORE /:messageId to avoid route collision */
router.patch("/admin/messages/inbox/read-all", requireAdmin(), async (req, res): Promise<void> => {
  const rdAllInboxRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_inbox_read_all", rdAllInboxRlIp), 30, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const updated = await db
    .update(ownerToAdminMessagesTable)
    .set({ isRead: true })
    .where(eq(ownerToAdminMessagesTable.isRead, false))
    .returning({ id: ownerToAdminMessagesTable.id });
  try {
    await logAudit(req, "mark_all_inbox_read", {
      targetType: "message",
      targetId: 0,
      targetName: "all",
      details: `تم تعيين ${updated.length} رسالة كمقروءة`,
    });
  } catch (error) {
    req.log.error({ err: error }, "Could not audit inbox bulk read");
  }
  res.json({ ok: true, markedCount: updated.length });
});

router.patch("/admin/messages/inbox/:messageId/read", requireAdmin(), async (req, res): Promise<void> => {
  const id = Number(req.params.messageId);
  if (!id) { res.status(400).json({ error: "معرّف غير صالح" }); return; }
  const [msg] = await db
    .update(ownerToAdminMessagesTable)
    .set({ isRead: true })
    .where(and(eq(ownerToAdminMessagesTable.id, id), eq(ownerToAdminMessagesTable.isRead, false)))
    .returning({
      id: ownerToAdminMessagesTable.id,
      restaurantId: ownerToAdminMessagesTable.restaurantId,
      subject: ownerToAdminMessagesTable.subject,
      body: ownerToAdminMessagesTable.body,
      isRead: ownerToAdminMessagesTable.isRead,
      createdAt: ownerToAdminMessagesTable.createdAt,
    });
  if (!msg) {
    // Either not found or already read — return current state
    const [existing] = await db.select({
      id: ownerToAdminMessagesTable.id,
      restaurantId: ownerToAdminMessagesTable.restaurantId,
      subject: ownerToAdminMessagesTable.subject,
      body: ownerToAdminMessagesTable.body,
      isRead: ownerToAdminMessagesTable.isRead,
      createdAt: ownerToAdminMessagesTable.createdAt,
    }).from(ownerToAdminMessagesTable).where(eq(ownerToAdminMessagesTable.id, id)).limit(1);
    if (!existing) { res.status(404).json({ error: "الرسالة غير موجودة" }); return; }
    const [restaurant] = await db.select({ name: restaurantsTable.name }).from(restaurantsTable).where(eq(restaurantsTable.id, existing.restaurantId)).limit(1);
    res.json({ ...existing, restaurantName: restaurant?.name ?? "" });
    return;
  }
  const [restaurant] = await db.select({ name: restaurantsTable.name }).from(restaurantsTable).where(eq(restaurantsTable.id, msg.restaurantId)).limit(1);
  try {
    await logAudit(req, "mark_inbox_read", {
      targetType: "message",
      targetId: id,
      targetName: restaurant?.name ?? String(msg.restaurantId),
      details: `تم تعيين رسالة المنشأة كمقروءة`,
    });
  } catch (error) {
    req.log.error({ err: error, messageId: id }, "Could not audit inbox read");
  }
  res.json({ ...msg, restaurantName: restaurant?.name ?? "" });
});


/* ── Messages (admin → branch) ── */

router.get("/admin/messages", requireAdmin(), async (req, res): Promise<void> => {
  const msgListRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_messages_list", msgListRlIp), 120, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const rawLimit = parseInt(String(req.query.limit ?? "200"), 10);
  const rawOffset = parseInt(String(req.query.offset ?? "0"), 10);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 500) : 200;
  const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;
  const rawSearch = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const unreadOnly = req.query.unread === "true";
  const isReadFilter = req.query.isRead === "true" ? true : req.query.isRead === "false" ? false : null;
  const filterMsgRestaurantId = req.query.restaurantId ? parseInt(String(req.query.restaurantId), 10) : null;
  const isValidDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));
  const rawDateFromMsg = typeof req.query.dateFrom === "string" ? req.query.dateFrom.trim() : "";
  const rawDateToMsg   = typeof req.query.dateTo   === "string" ? req.query.dateTo.trim()   : "";
  if (rawDateFromMsg && !isValidDate(rawDateFromMsg)) { res.status(400).json({ error: "dateFrom يجب أن يكون بصيغة YYYY-MM-DD" }); return; }
  if (rawDateToMsg   && !isValidDate(rawDateToMsg))   { res.status(400).json({ error: "dateTo يجب أن يكون بصيغة YYYY-MM-DD" });   return; }

  const escapedSearch = rawSearch ? rawSearch.replace(/[%_\\]/g, "\\$&") : "";
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const conditions: any[] = [];
  if (escapedSearch) {
    conditions.push(sql`(${branchMessagesTable.subject} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\' OR ${branchMessagesTable.body} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\' OR ${restaurantsTable.name} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\')`);
  }
  if (unreadOnly) conditions.push(eq(branchMessagesTable.isRead, false));
  if (isReadFilter !== null) conditions.push(eq(branchMessagesTable.isRead, isReadFilter));
  if (filterMsgRestaurantId !== null && !isNaN(filterMsgRestaurantId)) conditions.push(eq(branchMessagesTable.restaurantId, filterMsgRestaurantId));
  if (rawDateFromMsg) conditions.push(sql`${branchMessagesTable.createdAt} >= ${rawDateFromMsg}::timestamptz`);
  if (rawDateToMsg)   conditions.push(sql`${branchMessagesTable.createdAt} < (${rawDateToMsg}::date + interval '1 day')`);
  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [messages, [{ total }]] = await Promise.all([
    db
      .select({
        id: branchMessagesTable.id,
        restaurantId: branchMessagesTable.restaurantId,
        restaurantName: restaurantsTable.name,
        ownerName: ownerAccountsTable.name,
        ownerEmail: ownerAccountsTable.email,
        subject: branchMessagesTable.subject,
        body: branchMessagesTable.body,
        isRead: branchMessagesTable.isRead,
        createdAt: branchMessagesTable.createdAt,
        senderAdminId: branchMessagesTable.senderAdminId,
        senderAdminName: adminAccountsTable.name,
      })
      .from(branchMessagesTable)
      .leftJoin(restaurantsTable, eq(restaurantsTable.id, branchMessagesTable.restaurantId))
      .leftJoin(ownerAccountsTable, eq(ownerAccountsTable.id, restaurantsTable.ownerAccountId))
      .leftJoin(adminAccountsTable, eq(adminAccountsTable.id, branchMessagesTable.senderAdminId))
      .where(whereClause)
      .orderBy(desc(branchMessagesTable.createdAt))
      .limit(limit)
      .offset(offset),
    db
      .select({ total: count() })
      .from(branchMessagesTable)
      .leftJoin(restaurantsTable, eq(restaurantsTable.id, branchMessagesTable.restaurantId))
      .where(whereClause),
  ]);

  // Return array for backward compatibility; expose pagination metadata via headers
  res.setHeader("X-Total-Count", total);
  res.setHeader("X-Limit", limit);
  res.setHeader("X-Offset", offset);
  res.json(messages.map((m) => ({
    ...m,
    createdAt: m.createdAt instanceof Date ? m.createdAt.toISOString() : m.createdAt,
  })));
});

router.post("/admin/messages", requireAdmin(), async (req, res): Promise<void> => {
  // Rate-limit: max 20 admin messages per admin per 10 min (anti-spam)
  const adminId = req.session.adminAccountId ?? "anon";
  const msgRlKey = `admin_msg:${adminId}`;
  if (isLocked(msgRlKey)) {
    res.status(429).json({ error: "طلبات كثيرة جداً. يرجى المحاولة لاحقاً" }); return;
  }
  const { isLocked: nowLocked } = recordFailure(msgRlKey);
  if (nowLocked) {
    res.status(429).json({ error: "طلبات كثيرة جداً. يرجى المحاولة لاحقاً" }); return;
  }

  const { restaurantId, subject, body: msgBody } = req.body as { restaurantId?: unknown; subject?: unknown; body?: unknown };
  if (!restaurantId || typeof restaurantId !== "number" || !Number.isInteger(restaurantId) || restaurantId <= 0) {
    res.status(400).json({ error: "معرّف المنشأة غير صالح" }); return;
  }
  if (!subject || typeof subject !== "string" || !subject.trim()) {
    res.status(400).json({ error: "الموضوع مطلوب" }); return;
  }
  if (subject.length > 200) {
    res.status(400).json({ error: "الموضوع لا يتجاوز 200 حرف" }); return;
  }
  if (!msgBody || typeof msgBody !== "string" || !msgBody.trim()) {
    res.status(400).json({ error: "نص الرسالة مطلوب" }); return;
  }
  if (msgBody.length > 2000) {
    res.status(400).json({ error: "الرسالة لا تتجاوز 2000 حرف" }); return;
  }

  const [restaurant] = await db
    .select({ id: restaurantsTable.id, name: restaurantsTable.name })
    .from(restaurantsTable)
    .where(and(eq(restaurantsTable.id, restaurantId), isNull(restaurantsTable.deletedAt)))
    .limit(1);

  if (!restaurant) { res.status(404).json({ error: "المنشأة غير موجودة أو محذوفة" }); return; }

  const senderAdminId = req.session.adminAccountId ?? null;
  const [msg] = await db
    .insert(branchMessagesTable)
    .values({ restaurantId, subject: subject.trim(), body: msgBody.trim(), senderAdminId })
    .returning();

  // Mark all unread owner→admin messages from this restaurant as read when admin replies
  await db
    .update(ownerToAdminMessagesTable)
    .set({ isRead: true })
    .where(and(
      eq(ownerToAdminMessagesTable.restaurantId, restaurantId),
      eq(ownerToAdminMessagesTable.isRead, false),
    ));

  await logAudit(req, "send_message", {
    targetType: "restaurant",
    targetId: restaurantId,
    targetName: restaurant.name,
    details: `رسالة إلى الفرع — الموضوع: ${(subject as string).trim().slice(0, 60)}`,
  });

  res.status(201).json({ ...msg, restaurantName: restaurant.name });
});

/* ── Delete branch message ── */

router.delete("/admin/messages/:messageId", requireAdmin(), async (req, res): Promise<void> => {
  const delMsgRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_delete_message", delMsgRlIp), 15, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const messageId = parseInt(String(req.params.messageId), 10);
  if (isNaN(messageId) || messageId <= 0) {
    res.status(400).json({ error: "معرّف الرسالة غير صالح" }); return;
  }

  const [msg] = await db
    .select({ id: branchMessagesTable.id, restaurantId: branchMessagesTable.restaurantId, subject: branchMessagesTable.subject })
    .from(branchMessagesTable)
    .where(eq(branchMessagesTable.id, messageId))
    .limit(1);

  if (!msg) { res.status(404).json({ error: "الرسالة غير موجودة" }); return; }

  await db.delete(branchMessagesTable).where(eq(branchMessagesTable.id, messageId));

  await logAudit(req, "delete_message", {
    targetType: "restaurant",
    targetId: msg.restaurantId,
    targetName: `رسالة #${messageId}`,
    details: `حذف رسالة للفرع #${msg.restaurantId} — الموضوع: ${msg.subject?.slice(0, 60) ?? ""}`,
  });

  res.status(204).send();
});

/* ── Rating Reset ── */

router.post("/admin/restaurants/:restaurantId/reset-rating", requireAdmin(["super_admin"]), async (req, res): Promise<void> => {
  const resetRtRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_reset_rating", resetRtRlIp), 15, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const restaurantId = Number(req.params.restaurantId);
  if (!Number.isFinite(restaurantId) || restaurantId <= 0) {
    res.status(400).json({ error: "معرّف المنشأة غير صالح" }); return;
  }

  const [restaurant] = await db
    .select({ id: restaurantsTable.id, name: restaurantsTable.name, rating: restaurantsTable.rating, ratingCount: restaurantsTable.ratingCount })
    .from(restaurantsTable)
    .where(and(eq(restaurantsTable.id, restaurantId), isNull(restaurantsTable.deletedAt)))
    .limit(1);

  if (!restaurant) { res.status(404).json({ error: "المنشأة غير موجودة أو محذوفة" }); return; }

  await db
    .update(restaurantsTable)
    .set({ rating: "0", ratingCount: 0 })
    .where(eq(restaurantsTable.id, restaurantId));

  await logAudit(req, "reset_rating", {
    targetType: "restaurant",
    targetId: restaurantId,
    targetName: restaurant.name,
    details: `تم إعادة تعيين التقييم من ${restaurant.rating} (${restaurant.ratingCount} تقييم)`,
  });

  res.json({ success: true });
});

router.patch("/admin/invoices/:invoiceType/:invoiceId/discount", requireAdmin(["super_admin"]), async (req, res) => {
  if (!allowRequest(ipKey("admin_invoice_discount", String(req.session?.adminAccountId ?? req.ip)), 30, 60_000)) {
    res.status(429).json({ error: "Too many requests", code: "DISCOUNT_RATE_LIMIT" }); return;
  }
  const params = UpdateAdminInvoiceDiscountParams.safeParse(req.params);
  const body = UpdateAdminInvoiceDiscountBody.safeParse(req.body);
  if (!params.success || !body.success || !Number.isInteger(params.data.invoiceId) || params.data.invoiceId < 1 ||
      params.data.invoiceId > 2147483647 || (body.data.method === "remove" ? body.data.value !== undefined : body.data.value === undefined)) {
    res.status(400).json({ error: "Invalid invoice discount", code: "INVALID_DISCOUNT" }); return;
  }
  const { invoiceId, invoiceType } = params.data;
  const { method, value } = body.data;
  const table = invoiceType === "subscription" ? subscriptionInvoicesTable : adInvoicesTable;
  const result = await db.transaction(async (tx) => {
    const [invoice] = await tx.select({ amount: table.amount, status: table.status, discount: table.discount })
      .from(table).where(eq(table.id, invoiceId)).for("update");
    if (!invoice) return { status: 404 as const, code: "INVOICE_NOT_FOUND" };
    if (invoice.status !== "pending") return { status: 409 as const, code: "INVOICE_NOT_PENDING" };
    const discount = method === "remove" ? null : calculateInvoiceDiscount(invoice.amount, { method, value: value! });
    if (method !== "remove" && !discount) return { status: 400 as const, code: "INVALID_DISCOUNT" };
    await tx.update(table).set({ discount }).where(eq(table.id, invoiceId));
    const amount = discount?.total ?? invoice.amount;
    await logAudit(req, method === "remove" ? "remove_invoice_discount" : "set_invoice_discount", {
      targetType: `${invoiceType}_invoice`, targetId: invoiceId,
      targetName: `SM-${invoiceType === "ad" ? "AD" : "SUB"}-${String(invoiceId).padStart(6, "0")}`,
      details: JSON.stringify({ previous: invoice.discount, current: discount, amount, currency: "USD" }),
    }, tx);
    return { status: 200 as const, amount, discount };
  });
  if (result.status !== 200) {
    res.status(result.status).json({ error: result.code, code: result.code }); return;
  }
  res.json({ amount: result.amount, discount: result.discount ?? undefined });
});

/* ── CSV Export ── */

router.get("/admin/export/restaurants", requireAdmin(["super_admin"]), async (req, res): Promise<void> => {
  const exportRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_export_restaurants", exportRlIp), 10, 60_000)) { res.status(429).json({ error: "طلبات التصدير كثيرة جداً — انتظر دقيقة" }); return; }
  // Optional filters
  const filterCityId   = req.query.cityId ? parseInt(String(req.query.cityId), 10) : null;
  const filterApproval = typeof req.query.approvalStatus === "string" && req.query.approvalStatus.trim() ? req.query.approvalStatus.trim() : null;
  const filterKind     = typeof req.query.kind === "string" && ["restaurant", "cafe", "both"].includes(req.query.kind.trim()) ? req.query.kind.trim() as "restaurant" | "cafe" | "both" : null;
  const filterSubStatus = typeof req.query.subscriptionStatus === "string" && req.query.subscriptionStatus.trim() ? req.query.subscriptionStatus.trim() : null;
  const filterSearch    = typeof req.query.search === "string" ? req.query.search.trim() : "";
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const exportConditions: any[] = [
    isNull(restaurantsTable.deletedAt),
    or(sql`${restaurantsTable.approvalStatus} NOT IN ('pending', 'draft')`, reviewEmailEligibility)!,
  ];
  if (filterCityId && !isNaN(filterCityId)) exportConditions.push(eq(restaurantsTable.cityId, filterCityId));
  if (filterApproval) exportConditions.push(eq(restaurantsTable.approvalStatus, filterApproval as "draft" | "pending" | "approved" | "rejected" | "hidden"));
  if (filterKind) exportConditions.push(eq(restaurantsTable.kind, filterKind));
  if (filterSubStatus) exportConditions.push(eq(restaurantsTable.subscriptionStatus, filterSubStatus as "active" | "expired" | "inactive"));
  if (filterSearch) { const fq = `%${filterSearch.replace(/[\\%_]/g, "\\$&")}%`; exportConditions.push(sql`(${restaurantsTable.name} ilike ${fq} ESCAPE '\\' OR ${restaurantsTable.nameEn} ilike ${fq} ESCAPE '\\' OR ${restaurantsTable.email} ilike ${fq} ESCAPE '\\')`); }
  const filterCreatedFrom = typeof req.query.createdFrom === "string" && /^\d{4}-\d{2}-\d{2}$/.test(req.query.createdFrom) ? req.query.createdFrom : null;
  const filterCreatedTo   = typeof req.query.createdTo   === "string" && /^\d{4}-\d{2}-\d{2}$/.test(req.query.createdTo)   ? req.query.createdTo   : null;
  if (filterCreatedFrom) exportConditions.push(sql`DATE(${restaurantsTable.createdAt}) >= ${filterCreatedFrom}::date`);
  if (filterCreatedTo)   exportConditions.push(sql`DATE(${restaurantsTable.createdAt}) <= ${filterCreatedTo}::date`);
  const filterMinRatingExport = req.query.minRating ? parseFloat(String(req.query.minRating)) : null;
  const filterMaxRatingExport = req.query.maxRating ? parseFloat(String(req.query.maxRating)) : null;
  if (filterMinRatingExport !== null && !isNaN(filterMinRatingExport)) exportConditions.push(sql`CAST(${restaurantsTable.rating} AS NUMERIC) >= ${filterMinRatingExport}`);
  if (filterMaxRatingExport !== null && !isNaN(filterMaxRatingExport)) exportConditions.push(sql`CAST(${restaurantsTable.rating} AS NUMERIC) <= ${filterMaxRatingExport}`);

  // Hard cap at 10,000 rows to prevent OOM on large datasets
  const rows = await db
    .select({
      id: restaurantsTable.id,
      name: restaurantsTable.name,
      nameEn: restaurantsTable.nameEn,
      email: restaurantsTable.email,
      kind: restaurantsTable.kind,
      cityId: restaurantsTable.cityId,
      cityNameAr: citiesTable.nameAr,
      cityNameEn: citiesTable.nameEn,
      cityEn: restaurantsTable.cityEn,
      phone: restaurantsTable.phone,
      approvalStatus: restaurantsTable.approvalStatus,
      subscriptionStatus: restaurantsTable.subscriptionStatus,
      subscriptionEndsAt: restaurantsTable.subscriptionEndsAt,
      requiresReApproval: restaurantsTable.requiresReApproval,
      rating: restaurantsTable.rating,
      ratingCount: restaurantsTable.ratingCount,
      cuisineType: restaurantsTable.cuisineType,
      cuisineTypeEn: restaurantsTable.cuisineTypeEn,
      commercialRegNumber: restaurantsTable.commercialRegNumber,
      shopLicenseImageUrl: restaurantsTable.shopLicenseImageUrl,
      rejectionReason: restaurantsTable.rejectionReason,
      adminNotes: restaurantsTable.adminNotes,
      latitude: restaurantsTable.latitude,
      longitude: restaurantsTable.longitude,
      googleMapsUrl: restaurantsTable.googleMapsUrl,
      createdAt: restaurantsTable.createdAt,
      ownerName: ownerAccountsTable.name,
      ownerEmail: ownerAccountsTable.email,
      ownerPhone: ownerAccountsTable.phone,
    })
    .from(restaurantsTable)
    .leftJoin(ownerAccountsTable, eq(ownerAccountsTable.id, restaurantsTable.ownerAccountId))
    .leftJoin(citiesTable, eq(citiesTable.id, restaurantsTable.cityId))
    .where(and(...exportConditions))
    .orderBy(asc(restaurantsTable.id))
    .limit(10000);

  const headers = ["id", "name", "email", "kind", "cityId", "cityNameAr", "cityNameEn", "phone", "approvalStatus", "subscriptionStatus", "subscriptionEndsAt", "requiresReApproval", "rating", "ratingCount", "cuisineType", "commercialRegNumber", "shopLicenseImageUrl", "rejectionReason", "adminNotes", "latitude", "longitude", "googleMapsUrl", "createdAt", "ownerName", "ownerEmail", "ownerPhone", "nameEn", "cuisineTypeEn", "cityEn"] as const;
  sendAdminCsv(res, "restaurants", adminCsv(headers, rows, {
    identifiers: ["phone", "commercialRegNumber", "ownerPhone"],
    numeric: ["rating", "latitude", "longitude"],
    verbatim: ["email", "ownerEmail", "shopLicenseImageUrl", "googleMapsUrl"],
  }));
});

/* ── Paginated subscription invoice list ── */
router.get("/admin/subscription-invoices", requireAdmin(), async (req, res): Promise<void> => {
  const subInvRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_sub_invoices_list", subInvRlIp), 120, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const rawLimit  = parseInt(String(req.query.limit  ?? "50"),  10);
  const rawOffset = parseInt(String(req.query.offset ?? "0"),   10);
  const limit  = Number.isFinite(rawLimit)  && rawLimit  > 0 ? Math.min(rawLimit, 500) : 50;
  const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;
  const statusFilter = typeof req.query.status === "string" ? req.query.status : null;
  const rawRestaurantId = req.query.restaurantId ? String(req.query.restaurantId).trim() : null;
  const restaurantIdFilter = rawRestaurantId ? (/^\d+$/.test(rawRestaurantId) ? parseInt(rawRestaurantId, 10) : -1) : null;
  if (restaurantIdFilter !== null && (restaurantIdFilter <= 0 || !Number.isFinite(restaurantIdFilter))) {
    res.status(400).json({ error: "restaurantId يجب أن يكون رقماً صحيحاً موجباً" }); return;
  }
  const searchRaw = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const escapedSearch = searchRaw ? searchRaw.replace(/[%_\\]/g, "\\$&") : "";
  const isValidDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));
  const rawDateFrom = typeof req.query.dateFrom === "string" ? req.query.dateFrom.trim() : "";
  const rawDateTo   = typeof req.query.dateTo   === "string" ? req.query.dateTo.trim()   : "";
  if (rawDateFrom && !isValidDate(rawDateFrom)) { res.status(400).json({ error: "dateFrom يجب أن يكون بصيغة YYYY-MM-DD" }); return; }
  if (rawDateTo   && !isValidDate(rawDateTo))   { res.status(400).json({ error: "dateTo يجب أن يكون بصيغة YYYY-MM-DD" });   return; }
  const filterDateFrom = rawDateFrom || null;
  const filterDateTo   = rawDateTo   || null;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const conditions: any[] = [];
  if (statusFilter) {
    if (["pending", "paid", "cancelled"].includes(statusFilter)) {
      conditions.push(eq(subscriptionInvoicesTable.status, statusFilter));
    } else if (statusFilter === "overdue") {
      // Overdue = pending AND dueDate < today
      const overdueToday = new Date().toISOString().slice(0, 10);
      conditions.push(and(
        eq(subscriptionInvoicesTable.status, "pending"),
        sql`${subscriptionInvoicesTable.dueDate} < ${overdueToday}::date`,
      ));
    } else {
      // Unknown status value — reject explicitly
      res.status(400).json({ error: `قيمة status غير صالحة. القيم المتاحة: pending, paid, cancelled, overdue` }); return;
    }
  }
  if (restaurantIdFilter !== null && !isNaN(restaurantIdFilter)) {
    conditions.push(eq(subscriptionInvoicesTable.restaurantId, restaurantIdFilter));
  }
  if (filterDateFrom) conditions.push(sql`${subscriptionInvoicesTable.dueDate} >= ${filterDateFrom}`);
  if (filterDateTo)   conditions.push(sql`${subscriptionInvoicesTable.dueDate} <= ${filterDateTo}`);
  // Dedicated ownerName / ownerEmail filters
  const filterOwnerNameInv = typeof req.query.ownerName === "string" && req.query.ownerName.trim() ? req.query.ownerName.trim() : null;
  const filterOwnerEmailInv = typeof req.query.ownerEmail === "string" && req.query.ownerEmail.trim() ? req.query.ownerEmail.trim() : null;
  if (filterOwnerNameInv) {
    const q = "%" + filterOwnerNameInv.replace(/[%_\\]/g, "\\$&") + "%";
    conditions.push(sql`${ownerAccountsTable.name} ILIKE ${q} ESCAPE '\\'`);
  }
  if (filterOwnerEmailInv) {
    const q = "%" + filterOwnerEmailInv.replace(/[%_\\]/g, "\\$&") + "%";
    conditions.push(sql`${ownerAccountsTable.email} ILIKE ${q} ESCAPE '\\'`);
  }
  // Search by restaurant name/phone, owner name/email/phone, or invoice notes
  const searchCondition = escapedSearch
    ? sql`(${restaurantsTable.name} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\' OR ${restaurantsTable.phone} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\' OR ${subscriptionInvoicesTable.notes} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\' OR ${ownerAccountsTable.name} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\' OR ${ownerAccountsTable.email} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\' OR ${ownerAccountsTable.phone} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\')`
    : undefined;
  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const rowsWhere = [...conditions, ...(searchCondition ? [searchCondition] : [])];
  const rowsWhereClause = rowsWhere.length > 0 ? and(...rowsWhere) : undefined;

  const validSubInvSorts: Record<string, SQL> = {
    createdAt: desc(subscriptionInvoicesTable.createdAt),
    dueDate: desc(subscriptionInvoicesTable.dueDate),
    amount: desc(effectiveInvoiceAmount(subscriptionInvoicesTable)),
  };
  const rawSort = typeof req.query.sort === "string" ? req.query.sort.trim() : "createdAt";
  if (rawSort && !validSubInvSorts[rawSort]) {
    res.status(400).json({ error: `sort غير صالح. القيم المتاحة: ${Object.keys(validSubInvSorts).join(", ")}` }); return;
  }
  const subInvOrderBy = validSubInvSorts[rawSort] ?? validSubInvSorts.createdAt;

  const [rows, [{ total }]] = await Promise.all([
    db.select({
      id: subscriptionInvoicesTable.id,
      restaurantId: subscriptionInvoicesTable.restaurantId,
      restaurantName: restaurantsTable.name,
      restaurantPhone: restaurantsTable.phone,
      cityNameAr: citiesTable.nameAr,
      ownerName: ownerAccountsTable.name,
      ownerEmail: ownerAccountsTable.email,
      ownerPhone: ownerAccountsTable.phone,
      amount: effectiveInvoiceAmount(subscriptionInvoicesTable),
      discount: subscriptionInvoicesTable.discount,
      status: subscriptionInvoicesTable.status,
      dueDate: subscriptionInvoicesTable.dueDate,
      paidAt: subscriptionInvoicesTable.paidAt,
      notes: subscriptionInvoicesTable.notes,
      createdAt: subscriptionInvoicesTable.createdAt,
      subscriptionEndsAt: restaurantsTable.subscriptionEndsAt,
    })
    .from(subscriptionInvoicesTable)
    .leftJoin(restaurantsTable, eq(restaurantsTable.id, subscriptionInvoicesTable.restaurantId))
    .leftJoin(citiesTable, eq(citiesTable.id, restaurantsTable.cityId))
    .leftJoin(ownerAccountsTable, eq(ownerAccountsTable.id, restaurantsTable.ownerAccountId))
    .where(rowsWhereClause)
    .orderBy(subInvOrderBy)
    .limit(limit)
    .offset(offset),
    db.select({ total: count() }).from(subscriptionInvoicesTable)
      .leftJoin(restaurantsTable, eq(restaurantsTable.id, subscriptionInvoicesTable.restaurantId))
      .leftJoin(citiesTable, eq(citiesTable.id, restaurantsTable.cityId))
      .leftJoin(ownerAccountsTable, eq(ownerAccountsTable.id, restaurantsTable.ownerAccountId))
      .where(rowsWhereClause),
  ]);

  res.setHeader("X-Total-Count", String(total));
  res.json(rows.map((r) => ({
    ...r,
    discount: r.discount ?? undefined,
    restaurantName: r.restaurantName ?? null,
    restaurantPhone: r.restaurantPhone ?? null,
    cityNameAr: r.cityNameAr ?? null,
    ownerName: r.ownerName ?? null,
    ownerEmail: r.ownerEmail ?? null,
    ownerPhone: r.ownerPhone ?? null,
    dueDate: (r.dueDate as unknown) instanceof Date ? (r.dueDate as unknown as Date).toISOString().slice(0, 10) : r.dueDate,
    paidAt: (r.paidAt as unknown) instanceof Date ? (r.paidAt as unknown as Date).toISOString() : r.paidAt,
    createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : r.createdAt,
    subscriptionEndsAt: (r.subscriptionEndsAt as unknown) instanceof Date ? (r.subscriptionEndsAt as unknown as Date).toISOString() : (r.subscriptionEndsAt ?? null),
  })));
});

/* ── Manually create a subscription invoice ── */
router.post("/admin/subscription-invoices", requireAdmin(["super_admin", "finance_manager"]), async (req, res): Promise<void> => {
  if (DAILY_SUBSCRIPTION_PRICE_USD === 0) {
    res.status(409).json({ error: "الاشتراكات مجانية؛ لا يمكن إصدار فاتورة اشتراك جديدة." }); return;
  }
  const subInvPostRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_sub_invoice_post", subInvPostRlIp), 30, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const { restaurantId, amount, dueDate, notes } = req.body as Record<string, unknown>;
  const rId = typeof restaurantId === "number" ? restaurantId : parseInt(String(restaurantId), 10);
  if (!Number.isFinite(rId) || rId <= 0) { res.status(400).json({ error: "restaurantId يجب أن يكون رقماً صحيحاً موجباً" }); return; }
  const amt = typeof amount === "number" ? amount : parseInt(String(amount), 10);
  if (!Number.isFinite(amt) || amt <= 0) { res.status(400).json({ error: "المبلغ يجب أن يكون رقماً موجباً" }); return; }
  const dueDateStr = typeof dueDate === "string" ? dueDate.trim() : "";
  if (!dueDateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dueDateStr) || isNaN(Date.parse(dueDateStr))) {
    res.status(400).json({ error: "dueDate يجب أن يكون بصيغة YYYY-MM-DD" }); return;
  }
  const todaySubInv = new Date(); todaySubInv.setHours(0, 0, 0, 0);
  if (new Date(dueDateStr) < todaySubInv) {
    res.status(400).json({ error: "تاريخ الاستحقاق يجب أن يكون اليوم أو في المستقبل" }); return;
  }
  const notesStr = typeof notes === "string" ? notes.trim().slice(0, 500) : undefined;
  // Allow admin to create a paid invoice directly (sets paidAt to now)
  const rawStatus = typeof (req.body as Record<string, unknown>).status === "string" ? (req.body as Record<string, unknown>).status as string : null;
  const invoiceStatus = rawStatus === "paid" ? "paid" : rawStatus === "cancelled" ? "cancelled" : "pending";
  const paidAtValue = invoiceStatus === "paid" ? new Date() : null;

  const [restaurant] = await db
    .select({ id: restaurantsTable.id, name: restaurantsTable.name })
    .from(restaurantsTable)
    .where(and(eq(restaurantsTable.id, rId), isNull(restaurantsTable.deletedAt)))
    .limit(1);
  if (!restaurant) { res.status(404).json({ error: "المطعم غير موجود" }); return; }
  // Guard: reject if an open (pending) invoice already exists for this restaurant
  if (invoiceStatus === "pending") {
    const [existingPending] = await db
      .select({ id: subscriptionInvoicesTable.id })
      .from(subscriptionInvoicesTable)
      .where(and(eq(subscriptionInvoicesTable.restaurantId, rId), eq(subscriptionInvoicesTable.status, "pending")))
      .limit(1);
    if (existingPending) {
      res.status(409).json({ error: "يوجد بالفعل فاتورة اشتراك مفتوحة لهذه المنشأة. يرجى سداد أو إلغاء الفاتورة الحالية أولاً." });
      return;
    }
  }
  const [created] = await db
    .insert(subscriptionInvoicesTable)
    .values({ restaurantId: rId, amount: amt, dueDate: dueDateStr, notes: notesStr, status: invoiceStatus, ...(paidAtValue ? { paidAt: paidAtValue } : {}) })
    .returning();
  await Promise.all([
    logAudit(req, "create_subscription_invoice", { targetType: "invoice", targetId: created.id, targetName: restaurant.name, details: `إنشاء فاتورة اشتراك يدوياً — $${amt} USD — تاريخ الاستحقاق ${dueDateStr}` }),
    invoiceStatus === "pending"
      ? db.insert(branchMessagesTable).values({
          restaurantId: rId,
          subject: "فاتورة اشتراك جديدة 📄",
          body: `مرحباً،\n\nتم إصدار فاتورة اشتراك جديدة لمنشأتك «${restaurant.name}».\n\nالمبلغ: $${amt} USD\nتاريخ الاستحقاق: ${dueDateStr}\n\nيرجى سداد المبلغ في الموعد المحدد. شكراً لثقتك بنا.`,
          isRead: false,
        })
      : Promise.resolve(),
  ]);
  res.status(201).json({
    id: created.id,
    restaurantId: created.restaurantId,
    restaurantName: restaurant.name,
    ownerName: null,
    ownerEmail: null,
    amount: created.amount,
    status: created.status,
    dueDate: created.dueDate,
    paidAt: created.paidAt instanceof Date ? created.paidAt.toISOString() : (created.paidAt ?? null),
    notes: created.notes ?? null, // eslint-disable-line @typescript-eslint/no-unnecessary-condition
    createdAt: created.createdAt instanceof Date ? created.createdAt.toISOString() : created.createdAt,
  });
});

/* ── Update subscription invoice status (paid / cancelled) ── */
router.patch("/admin/subscription-invoices/:invoiceId", requireAdmin(["super_admin", "finance_manager"]), async (req, res): Promise<void> => {
  const subInvPatchRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_sub_invoice_patch", subInvPatchRlIp), 30, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const invoiceId = parseInt(String(req.params.invoiceId), 10);
  if (isNaN(invoiceId) || invoiceId <= 0) { res.status(400).json({ error: "معرّف الفاتورة غير صالح" }); return; }

  const { status: newStatus, paidAt: rawPaidAt, notes: rawNotes, amount: rawAmountField, expectedAmount } = req.body as Record<string, unknown>;
  if (expectedAmount !== undefined && (typeof expectedAmount !== "number" || !Number.isFinite(expectedAmount) || expectedAmount < 0)) {
    res.status(400).json({ error: "Invalid expected amount" }); return;
  }
  const validStatusValues = ["paid", "cancelled", "pending"];
  if (typeof newStatus !== "string" || !validStatusValues.includes(newStatus)) {
    res.status(400).json({ error: `status يجب أن يكون أحد: ${validStatusValues.join(", ")}` }); return;
  }

  // Optional amount update
  const newAmount = typeof rawAmountField === "number" ? rawAmountField : (typeof rawAmountField === "string" ? parseInt(rawAmountField, 10) : undefined);
  if (newAmount !== undefined && (!Number.isFinite(newAmount) || newAmount <= 0)) {
    res.status(400).json({ error: "المبلغ يجب أن يكون رقماً موجباً" }); return;
  }

  const [inv] = await db
    .select({ id: subscriptionInvoicesTable.id, status: subscriptionInvoicesTable.status, restaurantId: subscriptionInvoicesTable.restaurantId, amount: subscriptionInvoicesTable.amount, discount: subscriptionInvoicesTable.discount, dueDate: subscriptionInvoicesTable.dueDate })
    .from(subscriptionInvoicesTable)
    .where(eq(subscriptionInvoicesTable.id, invoiceId))
    .limit(1);
  if (!inv) { res.status(404).json({ error: "الفاتورة غير موجودة" }); return; }
  const [usagePeriod] = await db.select({ id: monthlyBillingInvoicesTable.invoiceId }).from(monthlyBillingInvoicesTable)
    .where(eq(monthlyBillingInvoicesTable.invoiceId, invoiceId));
  if ((inv.discount || usagePeriod || DAILY_SUBSCRIPTION_PRICE_USD === 0) && newAmount !== undefined && newAmount !== inv.amount) {
    res.status(409).json({ error: "لا يمكن تعديل مبلغ فاتورة الاستخدام المحسوب آليًا" }); return;
  }
  if (inv.status !== "pending" || newStatus === "pending") { res.status(409).json({ error: "يمكن تسوية الفواتير المعلقة فقط" }); return; }

  let paidAtValue: string | null = null;
  if (newStatus === "paid") {
    const [branch] = await db.select().from(restaurantsTable).where(eq(restaurantsTable.id, inv.restaurantId)).limit(1);
    if (!branch) { res.status(404).json({ error: "الفرع غير موجود" }); return; }
    const attachmentsError = usagePeriod ? null : await subscriptionRequirementsError(branch);
    if (attachmentsError) { res.status(400).json({ error: attachmentsError }); return; }
    if (typeof rawPaidAt === "string" && rawPaidAt.trim()) {
      const parsedPaidAt = new Date(rawPaidAt.trim());
      if (isNaN(parsedPaidAt.getTime())) {
        res.status(400).json({ error: "paidAt يجب أن يكون تاريخاً صالحاً" }); return;
      }
      paidAtValue = parsedPaidAt.toISOString();
    } else {
      paidAtValue = new Date().toISOString();
    }
  }
  const notesValue = typeof rawNotes === "string" ? rawNotes.trim() || null : undefined;

  const updates: Record<string, unknown> = { status: newStatus, paidAt: paidAtValue };
  if (notesValue !== undefined) updates.notes = notesValue;
  if (newAmount !== undefined) updates.amount = newAmount;

  const [updated] = await db
    .update(subscriptionInvoicesTable)
    .set(updates)
    .where(and(pendingInvoiceUpdate(subscriptionInvoicesTable, invoiceId, newStatus, expectedAmount as number | undefined),
      newAmount !== undefined && newAmount !== inv.amount ? isNull(subscriptionInvoicesTable.discount) : undefined))
    .returning();
  if (!updated) { res.status(409).json({ error: "تغيّرت حالة الفاتورة أو مبلغها؛ راجع الفاتورة وحاول مجدداً", code: "INVOICE_CHANGED" }); return; }

  const [restaurant] = await db.select({ name: restaurantsTable.name, subscriptionStatus: restaurantsTable.subscriptionStatus }).from(restaurantsTable).where(eq(restaurantsTable.id, inv.restaurantId)).limit(1);

  // When marking paid, reactivate an expired/inactive restaurant subscription
  if (newStatus === "paid" && !usagePeriod && restaurant && restaurant.subscriptionStatus !== "active") {
    await db.update(restaurantsTable).set({
      subscriptionStatus: "active",
      subscriptionEndsAt: lastOfCurrentMonth(),
      updatedAt: new Date(),
    }).where(eq(restaurantsTable.id, inv.restaurantId));
  }

  await Promise.all([
    logAudit(req, "update_subscription_invoice_status", {
      targetType: "invoice",
      targetId: invoiceId,
      targetName: restaurant?.name ?? String(inv.restaurantId),
      details: `تغيير حالة فاتورة الاشتراك من "${inv.status}" إلى "${newStatus}"${newStatus === "paid" && restaurant?.subscriptionStatus !== "active" ? " — تم تفعيل الاشتراك" : ""}`,
    }),
    newStatus === "paid" && restaurant?.name
      ? db.insert(branchMessagesTable).values({
          restaurantId: inv.restaurantId,
          subject: "تم استلام دفعة الاشتراك ✅",
          body: `مرحباً،\n\nتم تسجيل سداد فاتورة الاشتراك لمنشأتك «${restaurant.name}» بنجاح.\n\nالمبلغ: ${invoiceAmount(updated).toFixed(2)} USD\nتاريخ السداد: ${paidAtValue?.slice(0, 10) ?? new Date().toISOString().slice(0, 10)}\n\nشكراً لثقتك بنا.`,
          isRead: false,
        })
      : Promise.resolve(),
  ]);

  res.json({
    ...updated,
    amount: invoiceAmount(updated),
    discount: updated.discount ?? undefined,
    restaurantName: restaurant?.name ?? null,
    dueDate: (updated.dueDate as unknown) instanceof Date ? (updated.dueDate as unknown as Date).toISOString().slice(0, 10) : updated.dueDate,
    paidAt: (updated.paidAt as unknown) instanceof Date ? (updated.paidAt as unknown as Date).toISOString() : updated.paidAt,
    createdAt: updated.createdAt instanceof Date ? updated.createdAt.toISOString() : updated.createdAt,
  });
});

/* ── Cancel / delete a subscription invoice ── */
router.delete("/admin/subscription-invoices/:invoiceId", requireAdmin(["super_admin", "finance_manager"]), async (req, res): Promise<void> => {
  const subInvDelRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_sub_invoice_delete", subInvDelRlIp), 15, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const invoiceId = parseInt(String(req.params.invoiceId), 10);
  if (isNaN(invoiceId) || invoiceId <= 0) { res.status(400).json({ error: "معرّف الفاتورة غير صالح" }); return; }
  const [inv] = await db
    .select({ id: subscriptionInvoicesTable.id, status: subscriptionInvoicesTable.status, restaurantId: subscriptionInvoicesTable.restaurantId })
    .from(subscriptionInvoicesTable)
    .where(eq(subscriptionInvoicesTable.id, invoiceId))
    .limit(1);
  if (!inv) { res.status(404).json({ error: "الفاتورة غير موجودة" }); return; }
  if (inv.status === "paid") { res.status(409).json({ error: "لا يمكن حذف فاتورة مدفوعة" }); return; }
  const [restaurant] = await db.select({ name: restaurantsTable.name }).from(restaurantsTable).where(eq(restaurantsTable.id, inv.restaurantId)).limit(1);
  await db.delete(subscriptionInvoicesTable).where(eq(subscriptionInvoicesTable.id, invoiceId));
  await logAudit(req, "delete_subscription_invoice", { targetType: "invoice", targetId: invoiceId, targetName: restaurant?.name ?? String(inv.restaurantId), details: `حذف فاتورة اشتراك (${inv.status})` });
  res.status(204).end();
});

/* ── Monthly statistics (signups + revenue) for past 12 months or a specific year ── */
router.get("/admin/statistics/monthly", requireAdmin(["super_admin", "finance_manager"]), async (req, res): Promise<void> => {
  const statsRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_statistics_monthly", statsRlIp), 30, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const rawYear = req.query.year ? parseInt(String(req.query.year), 10) : null;
  if (rawYear !== null && (!Number.isFinite(rawYear) || rawYear < 2000 || rawYear > 2100)) {
    res.status(400).json({ error: "year يجب أن يكون سنة ميلادية صحيحة بين 2000 و2100" }); return;
  }
  // When year is given: all 12 months of that calendar year.
  // When year is omitted: rolling window of the current month plus the 11 preceding months.
  const signupFilter = rawYear !== null
    ? sql`EXTRACT(YEAR FROM ${restaurantsTable.createdAt}) = ${rawYear}`
    : sql`DATE_TRUNC('month', ${restaurantsTable.createdAt}) >= DATE_TRUNC('month', NOW()) - INTERVAL '11 months'`;
  const subInvFilter = rawYear !== null
    ? sql`${subscriptionInvoicesTable.paidAt} IS NOT NULL AND EXTRACT(YEAR FROM ${subscriptionInvoicesTable.paidAt}) = ${rawYear}`
    : sql`DATE_TRUNC('month', ${subscriptionInvoicesTable.paidAt}) >= DATE_TRUNC('month', NOW()) - INTERVAL '11 months'`;
  const adInvFilter = rawYear !== null
    ? sql`${adInvoicesTable.paidAt} IS NOT NULL AND EXTRACT(YEAR FROM ${adInvoicesTable.paidAt}) = ${rawYear}`
    : sql`DATE_TRUNC('month', ${adInvoicesTable.paidAt}) >= DATE_TRUNC('month', NOW()) - INTERVAL '11 months'`;

  const [signupRows, subRevenueRows, adRevenueRows] = await Promise.all([
    db.select({
      month: sql<string>`TO_CHAR(DATE_TRUNC('month', ${restaurantsTable.createdAt}), 'YYYY-MM')`,
      count: count(),
    })
    .from(restaurantsTable)
    .where(and(isNull(restaurantsTable.deletedAt), signupFilter))
    .groupBy(sql`DATE_TRUNC('month', ${restaurantsTable.createdAt})`)
    .orderBy(sql`DATE_TRUNC('month', ${restaurantsTable.createdAt})`),

    db.select({
      month: sql<string>`TO_CHAR(DATE_TRUNC('month', ${subscriptionInvoicesTable.paidAt}), 'YYYY-MM')`,
      revenue: sql<string>`COALESCE(SUM(${effectiveInvoiceAmount(subscriptionInvoicesTable)}), 0)`,
    })
    .from(subscriptionInvoicesTable)
    .where(and(eq(subscriptionInvoicesTable.status, "paid"), subInvFilter))
    .groupBy(sql`DATE_TRUNC('month', ${subscriptionInvoicesTable.paidAt})`)
    .orderBy(sql`DATE_TRUNC('month', ${subscriptionInvoicesTable.paidAt})`),

    db.select({
      month: sql<string>`TO_CHAR(DATE_TRUNC('month', ${adInvoicesTable.paidAt}), 'YYYY-MM')`,
      revenue: sql<string>`COALESCE(SUM(${effectiveInvoiceAmount(adInvoicesTable)}), 0)`,
    })
    .from(adInvoicesTable)
    .where(and(eq(adInvoicesTable.status, "paid"), adInvFilter))
    .groupBy(sql`DATE_TRUNC('month', ${adInvoicesTable.paidAt})`)
    .orderBy(sql`DATE_TRUNC('month', ${adInvoicesTable.paidAt})`),
  ]);

  // Build a merged month map with separate subscription + ad revenue breakdown
  const monthMap = new Map<string, { month: string; signups: number; subscriptionRevenue: number; adRevenue: number }>();
  for (const r of signupRows) {
    monthMap.set(r.month, { month: r.month, signups: Number(r.count), subscriptionRevenue: 0, adRevenue: 0 });
  }
  for (const r of subRevenueRows) {
    const ent = monthMap.get(r.month);
    if (ent) { ent.subscriptionRevenue += Number(r.revenue); }
    else { monthMap.set(r.month, { month: r.month, signups: 0, subscriptionRevenue: Number(r.revenue), adRevenue: 0 }); }
  }
  for (const r of adRevenueRows) {
    const ent = monthMap.get(r.month);
    if (ent) { ent.adRevenue += Number(r.revenue); }
    else { monthMap.set(r.month, { month: r.month, signups: 0, subscriptionRevenue: 0, adRevenue: Number(r.revenue) }); }
  }

  // Ensure all 12 months in the window are represented even if they have no data
  if (rawYear !== null) {
    // Fill all 12 months of the requested calendar year
    for (let m = 1; m <= 12; m++) {
      const key = `${rawYear}-${String(m).padStart(2, "0")}`;
      if (!monthMap.has(key)) monthMap.set(key, { month: key, signups: 0, subscriptionRevenue: 0, adRevenue: 0 });
    }
  } else {
    for (let i = 11; i >= 0; i--) {
      const d = new Date();
      d.setMonth(d.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      if (!monthMap.has(key)) monthMap.set(key, { month: key, signups: 0, subscriptionRevenue: 0, adRevenue: 0 });
    }
  }

  const months = Array.from(monthMap.values()).map((m) => ({
    ...m,
    revenue: m.subscriptionRevenue + m.adRevenue,
  })).sort((a, b) => a.month.localeCompare(b.month));
  res.json({ months });
});

router.get("/admin/export/owners", requireAdmin(["super_admin"]), async (req, res): Promise<void> => {
  const ownExpRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_export_owners", ownExpRlIp), 10, 60_000)) { res.status(429).json({ error: "طلبات التصدير كثيرة جداً — انتظر دقيقة" }); return; }
  const rows = await db
    .select({
      id: ownerAccountsTable.id,
      name: ownerAccountsTable.name,
      email: ownerAccountsTable.email,
      phone: ownerAccountsTable.phone,
      commercialRegNumber: ownerAccountsTable.commercialRegNumber,
      isActive: ownerAccountsTable.isActive,
      restaurantCount: count(restaurantsTable.id),
      totalRevenuePaid: sql<string>`COALESCE((
        SELECT SUM(${effectiveInvoiceAmount(subscriptionInvoicesTable)})
        FROM ${subscriptionInvoicesTable}
        INNER JOIN ${restaurantsTable} ON ${restaurantsTable.id} = ${subscriptionInvoicesTable.restaurantId}
        WHERE ${restaurantsTable.ownerAccountId} = ${ownerAccountsTable.id} AND ${subscriptionInvoicesTable.status} = 'paid'
      ), 0)`,
      createdAt: ownerAccountsTable.createdAt,
    })
    .from(ownerAccountsTable)
    .leftJoin(restaurantsTable, and(eq(restaurantsTable.ownerAccountId, ownerAccountsTable.id), isNull(restaurantsTable.deletedAt)))
    .groupBy(ownerAccountsTable.id)
    .orderBy(desc(ownerAccountsTable.id))
    .limit(10_000);
  const headers = ["id", "name", "email", "phone", "isActive", "restaurantCount", "totalRevenuePaid", "createdAt", "commercialRegNumber"] as const;
  sendAdminCsv(res, "owners", adminCsv(headers, rows, {
    identifiers: ["phone", "commercialRegNumber"],
    numeric: ["totalRevenuePaid"],
    verbatim: ["email"],
  }));
});

router.get("/admin/export/invoices", requireAdmin(["super_admin", "finance_manager"]), async (req, res): Promise<void> => {
  const invExpRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_export_invoices", invExpRlIp), 10, 60_000)) { res.status(429).json({ error: "طلبات التصدير كثيرة جداً — انتظر دقيقة" }); return; }
  // Optional filters
  const filterStatusRaw = typeof req.query.status === "string" ? req.query.status.trim() : null;
  const filterStatus = filterStatusRaw && ["pending", "paid", "cancelled"].includes(filterStatusRaw) ? filterStatusRaw as "pending" | "paid" | "cancelled" : null;
  const filterOverdue = filterStatusRaw === "overdue";
  const isValidDateExp = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !s.startsWith("0000")
    && Number.isFinite(Date.parse(s)) && toDateOnly(new Date(s)) === s;
  const rawDateFromExp = typeof req.query.dateFrom === "string" ? req.query.dateFrom.trim() : "";
  const rawDateToExp   = typeof req.query.dateTo   === "string" ? req.query.dateTo.trim()   : "";
  if (rawDateFromExp && !isValidDateExp(rawDateFromExp)) { res.status(400).json({ error: "dateFrom يجب أن يكون بصيغة YYYY-MM-DD" }); return; }
  if (rawDateToExp   && !isValidDateExp(rawDateToExp))   { res.status(400).json({ error: "dateTo يجب أن يكون بصيغة YYYY-MM-DD" });   return; }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const subConds: any[] = [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const adConds: any[] = [];
  if (filterOverdue) {
    const overdueExportToday = new Date().toISOString().slice(0, 10);
    subConds.push(and(eq(subscriptionInvoicesTable.status, "pending"), sql`${subscriptionInvoicesTable.dueDate} < ${overdueExportToday}::date`));
    adConds.push(and(eq(adInvoicesTable.status, "pending"), sql`${adInvoicesTable.dueDate} < ${overdueExportToday}::date`));
  } else if (filterStatus) {
    subConds.push(eq(subscriptionInvoicesTable.status, filterStatus));
    adConds.push(eq(adInvoicesTable.status, filterStatus));
  }
  if (rawDateFromExp) { subConds.push(sql`${subscriptionInvoicesTable.dueDate} >= ${rawDateFromExp}::date`); adConds.push(sql`${adInvoicesTable.dueDate} >= ${rawDateFromExp}::date`); }
  if (rawDateToExp)   { subConds.push(sql`${subscriptionInvoicesTable.dueDate} < (${rawDateToExp}::date + interval '1 day')`); adConds.push(sql`${adInvoicesTable.dueDate} < (${rawDateToExp}::date + interval '1 day')`); }

  const [subRows, adRows] = await Promise.all([
    db.select({
      type: sql<"subscription">`'subscription'`,
      id: subscriptionInvoicesTable.id,
      restaurantId: subscriptionInvoicesTable.restaurantId,
      restaurantName: restaurantsTable.name,
      restaurantNameEn: restaurantsTable.nameEn,
      ownerName: ownerAccountsTable.name,
      ownerEmail: ownerAccountsTable.email,
      amount: effectiveInvoiceAmount(subscriptionInvoicesTable),
      discount: subscriptionInvoicesTable.discount,
      status: subscriptionInvoicesTable.status,
      dueDate: subscriptionInvoicesTable.dueDate,
      paidAt: subscriptionInvoicesTable.paidAt,
      notes: subscriptionInvoicesTable.notes,
      createdAt: subscriptionInvoicesTable.createdAt,
    })
    .from(subscriptionInvoicesTable)
    .leftJoin(restaurantsTable, eq(restaurantsTable.id, subscriptionInvoicesTable.restaurantId))
    .leftJoin(ownerAccountsTable, eq(ownerAccountsTable.id, restaurantsTable.ownerAccountId))
    .where(subConds.length > 0 ? and(...subConds) : undefined)
    .orderBy(desc(subscriptionInvoicesTable.createdAt))
    .limit(5000),
    db.select({
      type: sql<"ad">`'ad'`,
      id: adInvoicesTable.id,
      restaurantId: adInvoicesTable.restaurantId,
      restaurantName: restaurantsTable.name,
      restaurantNameEn: restaurantsTable.nameEn,
      ownerName: ownerAccountsTable.name,
      ownerEmail: ownerAccountsTable.email,
      amount: effectiveInvoiceAmount(adInvoicesTable),
      discount: adInvoicesTable.discount,
      status: adInvoicesTable.status,
      dueDate: adInvoicesTable.dueDate,
      paidAt: adInvoicesTable.paidAt,
      notes: adInvoicesTable.notes,
      createdAt: adInvoicesTable.createdAt,
    })
    .from(adInvoicesTable)
    .leftJoin(restaurantsTable, eq(restaurantsTable.id, adInvoicesTable.restaurantId))
    .leftJoin(ownerAccountsTable, eq(ownerAccountsTable.id, restaurantsTable.ownerAccountId))
    .where(adConds.length > 0 ? and(...adConds) : undefined)
    .orderBy(desc(adInvoicesTable.createdAt))
    .limit(5000),
  ]);

  const rows = [...subRows, ...adRows].sort((a, b) => {
    const aT = a.createdAt instanceof Date ? a.createdAt.getTime() : 0;
    const bT = b.createdAt instanceof Date ? b.createdAt.getTime() : 0;
    return bT - aT;
  });

  const headers = ["type", "id", "restaurantId", "restaurantName", "ownerName", "ownerEmail", "amount", "status", "dueDate", "paidAt", "notes", "createdAt", "invoiceNumber", "currency", "restaurantNameEn", "subtotal", "discountMethod", "discountValue", "discountDeducted"] as const;
  sendAdminCsv(res, "invoices", adminCsv(headers, rows.map((row) => ({
    ...row,
    invoiceNumber: `SM-${row.type === "subscription" ? "SUB" : "AD"}-${String(row.id).padStart(6, "0")}`,
    currency: "USD",
    subtotal: row.discount?.subtotal ?? row.amount,
    discountMethod: row.discount?.method,
    discountValue: row.discount?.value,
    discountDeducted: row.discount?.deducted,
  })), { verbatim: ["ownerEmail"] }));
});

/* ── City management ── */

router.get("/admin/cities", requireAdmin(), async (req, res): Promise<void> => {
  const citiesRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_cities_list", citiesRlIp), 120, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const rawLimit  = parseInt(String(req.query.limit  ?? "200"), 10);
  const rawOffset = parseInt(String(req.query.offset ?? "0"),   10);
  const limit  = Number.isFinite(rawLimit)  && rawLimit  > 0 ? Math.min(rawLimit, 1000) : 200;
  const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;
  const searchRaw = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const isActiveFilter = req.query.isActive === "true" ? true : req.query.isActive === "false" ? false : null;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const conds: any[] = [];
  if (searchRaw) {
    const q = `%${searchRaw.replace(/[%_\\]/g, "\\$&")}%`;
    conds.push(sql`(${citiesTable.nameAr} ILIKE ${q} ESCAPE '\\' OR ${citiesTable.nameEn} ILIKE ${q} ESCAPE '\\')`);
  }
  if (isActiveFilter !== null) conds.push(eq(citiesTable.isActive, isActiveFilter as unknown as boolean));
  const whereClause = conds.length > 0 ? and(...conds) : undefined;

  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: citiesTable.id,
        nameAr: citiesTable.nameAr,
        nameEn: citiesTable.nameEn,
        isActive: citiesTable.isActive,
        restaurantCount: sql<number>`count(case when ${restaurantsTable.id} is not null and ${restaurantsTable.approvalStatus} = 'approved' and ${restaurantsTable.subscriptionStatus} = 'active' then 1 end)`,
      })
      .from(citiesTable)
      .leftJoin(restaurantsTable, and(eq(restaurantsTable.cityId, citiesTable.id), isNull(restaurantsTable.deletedAt)))
      .where(whereClause)
      .groupBy(citiesTable.id)
      .orderBy(asc(citiesTable.nameAr))
      .limit(limit)
      .offset(offset),
    db.select({ total: count() }).from(citiesTable).where(whereClause),
  ]);
  res.setHeader("X-Total-Count", String(total));
  res.json(rows.map(r => ({ ...r, restaurantCount: Number(r.restaurantCount ?? 0) })));
});

router.post("/admin/cities", requireAdmin(["super_admin"]), async (req, res): Promise<void> => {
  const citiesPostRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_cities_post", citiesPostRlIp), 30, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const nameAr = typeof req.body.nameAr === "string" ? req.body.nameAr.trim() : "";
  const nameEn = typeof req.body.nameEn === "string" ? req.body.nameEn.trim() : "";
  const countryId = Number(req.body.countryId);
  if (!Number.isInteger(countryId) || countryId <= 0) { res.status(400).json({ error: "countryId مطلوب" }); return; }
  if (!nameAr || nameAr.length > 100) { res.status(400).json({ error: "nameAr مطلوب ولا يتجاوز 100 حرف" }); return; }
  if (!nameEn || nameEn.length > 100) { res.status(400).json({ error: "nameEn مطلوب ولا يتجاوز 100 حرف" }); return; }
  // Check for duplicate city name
  const [existingCity] = await db.select({ id: citiesTable.id }).from(citiesTable)
    .where(sql`LOWER(${citiesTable.nameAr}) = LOWER(${nameAr}) OR LOWER(${citiesTable.nameEn}) = LOWER(${nameEn})`)
    .limit(1);
  if (existingCity) { res.status(409).json({ error: "مدينة بهذا الاسم موجودة مسبقاً" }); return; }
  const [city] = await db.insert(citiesTable).values({ countryId, nameAr, nameEn }).returning();
  await logAudit(req, "create_city", { targetType: "city", targetId: city.id, targetName: nameAr, details: `إضافة مدينة: ${nameAr} / ${nameEn}` });
  res.status(201).json({ ...city, restaurantCount: 0 });
});

router.patch("/admin/cities/:cityId", requireAdmin(["super_admin"]), async (req, res): Promise<void> => {
  const cityPatchRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_cities_patch", cityPatchRlIp), 30, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const cityId = parseInt(String(req.params.cityId), 10);
  if (!Number.isInteger(cityId) || cityId <= 0) { res.status(400).json({ error: "معرّف المدينة غير صالح" }); return; }
  const updates: Record<string, unknown> = {};
  if (req.body.countryId !== undefined) {
    const countryId = Number(req.body.countryId);
    if (!Number.isInteger(countryId) || countryId <= 0) { res.status(400).json({ error: "countryId غير صالح" }); return; }
    updates.countryId = countryId;
  }
  if (typeof req.body.nameAr === "string") {
    const v = req.body.nameAr.trim();
    if (!v || v.length > 100) { res.status(400).json({ error: "nameAr لا يتجاوز 100 حرف" }); return; }
    updates.nameAr = v;
  }
  if (typeof req.body.nameEn === "string") {
    const v = req.body.nameEn.trim();
    if (!v || v.length > 100) { res.status(400).json({ error: "nameEn لا يتجاوز 100 حرف" }); return; }
    updates.nameEn = v;
  }
  if (typeof req.body.isActive === "boolean") updates.isActive = req.body.isActive;
  if (Object.keys(updates).length === 0) { res.status(400).json({ error: "لا توجد حقول للتحديث" }); return; }

  // Check for duplicate nameAr/nameEn (excluding current city)
  if (updates.nameAr || updates.nameEn) {
    const dupConditions = [];
    if (updates.nameAr) dupConditions.push(sql`LOWER(${citiesTable.nameAr}) = LOWER(${updates.nameAr as string})`);
    if (updates.nameEn) dupConditions.push(sql`LOWER(${citiesTable.nameEn}) = LOWER(${updates.nameEn as string})`);
    const [dup] = await db.select({ id: citiesTable.id })
      .from(citiesTable)
      .where(and(or(...dupConditions), ne(citiesTable.id, cityId)))
      .limit(1);
    if (dup) { res.status(409).json({ error: "يوجد مدينة بنفس الاسم مسبقاً" }); return; }
  }

  const [city] = await db.update(citiesTable).set(updates).where(eq(citiesTable.id, cityId)).returning();
  if (!city) { res.status(404).json({ error: "المدينة غير موجودة" }); return; }
  await logAudit(req, "update_city", { targetType: "city", targetId: cityId, targetName: city.nameAr, details: JSON.stringify(updates) });
  // Fetch restaurantCount to keep response consistent with GET /admin/cities
  const [{ cnt }] = await db.select({ cnt: count() }).from(restaurantsTable).where(and(eq(restaurantsTable.cityId, cityId), isNull(restaurantsTable.deletedAt)));
  res.json({ ...city, restaurantCount: Number(cnt ?? 0) });
});

router.delete("/admin/cities/:cityId", requireAdmin(["super_admin"]), async (req, res): Promise<void> => {
  const cityDelRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_cities_delete", cityDelRlIp), 15, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const cityId = parseInt(String(req.params.cityId), 10);
  if (!Number.isInteger(cityId) || cityId <= 0) { res.status(400).json({ error: "معرّف المدينة غير صالح" }); return; }
  // Prevent deletion if ANY restaurants (active or archived) reference this city
  const [ref] = await db.select({ id: restaurantsTable.id }).from(restaurantsTable).where(eq(restaurantsTable.cityId, cityId)).limit(1);
  if (ref) { res.status(409).json({ error: "لا يمكن حذف المدينة لوجود فروع مرتبطة بها. عطّل المدينة بدلاً من ذلك." }); return; }
  const [city] = await db.delete(citiesTable).where(eq(citiesTable.id, cityId)).returning();
  if (!city) { res.status(404).json({ error: "المدينة غير موجودة" }); return; }
  await logAudit(req, "delete_city", { targetType: "city", targetId: cityId, targetName: city.nameAr, details: "حذف مدينة" });
  res.json({ ok: true });
});

/* ── Platform company settings ── */

async function getOrCreateCompanySettings() {
  const [existing] = await db
    .select()
    .from(companySettingsTable)
    .orderBy(desc(companySettingsTable.updatedAt), desc(companySettingsTable.id))
    .limit(1);
  if (existing) return existing;
  const [created] = await db.insert(companySettingsTable).values({ companyName: "سيت منيو" }).returning();
  return created;
}

router.get("/admin/company-settings", requireAdmin(["super_admin"]), async (req, res): Promise<void> => {
  const settingsRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_company_settings_get", settingsRlIp), 60, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const settings = await getOrCreateCompanySettings();
  res.json(serializeCompanySettings(settings));
});

router.patch("/admin/company-settings", requireAdmin(["super_admin"]), async (req, res): Promise<void> => {
  const settingsRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_company_settings_patch", settingsRlIp), 20, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }

  const parsed = UpdateAdminCompanySettingsBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "بيانات الشركة المدخلة غير صالحة" }); return; }

  const raw = parsed.data as Record<string, unknown>;
  const updates: Partial<typeof companySettingsTable.$inferInsert> = { updatedAt: new Date() };
  const fieldNames = [
    "companyName", "legalName", "commercialRegNumber", "vatNumber",
    "generalEmail", "technicalEmail", "billingEmail", "phone", "whatsapp",
    "website", "address", "city", "googleMapsUrl", "latitude", "longitude",
    "registrationAgreementVersion", "registrationAgreementText",
  ] as const;

  for (const field of fieldNames) {
    if (!(field in raw)) continue;
    const value = cleanOptionalString(raw[field]);
    if (value !== undefined) (updates as Record<string, unknown>)[field] = value;
  }

  if ("companyName" in raw && typeof updates.companyName !== "string") {
    res.status(400).json({ error: "اسم الشركة مطلوب" }); return;
  }
  const current = await getOrCreateCompanySettings();
  if ("registrationAgreementVersion" in raw) {
    if (typeof updates.registrationAgreementVersion !== "string" || !/^[A-Za-z0-9._-]{1,30}$/.test(updates.registrationAgreementVersion)) {
      res.status(400).json({ error: "إصدار اتفاقية التسجيل يجب أن يحتوي على أحرف أو أرقام أو . أو _ أو -" }); return;
    }
  }
  if ("registrationAgreementText" in raw && typeof updates.registrationAgreementText !== "string") {
    res.status(400).json({ error: "نص اتفاقية التسجيل مطلوب" }); return;
  }
  const agreementTextChanged =
    typeof updates.registrationAgreementText === "string" &&
    updates.registrationAgreementText !== current.registrationAgreementText;
  if (
    agreementTextChanged &&
    (typeof updates.registrationAgreementVersion !== "string" ||
      updates.registrationAgreementVersion === current.registrationAgreementVersion)
  ) {
    res.status(400).json({ error: "عند تعديل نص اتفاقية التسجيل يجب إدخال إصدار جديد ومختلف" }); return;
  }
  for (const field of ["website", "googleMapsUrl"] as const) {
    const value = updates[field];
    if (typeof value === "string" && !isSecureUrl(value)) {
      res.status(400).json({ error: "روابط الموقع والخريطة يجب أن تبدأ بـ https://" }); return;
    }
  }
  for (const [field, min, max] of [["latitude", -90, 90], ["longitude", -180, 180]] as const) {
    const value = updates[field];
    if (typeof value === "string") {
      const coordinate = Number(value);
      if (!Number.isFinite(coordinate) || coordinate < min || coordinate > max) {
        res.status(400).json({ error: field === "latitude" ? "خط العرض غير صالح" : "خط الطول غير صالح" }); return;
      }
      (updates as Record<string, unknown>)[field] = String(coordinate);
    }
  }

  if (Object.keys(updates).length === 1) {
    res.status(400).json({ error: "لم يتم توفير أي بيانات للتحديث" }); return;
  }

  let updated: typeof companySettingsTable.$inferSelect;
  try {
    updated = await db.transaction(async (tx) => {
      const [lockedCurrent] = await tx
        .select()
        .from(companySettingsTable)
        .where(eq(companySettingsTable.id, current.id))
        .limit(1)
        .for("update");
      if (!lockedCurrent) throw new Error("Company settings not found");
      await backfillRegistrationAgreementHistory(tx);
      await assertRegistrationAgreementVersionMapping(
        tx,
        lockedCurrent.registrationAgreementVersion,
        lockedCurrent.registrationAgreementText,
      );

      const nextAgreementVersion =
        typeof updates.registrationAgreementVersion === "string"
          ? updates.registrationAgreementVersion
          : lockedCurrent.registrationAgreementVersion;
      const nextAgreementText =
        typeof updates.registrationAgreementText === "string"
          ? updates.registrationAgreementText
          : lockedCurrent.registrationAgreementText;
      const agreementTextChanged = nextAgreementText !== lockedCurrent.registrationAgreementText;
      const agreementVersionChanged = nextAgreementVersion !== lockedCurrent.registrationAgreementVersion;
      if (agreementTextChanged && !agreementVersionChanged) {
        throw new RegistrationAgreementHistoryConflictError();
      }

      if (agreementTextChanged || agreementVersionChanged) {
        await assertRegistrationAgreementVersionMapping(tx, nextAgreementVersion, nextAgreementText);
      }

      const [saved] = await tx
        .update(companySettingsTable)
        .set(updates)
        .where(eq(companySettingsTable.id, lockedCurrent.id))
        .returning();
      return saved;
    });
  } catch (error) {
    if (error instanceof RegistrationAgreementHistoryConflictError) {
      res.status(400).json({ error: "لا يمكن ربط إصدار اتفاقية التسجيل بنص مختلف عن النص المحفوظ له" });
      return;
    }
    throw error;
  }
  await logAudit(req, "company_settings_update", {
    targetType: "company_settings",
    targetId: current.id,
    targetName: updated.companyName,
    details: `Updated fields: ${Object.keys(updates).filter((key) => key !== "updatedAt").join(", ")}`,
  });
  res.json(serializeCompanySettings(updated));
});

/* ── Company agreements ── */

async function verifyAgreementLinks(ownerAccountId: number | null, restaurantId: number | null): Promise<string | null> {
  if (!ownerAccountId && !restaurantId) return "يجب ربط الاتفاقية بمالك أو منشأة واحدة على الأقل";
  if (ownerAccountId) {
    const [owner] = await db.select({ id: ownerAccountsTable.id }).from(ownerAccountsTable)
      .where(eq(ownerAccountsTable.id, ownerAccountId)).limit(1);
    if (!owner) return "حساب المالك المحدد غير موجود";
  }
  if (restaurantId) {
    const [restaurant] = await db.select({ id: restaurantsTable.id, deletedAt: restaurantsTable.deletedAt }).from(restaurantsTable)
      .where(eq(restaurantsTable.id, restaurantId)).limit(1);
    if (!restaurant || restaurant.deletedAt) return "المنشأة المحددة غير موجودة";
  }
  return null;
}

router.get("/admin/agreements", requireAdmin(["super_admin"]), async (req, res): Promise<void> => {
  const agreementsRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_agreements_list", agreementsRlIp), 120, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const parsed = ListAdminAgreementsQueryParams.safeParse(req.query);
  if (!parsed.success) { res.status(400).json({ error: "مرشحات الاتفاقيات غير صالحة" }); return; }

  const conditions: SQL[] = [];
  const { status, ownerAccountId, restaurantId, search } = parsed.data;
  if (status) conditions.push(eq(agreementsTable.status, status));
  if (ownerAccountId) conditions.push(eq(agreementsTable.ownerAccountId, ownerAccountId));
  if (restaurantId) conditions.push(eq(agreementsTable.restaurantId, restaurantId));
  if (search?.trim()) {
    const escapedSearch = search.trim().replace(/[%_\\]/g, "\\$&");
    conditions.push(sql`(${agreementsTable.agreementNumber} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\' OR ${agreementsTable.partyName} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\' OR ${ownerAccountsTable.name} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\' OR ${restaurantsTable.name} ILIKE ${"%" + escapedSearch + "%"} ESCAPE '\\')`);
  }
  conditions.push(registrationAgreementEmailEligibility);

  const rows = await db
    .select({
      agreement: agreementsTable,
      ownerName: ownerAccountsTable.name,
      restaurantName: restaurantsTable.name,
    })
    .from(agreementsTable)
    .leftJoin(ownerAccountsTable, eq(ownerAccountsTable.id, agreementsTable.ownerAccountId))
    .leftJoin(restaurantsTable, eq(restaurantsTable.id, agreementsTable.restaurantId))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(agreementsTable.updatedAt), desc(agreementsTable.id));
  res.json(rows.map((row) => serializeAgreement(row.agreement, row.ownerName, row.restaurantName)));
});

router.post("/admin/agreements", requireAdmin(["super_admin"]), async (req, res): Promise<void> => {
  const agreementsRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_agreements_create", agreementsRlIp), 30, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const parsed = CreateAdminAgreementBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "بيانات الاتفاقية المدخلة غير صالحة" }); return; }
  const data = parsed.data;
  const ownerAccountId = data.ownerAccountId ?? null;
  const restaurantId = data.restaurantId ?? null;
  const linkError = await verifyAgreementLinks(ownerAccountId, restaurantId);
  if (linkError) { res.status(400).json({ error: linkError }); return; }
  if (!data.agreementNumber.trim() || !data.agreementType.trim() || !data.partyName.trim()) {
    res.status(400).json({ error: "رقم الاتفاقية ونوعها واسم الطرف الآخر حقول مطلوبة" }); return;
  }
  if (data.endDate && data.endDate < data.startDate) { res.status(400).json({ error: "تاريخ النهاية لا يمكن أن يسبق تاريخ البداية" }); return; }
  if (data.documentUrl && !isSecureUrl(data.documentUrl)) { res.status(400).json({ error: "رابط مستند الاتفاقية يجب أن يبدأ بـ https://" }); return; }

  const agreementNumber = data.agreementNumber.trim();
  const [duplicate] = await db.select({ id: agreementsTable.id }).from(agreementsTable)
    .where(eq(agreementsTable.agreementNumber, agreementNumber)).limit(1);
  if (duplicate) { res.status(409).json({ error: "رقم الاتفاقية مستخدم مسبقاً" }); return; }

  const [created] = await db.insert(agreementsTable).values({
    ownerAccountId,
    restaurantId,
    agreementNumber,
    agreementType: data.agreementType.trim(),
    status: data.status ?? "draft",
    partyName: data.partyName.trim(),
    partyCommercialRegNumber: cleanOptionalString(data.partyCommercialRegNumber) ?? null,
    partyVatNumber: cleanOptionalString(data.partyVatNumber) ?? null,
    representativeName: cleanOptionalString(data.representativeName) ?? null,
    representativeTitle: cleanOptionalString(data.representativeTitle) ?? null,
    representativeEmail: cleanOptionalString(data.representativeEmail) ?? null,
    representativePhone: cleanOptionalString(data.representativePhone) ?? null,
    startDate: data.startDate.toISOString().slice(0, 10),
    endDate: data.endDate ? data.endDate.toISOString().slice(0, 10) : null,
    subscriptionPlan: cleanOptionalString(data.subscriptionPlan) ?? null,
    amountSar: data.amountSar ?? null,
    billingTerms: cleanOptionalString(data.billingTerms) ?? null,
    renewalTerms: cleanOptionalString(data.renewalTerms) ?? null,
    cancellationTerms: cleanOptionalString(data.cancellationTerms) ?? null,
    obligations: cleanOptionalString(data.obligations) ?? null,
    notes: cleanOptionalString(data.notes) ?? null,
    documentUrl: cleanOptionalString(data.documentUrl) ?? null,
    signedAt: data.signedAt ?? null,
    signedByName: cleanOptionalString(data.signedByName) ?? null,
    signedByTitle: cleanOptionalString(data.signedByTitle) ?? null,
    createdByAdminId: req.session.adminAccountId ?? null,
  }).returning();
  await logAudit(req, "agreement_create", {
    targetType: "agreement",
    targetId: created.id,
    targetName: created.agreementNumber,
    details: `Created ${created.agreementType} agreement with status ${created.status}`,
  });
  res.status(201).json(await getAgreementForAdmin(created.id));
});

router.patch("/admin/agreements/:agreementId", requireAdmin(["super_admin"]), async (req, res): Promise<void> => {
  const agreementsRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_agreements_update", agreementsRlIp), 30, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const params = UpdateAdminAgreementParams.safeParse(req.params);
  const parsed = UpdateAdminAgreementBody.safeParse(req.body);
  if (!params.success || !parsed.success) { res.status(400).json({ error: "بيانات الاتفاقية المدخلة غير صالحة" }); return; }

  const agreementId = params.data.agreementId;
  const [existing] = await db.select().from(agreementsTable).where(eq(agreementsTable.id, agreementId)).limit(1);
  if (!existing) { res.status(404).json({ error: "الاتفاقية غير موجودة" }); return; }
  const raw = parsed.data as Record<string, unknown>;
  const reviewError = registrationReviewError(existing.agreementType, raw);
  if (reviewError) { res.status(400).json({ error: reviewError }); return; }
  const nextOwnerId = raw.ownerAccountId === undefined ? existing.ownerAccountId : (raw.ownerAccountId as number | null);
  const nextRestaurantId = raw.restaurantId === undefined ? existing.restaurantId : (raw.restaurantId as number | null);
  const linkError = await verifyAgreementLinks(nextOwnerId, nextRestaurantId);
  if (linkError) { res.status(400).json({ error: linkError }); return; }

  const updates: Partial<typeof agreementsTable.$inferInsert> = { updatedAt: new Date() };
  const textFields = [
    "agreementNumber", "agreementType", "partyName", "partyCommercialRegNumber", "partyVatNumber",
    "representativeName", "representativeTitle", "representativeEmail", "representativePhone",
    "subscriptionPlan", "billingTerms", "renewalTerms", "cancellationTerms", "obligations",
    "notes", "documentUrl", "signedByName", "signedByTitle",
  ] as const;
  for (const field of textFields) {
    if (field in raw) {
      const value = cleanOptionalString(raw[field]);
      if (value !== undefined) (updates as Record<string, unknown>)[field] = value;
    }
  }
  if ("ownerAccountId" in raw) updates.ownerAccountId = nextOwnerId;
  if ("restaurantId" in raw) updates.restaurantId = nextRestaurantId;
  if ("status" in raw && typeof raw.status === "string" && AGREEMENT_STATUSES.includes(raw.status as typeof AGREEMENT_STATUSES[number])) updates.status = raw.status;
  if ("amountSar" in raw) updates.amountSar = raw.amountSar as number | null;
  if ("startDate" in raw && raw.startDate instanceof Date) updates.startDate = raw.startDate.toISOString().slice(0, 10);
  if ("endDate" in raw) updates.endDate = raw.endDate instanceof Date ? raw.endDate.toISOString().slice(0, 10) : null;
  if ("signedAt" in raw) updates.signedAt = raw.signedAt instanceof Date ? raw.signedAt : null;

  if ("agreementNumber" in raw) {
    if (typeof updates.agreementNumber !== "string") { res.status(400).json({ error: "رقم الاتفاقية مطلوب" }); return; }
    const [duplicate] = await db.select({ id: agreementsTable.id }).from(agreementsTable)
      .where(and(eq(agreementsTable.agreementNumber, updates.agreementNumber), ne(agreementsTable.id, agreementId))).limit(1);
    if (duplicate) { res.status(409).json({ error: "رقم الاتفاقية مستخدم مسبقاً" }); return; }
  }
  if ("agreementType" in raw && typeof updates.agreementType !== "string") { res.status(400).json({ error: "نوع الاتفاقية مطلوب" }); return; }
  if ("partyName" in raw && typeof updates.partyName !== "string") { res.status(400).json({ error: "اسم الطرف الآخر مطلوب" }); return; }
  if (typeof updates.documentUrl === "string" && !isSecureUrl(updates.documentUrl)) { res.status(400).json({ error: "رابط مستند الاتفاقية يجب أن يبدأ بـ https://" }); return; }

  const nextStartDate = updates.startDate ?? existing.startDate;
  const nextEndDate = updates.endDate === undefined ? existing.endDate : updates.endDate;
  if (existing.agreementType !== "registration_acceptance" && nextEndDate && String(nextEndDate) < String(nextStartDate)) { res.status(400).json({ error: "تاريخ النهاية لا يمكن أن يسبق تاريخ البداية" }); return; }
  if (Object.keys(updates).length === 1) { res.status(400).json({ error: "لم يتم توفير أي بيانات للتحديث" }); return; }

  const decisionStatus = updates.status === "active"
    ? "approved"
    : updates.status === "cancelled"
      ? "rejected"
      : null;
  if (decisionStatus && existing.agreementType === "registration_acceptance") {
    const registrationOwnerConditions: SQL[] = [];
    if (existing.ownerAccountId) {
      registrationOwnerConditions.push(eq(ownerAccountsTable.id, existing.ownerAccountId));
    }
    if (nextOwnerId && nextOwnerId !== existing.ownerAccountId) {
      registrationOwnerConditions.push(eq(ownerAccountsTable.id, nextOwnerId));
    }
    if (existing.restaurantId) {
      registrationOwnerConditions.push(eq(restaurantsTable.id, existing.restaurantId));
    }
    if (nextRestaurantId && nextRestaurantId !== existing.restaurantId) {
      registrationOwnerConditions.push(eq(restaurantsTable.id, nextRestaurantId));
    }
    if (registrationOwnerConditions.length > 0) {
      const [unverifiedRegistrationOwner] = await db.select({ id: ownerAccountsTable.id })
        .from(ownerAccountsTable)
        .leftJoin(restaurantsTable, eq(restaurantsTable.ownerAccountId, ownerAccountsTable.id))
        .where(and(
          or(...registrationOwnerConditions)!,
          eq(ownerAccountsTable.requiresEmailVerification, true),
          isNull(ownerAccountsTable.emailVerifiedAt),
        ))
        .limit(1);
      if (unverifiedRegistrationOwner) {
        res.status(403).json({ error: "يجب تأكيد البريد الإلكتروني قبل مراجعة طلب التسجيل" }); return;
      }
    }
  }
  await db.transaction(async (tx) => {
    await tx.update(agreementsTable).set(updates).where(eq(agreementsTable.id, agreementId));

    if (
      existing.agreementType !== "registration_acceptance"
      || !existing.ownerAccountId
      || !decisionStatus
    ) return;

    const initialRestaurants = await tx
      .select({ id: restaurantsTable.id })
      .from(restaurantsTable)
      .where(and(
        eq(restaurantsTable.ownerAccountId, existing.ownerAccountId),
        isNull(restaurantsTable.deletedAt),
        inArray(restaurantsTable.approvalStatus, ["draft", "pending"]),
      ));
    if (initialRestaurants.length === 0) return;

    const restaurantIds = initialRestaurants.map((restaurant) => restaurant.id);
    await tx
      .update(restaurantsTable)
      .set({
        approvalStatus: decisionStatus,
        subscriptionStatus: decisionStatus === "approved" ? "active" : "expired",
        subscriptionEndsAt: lastOfCurrentMonth(),
        rejectionReason: decisionStatus === "rejected" ? "لم تتم الموافقة على طلب التسجيل" : null,
        updatedAt: new Date(),
      })
      .where(inArray(restaurantsTable.id, restaurantIds));

    if (decisionStatus === "approved" && DAILY_SUBSCRIPTION_PRICE_USD > 0) {
      const dueDate = firstOfNextMonth();
      const monthlyRateUSD = parseFloat(process.env.SUBSCRIPTION_MONTHLY_RATE_USD ?? process.env.SUBSCRIPTION_MONTHLY_RATE_SAR ?? "0");
      const invoiceAmount = Number.isFinite(monthlyRateUSD) && monthlyRateUSD > 0 ? monthlyRateUSD : 0;
      for (const restaurantId of restaurantIds) {
        const [existingInvoice] = await tx
          .select({ id: subscriptionInvoicesTable.id })
          .from(subscriptionInvoicesTable)
          .where(and(
            eq(subscriptionInvoicesTable.restaurantId, restaurantId),
            eq(subscriptionInvoicesTable.dueDate, dueDate),
          ))
          .limit(1);
        if (!existingInvoice) {
          await tx.insert(subscriptionInvoicesTable).values({
            restaurantId,
            amount: invoiceAmount,
            dueDate,
            status: "pending",
            notes: `فاتورة تلقائية عند اعتماد طلب التسجيل | تاريخ الاعتماد: ${new Date().toISOString().slice(0, 10)}`,
          });
        }
      }
    }
  });
  const updated = await getAgreementForAdmin(agreementId);
  const secondaryTasks: Promise<unknown>[] = [
    logAudit(req, "agreement_update", {
      targetType: "agreement",
      targetId: agreementId,
      targetName: updated?.agreementNumber ?? existing.agreementNumber,
      details: `Updated fields: ${Object.keys(updates).filter((key) => key !== "updatedAt").join(", ")}`,
    }),
  ];
  if (
    existing.agreementType === "registration_acceptance"
    && existing.ownerAccountId
    && updates.status !== existing.status
    && decisionStatus
  ) {
    const [owner] = await db
      .select({ email: ownerAccountsTable.email, name: ownerAccountsTable.name })
      .from(ownerAccountsTable)
      .where(eq(ownerAccountsTable.id, existing.ownerAccountId))
      .limit(1);
    if (owner) {
      secondaryTasks.push(sendOwnerRegistrationDecisionEmail({
        email: owner.email,
        ownerName: owner.name,
        decision: decisionStatus,
      }));
    }
  }
  const secondaryResults = await Promise.allSettled(secondaryTasks);
  secondaryResults.forEach((result, index) => {
    if (result.status === "rejected") {
      req.log.error(
        { err: result.reason, agreementId },
        index === 0 ? "Agreement audit log failed" : "Registration decision email failed",
      );
    }
  });
  res.json(updated);
});

router.delete("/admin/agreements/:agreementId", requireAdmin(["super_admin"]), async (req, res): Promise<void> => {
  const agreementsRlIp = (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!allowRequest(ipKey("admin_agreements_delete", agreementsRlIp), 20, 60_000)) {
    res.status(429).json({ error: "طلبات كثيرة جداً" });
    return;
  }

  const params = DeleteAdminAgreementParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "معرّف الاتفاقية غير صالح" });
    return;
  }

  const agreementId = params.data.agreementId;
  const deleted = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(agreementsTable)
      .where(eq(agreementsTable.id, agreementId))
      .limit(1)
      .for("update");

    if (!existing) return { outcome: "not_found" as const };
    if (existing.agreementType === "registration_acceptance" && existing.ownerAccountId !== null) {
      return { outcome: "protected" as const };
    }

    await tx.delete(agreementsTable).where(eq(agreementsTable.id, agreementId));
    return { outcome: "deleted" as const, agreement: existing };
  });

  if (deleted.outcome === "not_found") {
    res.status(404).json({ error: "الاتفاقية غير موجودة" });
    return;
  }
  if (deleted.outcome === "protected") {
    res.status(409).json({ error: "لا يمكن حذف موافقة تسجيل مرتبطة بحساب مالك لأنها إثبات تاريخي" });
    return;
  }

  try {
    await logAudit(req, "agreement_delete", {
      targetType: "agreement",
      targetId: agreementId,
      targetName: deleted.agreement.agreementNumber,
      details: `Deleted ${deleted.agreement.agreementType} agreement`,
    });
  } catch (error) {
    req.log.error({ err: error, agreementId }, "Agreement deleted but audit logging failed");
  }

  res.status(204).send();
});

export default router;
