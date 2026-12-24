import { and, eq, isNull, ne } from "drizzle-orm";
import {
  adInvoicesTable, adsTable, citiesTable, db, ownerAccountsTable, restaurantsTable, subscriptionInvoicesTable,
} from "@workspace/db";
import { cancelAdBookingsAndRebalance } from "./ad-slots";
import { closeBillingSessions } from "./usage-billing";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

const approvalLabels: Record<string, string> = {
  draft: "مسودة", pending: "بانتظار الاعتماد", approved: "معتمدة", rejected: "مرفوضة", hidden: "مخفية",
};
const subscriptionLabels: Record<string, string> = { active: "نشط", expired: "منتهي", inactive: "غير مفعل" };

/**
 * The single definition of what removing a venue means, shared by the owner and
 * central administration: hide it, stop its ads, slots and billing, and cancel
 * unpaid invoices. Paid financial history is kept.
 * Returns a printable record of what the operation changed.
 */
export async function archiveVenue(tx: Transaction, branchId: number, actorId: string): Promise<string> {
  const [venue] = await tx.select({
    name: restaurantsTable.name, kind: restaurantsTable.kind, cityName: citiesTable.nameAr,
    approvalStatus: restaurantsTable.approvalStatus, subscriptionStatus: restaurantsTable.subscriptionStatus,
    ownerName: ownerAccountsTable.name, ownerEmail: ownerAccountsTable.email,
  }).from(restaurantsTable)
    .leftJoin(citiesTable, eq(citiesTable.id, restaurantsTable.cityId))
    .leftJoin(ownerAccountsTable, eq(ownerAccountsTable.id, restaurantsTable.ownerAccountId))
    .where(eq(restaurantsTable.id, branchId));

  await tx.update(restaurantsTable).set({ deletedAt: new Date(), subscriptionStatus: "inactive" })
    .where(eq(restaurantsTable.id, branchId));
  const sessions = await closeBillingSessions(tx, branchId);

  const ads = await tx.select({ id: adsTable.id }).from(adsTable)
    .where(and(eq(adsTable.restaurantId, branchId), ne(adsTable.status, "deleted")));
  for (const ad of ads) {
    await cancelAdBookingsAndRebalance(tx, { adId: ad.id, actorId, reason: "أرشفة المنشأة" });
  }
  await tx.update(adsTable).set({ status: "deleted", isActive: false, updatedAt: new Date() })
    .where(and(eq(adsTable.restaurantId, branchId), ne(adsTable.status, "deleted")));

  const subInvoices = await tx.update(subscriptionInvoicesTable).set({ status: "cancelled" })
    .where(and(eq(subscriptionInvoicesTable.restaurantId, branchId), eq(subscriptionInvoicesTable.status, "pending")))
    .returning({ id: subscriptionInvoicesTable.id });
  const adInvoices = await tx.update(adInvoicesTable).set({ status: "cancelled" })
    .where(and(eq(adInvoicesTable.restaurantId, branchId), eq(adInvoicesTable.status, "pending")))
    .returning({ id: adInvoicesTable.id });

  const ids = (rows: { id: number }[]) => rows.length ? `${rows.length} (${rows.map((row) => `#${row.id}`).join("، ")})` : "0";
  return [
    `المنشأة: ${venue?.name ?? "—"} (#${branchId}) — ${venue?.kind === "cafe" ? "كفيه" : "مطعم"} — ${venue?.cityName ?? "—"}`,
    `المالك: ${venue?.ownerName ? `${venue.ownerName} (${venue.ownerEmail})` : "بدون حساب مالك"}`,
    `الحالة قبل العملية: ${approvalLabels[venue?.approvalStatus ?? ""] ?? "—"}، الاشتراك ${subscriptionLabels[venue?.subscriptionStatus ?? ""] ?? "—"}`,
    `إعلانات نُقلت للأرشيف: ${ids(ads)}`,
    `فواتير اشتراك معلقة أُلغيت: ${ids(subInvoices)}`,
    `فواتير إعلان معلقة أُلغيت: ${ids(adInvoices)}`,
    `جلسات فوترة أُوقفت: ${sessions.length}`,
    "السجل المالي المدفوع محفوظ.",
  ].join("\n");
}
