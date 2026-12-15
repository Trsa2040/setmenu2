import { pgTable, serial, integer, text, jsonb, timestamp, index } from "drizzle-orm/pg-core";
import { ownerAccountsTable } from "./set-menu";

export const ownerProfileReviewsTable = pgTable("set_menu_owner_profile_reviews", {
  id: serial("id").primaryKey(),
  ownerId: integer("owner_id").notNull().references(() => ownerAccountsTable.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("pending"),
  changes: jsonb("changes").$type<Record<string, string | null>>().notNull(),
  previous: jsonb("previous").$type<Record<string, string | null>>().notNull(),
  acceptedTermsVersion: text("accepted_terms_version"),
  acceptedTermsText: text("accepted_terms_text"),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  reviewedBy: integer("reviewed_by"),
}, (t) => [index("owner_profile_reviews_owner_status").on(t.ownerId, t.status)]);
