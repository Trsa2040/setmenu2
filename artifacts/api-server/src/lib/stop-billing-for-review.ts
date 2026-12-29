import { and, eq, isNull } from "drizzle-orm";
import { billingSessionsTable, db, restaurantsTable } from "@workspace/db";
import { businessDate } from "./billing-calendar";
import { closeBillingSessions } from "./usage-billing";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Branch = typeof restaurantsTable.$inferSelect;

/** A venue hidden for re-review must not keep accruing standard subscription charges. */
export async function stopBillingForReview(tx: Transaction, branch: Branch): Promise<Branch | null> {
  if (branch.subscriptionStatus !== "active") return null;
  const [standard] = await tx.select({ id: billingSessionsTable.id }).from(billingSessionsTable)
    .where(and(eq(billingSessionsTable.branchId, branch.id), eq(billingSessionsTable.pricingKind, "standard"), isNull(billingSessionsTable.stoppedOn)));
  if (!standard) return null;
  const today = businessDate();
  await closeBillingSessions(tx, branch.id, today);
  const [stopped] = await tx.update(restaurantsTable).set({ subscriptionStatus: "expired", subscriptionEndsAt: today })
    .where(eq(restaurantsTable.id, branch.id)).returning();
  return stopped;
}
