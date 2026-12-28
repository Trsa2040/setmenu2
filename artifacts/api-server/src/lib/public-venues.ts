import { eq, isNull, sql } from "drizzle-orm";
import { ownerAccountsTable, restaurantsTable } from "@workspace/db";
import { businessDate } from "./billing-calendar";
import { publicationStartedSql } from "./venue-publication";

/**
 * Who visitors may see. Queries using it must left join ownerAccountsTable.
 * Restaurants without an owner are admin-created and remain visible.
 */
export const publicVenueFilters = () => [
  eq(restaurantsTable.approvalStatus, "approved"),
  eq(restaurantsTable.subscriptionStatus, "active"),
  isNull(restaurantsTable.deletedAt),
  sql`(${ownerAccountsTable.id} IS NULL OR ${ownerAccountsTable.isActive} = true)`,
  sql`${restaurantsTable.subscriptionEndsAt}::date >= ${businessDate()}::date`,
  sql`(${restaurantsTable.cityId} IS NULL OR EXISTS (SELECT 1 FROM set_menu_cities c WHERE c.id = ${restaurantsTable.cityId} AND c.is_active = true))`,
  publicationStartedSql(),
];
