import { Router, type IRouter } from "express";
import { and, eq } from "drizzle-orm";
import { adInvoicesTable, adsTable, db, monthlyBillingInvoicesTable, restaurantsTable, subscriptionInvoicesTable } from "@workspace/db";
import { requireOwner } from "../middlewares/requireOwner";
import { allowRequest, ipKey } from "../lib/ipRateLimiter";
import { businessDate } from "../lib/billing-calendar";
import { createInvoicePdf } from "../lib/invoice-pdf";
import { invoiceAmount } from "../lib/invoice-discounts";

const router: IRouter = Router();
router.get("/owner/invoices/:type/:invoiceId/pdf", requireOwner({ checkOwnership: false }), async (req, res) => {
  if (!allowRequest(ipKey("invoice_pdf", req.ip ?? ""), 40, 60_000)) { res.status(429).json({ error: "طلبات كثيرة جداً" }); return; }
  const id = Number(req.params.invoiceId);
  const type = req.params.type;
  if (!Number.isSafeInteger(id) || id < 1 || (type !== "subscription" && type !== "ad")) { res.status(400).json({ error: "الفاتورة غير صحيحة" }); return; }
  const table = type === "subscription" ? subscriptionInvoicesTable : adInvoicesTable;
  const [record] = await db.select({ invoice: table, branchName: restaurantsTable.name, branchNameEn: restaurantsTable.nameEn })
    .from(table).innerJoin(restaurantsTable, eq(restaurantsTable.id, table.restaurantId))
    .where(and(eq(table.id, id), eq(restaurantsTable.ownerAccountId, req.session.ownerAccountId ?? 0)));
  if (!record) { res.status(404).json({ error: "الفاتورة غير موجودة" }); return; }
  const [period] = type === "subscription" ? await db.select().from(monthlyBillingInvoicesTable).where(eq(monthlyBillingInvoicesTable.invoiceId, id)) : [];
  const invoice = record.invoice;
  const [ad] = type === "ad" && "adId" in invoice
    ? await db.select({ title: adsTable.title, titleEn: adsTable.titleEn, description: adsTable.description, descriptionEn: adsTable.descriptionEn })
      .from(adsTable).where(and(eq(adsTable.id, invoice.adId), eq(adsTable.restaurantId, invoice.restaurantId)))
    : [];
  const number = `SM-${type === "subscription" ? "SUB" : "AD"}-${String(id).padStart(6, "0")}`;
  const status = invoice.status === "pending" && invoice.dueDate < businessDate() ? "overdue" : invoice.status;
  const bytes = await createInvoicePdf({
    number, type, branchName: record.branchName, branchNameEn: record.branchNameEn, ad, amount: invoiceAmount(invoice), discount: invoice.discount, status,
    issueDate: period?.issueDate ?? businessDate(invoice.createdAt), dueDate: invoice.dueDate,
    periodStart: period?.periodStart, periodEnd: period?.periodEnd, usageDays: period?.usageDays,
    dailyRateUsd: period?.dailyRateUsd, dailyRate: period?.dailyRate,
    currency: "currency" in invoice ? invoice.currency : "USD",
    taxInclusive: "taxInclusive" in invoice ? invoice.taxInclusive : false, notes: invoice.notes,
  }, req.query.language === "en" ? "en" : "ar");
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename="${number}.pdf"`);
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.send(Buffer.from(bytes));
});
export default router;
