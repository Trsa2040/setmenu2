import React from "react";
import { AdPlacementSelect } from "@/components/ad-placement-select";
import { AdSlotAvailability, AdSlotBadge, type AdSlotSummary } from "@/components/ad-slot-availability";
import { AdSlotPricingGuide } from "@/components/ad-slot-pricing-guide";
import { AdPricingSettingsCard } from "@/components/ad-pricing-settings";
import { MapAdSlidesEditor, type MapAdSlideDraft } from "@/components/map-ad-slides-editor";
import { IsoDateInput } from "@/components/iso-date-input";
import { computeEstimatedAdPrice, useAdPricing } from "@/lib/ad-pricing";
import { AdminArchivePanel } from "@/components/admin-archive-panel";
import { ARCHIVE_OPERATIONS_KEY, useArchiveOperations } from "@/lib/archive-operations";
import { AdminVisitorReportsPanel } from "@/components/admin-visitor-reports-panel";
import { Logo } from "@/components/logo";
import { adPlacementLabel } from "@/lib/ad-placement";
import { adminDate } from "@/lib/admin-format";
import { applyConfirmedInboxReads } from "@/lib/admin-inbox-cache";
import { localized, noTranslate } from "@/lib/branch-locale";
import {
  useGetAdminMe,
  useAdminLogout,
  useGetAdminOverview,
  useGetRestaurant,
  useGetAdminRestaurantFull,
  useUpdateRestaurantApproval,
  useUpdateRestaurantSubscription,
  useUpdateRestaurantAdminNotes,
  useDeleteRestaurant,
  usePermanentDeleteRestaurant,
  useRestoreRestaurant,
  useGetArchivedRestaurants,
  useListAdminAds,
  useCreateAd,
  useUpdateAd,
  useDeleteAd,
  useListAdInvoices,
  useCreateAdInvoice,
  useUpdateAdInvoice,
  useDeleteAdInvoice,
  useListSubscriptionInvoices,
  useGetAdminMonthlyStatistics,
  useGetAdminAnalytics,
  useUpdateSubscriptionInvoice,
  useDeleteSubscriptionInvoice,
  useListCities,
  useListAdminMessages,
  useSendAdminMessage,
  useListAdminInbox,
  useMarkInboxMessageRead,
  useResetRestaurantRating,
  useAdminCreateRestaurantPackage,
  useAdminUpdateRestaurantPackage,
  useAdminDeleteRestaurantPackage,
  useClearRestaurantReapproval,
  useAdminCreateRestaurant,
  useAdminUpdateRestaurantProfile,
  useListAdminOwnerAccounts,
  getGetAdminOverviewQueryKey,
  getGetAdminBranchBillingQueryKey,
  getGetOwnerBranchBillingQueryKey,
  getGetAdminRestaurantFullQueryKey,
  getListAdminRestaurantsQueryKey,
  getListAdminAdsQueryKey,
  getListPublicPromotionsQueryKey,
  getListAdInvoicesQueryKey,
  getListSubscriptionInvoicesQueryKey,
  getGetArchivedRestaurantsQueryKey,
  getListAdminMessagesQueryKey,
  getListAdminInboxQueryKey,
  getGetAdminMeQueryKey,
  getListAdminOwnerAccountsQueryKey,
  getListOwnerInvoicesQueryKey,
  getGetAdminMonthlyStatisticsQueryKey,
  type AdminSessionInfo,
  type ApprovalStatus,
  type InvoiceDiscount,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useState, useMemo, useEffect } from "react";
import { AdminLoginScreen, StaffTab, AuditTab, ChangePasswordModal, OwnerAccountsTab, CitiesTab } from "@/components/admin-extensions";
import { AdminVisitorCurrencies } from "@/components/admin-visitor-currencies";
import { OwnerProfileReviews } from "@/components/owner-profile-reviews";
import { CompanySettingsAndAgreementsTab } from "@/components/company-settings-agreements";
import { type MealType } from "@workspace/api-client-react";
import { ROLE_LABELS } from "@/components/admin-constants";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import {
  Store,
  ShieldCheck,
  Calendar,
  Activity,
  Eye,
  EyeOff,
  PhoneCall,
  MapPin,
  Megaphone,
  FileText,
  Plus,
  Trash2,
  CheckCircle,
  XCircle,
  PauseCircle,
  X,
  Sun,
  Moon,
  Coffee,
  UtensilsCrossed,
  Star,
  Phone,
  Archive,
  AlertTriangle,
  Building2,
  BarChart3,
  Image,
  ClipboardList,
  Share2,
  Hash,
  User,
  Globe,
  Info,
  MessageSquare,
  Send,
  Inbox,
  Bell,
  Lock,
  ChevronRight,
  Printer,
  Download,
  Search,
  TrendingUp,
  Banknote,
  RefreshCw,
  Receipt,
  Edit,
  Copy,
  Trophy,
  SlidersHorizontal,
} from "lucide-react";
import { AdminKpiCard, AdminChartCard, AdminAnalyticsDisclosure, FilterChip, VenueRowActions } from "@/components/admin-dashboard";
import { RegulatoryDocPreview } from "@/components/regulatory-doc-preview";
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend, LabelList } from "recharts";
import { ImageUploadButton } from "@/components/image-upload";
import { InvoiceDiscountEditor, invoiceTotalLines, type DiscountTarget } from "@/components/invoice-discount";
import { moneyTotals, normalizeDigits, pick, usd, type Lang } from "@/lib/billing-format";
import { AdApprovalDiscount } from "@/components/ad-approval-discount";
import { calculateDiscountDraft, type DiscountDraft } from "@/lib/discount-draft";
import { AdminPublicationControl } from "@/components/admin-publication-control";
import { vendorBillingDate, vendorDate } from "@/lib/vendor-format";
import { useLanguage } from "@/lib/i18n";
import { AdminBranchBilling } from "@/components/admin-branch-billing";

function normalizeArabicSearch(value: string): string {
  return value
    .toLowerCase()
    .replace(/[ـ._\-–—·•/\\]+/g, " ")
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function RestaurantInvoicesTab({ restaurantId, restaurantName, adminRole, onDiscount }: {
  restaurantId: number; restaurantName: string; adminRole?: string; onDiscount: (invoice: DiscountTarget) => void;
}) {
  const { language } = useLanguage();
  const canManageSub = ["super_admin", "finance_manager"].includes(adminRole || "");
  const { data: subInvoices, isLoading: subLoading } = useListSubscriptionInvoices({ restaurantId });
  const { data: adInvoices, isLoading: adLoading } = useListAdInvoices({ restaurantId });
  const SUB_STATUS: Record<string, string> = { pending: "معلقة", paid: "مدفوعة", cancelled: "ملغية" };
  const AD_STATUS: Record<string, string> = { pending: pick(language, "لم يدفع", "Unpaid"), paid: pick(language, "مدفوعة", "Paid"), cancelled: pick(language, "ملغاة", "Cancelled") };
  const SUB_STATUS_COLOR: Record<string, string> = { pending: "text-amber-700 bg-amber-50 border-amber-200", paid: "text-green-700 bg-green-50 border-green-200", cancelled: "text-gray-500 bg-gray-50 border-gray-200" };
  const fmt = (d?: string | null) => d ? new Date(d).toLocaleDateString(language === "en" ? "en-US" : "ar-SA-u-ca-gregory-nu-latn", { year: "numeric", month: "short", day: "numeric" }) : "—";
  return (
    <div className="p-5 space-y-6">
      <div>
        <h3 className="font-black text-sm mb-3 flex items-center gap-2"><Receipt className="h-4 w-4 text-primary" /> فواتير الاشتراك</h3>
        {subLoading ? <div className="text-xs text-muted-foreground">جاري التحميل…</div> : (
          (!subInvoices || subInvoices.length === 0)
            ? <p className="text-xs text-muted-foreground">لا توجد فواتير اشتراك لهذه المنشأة</p>
            : <div className="space-y-2">
                {subInvoices.map(inv => (
                  <div key={inv.id} className="flex flex-col items-start sm:flex-row sm:items-center justify-between rounded-xl border p-3 text-xs gap-3">
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <span className="font-bold">SUB-{String(inv.id).padStart(4, "0")}</span>
                      <span className="text-muted-foreground">استحقاق: {fmt(inv.dueDate)}</span>
                      {inv.paidAt && <span className="text-muted-foreground">دفع: {fmt(inv.paidAt)}</span>}
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-black text-sm" dir="ltr" data-no-translate>{usd(inv.amount, inv.currency)}</span>
                      <span className={`px-2 py-0.5 rounded-full border font-bold ${SUB_STATUS_COLOR[inv.status] ?? ""}`}>{SUB_STATUS[inv.status] ?? inv.status}</span>
                      {adminRole === "super_admin" && inv.status === "pending" && (
                        <button type="button" data-no-translate data-testid={`profile-discount-subscription-${inv.id}`}
                          onClick={() => onDiscount({ ...inv, type: "subscription" })}
                          className="inline-flex items-center gap-1.5 min-h-9 px-3 bg-primary/10 text-primary rounded-xl font-bold border hover:bg-primary/15 transition-colors">
                          <span aria-hidden="true">%</span>
                          {pick(language, inv.discount ? "تعديل الخصم" : "الخصم على الفاتورة", inv.discount ? "Edit discount" : "Invoice discount")}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
        )}
      </div>
      {canManageSub && (
        <div>
          <h3 className="font-black text-sm mb-3 flex items-center gap-2"><Megaphone className="h-4 w-4 text-primary" /> فواتير الإعلانات</h3>
          {adLoading ? <div className="text-xs text-muted-foreground">جاري التحميل…</div> : (
            (!adInvoices || adInvoices.length === 0)
              ? <p className="text-xs text-muted-foreground">لا توجد فواتير إعلانات لهذه المنشأة</p>
              : <div className="space-y-2">
                  {adInvoices.map(inv => (
                    <div key={inv.id} className="flex flex-col items-start sm:flex-row sm:items-center justify-between rounded-xl border p-3 text-xs gap-3">
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <span className="font-bold">AD-{String(inv.id).padStart(4, "0")}</span>
                        <span {...noTranslate} className="text-muted-foreground truncate max-w-[160px]">{localized(inv.adTitle, inv.adTitleEn, language) || "—"}</span>
                        <span className="text-muted-foreground">استحقاق: {fmt(inv.dueDate)}</span>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-black text-sm" dir="ltr" data-no-translate>{usd(inv.amount, inv.currency)}</span>
                        <span className={`px-2 py-0.5 rounded-full border font-bold ${SUB_STATUS_COLOR[inv.status] ?? ""}`}>{AD_STATUS[inv.status] ?? inv.status}</span>
                        {adminRole === "super_admin" && inv.status === "pending" && (
                          <button type="button" data-no-translate data-testid={`profile-discount-ad-${inv.id}`}
                            onClick={() => onDiscount({ ...inv, type: "ad" })}
                            className="inline-flex items-center gap-1.5 min-h-9 px-3 bg-primary/10 text-primary rounded-xl font-bold border hover:bg-primary/15 transition-colors">
                            <span aria-hidden="true">%</span>
                            {pick(language, inv.discount ? "تعديل الخصم" : "الخصم على الفاتورة", inv.discount ? "Edit discount" : "Invoice discount")}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
          )}
        </div>
      )}
    </div>
  );
}

const MEAL_ICONS: Record<string, typeof Sun> = { breakfast: Sun, lunch: UtensilsCrossed, dinner: Moon, evening: Coffee, coffee: Coffee };
const MEAL_LABELS: Record<string, string> = { breakfast: "فطور", lunch: "غداء", dinner: "عشاء", evening: "قهوة مساء", coffee: "قهوة" };

type InvoiceUsage = { issueDate?: string; periodStart?: string; periodEnd?: string; usageDays?: number; dailyRateUsd?: number; dailyRate?: number; currency?: string; taxInclusive?: boolean };

function usageLine(invoice: InvoiceUsage, lang: Lang) {
  if (!invoice.periodStart || !invoice.periodEnd || invoice.usageDays === undefined) return undefined;
  return pick(lang, `استخدام الاشتراك: ${invoice.usageDays} يوم × ${usd(invoice.dailyRate ?? invoice.dailyRateUsd ?? null, invoice.currency)} (${invoice.periodStart} – ${invoice.periodEnd})`,
    `Subscription usage: ${invoice.usageDays} ${invoice.usageDays === 1 ? "day" : "days"} × ${usd(invoice.dailyRate ?? invoice.dailyRateUsd ?? null, invoice.currency)} (${invoice.periodStart} – ${invoice.periodEnd})`);
}

type SubInvoice = InvoiceUsage & { id: number; restaurantId: number; restaurantName: string | null; amount: number; discount?: InvoiceDiscount; status: string; dueDate: string; paidAt?: string | null; notes?: string | null; createdAt: string };

type InvoicePDFData = InvoiceUsage & {
  id: number;
  restaurantId: number;
  restaurantName: string;
  amount: number;
  discount?: InvoiceDiscount;
  status: string;
  dueDate: string | Date;
  paidAt?: string | null;
  notes?: string | null;
  notesEn?: string | null;
  createdAt: string;
  type: "AD" | "SUB";
};

function buildInvoiceHTML(invoice: InvoicePDFData, lang: Lang): string {
  const en = lang === "en";
  const tr = (ar: string, english: string) => pick(lang, ar, english);
  const escape = (s: string) => s.replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);
  const prefix = invoice.type === "AD" ? "AD" : "SUB";
  const invoiceNo = `${prefix}-${String(invoice.id).padStart(4, "0")}`;
  const fmt = (d: string | Date) =>
    new Date(d).toLocaleDateString(en ? "en-US" : "ar-SA-u-ca-gregory-nu-latn", { year: "numeric", month: "long", day: "numeric" }).replace(/[\u200e\u200f\u061c]/g, "");
  const fmtTime = (d: string | Date) =>
    new Date(d).toLocaleTimeString(en ? "en-US" : "ar-SA-u-ca-gregory-nu-latn", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Riyadh" }).replace(/[\u200e\u200f\u061c]/g, "");
  const statusLabel =
    invoice.status === "paid"
      ? tr("مدفوعة", "Paid")
      : invoice.status === "cancelled"
        ? tr("ملغاة", "Cancelled")
        : invoice.type === "AD"
          ? tr("لم يدفع", "Unpaid")
          : tr("معلقة", "Pending");
  const statusBg =
    invoice.status === "paid" ? "#d1fae5" : invoice.status === "cancelled" ? "#f1f5f9" : "#fef3c7";
  const statusClr =
    invoice.status === "paid" ? "#059669" : invoice.status === "cancelled" ? "#6b7280" : "#d97706";
  const localizedNotes = en && invoice.notesEn !== undefined ? invoice.notesEn : invoice.notes;
  const rawDesc = usageLine(invoice, lang) || localizedNotes || (invoice.type === "AD" ? tr("فاتورة إعلان", "Advertising invoice") : tr("اشتراك في منصة سيت منيو", "Set Menu subscription"));
  const desc = escape(rawDesc)
    .replace(/(\d{4}-\d{2}-\d{2}\s*(?:→|–|-)\s*\d{4}-\d{2}-\d{2})/g, '<span dir="ltr" style="display:inline-block;white-space:nowrap">$1</span>')
    .replace(/\n/g, "<br/>");
  const issuedAt = invoice.issueDate ?? invoice.createdAt;
  const dates = [
    { label: tr("تاريخ الإصدار", "Issue date"), val: fmt(issuedAt) },
    { label: tr("تاريخ الاستحقاق", "Due date"), val: fmt(invoice.dueDate) },
    { label: tr("تاريخ الدفع", "Paid on"), val: invoice.paidAt ? fmt(invoice.paidAt) : "—" },
  ];

  const logoUrl = `${window.location.origin}${import.meta.env.BASE_URL}set-menu-logo.png`;
  return `<!DOCTYPE html>
<html dir="${en ? "ltr" : "rtl"}" lang="${lang}">
<head>
<meta charset="UTF-8">
<title> </title>
<style>
  *{box-sizing:border-box;margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  body{font-family:'Cairo','Tajawal','Tahoma','Arial',sans-serif;color:#1e293b;background:#ffffff;padding:36px}
  @media print{@page{margin:0;size:A4}body{padding:18mm 18mm 16mm}}
</style>
</head>
<body>
<div dir="rtl" style="display:flex;justify-content:flex-start;align-items:center;padding-bottom:18px;border-bottom:2px solid #F59E2D;margin-bottom:18px">
  <img src="${logoUrl}" alt="سيت منيو - Set Menu" style="height:64px;width:auto;display:block;object-fit:contain" />
</div>
<div style="display:flex;justify-content:space-between;align-items:center;gap:16px;margin-bottom:20px">
  <div>
    <p style="font-size:11px;color:#64748b;margin:0">${tr("رقم الفاتورة", "Invoice number")}</p>
    <p style="font-size:20px;font-weight:900;margin:2px 0"><bdi dir="ltr">#${invoiceNo}</bdi></p>
    <p style="font-size:11px;color:#64748b;margin:0">${fmt(issuedAt)} · <bdi dir="ltr">${fmtTime(issuedAt)}</bdi></p>
  </div>
  <span style="display:inline-block;padding:4px 14px;border-radius:999px;font-size:12px;font-weight:700;background:${statusBg};color:${statusClr}">${statusLabel}</span>
</div>
<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;margin-bottom:24px">
  ${dates.map(({ label, val }) => `<div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:10px;padding:12px"><p style="font-size:11px;color:#64748b;margin:0 0 4px 0">${label}</p><p style="font-weight:700;font-size:13px;margin:0">${val}</p></div>`).join("")}
</div>
<div style="margin-bottom:24px">
  <p style="font-size:11px;font-weight:700;color:#64748b;margin:0 0 8px 0">${tr("إلى", "Bill to")}</p>
  <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:10px;padding:16px">
    <p style="font-weight:900;font-size:18px;margin:0"><bdi>${escape(invoice.restaurantName)}</bdi></p>
    <p style="font-size:13px;color:#64748b;margin:4px 0 0 0">${tr("رقم الحساب:", "Account:")} <bdi dir="ltr">#RST-${String(invoice.restaurantId).padStart(4, "0")}</bdi></p>
  </div>
</div>
<table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:24px">
  <thead><tr style="border-bottom:2px solid #e2e8f0">
    <th style="text-align:start;font-weight:700;color:#64748b;padding-bottom:8px;font-size:11px">${tr("الوصف", "Description")}</th>
  </tr></thead>
  <tbody><tr style="border-bottom:1px solid #e2e8f0">
    <td style="padding:16px 0;line-height:1.8">${desc}</td>
  </tr></tbody>
</table>
<div style="display:flex;justify-content:flex-end;margin-bottom:24px">
  <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:10px;padding:16px 24px;min-width:240px">
    ${invoice.taxInclusive ? `<p style="font-size:11px;color:#64748b;margin:0 0 8px 0">${tr("الإجمالي شامل الضريبة.", "Total includes tax.")}</p>` : ""}
    ${invoiceTotalLines(invoice.amount, invoice.discount, lang, invoice.currency).map(({ label, value }) =>
      `<div style="display:flex;justify-content:space-between;gap:32px;padding:4px 0"><strong>${label}</strong><bdi dir="ltr">${value}</bdi></div>`).join("")}
  </div>
</div>
<div style="border-top:1px solid #e2e8f0;padding-top:20px;text-align:center;font-size:11px;color:#64748b">
  <p style="font-weight:700;color:#1e293b;margin:0 0 4px 0">سيت منيو — Set Menu</p>
  <p style="font-size:10px;color:#64748b;margin:0">${tr("هذه الفاتورة صادرة إلكترونياً ولا تحتاج إلى توقيع", "This invoice was issued electronically and does not require a signature.")}</p>
</div>
</body></html>`;
}

function openInvoicePrintWindow(invoice: InvoicePDFData) {
  const html = buildInvoiceHTML(invoice, document.documentElement.lang === "en" ? "en" : "ar");
  const win = window.open("", "_blank", "width=820,height=960");
  if (!win) return;
  win.document.write(html);
  win.document.close();
  // Wait for logo & all images to finish loading before printing
  let started = false;
  const doPrint = () => { if (!started && !win.closed) { started = true; win.focus(); win.print(); } };
  const waitForImages = () => {
    const imgs = Array.from(win.document.images);
    if (imgs.length === 0) { doPrint(); return; }
    Promise.all(
      imgs.map((img) =>
        img.complete && img.naturalWidth > 0
          ? Promise.resolve()
          : new Promise<void>((resolve) => {
              img.addEventListener("load", () => resolve(), { once: true });
              img.addEventListener("error", () => resolve(), { once: true });
            }),
      ),
    ).then(doPrint);
  };
  win.onload = waitForImages;
  if (win.document.readyState === "complete") waitForImages();
  setTimeout(doPrint, 2500);
}

function PrintableInvoice({ invoice, onClose }: { invoice: SubInvoice; onClose: () => void }) {
  const { language } = useLanguage();
  const invoiceNo = `SUB-${String(invoice.id).padStart(4, "0")}`;
  const statusLabel = invoice.status === "paid" ? "مدفوعة" : invoice.status === "cancelled" ? "ملغاة" : "معلقة";
  const statusColor = invoice.status === "paid" ? "#059669" : invoice.status === "cancelled" ? "#6b7280" : "#d97706";
  const fmt = (d: string) => new Date(d).toLocaleDateString(language === "en" ? "en-US" : "ar-SA-u-ca-gregory-nu-latn", { year: "numeric", month: "long", day: "numeric" });

  return (
    <>
      <style>{`@media print{body>*{display:none!important}.print-root{display:flex!important;position:static!important;background:white!important}.print-hide{display:none!important}}`}</style>
      <div className="print-root fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto" dir="rtl">
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl">

          {/* toolbar — hidden on print */}
          <div className="print-hide flex items-center justify-between px-6 py-4 border-b bg-muted/20 rounded-t-2xl">
            <span className="font-black text-lg">معاينة الفاتورة</span>
            <div className="flex gap-2">
              <button
                onClick={() => openInvoicePrintWindow({
                  id: invoice.id,
                  restaurantId: invoice.restaurantId,
                   restaurantName: invoice.restaurantName ?? "",
                  amount: invoice.amount,
                   discount: invoice.discount,
                  status: invoice.status,
                  dueDate: invoice.dueDate,
                  paidAt: invoice.paidAt,
                  notes: invoice.notes,
                  issueDate: invoice.issueDate, periodStart: invoice.periodStart, periodEnd: invoice.periodEnd,
                  usageDays: invoice.usageDays, dailyRateUsd: invoice.dailyRateUsd, dailyRate: invoice.dailyRate, currency: invoice.currency, taxInclusive: invoice.taxInclusive,
                  createdAt: invoice.createdAt,
                  type: "SUB",
                })}
                className="h-9 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-black flex items-center gap-2 transition-colors"
              >
                <Download className="w-4 h-4" /> حفظ PDF
              </button>
              <button onClick={() => openInvoicePrintWindow({ ...invoice, restaurantName: invoice.restaurantName ?? "", type: "SUB" })} className="h-9 px-4 bg-primary text-primary-foreground rounded-xl text-sm font-black hover:opacity-90 flex items-center gap-2">
                <Printer className="w-4 h-4" /> اطبع الآن
              </button>
              <button onClick={onClose} className="h-9 w-9 rounded-xl bg-muted hover:bg-muted/80 flex items-center justify-center">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* invoice body */}
          <div className="p-8 space-y-6" id="invoice-body">

            {/* header */}
            <div dir="rtl" className="flex justify-start items-center pb-5 border-b-2 border-[#F59E2D]">
              <Logo variant="invoice" />
            </div>

            {/* invoice number & status below divider */}
            <div className="flex justify-between items-center gap-4">
              <div>
                <p className="text-xs text-muted-foreground">رقم الفاتورة</p>
                <p className="text-2xl font-black text-[#3B2414]"><bdi dir="ltr">#{invoiceNo}</bdi></p>
              </div>
              <span className="inline-block px-3.5 py-1 rounded-full text-xs font-black" style={{ background: `${statusColor}18`, color: statusColor }}>{statusLabel}</span>
            </div>

            {/* dates */}
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: "تاريخ الإصدار", val: fmt(invoice.issueDate ?? invoice.createdAt) },
                { label: "تاريخ الاستحقاق", val: fmt(invoice.dueDate) },
                { label: "تاريخ الدفع", val: invoice.paidAt ? fmt(invoice.paidAt) : "—" },
              ].map(({ label, val }) => (
                <div key={label} className="bg-white border border-border/70 rounded-xl p-3">
                  <p className="text-xs text-muted-foreground mb-1">{label}</p>
                  <p className="font-bold text-sm">{val}</p>
                </div>
              ))}
            </div>

            {/* bill to */}
            <div>
              <p className="text-xs font-bold text-muted-foreground mb-2">إلى</p>
              <div className="bg-white border border-border/70 rounded-xl p-4">
                <p className="font-black text-lg">{invoice.restaurantName}</p>
                <p className="text-sm text-muted-foreground">رقم الحساب: #RST-{String(invoice.restaurantId).padStart(4, "0")}</p>
              </div>
            </div>

            {/* line items */}
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b-2">
                  <th className="text-right font-bold text-muted-foreground pb-2 text-xs">الوصف</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b">
                  <td className="py-4 leading-relaxed text-sm whitespace-pre-line">{usageLine(invoice, language) || invoice.notes || pick(language, "اشتراك في منصة سيت منيو", "Set Menu subscription")}</td>
                </tr>
              </tbody>
            </table>

            {/* total */}
            <div className="flex justify-end">
              <div className="bg-white border border-border/70 rounded-xl px-6 py-4 min-w-52">
                {invoice.taxInclusive && <p>{pick(language, "الإجمالي شامل الضريبة.", "Total includes tax.")}</p>}
                {invoiceTotalLines(invoice.amount, invoice.discount, language, invoice.currency).map(({ label, value }) => (
                  <div className="flex justify-between items-center gap-8" key={label}>
                    <span className="font-bold text-sm" data-no-translate>{label}</span>
                    <span className="font-black text-primary" dir="ltr" data-no-translate>{value}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* footer */}
            <div className="border-t pt-5 text-center text-xs text-muted-foreground space-y-1">
              <p className="font-bold text-[#3B2414]">سيت منيو — Set Menu</p>
              <p>باقاتك وقائمتك.. في مكان واحد</p>
              <p className="text-[10px] mt-2 text-muted-foreground/60">هذه الفاتورة صادرة إلكترونياً ولا تحتاج إلى توقيع</p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

function RestaurantPreviewModal({
  restaurantId,
  onClose,
  onApprove,
  onReject,
  isPending,
}: {
  restaurantId: number;
  onClose: () => void;
  onApprove: () => void;
  onReject: (reason: string) => void;
  isPending: boolean;
}) {
  const { data: restaurant, isLoading } = useGetRestaurant(restaurantId, {
    query: { enabled: !!restaurantId, queryKey: ["admin-preview", restaurantId] },
  });
  const [showRejectField, setShowRejectField] = useState(false);
  const [rejectReason, setRejectReason] = useState("");

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/60 backdrop-blur-sm" dir="rtl">
      <div className="relative w-full max-w-lg md:max-w-2xl bg-background rounded-t-[2rem] md:rounded-[2rem] shadow-2xl flex flex-col max-h-[92dvh] md:max-h-[88vh]">

        {/* Sticky header */}
        <div className="flex items-center justify-between px-5 py-4 border-b shrink-0">
          <h2 className="font-black text-lg">{isLoading ? "جاري التحميل…" : (restaurant?.name ?? "معاينة المنشأة")}</h2>
          <button onClick={onClose} className="w-9 h-9 rounded-full bg-muted flex items-center justify-center hover:bg-muted/80 transition-colors">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="overflow-y-auto flex-1 pb-2">
          {isLoading && (
            <div className="flex items-center justify-center h-60">
              <div className="w-10 h-10 rounded-full border-4 border-primary/30 border-t-primary animate-spin" />
            </div>
          )}
          {restaurant && (
            <div className="min-h-screen bg-[#f8f8f8]">
              {/* Hero cover */}
              <div className="relative w-full bg-gray-200 overflow-hidden" style={{ aspectRatio: "420/186" }}>
                {restaurant.venueGallery?.[0] ? (
                  <img src={restaurant.venueGallery[0].url} alt="Cover" className="w-full h-full object-cover" />
                ) : restaurant.logoUrl ? (
                  <img src={restaurant.logoUrl} alt="Cover" className="w-full h-full object-cover opacity-60 blur-sm scale-110" />
                ) : <div className="w-full h-full bg-muted" />}
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-black/20" />
                <div className="absolute bottom-3 left-3 flex items-center gap-1 bg-white/95 rounded-full px-3 py-1.5 shadow-lg">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  <span className="font-black text-xs">{parseFloat(restaurant.rating).toFixed(1)}</span>
                </div>
              </div>

              {/* Info card */}
              <div className="bg-white mx-3 -mt-5 rounded-[1.25rem] shadow-md p-4 relative z-10">
                <div className="flex items-start gap-3">
                  <div className="w-14 h-14 rounded-xl overflow-hidden border-2 border-gray-100 shadow-sm shrink-0 bg-gray-100">
                    {restaurant.logoUrl
                      ? <img src={restaurant.logoUrl} alt={restaurant.name} className="w-full h-full object-cover" />
                      : <div className="w-full h-full flex items-center justify-center bg-primary/10 text-primary font-black text-xl">{restaurant.name.charAt(0)}</div>}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h1 className="font-black text-xl tracking-tight">{restaurant.name}</h1>
                    <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-primary/10 text-primary mt-1 inline-block">
                      {restaurant.cuisineType || (restaurant.kind === "cafe" ? "مقهى" : "مطعم")}
                    </span>
                  </div>
                </div>
                <p className="text-gray-500 text-sm leading-relaxed mt-2">{restaurant.summary}</p>
                <div className="grid grid-cols-2 gap-2 mt-3">
                  <a href={`tel:${restaurant.phone}`} className="flex items-center justify-center gap-2 h-11 rounded-xl bg-emerald-500 text-white font-black text-sm">
                    <Phone className="h-4 w-4" /> {restaurant.phone}
                  </a>
                  <a href={restaurant.googleMapsUrl} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 h-11 rounded-xl bg-gray-100 text-gray-700 font-black text-sm">
                    <MapPin className="h-4 w-4 text-primary" /> الموقع
                  </a>
                </div>
              </div>

              {/* Packages */}
              <div className="px-3 pt-4 pb-3 space-y-3">
                <h2 className="font-black text-base">الوجبات والعروض</h2>
                {(restaurant.kind === "cafe" ? ["breakfast", "evening"] : ["breakfast", "lunch", "dinner"]).map((mealType) => {
                  const Icon = MEAL_ICONS[mealType] ?? Sun;
                  const pkgs = (restaurant.packages ?? []).filter((p) => p.mealType === mealType && p.isActive);
                  return (
                    <div key={mealType}>
                      <p className="text-xs font-black text-muted-foreground mb-2 flex items-center gap-1.5">
                        <Icon className="h-3.5 w-3.5" /> {MEAL_LABELS[mealType]}
                      </p>
                      {pkgs.length === 0
                        ? <div className="bg-gray-50 rounded-xl p-3 text-center text-xs text-gray-400 border border-dashed">لا يوجد عروض</div>
                        : <div className="flex gap-2 overflow-x-auto pb-1" style={{ scrollbarWidth: "none" }}>
                            {pkgs.map((pkg) => (
                              <div key={pkg.id} className="shrink-0 w-52 bg-white rounded-xl overflow-hidden shadow-sm border border-gray-100">
                                <div className="w-full bg-gray-100" style={{ aspectRatio: "420/283" }}>
                                  {pkg.imageUrl && <img src={pkg.imageUrl} alt={pkg.title} className="w-full h-full object-cover" />}
                                </div>
                                <div className="p-2.5 space-y-1">
                                  <div className="flex justify-between items-center gap-2">
                                    <span className="font-black text-xs line-clamp-1">{pkg.title}</span>
                                    <span className="text-xs font-black text-primary whitespace-nowrap shrink-0" dir="ltr" data-no-translate>{pkg.price} {pkg.currencyCode ?? "USD"}</span>
                                  </div>
                                  <p className="text-xs text-gray-500 line-clamp-2">{pkg.shortDescription}</p>
                                </div>
                              </div>
                            ))}
                          </div>
                      }
                    </div>
                  );
                })}
              </div>

              {/* Venue gallery */}
              {(restaurant.venueGallery ?? []).length > 1 && (
                <div className="px-3 pb-4">
                  <h2 className="font-black text-base mb-2">صور المكان</h2>
                  <div className="flex gap-2 overflow-x-auto pb-1" style={{ scrollbarWidth: "none" }}>
                    {restaurant.venueGallery.slice(1).map((img) => (
                      <img key={img.id} src={img.url} alt={img.alt} className="h-28 w-40 object-cover rounded-xl shrink-0" />
                    ))}
                  </div>
                </div>
              )}

              {/* Commercial reg link */}
              {restaurant.commercialRegImageUrl && (
                <div className="px-3 pb-4">
                  <a href={restaurant.commercialRegImageUrl} target="_blank" rel="noopener noreferrer"
                    className="flex items-center gap-2 text-sm text-primary underline underline-offset-2 font-bold">
                    📋 عرض صورة السجل التجاري
                  </a>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sticky action bar */}
        <div className="border-t px-5 py-4 shrink-0 bg-background space-y-3">
          {!showRejectField ? (
            <div className="flex gap-3">
              <button
                onClick={onApprove}
                disabled={isPending}
                className="flex-1 h-12 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-2xl font-black flex items-center justify-center gap-2 transition-colors"
              >
                <CheckCircle className="h-5 w-5" /> قبول / اعتماد
              </button>
              <button
                onClick={() => setShowRejectField(true)}
                disabled={isPending}
                className="flex-1 h-12 bg-red-500 hover:bg-red-600 disabled:opacity-60 text-white rounded-2xl font-black flex items-center justify-center gap-2 transition-colors"
              >
                <XCircle className="h-5 w-5" /> رفض
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <textarea
                className="w-full rounded-xl border bg-muted/50 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-300 resize-none"
                rows={3}
                placeholder="اكتب سبب الرفض لإرساله لصاحب المنشأة…"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                autoFocus
              />
              <div className="flex gap-2">
                <button
                  onClick={() => onReject(rejectReason)}
                  disabled={isPending || !rejectReason.trim()}
                  className="flex-1 h-11 bg-red-500 hover:bg-red-600 disabled:opacity-50 text-white rounded-xl font-black text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <XCircle className="h-4 w-4" /> تأكيد الرفض وإرسال السبب
                </button>
                <button
                  onClick={() => { setShowRejectField(false); setRejectReason(""); }}
                  className="h-11 px-4 rounded-xl bg-muted hover:bg-muted/80 text-sm font-bold transition-colors"
                >
                  إلغاء
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

type DetailTab = "overview" | "media" | "packages" | "admin" | "invoices";

const APPROVAL_LABELS: Record<string, { label: string; color: string }> = {
  approved: { label: "معتمد", color: "bg-emerald-100 text-emerald-700" },
  pending:  { label: "معلق",  color: "bg-amber-100 text-amber-700" },
  draft:    { label: "مسودة", color: "bg-gray-100 text-gray-600" },
  rejected: { label: "مرفوض", color: "bg-red-100 text-red-700" },
  hidden:   { label: "مخفي",  color: "bg-slate-100 text-slate-600" },
};

const SUB_LABELS: Record<string, { label: string; color: string }> = {
  active:  { label: "نشط",   color: "bg-emerald-100 text-emerald-700" },
  expired: { label: "غير مشترك", color: "bg-red-100 text-red-600" },
};

function InfoRow({ icon: Icon, label, value, href, copyable }: { icon: React.ElementType; label: string; value?: string | null; href?: string; copyable?: boolean }) {
  const { toast } = useToast();
  if (!value) return null;
  return (
    <div className="flex items-start gap-3 py-2.5 border-b last:border-0">
      <div className="w-8 h-8 rounded-lg bg-primary/8 flex items-center justify-center shrink-0 mt-0.5">
        <Icon className="h-4 w-4 text-primary" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs text-muted-foreground mb-0.5">{label}</p>
        <div className="flex items-center gap-2">
          {href
            ? <a href={href} target="_blank" rel="noopener noreferrer" className="text-sm font-bold text-primary underline underline-offset-2 break-all">{value}</a>
            : <p className="text-sm font-bold break-all">{value}</p>}
          {copyable && (
            <button
              onClick={() => { navigator.clipboard.writeText(value!); toast({ title: "تم النسخ", description: value, duration: 1500 }); }}
              className="shrink-0 w-6 h-6 rounded-lg bg-muted hover:bg-primary/10 flex items-center justify-center transition-colors"
              title="نسخ"
            >
              <Copy className="h-3 w-3 text-muted-foreground" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function RatingResetButton({ restaurantId, restaurantName }: { restaurantId: number; restaurantName: string }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const resetRating = useResetRestaurantRating();
  const [confirm, setConfirm] = useState(false);

  if (!confirm) {
    return (
      <button
        type="button"
        onClick={() => setConfirm(true)}
        className="mt-1 flex items-center gap-1.5 text-xs font-bold text-red-600 hover:text-red-800 transition-colors"
      >
        <RefreshCw className="h-3 w-3" />
        إعادة تعيين التقييم
      </button>
    );
  }

  return (
    <div className="mt-1 flex items-center gap-2 p-2 rounded-xl bg-red-50 border border-red-200">
      <span className="text-xs text-red-700 font-bold flex-1">هل أنت متأكد؟ سيُصبح التقييم صفراً.</span>
      <button type="button" onClick={() => setConfirm(false)} className="text-xs font-bold text-gray-600 hover:text-gray-800">إلغاء</button>
      <button
        type="button"
        disabled={resetRating.isPending}
        onClick={() => {
          resetRating.mutate(
            { restaurantId },
            {
              onSuccess: () => {
                toast({ title: "تم إعادة التعيين", description: `تم إعادة تعيين تقييم "${restaurantName}" إلى صفر` });
                setConfirm(false);
                void qc.invalidateQueries({ queryKey: getGetAdminRestaurantFullQueryKey(restaurantId) });
              },
              onError: () => toast({ variant: "destructive", title: "خطأ", description: "فشل إعادة تعيين التقييم" }),
            }
          );
        }}
        className="text-xs font-bold text-red-700 hover:text-red-900"
      >
        {resetRating.isPending ? "جاري..." : "نعم، إعادة تعيين"}
      </button>
    </div>
  );
}

function AdminPackagesPanel({
  restaurantId,
  packages,
  mealTypes,
  adminRole,
}: {
  restaurantId: number;
  packages: { id: number; mealType: string; title: string; imageUrl: string; price: number; currencyCode?: string; shortDescription: string; isActive: boolean }[];
  mealTypes: string[];
  adminRole?: string;
}) {
  const { toast } = useToast();
  const { language } = useLanguage();
  const { data: billingOverview } = useGetAdminOverview();
  const newPriceCurrency = billingOverview?.subscriptionCurrency ?? "SAR";
  const qc = useQueryClient();
  const canManage = ["super_admin", "verifier"].includes(adminRole ?? "");
  const isSuperAdmin = adminRole === "super_admin";

  const [showAdd, setShowAdd] = useState(false);
  const [editPkg, setEditPkg] = useState<typeof packages[0] | null>(null);
  const [addForm, setAddForm] = useState({ mealType: mealTypes[0] ?? "breakfast", title: "", imageUrl: "", price: "", shortDescription: "", isActive: true });
  const [packageMealTypeFilter, setPackageMealTypeFilter] = useState("all");
  const [packageStatusFilter, setPackageStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [packageSort, setPackageSort] = useState<"default" | "priceAsc" | "priceDesc" | "name">("default");

  const invalidate = () => void qc.invalidateQueries({ queryKey: ["admin-full", restaurantId] });
  const filteredPackages = useMemo(() => {
    const result = packages.filter((pkg) =>
      (packageMealTypeFilter === "all" || pkg.mealType === packageMealTypeFilter) &&
      (packageStatusFilter === "all" || (packageStatusFilter === "active" ? pkg.isActive : !pkg.isActive))
    );
    if (packageSort === "default") return result;
    return [...result].sort((a, b) => {
      if (packageSort === "priceAsc") return a.price - b.price || a.title.localeCompare(b.title, "ar");
      if (packageSort === "priceDesc") return b.price - a.price || a.title.localeCompare(b.title, "ar");
      return a.title.localeCompare(b.title, "ar");
    });
  }, [packages, packageMealTypeFilter, packageStatusFilter, packageSort]);

  const createPkg = useAdminCreateRestaurantPackage({ mutation: { onSuccess: () => { toast({ title: "تم إضافة الباقة" }); setShowAdd(false); invalidate(); }, onError: () => toast({ title: "خطأ في إضافة الباقة", variant: "destructive" }) } });
  const updatePkg = useAdminUpdateRestaurantPackage({ mutation: { onSuccess: () => { toast({ title: "تم تعديل الباقة" }); setEditPkg(null); invalidate(); }, onError: () => toast({ title: "خطأ في تعديل الباقة", variant: "destructive" }) } });
  const deletePkg = useAdminDeleteRestaurantPackage({ mutation: { onSuccess: () => { toast({ title: "تم حذف الباقة" }); invalidate(); }, onError: () => toast({ title: "خطأ في حذف الباقة", variant: "destructive" }) } });

  return (
    <div className="bg-muted/30 rounded-2xl p-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-black text-sm flex items-center gap-2"><UtensilsCrossed className="h-4 w-4 text-primary" /> عروض الوجبات ({filteredPackages.length}/{packages.length})</h3>
        {canManage && (
          <button onClick={() => { setAddForm({ mealType: mealTypes[0] ?? "breakfast", title: "", imageUrl: "", price: "", shortDescription: "", isActive: true }); setShowAdd(true); }}
            className="text-xs font-bold text-primary border border-primary/30 rounded-xl px-3 py-1 hover:bg-primary/5 transition-colors">+ إضافة باقة</button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <select
          aria-label="تصفية حسب نوع الوجبة"
          className="border rounded-xl px-2.5 py-1.5 text-xs font-bold bg-white"
          value={packageMealTypeFilter}
          onChange={(e) => setPackageMealTypeFilter(e.target.value)}
        >
          <option value="all">كل أنواع الوجبات</option>
          {mealTypes.map((mt) => <option key={mt} value={mt}>{MEAL_LABELS[mt] ?? mt}</option>)}
        </select>
        <select
          aria-label="تصفية حسب حالة الباقة"
          className="border rounded-xl px-2.5 py-1.5 text-xs font-bold bg-white"
          value={packageStatusFilter}
          onChange={(e) => setPackageStatusFilter(e.target.value as typeof packageStatusFilter)}
        >
          <option value="all">كل الحالات</option>
          <option value="active">النشطة فقط</option>
          <option value="inactive">المعطّلة فقط</option>
        </select>
        <select
          aria-label="ترتيب الباقات"
          className="border rounded-xl px-2.5 py-1.5 text-xs font-bold bg-white"
          value={packageSort}
          onChange={(e) => setPackageSort(e.target.value as typeof packageSort)}
        >
          <option value="default">الترتيب الافتراضي</option>
          <option value="priceAsc">السعر: من الأقل للأعلى</option>
          <option value="priceDesc">السعر: من الأعلى للأقل</option>
          <option value="name">الاسم: أبجدي</option>
        </select>
      </div>

      {/* Add form */}
      {showAdd && canManage && (
        <div className="bg-white border rounded-2xl p-4 mb-4 space-y-3">
          <p className="text-xs font-black text-muted-foreground mb-2">باقة جديدة</p>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs font-bold text-muted-foreground">نوع الوجبة</label>
              <select className="w-full border rounded-xl px-2 py-1.5 text-sm mt-0.5" value={addForm.mealType} onChange={e => setAddForm(f => ({ ...f, mealType: e.target.value }))}>
                {mealTypes.map(mt => <option key={mt} value={mt}>{MEAL_LABELS[mt] ?? mt}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-muted-foreground">{pick(language, "السعر", "Price")} <span dir="ltr" data-no-translate>({newPriceCurrency})</span></label>
              <input className="w-full border rounded-xl px-2 py-1.5 text-sm mt-0.5" type="text" inputMode="decimal" lang="en" min={0} max={99999} value={addForm.price} onChange={e => setAddForm(f => ({ ...f, price: e.target.value }))} />
            </div>
          </div>
          <div>
            <label className="text-xs font-bold text-muted-foreground">الاسم</label>
            <input className="w-full border rounded-xl px-2 py-1.5 text-sm mt-0.5" value={addForm.title} onChange={e => setAddForm(f => ({ ...f, title: e.target.value }))} />
          </div>
          <div>
            <label className="text-xs font-bold text-muted-foreground">وصف مختصر</label>
            <input className="w-full border rounded-xl px-2 py-1.5 text-sm mt-0.5" value={addForm.shortDescription} onChange={e => setAddForm(f => ({ ...f, shortDescription: e.target.value }))} />
          </div>
          <div>
            <label className="text-xs font-bold text-muted-foreground">رابط الصورة</label>
            <input className="w-full border rounded-xl px-2 py-1.5 text-sm mt-0.5" placeholder="https://" value={addForm.imageUrl} onChange={e => setAddForm(f => ({ ...f, imageUrl: e.target.value }))} />
          </div>
          <div className="flex items-center gap-2">
            <input type="checkbox" id="add-pkg-active" checked={addForm.isActive} onChange={e => setAddForm(f => ({ ...f, isActive: e.target.checked }))} />
            <label htmlFor="add-pkg-active" className="text-xs font-bold">نشط</label>
          </div>
          <div className="flex gap-2 justify-end">
            <button onClick={() => setShowAdd(false)} className="text-xs font-bold text-muted-foreground border rounded-xl px-3 py-1.5">إلغاء</button>
            <button disabled={createPkg.isPending} onClick={() => createPkg.mutate({ restaurantId, data: { mealType: addForm.mealType as MealType, title: addForm.title, imageUrl: addForm.imageUrl || undefined, price: Number(addForm.price || "0"), currencyCode: newPriceCurrency, shortDescription: addForm.shortDescription, isActive: addForm.isActive } })}
              className="text-xs font-bold bg-primary text-primary-foreground rounded-xl px-3 py-1.5 disabled:opacity-60">
              {createPkg.isPending ? "جاري الحفظ…" : "حفظ"}
            </button>
          </div>
        </div>
      )}

      {/* Edit form */}
      {editPkg && canManage && (
        <div className="bg-white border rounded-2xl p-4 mb-4 space-y-3">
          <p className="text-xs font-black text-muted-foreground mb-2">تعديل: {editPkg.title}</p>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs font-bold text-muted-foreground">السعر <span dir="ltr" data-no-translate>({editPkg.currencyCode ?? "USD"})</span></label>
              <input className="w-full border rounded-xl px-2 py-1.5 text-sm mt-0.5" type="text" inputMode="decimal" lang="en" min={0} max={99999}
                defaultValue={editPkg.price}
                onChange={e => setEditPkg(p => p ? { ...p, price: Number(e.target.value || "0") } : p)} />
            </div>
            <div className="flex items-end pb-1">
              <div className="flex items-center gap-2">
                <input type="checkbox" id="edit-pkg-active" checked={editPkg.isActive} onChange={e => setEditPkg(p => p ? { ...p, isActive: e.target.checked } : p)} />
                <label htmlFor="edit-pkg-active" className="text-xs font-bold">نشط</label>
              </div>
            </div>
          </div>
          <div>
            <label className="text-xs font-bold text-muted-foreground">الاسم</label>
            <input className="w-full border rounded-xl px-2 py-1.5 text-sm mt-0.5" defaultValue={editPkg.title}
              onChange={e => setEditPkg(p => p ? { ...p, title: e.target.value } : p)} />
          </div>
          <div>
            <label className="text-xs font-bold text-muted-foreground">وصف مختصر</label>
            <input className="w-full border rounded-xl px-2 py-1.5 text-sm mt-0.5" defaultValue={editPkg.shortDescription}
              onChange={e => setEditPkg(p => p ? { ...p, shortDescription: e.target.value } : p)} />
          </div>
          <div>
            <label className="text-xs font-bold text-muted-foreground">رابط الصورة</label>
            <input className="w-full border rounded-xl px-2 py-1.5 text-sm mt-0.5" defaultValue={editPkg.imageUrl}
              onChange={e => setEditPkg(p => p ? { ...p, imageUrl: e.target.value } : p)} />
          </div>
          <div className="flex gap-2 justify-end">
            <button onClick={() => setEditPkg(null)} className="text-xs font-bold text-muted-foreground border rounded-xl px-3 py-1.5">إلغاء</button>
            <button disabled={updatePkg.isPending} onClick={() => updatePkg.mutate({ restaurantId, packageId: editPkg.id, data: { title: editPkg.title, imageUrl: editPkg.imageUrl || undefined, price: editPkg.price, shortDescription: editPkg.shortDescription, isActive: editPkg.isActive } })}
              className="text-xs font-bold bg-primary text-primary-foreground rounded-xl px-3 py-1.5 disabled:opacity-60">
              {updatePkg.isPending ? "جاري الحفظ…" : "حفظ"}
            </button>
          </div>
        </div>
      )}

      {packages.length === 0
        ? <p className="text-sm text-muted-foreground">لا توجد عروض مضافة</p>
        : filteredPackages.length === 0
          ? <p className="text-sm text-muted-foreground bg-white/70 border border-dashed rounded-xl p-4 text-center">لا توجد باقات مطابقة للفلاتر الحالية</p>
          : <div className="space-y-3">
            {mealTypes.map(mt => {
              const Icon = MEAL_ICONS[mt] ?? Sun;
              const pkgs = filteredPackages.filter(p => p.mealType === mt);
              return (
                <div key={mt}>
                  <p className="text-xs font-black text-muted-foreground mb-2 flex items-center gap-1.5">
                    <Icon className="h-3.5 w-3.5" /> {MEAL_LABELS[mt]} ({pkgs.length})
                  </p>
                  {pkgs.length === 0
                    ? <div className="bg-white/70 border border-dashed rounded-xl p-2 text-center text-xs text-gray-400">لا يوجد</div>
                    : pkgs.map(pkg => (
                        <div key={pkg.id} className="flex gap-3 bg-white rounded-xl p-3 border mb-2">
                          {pkg.imageUrl && (
                            <img src={pkg.imageUrl} alt={pkg.title} className="w-16 h-16 rounded-lg object-cover shrink-0" />
                          )}
                          <div className="flex-1 min-w-0">
                            <div className="flex justify-between items-start gap-2">
                              <p className="font-black text-sm">{pkg.title}</p>
                              <span className="text-primary font-black text-sm shrink-0" dir="ltr" data-no-translate>{pkg.price} {pkg.currencyCode ?? "USD"}</span>
                            </div>
                            <p className="text-xs text-muted-foreground mt-0.5">{pkg.shortDescription}</p>
                            <div className="flex items-center gap-2 mt-1.5">
                              <span className={cn("text-xs font-bold px-2 py-0.5 rounded-full", pkg.isActive ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-gray-500")}>
                                {pkg.isActive ? "نشط" : "معطّل"}
                              </span>
                              {canManage && (
                                <>
                                  <button onClick={() => setEditPkg(pkg)} className="text-xs font-bold text-blue-600 hover:underline">تعديل</button>
                                  {isSuperAdmin && (
                                    <button onClick={() => { if (confirm(`حذف الباقة "${pkg.title}"؟`)) deletePkg.mutate({ restaurantId, packageId: pkg.id }); }}
                                      className="text-xs font-bold text-destructive hover:underline">حذف</button>
                                  )}
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                </div>
              );
            })}
          </div>}
    </div>
  );
}

function AdminRestaurantDetailPanel({
  restaurantId,
  onClose,
  onApprovalChange,
  onSubscriptionChange,
  subscriptionBusy,
  adminRole,
  approvalBusy,
  focusApproval,
  onViewOwnerRestaurants,
  onGoToOwner,
  onInvoiceDiscount,
}: {
  restaurantId: number;
  onClose: () => void;
  onApprovalChange: (id: number, status: string, reason?: string, startDate?: string) => void;
  onSubscriptionChange: (id: number, status: "active" | "expired", pricing?: "standard" | "free", endsOn?: string) => void;
  subscriptionBusy: boolean;
  adminRole?: string;
  approvalBusy: boolean;
  focusApproval: boolean;
  onViewOwnerRestaurants?: (ownerName: string) => void;
  onGoToOwner?: (ownerId: number) => void;
  onInvoiceDiscount: (invoice: DiscountTarget) => void;
}) {
  const { language: detailLanguage } = useLanguage();
  const { data: r, isLoading, isError, isFetching, refetch } = useGetAdminRestaurantFull(restaurantId, {
    query: { enabled: !!restaurantId, queryKey: ["admin-full", restaurantId] },
  });
  const { data: cities } = useListCities();
  const detailCityLabel = (cityNameAr?: string | null, cityNameEn?: string | null) => {
    if (!cityNameAr) return "—";
    if (detailLanguage !== "en") return cityNameAr;
    return cityNameEn || cities?.find((c) => c.nameAr === cityNameAr)?.nameEn || cityNameAr;
  };
  const [detailTab, setDetailTab] = useState<DetailTab>("overview");
  useEffect(() => { if (focusApproval) setDetailTab("admin"); }, [restaurantId, focusApproval]);
  const [rejectReason, setRejectReason] = useState("");
  const [showRejectField, setShowRejectField] = useState(false);
  const [adminNotesText, setAdminNotesText] = useState<string>("");
  const [notesSaved, setNotesSaved] = useState(false);
  const [ownerSearchQuery, setOwnerSearchQuery] = useState("");
  const [showOwnerSearch, setShowOwnerSearch] = useState(false);
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [editProfileForm, setEditProfileForm] = useState({ name: "", email: "", phone: "", commercialRegImageUrl: "", shopLicenseImageUrl: "", latitude: "", longitude: "", googleMapsUrl: "", commercialRegName: "", commercialRegNumber: "", cityId: "", kind: "restaurant" });
  // Reset edit state when switching restaurants
  useEffect(() => { setEditProfileOpen(false); }, [restaurantId]);
  const updateNotes = useUpdateRestaurantAdminNotes();
  const clearReapproval = useClearRestaurantReapproval();
  const updateProfile = useAdminUpdateRestaurantProfile();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const ownerSearchParams = ownerSearchQuery.trim().length >= 2 ? { search: ownerSearchQuery.trim(), limit: 8 } : {};
  const { data: ownerSearchResults } = useListAdminOwnerAccounts(ownerSearchParams, {
    query: { enabled: showOwnerSearch && ownerSearchQuery.trim().length >= 2, queryKey: ["admin-owner-search", ownerSearchQuery.trim()] }
  });

  // Sync adminNotes from fetched data
  React.useEffect(() => {
    if (r?.adminNotes !== undefined) setAdminNotesText(r.adminNotes ?? "");
  }, [r?.adminNotes]);

  const kindLabel = r?.kind === "cafe" ? "مقهى" : "مطعم";
  const mealTypes = r?.kind === "cafe" ? ["breakfast", "evening"] : ["breakfast", "lunch", "dinner"];
  
  const canManageApproval = ["super_admin", "verifier"].includes(adminRole || "");
  const canManageSub = ["super_admin", "finance_manager"].includes(adminRole || "");
  const isSuperAdmin = adminRole === "super_admin";

  const tabs: { id: DetailTab; label: string; icon: React.ElementType }[] = [
    { id: "overview",  label: "نظرة عامة",      icon: Info },
    { id: "media",     label: "الوسائط",         icon: Image },
    { id: "packages",  label: "العروض والمنيو",  icon: ClipboardList },
    { id: "invoices",  label: "الفواتير",        icon: Receipt },
    { id: "admin",     label: "الإدارة",         icon: ShieldCheck },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in duration-200" dir="rtl">
      <div className="relative w-full max-w-2xl bg-background rounded-t-[2rem] md:rounded-[2rem] shadow-2xl flex flex-col max-h-[96dvh] md:max-h-[90vh] animate-in slide-in-from-bottom-4 md:slide-in-from-bottom-2 duration-300">

        {/* Header */}
        <div className="flex items-center gap-3 px-5 py-4 border-b shrink-0">
          {(r?.logoUrl || (r as { coverImageUrl?: string | null })?.coverImageUrl)
            ? <img src={r!.logoUrl || (r as { coverImageUrl?: string | null }).coverImageUrl!} alt="" className="w-10 h-10 rounded-xl object-cover border border-border" />
            : <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center font-black text-primary text-lg">{r?.name?.charAt(0) ?? "?"}</div>}
          <div className="flex-1 min-w-0">
            <h2 className="font-black text-base leading-tight truncate">{isLoading ? "جاري التحميل…" : (r?.name ?? pick(detailLanguage, "الملف الكامل للمنشأة", "Venue full profile"))}</h2>
            {r && (
              <p className="text-xs text-muted-foreground flex items-center gap-2 flex-wrap">
                <button
                  onClick={() => { navigator.clipboard.writeText(String(r.id)); toast({ title: "✓ تم نسخ معرّف المنشأة", description: `ID: ${r.id}` }); }}
                  className="font-mono text-muted-foreground hover:text-foreground transition-colors"
                  title="نسخ معرّف المنشأة"
                >
                  #{r.id}
                </button>
                <span>{kindLabel} · <span data-no-translate>{detailCityLabel(r.cityNameAr, (r as { cityNameEn?: string | null }).cityNameEn)}</span></span>
                {r.subscriptionStatus === "active" && (
                  <span className="font-bold" data-no-translate>
                    · {r.subscriptionAutomatic ? pick(detailLanguage, "حتى الإيقاف", "Until stopped") : (
                      <>{pick(detailLanguage, "ينتهي في", "Ends on")} <bdi dir="ltr">{r.subscriptionEndsAt.slice(0, 10)}</bdi></>
                    )}
                  </span>
                )}
              </p>
            )}
          </div>
          <button onClick={onClose} className="w-9 h-9 rounded-full bg-muted flex items-center justify-center hover:bg-muted/80 transition-colors shrink-0">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Pending approval quick-action banner */}
        {r && (r.approvalStatus === "pending" || r.approvalStatus === "draft") && canManageApproval && (
          <div className="flex items-center gap-3 px-5 py-3 bg-amber-50 border-b shrink-0 flex-wrap">
            <span className="text-xs font-black text-amber-800 flex items-center gap-1.5">⏳ هذه المنشأة تنتظر المراجعة والاعتماد</span>
            <div className="flex gap-2 mr-auto">
              <button
                onClick={() => isSuperAdmin ? setDetailTab("admin") : onApprovalChange(r.id, "approved")}
                className="h-8 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs transition-colors"
              >✅ اعتماد ونشر</button>
              <button
                onClick={() => onApprovalChange(r.id, "rejected")}
                className="h-8 px-3 rounded-xl bg-red-500 hover:bg-red-600 text-white font-black text-xs transition-colors"
              >❌ رفض</button>
            </div>
          </div>
        )}

        {/* Tab bar */}
        <div className="flex border-b shrink-0 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
          {tabs.map(t => (
            <button
              key={t.id}
              disabled={!r}
              onClick={() => setDetailTab(t.id)}
              className={cn(
                "flex items-center gap-1.5 px-4 py-3 text-xs font-bold whitespace-nowrap border-b-2 transition-colors shrink-0",
                detailTab === t.id
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              <t.icon className="h-3.5 w-3.5" /> {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="overflow-y-auto flex-1">
          {!isLoading && (isError || !r) && (
            <div data-testid="admin-profile-load-error" role="alert" className="p-8 min-h-48 flex flex-col items-center justify-center gap-3 text-center">
              <p className="font-bold">{pick(detailLanguage, "تعذّر تحميل الملف الكامل للمنشأة", "Unable to load the venue profile")}</p>
              <p className="text-sm text-muted-foreground">{pick(detailLanguage, "تحقق من اتصالك وصلاحية جلستك ثم أعد المحاولة.", "Check your connection and session, then try again.")}</p>
              <button type="button" data-testid="button-retry-admin-profile" className="rounded-xl border border-border px-4 py-2 text-sm font-bold hover:bg-muted disabled:opacity-50" disabled={isFetching} onClick={() => void refetch()}>
                {pick(detailLanguage, isFetching ? "جارٍ التحميل…" : "إعادة المحاولة", isFetching ? "Loading…" : "Try again")}
              </button>
            </div>
          )}
          {isLoading && (
            <div className="flex items-center justify-center h-60">
              <div className="w-10 h-10 rounded-full border-4 border-primary/30 border-t-primary animate-spin" />
            </div>
          )}

          {r && detailTab === "overview" && (
            <div className="p-5 space-y-5">
              {/* Status badges */}
              <div className="flex flex-wrap gap-2">
                <span className={cn("text-xs font-black px-3 py-1.5 rounded-full", APPROVAL_LABELS[r.approvalStatus]?.color)}>
                  {APPROVAL_LABELS[r.approvalStatus]?.label ?? r.approvalStatus}
                </span>
                <span className={cn("text-xs font-black px-3 py-1.5 rounded-full",
                  r.approvalStatus === "pending" ? "bg-amber-100 text-amber-700" : SUB_LABELS[r.subscriptionStatus]?.color)}>
                  اشتراك: {r.approvalStatus === "pending" ? "معلق" : (SUB_LABELS[r.subscriptionStatus]?.label ?? r.subscriptionStatus)}
                </span>
                <span className="text-xs font-black px-3 py-1.5 rounded-full bg-blue-50 text-blue-700">
                  {kindLabel}
                </span>
                {!r.requiresReApproval && canManageApproval && (
                  <button
                    onClick={() => {
                      fetch(`${import.meta.env.BASE_URL}api/admin/restaurants/${r.id}/set-reapproval`, { method: "PATCH", credentials: "include" })
                        .then(res => res.ok ? res.json() : Promise.reject())
                        .then(() => { queryClient.invalidateQueries({ queryKey: getGetAdminOverviewQueryKey() }); queryClient.invalidateQueries({ queryKey: getGetAdminRestaurantFullQueryKey(r.id) }); toast({ title: "🔁 تم وضع علامة إعادة المراجعة" }); })
                        .catch(() => toast({ title: "خطأ", variant: "destructive" }));
                    }}
                    className="text-xs font-black px-3 py-1.5 rounded-full bg-orange-50 text-orange-600 border border-orange-200 hover:bg-orange-100 transition-colors flex items-center gap-1"
                    title="طلب إعادة مراجعة من المالك"
                  >
                    <AlertTriangle className="w-3 h-3" /> وضع علامة مراجعة
                  </button>
                )}
                {r.requiresReApproval && (
                  <span className="text-xs font-black px-3 py-1.5 rounded-full bg-orange-100 text-orange-700 border border-orange-200 flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" /> يحتاج إعادة مراجعة
                    <button
                      onClick={() => clearReapproval.mutate({ restaurantId: r.id }, {
                        onSuccess: () => {
                          queryClient.invalidateQueries({ queryKey: getGetAdminOverviewQueryKey() });
                          queryClient.invalidateQueries({ queryKey: getGetAdminRestaurantFullQueryKey(r.id) });
                          toast({ title: "✓ تم إغلاق علامة المراجعة" });
                        },
                        onError: () => toast({ title: "خطأ", variant: "destructive" }),
                      })}
                      disabled={clearReapproval.isPending}
                      className="mr-1 text-[10px] bg-orange-200 hover:bg-orange-300 text-orange-900 rounded-full px-2 py-0.5 font-bold transition-colors"
                      title="إغلاق علامة المراجعة"
                    >
                      ✓ تم المراجعة
                    </button>
                  </span>
                )}
              </div>

              {/* Basic info */}
              <div className="bg-muted/30 rounded-2xl p-4">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-black text-sm flex items-center gap-2"><Building2 className="h-4 w-4 text-primary" /> البيانات الأساسية</h3>
                  {isSuperAdmin && !editProfileOpen && (
                    <button onClick={() => { setEditProfileOpen(true); setEditProfileForm({ name: r.name ?? "", email: r.email ?? "", phone: r.phone ?? "", commercialRegImageUrl: r.commercialRegImageUrl ?? "", shopLicenseImageUrl: r.shopLicenseImageUrl ?? "", latitude: r.latitude != null ? String(r.latitude) : "", longitude: r.longitude != null ? String(r.longitude) : "", googleMapsUrl: r.googleMapsUrl ?? "", commercialRegName: r.commercialRegName ?? "", commercialRegNumber: r.commercialRegNumber ?? "", cityId: r.cityId != null ? String(r.cityId) : "", kind: r.kind ?? "restaurant" }); }} className="h-7 px-2.5 rounded-lg bg-primary/10 text-primary text-[10px] font-black hover:bg-primary/20 transition-colors flex items-center gap-1">
                      <Edit className="h-3 w-3" /> تعديل
                    </button>
                  )}
                </div>
                {editProfileOpen && isSuperAdmin ? (
                  <div className="space-y-2 pb-2">
                    <div>
                      <label className="text-[10px] font-bold text-muted-foreground">الاسم التجاري</label>
                      <input value={editProfileForm.name} onChange={(e) => setEditProfileForm(f => ({ ...f, name: e.target.value }))} className="w-full h-9 px-3 rounded-xl border text-sm bg-background focus:ring-2 focus:ring-primary outline-none mt-0.5" maxLength={120} />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-muted-foreground">البريد الإلكتروني</label>
                      <input type="email" value={editProfileForm.email} onChange={(e) => setEditProfileForm(f => ({ ...f, email: e.target.value }))} className="w-full h-9 px-3 rounded-xl border text-sm bg-background focus:ring-2 focus:ring-primary outline-none mt-0.5" dir="ltr" maxLength={254} />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-muted-foreground">رقم الجوال</label>
                      <input type="tel" value={editProfileForm.phone} onChange={(e) => setEditProfileForm(f => ({ ...f, phone: e.target.value }))} className="w-full h-9 px-3 rounded-xl border text-sm bg-background focus:ring-2 focus:ring-primary outline-none mt-0.5" dir="ltr" maxLength={20} />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-muted-foreground">رابط الخريطة (Google Maps)</label>
                      <input type="url" value={editProfileForm.googleMapsUrl} onChange={(e) => setEditProfileForm(f => ({ ...f, googleMapsUrl: e.target.value }))} className="w-full h-9 px-3 rounded-xl border text-sm bg-background focus:ring-2 focus:ring-primary outline-none mt-0.5" dir="ltr" maxLength={500} placeholder="https://maps.google.com/..." />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] font-bold text-muted-foreground">النوع</label>
                        <select value={editProfileForm.kind} onChange={(e) => setEditProfileForm(f => ({ ...f, kind: e.target.value }))} className="w-full h-9 px-3 rounded-xl border text-sm bg-background focus:ring-2 focus:ring-primary outline-none mt-0.5" dir="rtl">
                          <option value="restaurant">مطعم</option>
                          <option value="cafe">كفيه</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-muted-foreground">المدينة</label>
                      <select value={editProfileForm.cityId} onChange={(e) => setEditProfileForm(f => ({ ...f, cityId: e.target.value }))} className="w-full h-9 px-3 rounded-xl border text-sm bg-background focus:ring-2 focus:ring-primary outline-none mt-0.5" dir="rtl">
                        <option value="">— لا تغيير —</option>
                        {(cities ?? []).map((c) => <option key={c.id} value={c.id}>{c.nameAr}</option>)}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] font-bold text-muted-foreground">اسم السجل التجاري</label>
                        <input value={editProfileForm.commercialRegName} onChange={(e) => setEditProfileForm(f => ({ ...f, commercialRegName: e.target.value }))} className="w-full h-9 px-3 rounded-xl border text-sm bg-background focus:ring-2 focus:ring-primary outline-none mt-0.5" maxLength={200} placeholder="الاسم في السجل..." />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-muted-foreground">رقم السجل التجاري</label>
                        <input value={editProfileForm.commercialRegNumber} onChange={(e) => setEditProfileForm(f => ({ ...f, commercialRegNumber: e.target.value }))} className="w-full h-9 px-3 rounded-xl border text-sm bg-background focus:ring-2 focus:ring-primary outline-none mt-0.5" dir="ltr" maxLength={10} placeholder="1234567890" />
                      </div>
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-muted-foreground">رابط صورة السجل التجاري</label>
                      <input type="url" value={editProfileForm.commercialRegImageUrl} onChange={(e) => setEditProfileForm(f => ({ ...f, commercialRegImageUrl: e.target.value }))} className="w-full h-9 px-3 rounded-xl border text-sm bg-background focus:ring-2 focus:ring-primary outline-none mt-0.5" dir="ltr" maxLength={1000} placeholder="https://..." />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-muted-foreground">رابط صورة رخصة المحل</label>
                      <input type="url" value={editProfileForm.shopLicenseImageUrl} onChange={(e) => setEditProfileForm(f => ({ ...f, shopLicenseImageUrl: e.target.value }))} className="w-full h-9 px-3 rounded-xl border text-sm bg-background focus:ring-2 focus:ring-primary outline-none mt-0.5" dir="ltr" maxLength={1000} placeholder="https://..." />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] font-bold text-muted-foreground">خط العرض (Latitude)</label>
                        <input type="text" inputMode="decimal" lang="en" step="any" value={editProfileForm.latitude} onChange={(e) => setEditProfileForm(f => ({ ...f, latitude: e.target.value }))} className="w-full h-9 px-3 rounded-xl border text-sm bg-background focus:ring-2 focus:ring-primary outline-none mt-0.5" dir="ltr" placeholder="24.7136..." />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-muted-foreground">خط الطول (Longitude)</label>
                        <input type="text" inputMode="decimal" lang="en" step="any" value={editProfileForm.longitude} onChange={(e) => setEditProfileForm(f => ({ ...f, longitude: e.target.value }))} className="w-full h-9 px-3 rounded-xl border text-sm bg-background focus:ring-2 focus:ring-primary outline-none mt-0.5" dir="ltr" placeholder="46.6753..." />
                      </div>
                    </div>
                    <div className="flex gap-2 pt-1">
                      <button
                        disabled={updateProfile.isPending || !editProfileForm.name.trim()}
                        onClick={() => {
                          updateProfile.mutate(
                            { restaurantId: r.id, data: { name: editProfileForm.name.trim(), email: editProfileForm.email.trim() || undefined, phone: editProfileForm.phone.trim() || undefined, commercialRegImageUrl: editProfileForm.commercialRegImageUrl.trim() || null, shopLicenseImageUrl: editProfileForm.shopLicenseImageUrl.trim() || null, latitude: editProfileForm.latitude.trim() ? parseFloat(editProfileForm.latitude) : undefined, longitude: editProfileForm.longitude.trim() ? parseFloat(editProfileForm.longitude) : undefined, googleMapsUrl: editProfileForm.googleMapsUrl.trim() || null, commercialRegName: editProfileForm.commercialRegName.trim() || undefined, commercialRegNumber: editProfileForm.commercialRegNumber.trim() || undefined, cityId: editProfileForm.cityId.trim() ? parseInt(editProfileForm.cityId, 10) : undefined, kind: editProfileForm.kind as "restaurant" | "cafe" } },
                            {
                              onSuccess: () => {
                                toast({ title: "✓ تم تحديث البيانات" });
                                setEditProfileOpen(false);
                                queryClient.invalidateQueries({ queryKey: getGetAdminRestaurantFullQueryKey(r.id) });
                                queryClient.invalidateQueries({ queryKey: getGetAdminOverviewQueryKey() });
                              },
                              onError: () => toast({ title: "خطأ", description: "تعذّر حفظ التغييرات", variant: "destructive" }),
                            }
                          );
                        }}
                        className="flex-1 h-8 bg-primary text-primary-foreground rounded-xl text-xs font-black hover:bg-primary/90 transition-colors disabled:opacity-50"
                      >
                        {updateProfile.isPending ? "جاري الحفظ…" : "💾 حفظ"}
                      </button>
                      <button onClick={() => setEditProfileOpen(false)} className="h-8 px-3 rounded-xl border text-xs font-bold hover:bg-muted transition-colors">إلغاء</button>
                    </div>
                  </div>
                ) : null}
                <InfoRow icon={Hash}      label="رقم المنشأة (ID)"     value={String(r.id)} />
                {(r as { siblingRestaurantsCount?: number }).siblingRestaurantsCount != null && (
                  <InfoRow icon={Store} label="منشآت المالك الإجمالية" value={`${(r as { siblingRestaurantsCount?: number }).siblingRestaurantsCount} منشأة`} />
                )}
                <InfoRow icon={Building2} label="الاسم التجاري"        value={r.name} />
                <InfoRow icon={MapPin}    label="المدينة"               value={detailCityLabel(r.cityNameAr, (r as { cityNameEn?: string | null }).cityNameEn)} />
                <InfoRow icon={Info}      label="النوع"                 value={kindLabel} />
                <InfoRow icon={Star}      label="نوع المطبخ"            value={r.cuisineType ?? undefined} />
                {r.commercialRegName && <InfoRow icon={Building2} label="اسم السجل التجاري" value={r.commercialRegName} />}
                {r.commercialRegNumber && <InfoRow icon={Hash} label="رقم السجل التجاري" value={r.commercialRegNumber} />}
                <InfoRow icon={FileText}  label="نبذة"                  value={r.summary} />
                <InfoRow icon={Phone}     label="رقم الجوال"           value={r.phone} href={`tel:${r.phone}`} copyable />
                <InfoRow icon={User}      label="البريد الإلكتروني"    value={r.email ?? undefined} href={r.email ? `mailto:${r.email}` : undefined} copyable />
                <InfoRow icon={Globe}     label="رابط الموقع على الخريطة" value={r.googleMapsUrl ?? undefined} href={r.googleMapsUrl ?? undefined} />
                {r.latitude != null && r.longitude != null && (
                  <InfoRow icon={MapPin} label="الإحداثيات" value={`${r.latitude}, ${r.longitude}`} href={`https://www.google.com/maps?q=${r.latitude},${r.longitude}`} />
                )}
                <InfoRow icon={Star}      label="التقييم"               value={`${parseFloat(r.rating).toFixed(1)} ⭐ (${r.ratingCount} تقييم)`} />
                {isSuperAdmin && <RatingResetButton restaurantId={r.id} restaurantName={r.name} />}
                <InfoRow icon={Calendar}  label="تاريخ التسجيل"         value={adminDate(r.createdAt, { year: "numeric", month: "long", day: "numeric" }, detailLanguage)} />
                {r.subscriptionStatus === "active" && <InfoRow icon={Calendar} label={pick(detailLanguage, "انتهاء الاشتراك", "Subscription end")}
                  value={r.subscriptionAutomatic ? pick(detailLanguage, "حتى الإيقاف", "Until stopped") : r.subscriptionEndsAt.slice(0, 10)} />}
                <InfoRow icon={ShieldCheck} label="حالة الاشتراك" value={r.subscriptionStatus === "active" ? "نشط ✅" : r.subscriptionStatus === "expired" ? "منتهي ❌" : "غير نشط"} />
              </div>

              {/* Owner account info */}
              {r.owner && (
                <div className="bg-muted/30 rounded-2xl p-4">
                  <h3 className="font-black text-sm mb-3 flex items-center gap-2"><User className="h-4 w-4 text-primary" /> حساب المالك</h3>
                  <InfoRow icon={User}    label="الاسم"             value={r.owner.name} />
                  <InfoRow icon={User}    label="البريد الإلكتروني" value={r.owner.email} href={`mailto:${r.owner.email}`} />
                  {r.owner.phone && <InfoRow icon={Phone} label="رقم الجوال" value={r.owner.phone} href={`tel:${r.owner.phone}`} />}
                  <InfoRow icon={Info}    label="حالة الحساب"       value={r.owner.isActive ? "نشط ✅" : "معطّل ❌"} />
                  <div className="flex gap-2 flex-wrap mt-3">
                    {onViewOwnerRestaurants && (
                      <button
                        onClick={() => { onViewOwnerRestaurants(r.owner!.name); onClose(); }}
                        className="h-8 px-3 text-xs bg-primary/10 hover:bg-primary/20 text-primary rounded-xl font-bold flex items-center gap-1.5 transition-colors"
                      >
                        <Store className="h-3.5 w-3.5" /> منشآت المالك
                      </button>
                    )}
                    {onGoToOwner && r.owner && (
                      <button
                        onClick={() => { onGoToOwner(r.owner!.id); onClose(); }}
                        className="h-8 px-3 text-xs bg-violet-50 hover:bg-violet-100 text-violet-700 rounded-xl font-bold flex items-center gap-1.5 transition-colors"
                      >
                        <User className="h-3.5 w-3.5" /> ملف المالك
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Commercial reg / Shop license */}
              <div className="bg-muted/30 rounded-2xl p-4">
                <h3 className="font-black text-sm mb-3 flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-primary" /> السجل التجاري ورخصة المحل</h3>
                {r.commercialRegNumber || r.commercialRegName ? (
                  <>
                    <InfoRow icon={Hash}      label="رقم السجل التجاري"  value={r.commercialRegNumber ?? undefined} />
                    <InfoRow icon={Building2} label="الاسم في السجل"      value={r.commercialRegName ?? undefined} />
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground mb-2">لم يتم إدخال بيانات السجل التجاري</p>
                )}
                <div className="mt-3">
                  <p className="text-xs font-bold text-muted-foreground mb-2">السجل التجاري</p>
                  {r.commercialRegImageUrl ? (
                    <RegulatoryDocPreview url={r.commercialRegImageUrl} label="السجل التجاري" testId="doc-admin-cr" />
                  ) : (
                    <p className="text-sm text-muted-foreground">لم يتم رفع صورة السجل التجاري</p>
                  )}
                </div>
                <div className="mt-4">
                  <p className="text-xs font-bold text-muted-foreground mb-2">رخصة المحل</p>
                  {r.shopLicenseImageUrl ? (
                    <RegulatoryDocPreview url={r.shopLicenseImageUrl} label="رخصة المحل" testId="doc-admin-license" />
                  ) : (
                    <p className="text-sm text-muted-foreground">لم يتم رفع صورة رخصة المحل</p>
                  )}
                </div>
              </div>

              {/* Rejection reason */}
              {r.rejectionReason && (
                <div className="bg-red-50 border border-red-200 rounded-2xl p-4">
                  <h3 className="font-black text-sm text-red-700 mb-1 flex items-center gap-2"><XCircle className="h-4 w-4" /> سبب الرفض</h3>
                  <p className="text-sm text-red-700">{r.rejectionReason}</p>
                </div>
              )}
            </div>
          )}

          {r && detailTab === "media" && (
            <div className="p-5 space-y-5">
              {/* Logo */}
              <div className="bg-muted/30 rounded-2xl p-4">
                <h3 className="font-black text-sm mb-3 flex items-center gap-2"><Image className="h-4 w-4 text-primary" /> الشعار (Logo)</h3>
                {r.logoUrl
                  ? <img src={r.logoUrl} alt="logo" className="w-32 h-32 rounded-2xl object-cover border bg-white" />
                  : <p className="text-sm text-muted-foreground">لا يوجد شعار</p>}
              </div>

              {/* Cover image */}
              {(r as { coverImageUrl?: string | null }).coverImageUrl && (
                <div className="bg-muted/30 rounded-2xl p-4">
                  <h3 className="font-black text-sm mb-3 flex items-center gap-2"><Image className="h-4 w-4 text-primary" /> صورة الغلاف (Cover)</h3>
                  <a href={(r as { coverImageUrl?: string | null }).coverImageUrl!} target="_blank" rel="noopener noreferrer">
                    <img src={(r as { coverImageUrl?: string | null }).coverImageUrl!} alt="cover" className="w-full max-h-52 object-cover rounded-xl border" />
                  </a>
                </div>
              )}

              {/* Venue gallery */}
              <div className="bg-muted/30 rounded-2xl p-4">
                <h3 className="font-black text-sm mb-3 flex items-center gap-2"><Image className="h-4 w-4 text-primary" /> صور المكان ({r.venueGallery.length})</h3>
                {r.venueGallery.length === 0
                  ? <p className="text-sm text-muted-foreground">لا توجد صور</p>
                  : <div className="grid grid-cols-2 gap-2">
                      {r.venueGallery.map((img, i) => (
                        <a key={img.id} href={img.url} target="_blank" rel="noopener noreferrer">
                          <img src={img.url} alt={img.alt || `صورة ${i + 1}`} className="w-full aspect-video object-cover rounded-xl border" />
                        </a>
                      ))}
                    </div>}
              </div>

              {/* Menu gallery */}
              <div className="bg-muted/30 rounded-2xl p-4">
                <h3 className="font-black text-sm mb-3 flex items-center gap-2"><FileText className="h-4 w-4 text-primary" /> صور المنيو ({r.menuGallery.length})</h3>
                {r.menuGallery.length === 0
                  ? <p className="text-sm text-muted-foreground">لا توجد صور</p>
                  : <div className="grid grid-cols-2 gap-2">
                      {r.menuGallery.map((img, i) => (
                        <a key={img.id} href={img.url} target="_blank" rel="noopener noreferrer">
                          <img src={img.url} alt={img.alt || `منيو ${i + 1}`} className="w-full aspect-video object-cover rounded-xl border" />
                        </a>
                      ))}
                    </div>}
              </div>
            </div>
          )}

          {r && detailTab === "packages" && (
            <div className="p-5 space-y-5">
              {/* Meal packages */}
              <AdminPackagesPanel restaurantId={r.id} packages={r.packages} mealTypes={mealTypes} adminRole={adminRole} />

              {/* Menu items */}
              <div className="bg-muted/30 rounded-2xl p-4">
                <h3 className="font-black text-sm mb-4 flex items-center gap-2"><ClipboardList className="h-4 w-4 text-primary" /> قائمة المنيو ({r.menuItems.length} صنف)</h3>
                {r.menuItems.length === 0
                  ? <p className="text-sm text-muted-foreground">لا توجد أصناف مضافة</p>
                  : (() => {
                      const cats = [...new Set(r.menuItems.map(i => i.category))];
                      return cats.map(cat => (
                        <div key={cat} className="mb-4">
                          <p className="text-xs font-black text-muted-foreground mb-2 border-b pb-1">{cat}</p>
                          <div className="space-y-1">
                            {r.menuItems.filter(i => i.category === cat).map(item => (
                              <div key={item.id} className="flex justify-between items-center bg-white rounded-xl px-3 py-2 border">
                                <span className="text-sm font-bold">{item.name}</span>
                                <span className="text-sm font-black text-primary">{item.price} ر</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ));
                    })()}
              </div>
            </div>
          )}

          {r && detailTab === "invoices" && (
            <RestaurantInvoicesTab restaurantId={r.id} restaurantName={r.name} adminRole={adminRole} onDiscount={onInvoiceDiscount} />
          )}

          {r && detailTab === "admin" && (
            <div className="p-5 space-y-5">
              {/* View public page */}
              {r.approvalStatus === "approved" && r.subscriptionStatus === "active" && (
                <a href={`/restaurant/${r.id}`} target="_blank" rel="noopener noreferrer"
                  className="flex items-center gap-2 text-xs font-bold text-primary hover:text-primary/80 bg-primary/5 hover:bg-primary/10 border border-primary/20 rounded-xl px-4 py-2.5 transition-colors w-full">
                  <Eye className="h-4 w-4" />
                  فتح الصفحة العامة للزوار
                </a>
              )}

              {/* Analytics */}
              <div className="bg-muted/30 rounded-2xl p-4">
                <h3 className="font-black text-sm mb-4 flex items-center gap-2"><BarChart3 className="h-4 w-4 text-primary" /> الإحصائيات</h3>
                <div className="grid grid-cols-4 gap-3">
                  {[
                    { icon: Eye,      label: "زيارات",  value: r.analytics.visitClicks, color: "text-primary bg-primary/10" },
                    { icon: PhoneCall, label: "اتصالات", value: r.analytics.callClicks, color: "text-emerald-600 bg-emerald-50" },
                    { icon: MapPin,    label: "موقع",    value: r.analytics.locationClicks, color: "text-indigo-600 bg-indigo-50" },
                    { icon: Share2,   label: "مشاركة",  value: r.analytics.shareClicks, color: "text-amber-600 bg-amber-50" },
                  ].map(({ icon: Icon, label, value, color }) => (
                    <div key={label} className="bg-white rounded-2xl p-3 border text-center">
                      <div className={cn("w-9 h-9 rounded-xl flex items-center justify-center mx-auto mb-2", color)}>
                        <Icon className="h-4 w-4" />
                      </div>
                      <p className="text-xl font-black">{value}</p>
                      <p className="text-xs text-muted-foreground">{label}</p>
                    </div>
                  ))}
                  {(r as { totalPaidRevenue?: number }).totalPaidRevenue != null && (
                    <div className="bg-white rounded-2xl p-3 border text-center">
                      <div className="w-9 h-9 rounded-xl flex items-center justify-center mx-auto mb-2 text-teal-700 bg-teal-50">
                        <Banknote className="h-4 w-4" />
                      </div>
                      <p className="text-xl font-black text-teal-700" dir="ltr" data-no-translate>{usd(r.paidRevenueByCurrency?.find(total => total.currency === "USD")?.amount ?? r.totalPaidRevenue, "USD")}</p>
                      <p className="text-xs text-muted-foreground">إيرادات مدفوعة (USD)</p>
                    </div>
                  )}
                  {r.paidRevenueByCurrency?.filter(total => total.currency !== "USD").map(total => (
                    <div key={total.currency} className="bg-white rounded-2xl p-3 border text-center" data-no-translate>
                      <p className="text-xl font-black text-teal-700" dir="ltr">{usd(total.amount, total.currency)}</p>
                      <p className="text-xs text-muted-foreground">{pick(detailLanguage, "إيرادات الاشتراكات المدفوعة", "Paid subscription revenue")}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Daily analytics trend chart */}
              {(r as { dailyAnalytics?: { day: string; visitClicks: number; callClicks: number; locationClicks: number; shareClicks: number }[] }).dailyAnalytics?.length ? (
                <div className="bg-muted/30 rounded-2xl p-4">
                  <h3 className="font-black text-sm mb-3 flex items-center gap-2"><BarChart3 className="h-4 w-4 text-primary" /> أداء آخر 30 يوم</h3>
                  <ResponsiveContainer width="100%" height={120}>
                    <LineChart data={(r as { dailyAnalytics?: { day: string; visitClicks: number; callClicks: number; locationClicks: number; shareClicks: number }[] }).dailyAnalytics} margin={{ top: 4, right: 4, left: -28, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                      <XAxis dataKey="day" tick={{ fontSize: 8, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} tickFormatter={(v: string) => v.slice(5)} />
                      <YAxis tick={{ fontSize: 8, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} allowDecimals={false} />
                      <Tooltip contentStyle={{ borderRadius: "0.75rem", fontSize: "0.7rem", border: "1px solid var(--border)", background: "var(--background)" }} formatter={(v: number, name: string) => [v, name === "visitClicks" ? "زيارات" : name === "callClicks" ? "اتصالات" : name === "locationClicks" ? "موقع" : "مشاركة"]} />
                      <Line type="monotone" dataKey="visitClicks" stroke="hsl(var(--primary))" strokeWidth={1.5} dot={false} />
                      <Line type="monotone" dataKey="callClicks" stroke="#10b981" strokeWidth={1.5} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : null}

              {/* Approval control */}
              {canManageApproval && (
              <div className="bg-muted/30 rounded-2xl p-4">
                <h3 className="font-black text-sm mb-4 flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-primary" /> حالة الاعتماد</h3>
                {isSuperAdmin && <AdminPublicationControl branchId={r.id} savedDate={r.startDate} busy={approvalBusy}
                  onApprove={date => onApprovalChange(r.id, "approved", undefined, date)} />}
                <div className="flex flex-wrap gap-2">
                  {[
                    { v: "approved", label: "✅ اعتماد ونشر",   cls: "bg-emerald-600 hover:bg-emerald-700 text-white" },
                    { v: "pending",  label: "⏸ تعليق",          cls: "bg-amber-500 hover:bg-amber-600 text-white" },
                    { v: "hidden",   label: "🙈 إخفاء",          cls: "bg-slate-500 hover:bg-slate-600 text-white" },
                  ].map(opt => (
                    <button
                      key={opt.v}
                      onClick={() => { setShowRejectField(false); onApprovalChange(r.id, opt.v); }}
                      hidden={isSuperAdmin && opt.v === "approved"}
                      disabled={approvalBusy}
                      className={cn("h-10 px-4 rounded-xl text-xs font-black transition-colors", opt.cls,
                        r.approvalStatus === opt.v && "ring-2 ring-offset-1 ring-black/20")}
                    >
                      {opt.label}
                    </button>
                  ))}
                  <button
                    onClick={() => setShowRejectField(v => !v)}
                    className={cn("h-10 px-4 rounded-xl text-xs font-black bg-red-500 hover:bg-red-600 text-white transition-colors",
                      r.approvalStatus === "rejected" && "ring-2 ring-offset-1 ring-black/20")}
                  >
                    ❌ رفض مع سبب
                  </button>
                </div>
                {showRejectField && (
                  <div className="mt-3 space-y-2">
                    <textarea
                      className="w-full rounded-xl border bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-300 resize-none"
                      rows={3}
                      placeholder="اكتب سبب الرفض لإرساله لصاحب المنشأة…"
                      value={rejectReason}
                      onChange={e => setRejectReason(e.target.value.slice(0, 500))}
                      maxLength={500}
                      autoFocus
                    />
                    {rejectReason.length > 350 && (
                      <p className="text-[10px] text-muted-foreground text-left">{rejectReason.length}/500</p>
                    )}
                    <div className="flex gap-2">
                      <button
                        onClick={() => { onApprovalChange(r.id, "rejected", rejectReason); setShowRejectField(false); setRejectReason(""); }}
                        disabled={!rejectReason.trim()}
                        className="flex-1 h-10 bg-red-500 hover:bg-red-600 disabled:opacity-50 text-white rounded-xl font-black text-sm transition-colors"
                      >
                        تأكيد الرفض
                      </button>
                      <button onClick={() => { setShowRejectField(false); setRejectReason(""); }}
                        className="h-10 px-4 rounded-xl bg-muted hover:bg-muted/80 text-sm font-bold transition-colors">
                        إلغاء
                      </button>
                    </div>
                  </div>
                )}
              </div>
              )}

              {canManageSub && <AdminBranchBilling key={r.id} branchId={r.id} approved={r.approvalStatus === "approved"}
                canGrantFree={adminRole === "super_admin"} busy={subscriptionBusy}
                onChange={(status, pricing, endsOn) => onSubscriptionChange(r.id, status, pricing, endsOn)} />}

              {/* Ads list */}
              {r.ads && r.ads.length > 0 && (
              <div className="bg-muted/30 rounded-2xl p-4">
                <h3 className="font-black text-sm mb-3 flex items-center gap-2"><Megaphone className="h-4 w-4 text-primary" /> الإعلانات ({r.ads.length})</h3>
                <div className="space-y-2">
                  {r.ads.map((ad) => (
                    <div key={ad.id} className="bg-white rounded-xl border px-3 py-2.5 flex items-start gap-3">
                      {ad.imageUrl && <img src={ad.imageUrl} alt={ad.title} className="w-12 h-12 rounded-lg object-cover shrink-0" />}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-black truncate">{ad.title}</p>
                        <p className="text-[10px] text-muted-foreground mt-0.5">{ad.startDate} — {ad.endDate}</p>
                        <span className={cn("inline-block mt-1 text-[10px] font-bold px-1.5 py-0.5 rounded", ad.status === "active" ? "bg-emerald-100 text-emerald-700" : "bg-zinc-100 text-zinc-500")}>{ad.status}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              )}

              {/* Owner link/unlink */}
              {isSuperAdmin && (
              <div className="bg-muted/30 rounded-2xl p-4">
                <h3 className="font-black text-sm mb-3 flex items-center gap-2"><User className="h-4 w-4 text-primary" /> ربط المالك</h3>
                <div className="flex items-center gap-2 bg-white rounded-xl p-3 border mb-3">
                  {r.owner
                    ? <><span className="flex-1 text-sm font-bold">{r.owner.name}</span>
                        <button onClick={() => updateProfile.mutate({ restaurantId: r.id, data: { ownerAccountId: null } as Parameters<typeof updateProfile.mutate>[0]["data"] }, { onSuccess: () => { toast({ title: "✓ تم إلغاء ربط المالك" }); queryClient.invalidateQueries({ queryKey: getGetAdminRestaurantFullQueryKey(r.id) }); queryClient.invalidateQueries({ queryKey: getGetAdminOverviewQueryKey() }); }, onError: () => toast({ title: "خطأ", variant: "destructive" }) })} disabled={updateProfile.isPending} className="h-8 px-3 rounded-lg bg-red-100 text-red-700 text-xs font-bold hover:bg-red-200 transition-colors">إلغاء الربط</button></>
                    : <span className="text-sm text-muted-foreground flex-1">لا يوجد مالك مرتبط</span>
                  }
                </div>
                {!showOwnerSearch && (
                  <button onClick={() => setShowOwnerSearch(true)} className="h-8 px-3 rounded-lg border text-xs font-bold text-primary hover:bg-primary/5 transition-colors">+ ربط مالك</button>
                )}
                {showOwnerSearch && (
                  <div className="space-y-2">
                    <input
                      autoFocus
                      type="text"
                      placeholder="ابحث باسم المالك أو جواله أو بريده..."
                      value={ownerSearchQuery}
                      onChange={e => setOwnerSearchQuery(e.target.value)}
                      className="w-full h-9 rounded-xl border px-3 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary/30"
                    />
                    {Array.isArray(ownerSearchResults) && ownerSearchResults.length > 0 && (
                      <div className="border rounded-xl overflow-hidden">
                        {ownerSearchResults.map((o) => (
                          <button key={o.id} onClick={() => {
                            updateProfile.mutate({ restaurantId: r.id, data: { ownerAccountId: o.id } as Parameters<typeof updateProfile.mutate>[0]["data"] }, {
                              onSuccess: () => { toast({ title: `✓ تم ربط المالك: ${o.name}` }); setShowOwnerSearch(false); setOwnerSearchQuery(""); queryClient.invalidateQueries({ queryKey: getGetAdminRestaurantFullQueryKey(r.id) }); queryClient.invalidateQueries({ queryKey: getGetAdminOverviewQueryKey() }); },
                              onError: () => toast({ title: "خطأ في ربط المالك", variant: "destructive" }),
                            });
                          }} className="w-full text-right px-3 py-2.5 text-sm hover:bg-muted/50 transition-colors border-b last:border-b-0 flex items-center gap-2">
                            <span className="font-bold flex-1">{o.name}</span>
                            <span className="text-xs text-muted-foreground font-mono" dir="ltr">{o.phone ?? ""}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    {ownerSearchQuery.trim().length >= 2 && Array.isArray(ownerSearchResults) && ownerSearchResults.length === 0 && (
                      <p className="text-xs text-muted-foreground px-1">لا توجد نتائج</p>
                    )}
                    <button onClick={() => { setShowOwnerSearch(false); setOwnerSearchQuery(""); }} className="text-xs text-muted-foreground hover:text-foreground transition-colors">إلغاء</button>
                  </div>
                )}
              </div>
              )}

              {/* Admin internal notes */}
              <div className="bg-muted/30 rounded-2xl p-4">
                <h3 className="font-black text-sm mb-3 flex items-center gap-2">
                  <FileText className="h-4 w-4 text-primary" /> ملاحظات داخلية
                </h3>
                <textarea
                  className="w-full rounded-xl border bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none"
                  rows={4}
                  placeholder="ملاحظات للاستخدام الداخلي فقط (لا تظهر للمنشأة)…"
                  value={adminNotesText}
                  onChange={e => { setAdminNotesText(e.target.value.slice(0, 5000)); setNotesSaved(false); }}
                  maxLength={5000}
                  dir="rtl"
                />
                <div className="flex items-center justify-between mt-2">
                  <span className="text-xs text-muted-foreground">{adminNotesText.length}/5000</span>
                  <button
                    onClick={() => {
                      updateNotes.mutate(
                        { restaurantId: r.id, data: { adminNotes: adminNotesText.trim() || null } },
                        { onSuccess: () => { setNotesSaved(true); queryClient.setQueryData(getGetAdminRestaurantFullQueryKey(r.id), (old: typeof r | undefined) => old ? { ...old, adminNotes: adminNotesText.trim() || null } : old); queryClient.invalidateQueries({ queryKey: getGetAdminOverviewQueryKey() }); } },
                      );
                    }}
                    disabled={updateNotes.isPending}
                    className="h-8 px-4 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary/90 disabled:opacity-50 transition-colors"
                  >
                    {updateNotes.isPending ? "جاري الحفظ…" : notesSaved ? "✓ محفوظ" : "حفظ"}
                  </button>
                </div>
              </div>

            </div>
          )}
        </div>
      </div>
    </div>
  );
}

type AdminTab = "overview" | "restaurants" | "cafes" | "ads" | "invoices" | "subscription-invoices" | "archive" | "reports" | "messages" | "staff" | "owners" | "audit" | "cities" | "company";

function AdminDashboardContent({ me }: { me: AdminSessionInfo }) {
  const { language: invoiceLanguage } = useLanguage();
  const [discountTarget, setDiscountTarget] = useState<DiscountTarget | null>(null);
  const [tab, setTab] = useState<AdminTab>("overview");
  const [registerRequest, setRegisterRequest] = useState(0);
  const [showRestaurantFilters, setShowRestaurantFilters] = useState(false);
  const [ownerCreatedSince, setOwnerCreatedSince] = useState<string | null>(null);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [showAdForm, setShowAdForm] = useState(false);
  const [showAdPricingEditor, setShowAdPricingEditor] = useState(false);
  const [adminMapExtraSlides, setAdminMapExtraSlides] = useState<MapAdSlideDraft[]>([]);
  const [previewId, setPreviewId] = useState<number | null>(null);
  const [adminDetailId, setAdminDetailId] = useState<number | null>(null);
  const [approvalFocusId, setApprovalFocusId] = useState<number | null>(null);
  const { data: adPricing } = useAdPricing();

  const [adForm, setAdForm] = useState({
    placement: "page" as "page" | "map" | "priority",
    preferredSlot: 1 as number,
    restaurantId: "",
    cityId: "",
    kind: "restaurant" as "restaurant" | "cafe",
    imageUrl: "",
    title: "",
    titleEn: "",
    description: "",
    descriptionEn: "",
    startDate: "",
    endDate: "",
    price: "",
  });

  const { data: overview, isLoading, isError: overviewIsError, refetch: refetchOverview } = useGetAdminOverview(undefined, { query: { queryKey: getGetAdminOverviewQueryKey(), refetchInterval: 15_000, refetchOnWindowFocus: true } });
  const platformCurrency = overview?.subscriptionCurrency ?? "SAR";
  const [ownersInitialFilter, setOwnersInitialFilter] = useState<"all" | "pending">("all");
  const [ownersTabKey, setOwnersTabKey] = useState(0);
  const [reviewAgreementId, setReviewAgreementId] = useState<number | null>(null);
  const isSuperOrFinance = me.role === "super_admin" || me.role === "finance_manager";
  const { data: monthlyStats } = useGetAdminMonthlyStatistics(undefined, { query: { enabled: isSuperOrFinance, queryKey: getGetAdminMonthlyStatisticsQueryKey() } });
  const { data: platformAnalytics } = useGetAdminAnalytics(undefined, { query: { queryKey: ["admin-platform-analytics"] } });
  const { data: allAds, isLoading: adsLoading } = useListAdminAds(undefined, {
    query: { queryKey: getListAdminAdsQueryKey(), refetchInterval: 15_000, refetchOnWindowFocus: true },
  });
  const riyadhToday = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh" }).format(new Date());
  const effectiveAdStatus = (ad: { status?: string | null; endDate?: string | null }) => {
    if (ad.status && ad.status !== "deleted" && ad.endDate && String(ad.endDate).slice(0, 10) < riyadhToday) {
      return "ended";
    }
    return ad.status ?? "";
  };
  const adSortGroup = (status?: string | null) => {
    if (status === "active") return 0;
    if (status === "ended" || status === "expired") return 2;
    return 1;
  };
  const isAdPendingReview = (status?: string | null) => status === "pending" || status === "paused";
  const matchesAdsListFilter = (status?: string | null, filter: typeof adsListFilter = adsListFilter) => {
    if (filter === "all") return true;
    if (filter === "pending_review") return isAdPendingReview(status);
    if (filter === "expired") return status === "expired" || status === "ended";
    return status === filter;
  };
  const { data: cities } = useListCities();
  const cityLabel = (cityNameAr?: string | null, cityNameEn?: string | null) => {
    if (!cityNameAr) return "—";
    if (invoiceLanguage !== "en") return cityNameAr;
    return cityNameEn || cities?.find((c) => c.nameAr === cityNameAr)?.nameEn || cityNameAr;
  };
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const updateApproval = useUpdateRestaurantApproval();
  const updateSub = useUpdateRestaurantSubscription();
  const deleteRestaurant = useDeleteRestaurant();
  const permanentDelete = usePermanentDeleteRestaurant();
  const restoreRestaurantMutation = useRestoreRestaurant();
  const createAd = useCreateAd();
  const updateAd = useUpdateAd();
  const deleteAd = useDeleteAd();
  const updateInvoice = useUpdateAdInvoice();
  const createInvoice = useCreateAdInvoice();
  const deleteAdInvoiceMutation = useDeleteAdInvoice();
  const updateSubscriptionInvoice = useUpdateSubscriptionInvoice();
  const deleteSubscriptionInvoiceMutation = useDeleteSubscriptionInvoice();
  const { data: archivedRestaurants, isLoading: archivedLoading } = useGetArchivedRestaurants(undefined, {
    query: { enabled: me.role === "super_admin", queryKey: getGetArchivedRestaurantsQueryKey() },
  });
  const { data: unseenDeletions } = useArchiveOperations(me.role === "super_admin");
  const { data: adminMessages = [], refetch: refetchAdminMessages } = useListAdminMessages();
  const { data: adminInbox = [], refetch: refetchAdminInbox } = useListAdminInbox(
    {},
    { query: { queryKey: getListAdminInboxQueryKey(), refetchInterval: 30_000, refetchOnWindowFocus: true } },
  );
  const sendMessage = useSendAdminMessage();
  const pendingInboxReads = React.useRef(new Set<number>());
  const refreshInboxBadges = () => Promise.all([
    queryClient.invalidateQueries({ queryKey: getListAdminInboxQueryKey() }),
    queryClient.invalidateQueries({ queryKey: getGetAdminOverviewQueryKey() }),
  ]);
  const markInboxRead = useMarkInboxMessageRead({
    mutation: {
      mutationKey: ["admin-inbox-read"],
      onMutate: async () => {
        await Promise.all([
          queryClient.cancelQueries({ queryKey: getListAdminInboxQueryKey() }),
          queryClient.cancelQueries({ queryKey: getGetAdminOverviewQueryKey() }),
        ]);
      },
      onSuccess: (message) => applyConfirmedInboxReads(queryClient, [message.id]),
      onError: () => toast({ title: "تعذر حفظ قراءة الرسالة. يرجى المحاولة مجددًا.", variant: "destructive" }),
      onSettled: (_data, _error, variables) => {
        pendingInboxReads.current.delete(variables.messageId);
        if (queryClient.isMutating({ mutationKey: ["admin-inbox-read"] }) === 1) {
          void refreshInboxBadges();
        }
      },
    },
  });
  const [markAllInboxPending, setMarkAllInboxPending] = useState(false);

  const [restaurantSearch, setRestaurantSearch] = useState("");
  const [restaurantStatusFilter, setRestaurantStatusFilter] = useState<"all" | "pending" | "approved" | "rejected" | "hidden">("approved");
  const [restaurantSubStatusFilter, setRestaurantSubStatusFilter] = useState<"all" | "active" | "expired" | "inactive">("all");
  const [restaurantCityFilter, setRestaurantCityFilter] = useState<string>("");
  const [restaurantCuisineFilter, setRestaurantCuisineFilter] = useState<string>("");
  const [restaurantCreatedFrom, setRestaurantCreatedFrom] = useState("");
  const [restaurantCreatedTo, setRestaurantCreatedTo] = useState("");
  const [subInvoiceSort, setSubInvoiceSort] = useState<"createdAt" | "dueDate" | "amount">("createdAt");
  const [requiresReApprovalFilter, setRequiresReApprovalFilter] = useState(false);
  const [hasAdminNotesFilter, setHasAdminNotesFilter] = useState(false);
  const [unreadMsgFilter, setUnreadMsgFilter] = useState(false);
  const [expiryFilter, setExpiryFilter] = useState<"all" | "expiring30" | "expired">("all");
  const [restaurantSort, setRestaurantSort] = useState<"updatedAt" | "createdAt" | "name" | "ownerName" | "rating" | "ratingCount" | "subscriptionStatus" | "city">("updatedAt");
  const [restaurantMinRating, setRestaurantMinRating] = useState<string>("");
  const [subInvoiceFilter, setSubInvoiceFilter] = useState<"all" | "pending" | "overdue" | "paid" | "cancelled">("all");
  const [subInvoiceSearch, setSubInvoiceSearch] = useState("");
  const [adInvoiceFilter, setAdInvoiceFilter] = useState<"all" | "pending" | "overdue" | "paid" | "cancelled">("all");
  const [adInvoiceSearch, setAdInvoiceSearch] = useState("");

  // Invoice hooks — params are passed server-side so filtering is done on the DB, not client-side
  const { data: invoices, isLoading: invoicesLoading } = useListAdInvoices({
    ...(adInvoiceFilter === "overdue" ? { status: "pending" as const } : adInvoiceFilter !== "all" ? { status: adInvoiceFilter as "pending" | "paid" | "cancelled" } : {}),
    ...(adInvoiceSearch.trim() ? { search: adInvoiceSearch.trim() } : {}),
  });
  const [subInvoiceRestaurantId, setSubInvoiceRestaurantId] = useState<string>("");
  const { data: subscriptionInvoices, isLoading: subscriptionInvoicesLoading } = useListSubscriptionInvoices({
    ...(subInvoiceFilter === "overdue" ? { status: "pending" as const } : subInvoiceFilter !== "all" ? { status: subInvoiceFilter as "pending" | "paid" | "cancelled" } : {}),
    ...(subInvoiceSearch.trim() ? { search: subInvoiceSearch.trim() } : {}),
    ...(subInvoiceRestaurantId.trim() ? { restaurantId: parseInt(subInvoiceRestaurantId.trim(), 10) } : {}),
    sort: subInvoiceSort,
  });
  const [adPayConfirm, setAdPayConfirm] = useState<{ invoiceId: number; restaurantName: string; restaurantNameEn?: string | null; amount: number; currency: string } | null>(null);
  const [adsListSearch, setAdsListSearch] = useState("");
  const [adsListFilter, setAdsListFilter] = useState<"all" | "pending_review" | "active" | "pending" | "paused" | "expired">("all");
  const [adsPlacementTab, setAdsPlacementTab] = useState<"priority" | "map" | "page" | "all">("priority");
  const [adsListSort, setAdsListSort] = useState<"newest" | "oldest" | "price_desc" | "price_asc">("newest");
  const [deleteAdConfirm, setDeleteAdConfirm] = useState<{ adId: number; title: string; titleEn?: string | null; restaurantName: string; restaurantNameEn?: string | null } | null>(null);
  const [messagesSearch, setMessagesSearch] = useState("");
  const [messagesUnreadOnly, setMessagesUnreadOnly] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [confirmDeleteName, setConfirmDeleteName] = useState("");
  const [permanentDeleteId, setPermanentDeleteId] = useState<number | null>(null);
  const [restoreId, setRestoreId] = useState<number | null>(null);
  const [restoreName, setRestoreName] = useState("");
  const [showCreateRestaurant, setShowCreateRestaurant] = useState(false);
  const [createRestaurantForm, setCreateRestaurantForm] = useState({
    name: "", cityId: "", kind: "restaurant" as "restaurant" | "cafe",
    phone: "", googleMapsUrl: "", logoUrl: "", summary: "",
    cuisineType: "", email: "",
    approvalStatus: "approved" as "approved" | "pending" | "draft" | "rejected" | "hidden",
  });
  const adminCreateRestaurant = useAdminCreateRestaurant();
  const [subPayConfirm, setSubPayConfirm] = useState<{ invoiceId: number; restaurantName: string; amount: number; currency?: string } | null>(null);
  const [confirmDeleteInvoiceId, setConfirmDeleteInvoiceId] = useState<number | null>(null);
  const [confirmDeleteInvoiceType, setConfirmDeleteInvoiceType] = useState<"ad" | "sub">("ad");
  const [rejectDialog, setRejectDialog] = useState<{ restaurantId: number; restaurantName: string } | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [previewAd, setPreviewAd] = useState<NonNullable<typeof allAds>[number] | null>(null);
  const [permanentDeleteName, setPermanentDeleteName] = useState("");
  const [printInvoice, setPrintInvoice] = useState<SubInvoice | null>(null);
  const [defaultAdPrice, setDefaultAdPrice] = useState("");
  const [defaultAdPriceInput, setDefaultAdPriceInput] = useState("");
  React.useEffect(() => {
    const value = normalizeDigits(localStorage.getItem(`adDefaultPrice:${platformCurrency}`) ?? (platformCurrency === "USD" ? localStorage.getItem("adDefaultPrice") : null) ?? "");
    setDefaultAdPrice(value); setDefaultAdPriceInput(value);
  }, [platformCurrency]);
  const [invoiceDialog, setInvoiceDialog] = useState<{ adId: number; restaurantId: number; title: string; titleEn?: string | null; amount: string } | null>(null);
  const [previewAdAmount, setPreviewAdAmount] = useState<string>("");
  const [previewAdDiscount, setPreviewAdDiscount] = useState<DiscountDraft>(null);
  const [previewComplimentary, setPreviewComplimentary] = useState(false);
  const [previewStartDate, setPreviewStartDate] = useState("");
  const getPreviewAdSlot = (ad: NonNullable<typeof allAds>[number]): number | null => {
    if (ad.placement === "map") return null;
    const maxAllowed = ad.placement === "priority" ? 5 : 8;
    const preferred = (ad as { preferredSlot?: number | null }).preferredSlot;
    if (typeof preferred === "number" && Number.isInteger(preferred) && preferred >= 1 && preferred <= maxAllowed) return preferred;
    const summary = (ad as { slotSummary?: AdSlotSummary | null }).slotSummary;
    const activeSlot = summary?.todaySlot ?? summary?.nextSlot;
    if (typeof activeSlot === "number" && Number.isInteger(activeSlot) && activeSlot >= 1 && activeSlot <= maxAllowed) return activeSlot;
    return 1;
  };
  const resolveAdCalculatedPricing = (
    ad: NonNullable<typeof allAds>[number],
    startOverride?: string,
  ) => {
    const placement: "priority" | "page" | "map" =
      ad.placement === "priority" ? "priority" : ad.placement === "map" ? "map" : "page";
    const slot = getPreviewAdSlot(ad);
    const effectiveStart = (startOverride && /^\d{4}-\d{2}-\d{2}$/.test(startOverride))
      ? startOverride
      : ad.startDate.slice(0, 10);
    const effectiveEnd = ad.endDate.slice(0, 10);
    const est = computeEstimatedAdPrice(adPricing, placement, effectiveStart, effectiveEnd, slot);
    return { placement, slot, effectiveStart, effectiveEnd, ...est };
  };
  const openPreviewAd = (ad: NonNullable<typeof allAds>[number]) => {
    setPreviewAdDiscount(null);
    setPreviewComplimentary(false);
    const startStr = ad.startDate.slice(0, 10);
    setPreviewStartDate(startStr);
    setPreviewAd(ad);
    const calc = resolveAdCalculatedPricing(ad, startStr);
    if (adPricing && calc.days > 0) {
      setPreviewAdAmount(String(calc.total));
    } else if ((ad.currency ?? "SAR") === "SAR" && Number(ad.price) > 0) {
      setPreviewAdAmount(String(ad.price));
    } else {
      setPreviewAdAmount(defaultAdPrice || "0");
    }
  };
  useEffect(() => {
    setPreviewComplimentary(false);
    setPreviewStartDate(previewAd?.startDate.slice(0, 10) ?? "");
  }, [previewAd?.id]);
  const previewCalculated = previewAd ? resolveAdCalculatedPricing(previewAd, previewStartDate) : null;
  const previewDiscount = calculateDiscountDraft(Number(previewAdAmount), me.role === "super_admin" ? previewAdDiscount : null);
  const [showMsgForm, setShowMsgForm] = useState(false);
  const [msgForm, setMsgForm] = useState({ restaurantId: "", subject: "", body: "" });
  const [msgTab, setMsgTab] = useState<"outbox" | "inbox">("inbox");
  const [selectedConvId, setSelectedConvId] = useState<number | null>(null);
  const inboxUnread = adminInbox.filter((m) => !m.isRead).length;
  const totalInboxUnread = overview?.unreadMessages ?? inboxUnread;
  const [inboxPageVisible, setInboxPageVisible] = useState(() => document.visibilityState === "visible");

  React.useEffect(() => {
    const update = () => setInboxPageVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  const markConversationRead = React.useCallback((restaurantId: number) => {
    for (const message of adminInbox) {
      if (message.restaurantId !== restaurantId || message.isRead || pendingInboxReads.current.has(message.id)) continue;
      pendingInboxReads.current.add(message.id);
      markInboxRead.mutate({ messageId: message.id });
    }
  }, [adminInbox, markInboxRead.mutate]);

  React.useEffect(() => {
    if (tab === "messages" && inboxPageVisible && selectedConvId !== null) {
      markConversationRead(selectedConvId);
    }
  }, [tab, selectedConvId, inboxPageVisible, markConversationRead]);

  const markAllInboxRead = async () => {
    if (markAllInboxPending) return;
    const ids = adminInbox.filter((m) => !m.isRead).map((m) => m.id);
    setMarkAllInboxPending(true);
    try {
      await Promise.all([
        queryClient.cancelQueries({ queryKey: getListAdminInboxQueryKey() }),
        queryClient.cancelQueries({ queryKey: getGetAdminOverviewQueryKey() }),
      ]);
      const response = await fetch(`${import.meta.env.BASE_URL}api/admin/messages/inbox/read-all`, {
        method: "PATCH", credentials: "include",
      });
      const result = await response.json() as { ok?: boolean };
      if (!response.ok || result.ok !== true) throw new Error("Inbox read request failed");
      applyConfirmedInboxReads(queryClient, ids);
      await refreshInboxBadges();
    } catch {
      toast({ title: "تعذر تعيين الرسائل كمقروءة. يرجى المحاولة مجددًا.", variant: "destructive" });
    } finally {
      setMarkAllInboxPending(false);
    }
  };

  // Per-account conversation data
  const accountList = useMemo(() => {
    const map = new Map<number, { id: number; name: string; nameEn?: string | null; phone?: string | null; cityNameAr?: string | null; cityNameEn?: string | null; subscriptionStatus?: string | null; unread: number; latestAt: string; latestPreview: string }>();
    const allR = overview?.restaurants ?? [];
    for (const r of allR) {
      map.set(r.id, { id: r.id, name: r.name, nameEn: r.nameEn ?? null, phone: r.phone ?? null, cityNameAr: r.cityNameAr ?? null, cityNameEn: r.cityNameEn ?? null, subscriptionStatus: r.subscriptionStatus ?? null, unread: 0, latestAt: "", latestPreview: "" });
    }
    for (const m of adminInbox) {
      const entry = map.get(m.restaurantId);
      if (entry) {
        if (!m.isRead) entry.unread++;
        if (!entry.latestAt || m.createdAt > entry.latestAt) {
          entry.latestAt = m.createdAt;
          entry.latestPreview = m.body;
        }
      }
    }
    for (const m of adminMessages) {
      const entry = map.get(m.restaurantId);
      if (entry) {
        if (!entry.latestAt || m.createdAt > entry.latestAt) {
          entry.latestAt = m.createdAt;
          entry.latestPreview = m.body;
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      if (b.unread !== a.unread) return b.unread - a.unread;
      return b.latestAt.localeCompare(a.latestAt);
    });
  }, [overview, adminInbox, adminMessages]);

  const filteredAccountList = useMemo(() => {
    const search = messagesSearch.trim().toLowerCase();
    return accountList.filter((account) =>
      (!search || [account.name, account.nameEn].some((name) => name?.toLowerCase().includes(search))) &&
      (!messagesUnreadOnly || account.unread > 0)
    );
  }, [accountList, messagesSearch, messagesUnreadOnly]);

  const convThread = useMemo(() => {
    if (selectedConvId === null) return [];
    type Msg = { id: number; from: "admin" | "owner"; subject: string; body: string; isRead: boolean; createdAt: string; senderAdminName?: string | null };
    const msgs: Msg[] = [
      ...adminMessages.filter((m) => m.restaurantId === selectedConvId).map((m) => ({ ...m, from: "admin" as const, senderAdminName: (m as { senderAdminName?: string | null }).senderAdminName ?? null })),
      ...adminInbox.filter((m) => m.restaurantId === selectedConvId).map((m) => ({ ...m, from: "owner" as const })),
    ];
    return msgs.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }, [selectedConvId, adminMessages, adminInbox]);
  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: getGetAdminOverviewQueryKey() });
    queryClient.invalidateQueries({ queryKey: getListAdminAdsQueryKey() });
    queryClient.invalidateQueries({ queryKey: getListPublicPromotionsQueryKey() });
    queryClient.invalidateQueries({ queryKey: ["ad-slot-availability"] });
    queryClient.invalidateQueries({ queryKey: getListAdInvoicesQueryKey() });
    queryClient.invalidateQueries({ queryKey: getListSubscriptionInvoicesQueryKey() });
    queryClient.invalidateQueries({ queryKey: getGetAdminMonthlyStatisticsQueryKey() });
    queryClient.invalidateQueries({ queryKey: getListOwnerInvoicesQueryKey() });
    queryClient.invalidateQueries({ queryKey: getGetArchivedRestaurantsQueryKey() });
    queryClient.invalidateQueries({ queryKey: ["admin-archived-ads"] });
    queryClient.invalidateQueries({ queryKey: ["admin-archived-ad-invoices"] });
    queryClient.invalidateQueries({ queryKey: ["admin-archived-sub-invoices"] });
    queryClient.invalidateQueries({ queryKey: ARCHIVE_OPERATIONS_KEY });
    queryClient.invalidateQueries({ queryKey: getListAdminMessagesQueryKey() });
    queryClient.invalidateQueries({ queryKey: getListAdminOwnerAccountsQueryKey() });
    queryClient.invalidateQueries({ predicate: ({ queryKey }) => String(queryKey[0]).includes("/admin/owner-accounts/") });
  };

  const handleDeleteRestaurant = (id: number, name: string) => {
    setConfirmDeleteId(id);
    setConfirmDeleteName(name);
  };

  const confirmRestore = () => {
    if (!restoreId) return;
    restoreRestaurantMutation.mutate(
      { restaurantId: restoreId },
      {
        onSuccess: () => {
          toast({ title: "✅ تمت الاستعادة", description: `تم استعادة "${restoreName}" بنجاح` });
          setRestoreId(null);
          queryClient.invalidateQueries({ queryKey: getGetArchivedRestaurantsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetAdminOverviewQueryKey() });
        },
        onError: () => toast({ variant: "destructive", title: "خطأ", description: "تعذّرت الاستعادة" }),
      }
    );
  };

  const confirmPermanentDelete = () => {
    if (!permanentDeleteId) return;
    permanentDelete.mutate(
      { restaurantId: permanentDeleteId },
      {
        onSuccess: () => {
          toast({ title: "🗑️ تم الحذف النهائي", description: `تم حذف "${permanentDeleteName}" بشكل نهائي` });
          setPermanentDeleteId(null);
          invalidateAll();
        },
        onError: () => toast({ variant: "destructive", title: "خطأ", description: "تعذّر الحذف النهائي" }),
      }
    );
  };

  const confirmDelete = () => {
    if (!confirmDeleteId) return;
    deleteRestaurant.mutate(
      { restaurantId: confirmDeleteId, params: { force: true } },
      {
        onSuccess: () => {
          toast({ title: "تم الأرشفة ✓", description: `تم نقل "${confirmDeleteName}" إلى الأرشيف` });
          setConfirmDeleteId(null);
          invalidateAll();
        },
        onError: () => toast({ variant: "destructive", title: "خطأ", description: "تعذّر حذف المنشأة" }),
      }
    );
  };

  const handleApproval = (id: number, status: string, rejectionReason?: string, startDate?: string) => {
    if (updateApproval.isPending) return;
    if (status === "approved" && me.role === "super_admin" && !startDate) {
      setPreviewId(null);
      setAdminDetailId(id);
      setApprovalFocusId(id);
      return;
    }
    updateApproval.mutate(
      { restaurantId: id, data: { approvalStatus: status as ApprovalStatus, rejectionReason: rejectionReason ?? null, ...(startDate ? { startDate } : {}) } },
      {
        onSuccess: () => {
          invalidateAll();
          void queryClient.invalidateQueries({ queryKey: ["admin-full", id] });
          void queryClient.invalidateQueries({ queryKey: ["/api/admin/restaurants", id, "billing"] });
          void queryClient.invalidateQueries({ predicate: ({ queryKey }) => ["restaurants", "/owner/branches", "billing"].some(part => JSON.stringify(queryKey).includes(part)) });
          queryClient.invalidateQueries({ queryKey: getGetAdminRestaurantFullQueryKey(id) });
          setPreviewId(null);
          toast({ title: status === "approved" ? "✅ تم القبول والاعتماد" : status === "rejected" ? "❌ تم الرفض وإرسال السبب" : "تم التحديث" });
        },
        onError: (error) => {
          const message = (error as { data?: { error?: string } }).data?.error;
          toast({ variant: "destructive", title: "خطأ", description: message ?? "تعذّر تنفيذ العملية، يرجى المحاولة مرة أخرى" });
        },
      }
    );
  };

  const handleSubscription = (id: number, status: "active" | "expired", pricing?: "standard" | "free", endsOn?: string) => {
    if (updateSub.isPending || (pricing === "free" && me.role !== "super_admin")) return;
    const message = status === "expired"
      ? pick(invoiceLanguage, "إيقاف الاشتراك الآن؟ تبقى رسوم الأيام المستخدمة مستحقة.", "Stop this subscription now? Charges for days already used will still be due.")
      : pricing === "free"
        ? pick(invoiceLanguage, "هل تؤكد التفعيل المجاني؟ أي رسوم من استخدام سابق تبقى مستحقة.", "Confirm free activation? Previously accrued charges will still be due.")
        : pick(invoiceLanguage, `تأكيد التفعيل العادي بسعر ${usd(overview?.subscriptionDailyRate ?? 37.5, overview?.subscriptionCurrency ?? "SAR")} شامل الضريبة لكل يوم استخدام؟ تُصدر الفاتورة في أول الشهر التالي.`, `Confirm standard activation at ${usd(overview?.subscriptionDailyRate ?? 37.5, overview?.subscriptionCurrency ?? "SAR")} tax-inclusive per day of use? The invoice is issued on the 1st of the following month.`);
    if (!window.confirm(message)) return;
    updateSub.mutate({ restaurantId: id, data: {
      subscriptionStatus: status, ...(pricing ? { pricingKind: pricing } : {}),
      ...(endsOn ? { subscriptionEndsAt: `${endsOn}T00:00:00Z` } : {}),
    } }, {
      onSuccess: () => {
        invalidateAll();
        void queryClient.invalidateQueries({ queryKey: ["admin-full", id] });
        void queryClient.invalidateQueries({ queryKey: getGetAdminBranchBillingQueryKey(id) });
        void queryClient.invalidateQueries({ queryKey: getGetOwnerBranchBillingQueryKey(id) });
        toast({ title: status === "expired" ? pick(invoiceLanguage, "تم إيقاف الاشتراك", "Subscription stopped") : pick(invoiceLanguage, "تم تفعيل الاشتراك", "Subscription activated") });
      },
      onError: (error) => toast({ variant: "destructive", title: pick(invoiceLanguage, "تعذّر تحديث الاشتراك", "Could not update subscription"), description: error.message }),
    });
  };

  const handleCreateAd = () => {
    const isPriority = adForm.placement === "priority";
    const trimmedTitle = adForm.title.trim();
    const price = Number(adForm.price);
    const startTs = adForm.startDate ? new Date(adForm.startDate).getTime() : NaN;
    const endTs = adForm.endDate ? new Date(adForm.endDate).getTime() : NaN;

    if (!adForm.restaurantId || !adForm.cityId || (!isPriority && (!adForm.imageUrl || !trimmedTitle)) || !adForm.startDate || !adForm.endDate || !adForm.price) {
      toast({ title: "يرجى ملء جميع الحقول المطلوبة", variant: "destructive" });
      return;
    }
    if (!Number.isFinite(price) || price <= 0) {
      toast({ variant: "destructive", title: "سعر غير صالح", description: "يجب أن يكون السعر رقماً موجباً" });
      return;
    }
    if (!Number.isFinite(startTs) || !Number.isFinite(endTs)) {
      toast({ variant: "destructive", title: "تاريخ غير صالح", description: "يرجى إدخال تواريخ صحيحة" });
      return;
    }
    if (endTs < startTs) {
      toast({ variant: "destructive", title: "خطأ في التواريخ", description: "تاريخ الانتهاء يجب أن يكون بعد تاريخ البداية" });
      return;
    }
    const todayTs = new Date().setHours(0, 0, 0, 0);
    if (startTs < todayTs) {
      toast({ variant: "destructive", title: "تاريخ البداية في الماضي", description: "تاريخ بداية الإعلان لا يمكن أن يكون في الماضي" });
      return;
    }
    if (adForm.placement === "map" && adminMapExtraSlides.some((s) => !s.imageUrl.trim())) {
      toast({ variant: "destructive", title: "خطأ", description: "يرجى رفع صورة لكل شريحة مضافة في إعلان الخريطة أو حذف الشريحة الفارغة" });
      return;
    }
    const adminMediaSlides = adForm.placement === "map" && adminMapExtraSlides.length > 0
      ? [
          {
            imageUrl: adForm.imageUrl,
            title: trimmedTitle || null,
            titleEn: adForm.titleEn.trim() || null,
            description: adForm.description.trim() || null,
            descriptionEn: adForm.descriptionEn.trim() || null,
          },
          ...adminMapExtraSlides.map((s) => ({
            imageUrl: s.imageUrl.trim(),
            title: s.title.trim() || null,
            titleEn: s.titleEn.trim() || null,
            description: s.description.trim() || null,
            descriptionEn: s.descriptionEn.trim() || null,
          })),
        ]
      : undefined;
    createAd.mutate(
      {
        data: {
          restaurantId: Number(adForm.restaurantId),
          cityId: Number(adForm.cityId),
          kind: adForm.kind,
          placement: adForm.placement,
          ...(adForm.placement === "map" ? {} : { preferredSlot: adForm.preferredSlot }),
          ...(adminMediaSlides ? { mediaSlides: adminMediaSlides } : {}),
          ...(isPriority ? {} : {
            imageUrl: adForm.imageUrl,
            title: trimmedTitle,
            titleEn: adForm.titleEn.trim() || null,
            description: adForm.description,
            descriptionEn: adForm.descriptionEn.trim() || null,
          }),
          startDate: new Date(adForm.startDate).toISOString(),
          endDate: new Date(adForm.endDate).toISOString(),
          price,
        },
      },
      {
        onSuccess: () => {
          invalidateAll();
          setShowAdForm(false);
          setAdminMapExtraSlides([]);
          setAdForm({ placement: "page", preferredSlot: 1, restaurantId: "", cityId: "", kind: "restaurant", imageUrl: "", title: "", titleEn: "", description: "", descriptionEn: "", startDate: "", endDate: "", price: "" });
          toast({ title: "تم إنشاء الإعلان", description: "بانتظار الاعتماد وإصدار الفاتورة" });
        },
        onError: () => toast({ variant: "destructive", title: "خطأ", description: "تعذّر إنشاء الإعلان، يرجى المحاولة مرة أخرى" }),
      }
    );
  };

  const handleAdStatus = (adId: number, status: "active" | "paused" | "ended" | "pending") => {
    updateAd.mutate(
      { adId, data: { status } },
      {
        onSuccess: () => { invalidateAll(); toast({ title: "تم تحديث حالة الإعلان" }); },
        onError: () => toast({ variant: "destructive", title: "خطأ", description: "تعذّر تحديث حالة الإعلان" }),
      }
    );
  };

  const handleDeleteAd = (adId: number) => {
    const ad = (allAds ?? []).find((a) => a.id === adId);
    setDeleteAdConfirm({ adId, title: ad?.title ?? "الإعلان", titleEn: ad?.titleEn, restaurantName: ad?.restaurantName ?? "", restaurantNameEn: ad?.restaurantNameEn });
  };

  const confirmDeleteAd = () => {
    if (!deleteAdConfirm) return;
    deleteAd.mutate(
      { adId: deleteAdConfirm.adId },
      {
        onSuccess: () => { invalidateAll(); toast({ title: "تم النقل إلى الأرشيف", description: "يمكنك استعادة الإعلان أو حذفه نهائياً من الأرشيف والمحذوفات" }); setDeleteAdConfirm(null); },
        onError: () => toast({ variant: "destructive", title: "خطأ", description: "تعذّر أرشفة الإعلان" }),
      }
    );
  };

  const handleInvoiceStatus = (invoiceId: number, status: "paid" | "cancelled") => {
    if (status === "paid") {
      const inv = (invoices ?? []).find((i) => i.id === invoiceId);
      setAdPayConfirm({ invoiceId, restaurantName: inv?.restaurantName ?? "المنشأة", restaurantNameEn: inv?.restaurantNameEn, amount: Number(inv?.amount ?? 0), currency: inv?.currency ?? "USD" });
      return;
    }
    updateInvoice.mutate(
      { invoiceId, data: { status } },
      {
        onSuccess: () => { invalidateAll(); toast({ title: "تم إلغاء الفاتورة" }); },
        onError: () => toast({ variant: "destructive", title: "خطأ", description: "تعذّر تحديث حالة الفاتورة" }),
      }
    );
  };

  const confirmAdPay = () => {
    if (!adPayConfirm) return;
    updateInvoice.mutate(
      { invoiceId: adPayConfirm.invoiceId, data: { status: "paid", expectedAmount: adPayConfirm.amount } },
      {
        onSuccess: () => {
          invalidateAll();
          toast({ title: pick(invoiceLanguage, `تمت تسوية الفاتورة — ${usd(adPayConfirm.amount, adPayConfirm.currency)}`, `Invoice settled — ${usd(adPayConfirm.amount, adPayConfirm.currency)}`) });
          setAdPayConfirm(null);
        },
        onError: (error) => {
          if ((error as { status?: number }).status === 409) { invalidateAll(); setAdPayConfirm(null); }
          toast({ variant: "destructive", title: "تعذّر تسجيل الدفع", description: (error as { status?: number }).status === 409 ? "راجع المبلغ والحالة المحدثين ثم أعد المحاولة." : undefined });
        },
      }
    );
  };

  const handleDeleteInvoice = () => {
    if (!confirmDeleteInvoiceId) return;
    const mutation = confirmDeleteInvoiceType === "ad" ? deleteAdInvoiceMutation : deleteSubscriptionInvoiceMutation;
    mutation.mutate(
      { invoiceId: confirmDeleteInvoiceId },
      {
        onSuccess: () => {
          invalidateAll();
          toast({ title: "تم النقل إلى الأرشيف", description: "يمكنك استعادة الفاتورة أو حذفها نهائياً من الأرشيف والمحذوفات" });
          setConfirmDeleteInvoiceId(null);
        },
        onError: () => toast({ variant: "destructive", title: "خطأ", description: "تعذّر أرشفة الفاتورة" }),
      }
    );
  };

  const handleCreateInvoice = (adId: number, restaurantId: number, amount: number, title: string, markAsPaid = false) => {
    const due = new Date();
    due.setDate(1);
    due.setMonth(due.getMonth() + 1);
    createInvoice.mutate(
      {
        data: {
          adId,
          restaurantId,
          amount,
          currency: "SAR",
          dueDate: due.toISOString(),
          notes: `فاتورة إعلان: ${title}`,
          ...(markAsPaid ? {
            approveAd: true,
            ...(me.role === "super_admin" ? { startDate: previewStartDate, isComplimentary: previewComplimentary } : {}),
            ...(!previewComplimentary ? { discount: previewDiscount.discount } : {}),
          } : {}),
        },
      },
      {
        onSuccess: (created) => {
          if (markAsPaid && created.status !== "paid") {
            invalidateAll();
            toast({ variant: "destructive", title: "لم يكتمل اعتماد الإعلان", description: "الفاتورة ما زالت معلقة. راجعها قبل إعادة المحاولة." });
            return;
          }
          {
            invalidateAll();
            setInvoiceDialog(null);
            if (markAsPaid) setPreviewAd(null);
            toast({ title: "تم إصدار الفاتورة" });
            if (created) {
              openInvoicePrintWindow({
                id: created.id,
                restaurantId: created.restaurantId,
                restaurantName: created.restaurantName,
                amount: created.amount,
                discount: created.discount,
                currency: created.currency,
                status: created.status,
                dueDate: created.dueDate,
                paidAt: created.paidAt ?? null,
                notes: created.notes,
                notesEn: created.notesEn,
                createdAt: created.createdAt,
                type: "AD",
              });
            }
          }
        },
        onError: (error) => toast({ variant: "destructive", title: pick(invoiceLanguage, "تعذر إصدار الفاتورة", "Could not issue invoice"),
          description: (error as { data?: { error?: string } }).data?.error ?? pick(invoiceLanguage, "لم تكتمل العملية. راجع البيانات وحاول مجدداً.", "The operation did not complete. Review the details and retry.") }),
      }
    );
  };

  const handleSubscriptionInvoiceStatus = (invoiceId: number, status: "paid" | "cancelled") => {
    const inv = (subscriptionInvoices ?? []).find((i) => i.id === invoiceId);
    if (status === "paid") {
      if (!inv) { invalidateAll(); return; }
      setSubPayConfirm({ invoiceId, restaurantName: inv.restaurantName ?? "المنشأة", amount: inv.amount, currency: inv.currency });
      return;
    }
    updateSubscriptionInvoice.mutate(
      { invoiceId, data: { status } },
      { onSuccess: () => { invalidateAll(); toast({ title: "تم إلغاء الفاتورة" }); } }
    );
  };

  const confirmSubPay = () => {
    if (!subPayConfirm) return;
    const { invoiceId, amount } = subPayConfirm;
    updateSubscriptionInvoice.mutate(
      { invoiceId, data: { status: "paid", expectedAmount: amount } },
      {
        onSuccess: () => {
          invalidateAll();
          toast({ title: pick(invoiceLanguage, `تمت تسوية الفاتورة — ${usd(amount, subPayConfirm.currency)}`, `Invoice settled — ${usd(amount, subPayConfirm.currency)}`) });
          setSubPayConfirm(null);
        },
        onError: (error) => {
          if ((error as { status?: number }).status === 409) { invalidateAll(); setSubPayConfirm(null); }
          toast({ variant: "destructive", title: "تعذّر تسوية الفاتورة", description: (error as { status?: number }).status === 409 ? "راجع المبلغ والحالة المحدثين ثم أعد المحاولة." : undefined });
        },
      }
    );
  };

  const canAccessRestaurants = ["super_admin", "verifier", "support_agent", "finance_manager"].includes(me.role);
  const canManageApproval = ["super_admin", "verifier"].includes(me.role);
  const canAccessSubscriptions = ["super_admin", "finance_manager"].includes(me.role);
  const canAccessAds = ["super_admin", "ads_specialist"].includes(me.role);
  const canAccessReports = ["super_admin", "verifier", "support_agent"].includes(me.role);
  const canAccessMessages = ["super_admin", "support_agent"].includes(me.role);
  const canAccessStaff = ["super_admin"].includes(me.role);

  const tabs = [
    { key: "overview" as const, label: "نظرة عامة", icon: BarChart3 },
    ...(canAccessRestaurants ? [
      { key: "restaurants" as const, label: "المطاعم", icon: Store },
      { key: "cafes" as const, label: "الكفيهات", icon: Store },
    ] : []),
    ...(canAccessAds ? [
      { key: "ads" as const, label: "الإعلانات", icon: Megaphone },
      { key: "invoices" as const, label: "فواتير الإعلانات", icon: FileText },
    ] : []),
    ...(canAccessSubscriptions ? [
      { key: "subscription-invoices" as const, label: "فواتير الاشتراكات", icon: FileText },
    ] : []),
    ...(["super_admin", "ads_specialist", "finance_manager"].includes(me.role) ? [
    { key: "archive" as const, label: pick(invoiceLanguage, "الأرشيف والمحذوفات", "Archive and deleted items"), icon: Archive },
    ] : []),
    ...(canAccessReports ? [
      { key: "reports" as const, label: pick(invoiceLanguage, "الشكاوى والبلاغات", "Complaints and reports"), icon: AlertTriangle },
    ] : []),
    ...(canAccessMessages ? [
      { key: "messages" as const, label: "المراسلات", icon: MessageSquare },
    ] : []),
    ...(canAccessStaff ? [
      { key: "staff" as const, label: "فريق العمل", icon: User },
      { key: "owners" as const, label: "الحسابات المشتركة", icon: User },
      { key: "cities" as const, label: "المدن", icon: MapPin },
      { key: "company" as const, label: "الشركة والاتفاقيات", icon: Building2 },
    ] : []),
    { key: "audit" as const, label: "سجل الأنشطة", icon: ClipboardList },
  ];

  useEffect(() => {
    if (tab && !tabs.find(t => t.key === tab) && tabs.length > 0) {
      setTab(tabs[0].key);
    }
  }, [me.role, tab]);

  useEffect(() => {
    if (tab !== "archive") return;
    const archivePanel = document.getElementById("admin-archive-panel");
    archivePanel?.scrollIntoView({ block: "start" });
    archivePanel?.focus({ preventScroll: true });
  }, [tab]);

  // Keyboard shortcuts: Alt+1…9 to switch tabs
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      const idx = parseInt(e.key, 10);
      if (!isNaN(idx) && idx >= 1 && idx <= tabs.length) {
        e.preventDefault();
        setTab(tabs[idx - 1].key);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabs.length]);

  const logout = useAdminLogout();
  const handleLogout = () => {
    logout.mutate(undefined, {
      onSuccess: () => {
         queryClient.setQueryData(["/admin/auth/me"], null);
         window.location.reload();
      }
    });
  };

  if (isLoading) {
    return (
      <div className="h-[60dvh] flex flex-col items-center justify-center gap-4">
        <div className="w-16 h-16 rounded-full bg-primary/10 animate-pulse" />
        <p className="text-muted-foreground animate-pulse">جاري تحميل الإدارة...</p>
      </div>
    );
  }

  if (!overview) {
    return <div className="p-8 text-center">لا يوجد بيانات.</div>;
  }

  // Count pending subscription requests per kind (فواتير ذاتية من صاحب الفرع بانتظار موافقة الإدارة)
  const pendingSubRequests = (subscriptionInvoices ?? []).filter((inv) => inv.status === "pending");
  const pendingSubRestaurantIds = new Set(pendingSubRequests.map((inv) => inv.restaurantId));
  const pendingRestaurantSubCount = (overview?.restaurants ?? []).filter(
    (r) => r.kind !== "cafe" && pendingSubRestaurantIds.has(r.id)
  ).length;
  const pendingCafeSubCount = (overview?.restaurants ?? []).filter(
    (r) => r.kind === "cafe" && pendingSubRestaurantIds.has(r.id)
  ).length;

  type RestaurantNavigationFilters = {
    status?: typeof restaurantStatusFilter;
    subStatus?: typeof restaurantSubStatusFilter;
    requiresReApproval?: boolean;
    expiry?: typeof expiryFilter;
    createdFrom?: string;
    createdTo?: string;
  };

  const openRestaurants = (filters: RestaurantNavigationFilters = {}) => {
    if (!canAccessRestaurants) return;
    setTab("restaurants");
    setRestaurantStatusFilter(filters.status ?? (filters.requiresReApproval ? "all" : "approved"));
    setRestaurantSubStatusFilter(filters.subStatus ?? "all");
    setRestaurantCityFilter("");
    setRestaurantCuisineFilter("");
    setRestaurantCreatedFrom(filters.createdFrom ?? "");
    setRestaurantCreatedTo(filters.createdTo ?? "");
    setRestaurantMinRating("");
    setRequiresReApprovalFilter(filters.requiresReApproval ?? false);
    setHasAdminNotesFilter(false);
    setUnreadMsgFilter(false);
    setExpiryFilter(filters.expiry ?? "all");
    setRestaurantSearch("");
  };

  const openCafes = () => {
    if (!canAccessRestaurants) return;
    setTab("cafes");
    setRestaurantStatusFilter("approved");
    setRestaurantSubStatusFilter("all");
    setRestaurantCityFilter("");
    setRestaurantCuisineFilter("");
    setRestaurantCreatedFrom("");
    setRestaurantCreatedTo("");
    setRestaurantMinRating("");
    setRequiresReApprovalFilter(false);
    setHasAdminNotesFilter(false);
    setUnreadMsgFilter(false);
    setExpiryFilter("all");
    setRestaurantSearch("");
  };

  const openSubscriptionInvoices = (filter: typeof subInvoiceFilter = "all") => {
    if (!canAccessSubscriptions) return;
    setTab("subscription-invoices");
    setSubInvoiceFilter(filter);
    setSubInvoiceSearch("");
    setSubInvoiceRestaurantId("");
  };

  const openAdInvoices = (filter: typeof adInvoiceFilter = "all") => {
    if (!canAccessAds) return;
    setTab("invoices");
    setAdInvoiceFilter(filter);
    setAdInvoiceSearch("");
  };

  const openAds = (filter: typeof adsListFilter = "all") => {
    if (!canAccessAds) return;
    setTab("ads");
    setAdsListFilter(filter);
    setAdsListSearch("");
  };

  const pendingAdsCount = (allAds ?? []).filter((a) => isAdPendingReview(effectiveAdStatus(a))).length;
  const openPendingAds = () => {
    if (!canAccessAds) return;
    setAdsPlacementTab("all");
    openAds("pending_review");
  };

  const openOwners = (createdSince: string | null = null) => {
    if (!canAccessStaff) return;
    setOwnerCreatedSince(createdSince);
    setOwnersInitialFilter("all");
    setOwnersTabKey((k) => k + 1);
    setTab("owners");
  };

  const openPendingOwners = () => {
    if (!canAccessStaff) return;
    setOwnerCreatedSince(null);
    setOwnersInitialFilter("pending");
    setOwnersTabKey((k) => k + 1);
    setTab("owners");
  };

  const pendingOwnerApprovals = overview?.pendingOwnerApprovals;
  const pendingOwnersBadge = overviewIsError ? "!" : (pendingOwnerApprovals ?? 0) > 0 ? ((pendingOwnerApprovals ?? 0) > 99 ? "99+" : String(pendingOwnerApprovals)) : null;

  const canUseKpiAction = (action: string) => {
    if ([
      "restaurants", "approved-restaurants", "active-subscriptions", "expired-subscriptions",
      "interactions", "pending-approvals", "needs-review", "cafes", "new-restaurants",
      "expiring-this-month", "expiring-soon", "hidden-restaurants", "expired-this-month",
    ].includes(action)) return canAccessRestaurants;
    if (["ads-active", "ad-invoices", "ad-invoices-pending", "ad-invoices-overdue"].includes(action)) return canAccessAds;
    if (["subscription-invoices", "subscription-invoices-pending", "subscription-invoices-overdue"].includes(action)) return canAccessSubscriptions;
    if (action === "reports") return canAccessReports;
    if (action === "archive" || action === "owners" || action === "new-owners") return canAccessStaff;
    return false;
  };

  const openKpiAction = (action: string) => {
    switch (action) {
      case "restaurants":
        openRestaurants();
        break;
      case "approved-restaurants":
        openRestaurants({ status: "approved" });
        break;
      case "active-subscriptions":
        openRestaurants({ subStatus: "active" });
        break;
      case "expired-subscriptions":
        openRestaurants({ subStatus: "expired" });
        break;
      case "archive":
        if (canAccessStaff) setTab("archive");
        break;
      case "reports":
        if (canAccessReports) setTab("reports");
        break;
      case "subscription-invoices":
        openSubscriptionInvoices();
        break;
      case "subscription-invoices-pending":
        openSubscriptionInvoices("pending");
        break;
      case "subscription-invoices-overdue":
        openSubscriptionInvoices("overdue");
        break;
      case "ad-invoices":
        openAdInvoices();
        break;
      case "ad-invoices-pending":
        openAdInvoices("pending");
        break;
      case "ad-invoices-overdue":
        openAdInvoices("overdue");
        break;
      case "ads-active":
        openAds("active");
        break;
      case "cafes":
        openCafes();
        break;
      case "owners":
        openOwners();
        break;
      case "new-owners": {
        const now = new Date();
        openOwners(new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10));
        break;
      }
      case "new-restaurants": {
        const now = new Date();
        openRestaurants({
          createdFrom: new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10),
          createdTo: now.toISOString().slice(0, 10),
        });
        break;
      }
      case "expiring-this-month":
      case "expiring-soon":
        openRestaurants({ expiry: "expiring30" });
        break;
      case "hidden-restaurants":
        openRestaurants({ status: "hidden" });
        break;
      case "needs-review":
        openRestaurants({ requiresReApproval: true });
        break;
      case "expired-this-month":
        openRestaurants({ subStatus: "expired" });
        break;
      case "interactions":
        openRestaurants();
        break;
      case "pending-approvals":
        openRestaurants({ status: "pending" });
        break;
      default:
        break;
    }
  };

  return (
    <div className="w-full min-w-0 max-w-full space-y-6 overflow-x-clip animate-in fade-in duration-500 pb-20 md:pb-0">

      {showChangePassword && <ChangePasswordModal onClose={() => setShowChangePassword(false)} />}

      {/* Header */}
      <div className="relative overflow-hidden rounded-[2rem] bg-[linear-gradient(135deg,hsl(var(--primary)/0.15),hsl(var(--primary)/0.06)_40%,hsl(var(--background))_100%)] border shadow-[0_16px_50px_-25px_hsl(var(--primary)/0.4)] p-6 md:p-8">
        <div className="absolute -top-10 left-10 h-32 w-32 rounded-full bg-primary/10 blur-3xl" />
        <div className="relative flex justify-between items-start flex-col xl:flex-row gap-6 min-w-0">
          <div className="space-y-1 min-w-0">
            <p className="text-sm text-muted-foreground font-medium">لوحة الإدارة المركزية</p>
            <h1 className="text-3xl font-black tracking-tight">إدارة المنشآت والإعلانات</h1>
            <p className="text-muted-foreground text-sm">نظرة شاملة على النظام والاشتراكات والإعلانات</p>
          </div>
          <div className="w-full xl:w-auto xl:max-w-[65%] min-w-0 flex flex-wrap items-center gap-3 bg-white/50 dark:bg-card/50 backdrop-blur-sm px-4 py-3 rounded-2xl border border-white/20 shadow-sm [&>button]:shrink-0">
            <div className="text-left min-w-0 flex-1 flex flex-col items-end">
              <p className="font-black text-sm truncate max-w-full" data-no-translate title={me.name}>{me.name}</p>
              <span className="text-xs font-bold text-primary mt-0.5">{ROLE_LABELS[me.role] || me.role}</span>
            </div>
            <div className="hidden xl:block w-px h-10 bg-black/10 mx-1" />
            {(me.role === "super_admin" || me.role === "finance_manager") && (
              <div className="flex basis-full xl:basis-auto flex-wrap items-center gap-2">
                {me.role === "super_admin" && (
                  <a
                    href={(() => { const p = new URLSearchParams(); if (restaurantStatusFilter !== "all") p.set("approvalStatus", restaurantStatusFilter); if (restaurantSubStatusFilter !== "all") p.set("subscriptionStatus", restaurantSubStatusFilter); if (restaurantCityFilter) p.set("cityId", restaurantCityFilter); if (restaurantSearch.trim()) p.set("search", restaurantSearch.trim()); if (restaurantCreatedFrom) p.set("createdFrom", restaurantCreatedFrom); if (restaurantCreatedTo) p.set("createdTo", restaurantCreatedTo); if (restaurantMinRating) p.set("minRating", restaurantMinRating); const qs = p.toString(); return `${import.meta.env.BASE_URL}api/admin/export/restaurants${qs ? `?${qs}` : ""}`;})()}
                    download
                    className="h-9 px-3 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-black text-[11px] transition-colors flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" /> CSV المنشآت
                  </a>
                )}
                <a
                  href={`${import.meta.env.BASE_URL}api/admin/export/invoices`}
                  download
                  className="h-9 px-3 rounded-xl bg-blue-50 text-blue-700 hover:bg-blue-100 font-black text-[11px] transition-colors flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> CSV الفواتير
                </a>
                {me.role === "super_admin" && (
                  <a
                    href={`${import.meta.env.BASE_URL}api/admin/export/owners`}
                    download
                    className="h-9 px-3 rounded-xl bg-violet-50 text-violet-700 hover:bg-violet-100 font-black text-[11px] transition-colors flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" /> CSV الملاك
                  </a>
                )}
              </div>
            )}
            <button onClick={() => setShowChangePassword(true)} className="h-10 px-4 rounded-xl bg-primary/10 text-primary hover:bg-primary hover:text-white font-black text-xs transition-colors flex items-center gap-2">
              <Lock className="w-4 h-4" /> تغيير كلمة المرور
            </button>
            <button onClick={handleLogout} disabled={logout.isPending} className="h-10 px-4 rounded-xl bg-red-50 text-red-600 hover:bg-red-500 hover:text-white font-black text-xs transition-colors flex items-center gap-2">
              <Lock className="w-4 h-4" /> خروج
            </button>
          </div>
        </div>
      </div>

      {/* Pending owner registration approvals */}
      {canAccessStaff && (overviewIsError || (pendingOwnerApprovals ?? 0) > 0) && (
        <div
          data-testid="card-pending-owner-approvals"
          className={cn(
            "rounded-[1.5rem] border p-4 md:p-5 flex flex-col sm:flex-row sm:items-center gap-4 shadow-sm",
            overviewIsError ? "border-red-200 bg-red-50/70" : "border-amber-300 bg-amber-50"
          )}
        >
          <div className={cn("w-12 h-12 rounded-2xl flex items-center justify-center shrink-0", overviewIsError ? "bg-red-100 text-red-600" : "bg-amber-500 text-white")}>
            {overviewIsError ? <AlertTriangle className="h-6 w-6" /> : <Bell className="h-6 w-6" />}
          </div>
          <div className="flex-1 min-w-0">
            {overviewIsError ? (
              <>
                <p className="font-black text-red-700">تعذّر تحديث عدد طلبات التسجيل</p>
                <p className="text-xs text-red-600/80 mt-0.5">قد لا يكون العدد المعروض حديثاً. أعد المحاولة أو افتح القائمة مباشرة.</p>
              </>
            ) : (
              <>
                <p className="font-black text-amber-900" data-testid="text-pending-owner-approvals">
                  {pendingOwnerApprovals} {pendingOwnerApprovals === 1 ? "طلب تسجيل مالك جديد" : "طلبات تسجيل ملاك"} بانتظار الموافقة
                </p>
                <p className="text-xs text-amber-800/80 mt-0.5">راجع شروط التسجيل المقبولة ثم اعتمد الحساب أو ارفضه.</p>
              </>
            )}
          </div>
          <div className="flex gap-2 shrink-0">
            {overviewIsError && (
              <button data-testid="button-retry-overview" onClick={() => void refetchOverview()} className="h-10 px-4 rounded-xl bg-white border border-red-200 text-red-700 font-black text-xs flex items-center gap-1.5 hover:bg-red-100 transition-colors">
                <RefreshCw className="h-4 w-4" /> إعادة المحاولة
              </button>
            )}
            <button data-testid="button-open-pending-owners" onClick={openPendingOwners} className="h-10 px-5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-black text-sm flex items-center gap-1.5 transition-colors">
              عرض الطلبات <ChevronRight className="h-4 w-4 rotate-180" />
            </button>
          </div>
        </div>
      )}

      {/* Pending ads & ad renewal requests */}
      {canAccessAds && pendingAdsCount > 0 && (
        <div
          data-testid="card-pending-ads"
          data-no-translate
          className="rounded-[1.5rem] border border-amber-300 bg-amber-50 p-4 md:p-5 flex flex-col sm:flex-row sm:items-center gap-4 shadow-sm"
        >
          <div className="w-12 h-12 rounded-2xl bg-amber-500 text-white flex items-center justify-center shrink-0">
            <Megaphone className="h-6 w-6" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-black text-amber-900" data-testid="text-pending-ads">
              {pick(
                invoiceLanguage,
                pendingAdsCount === 1 ? "إعلان واحد بانتظار المراجعة أو إعادة التشغيل" : `${pendingAdsCount} إعلانات بانتظار المراجعة أو إعادة التشغيل`,
                pendingAdsCount === 1 ? "1 ad awaiting review or renewal" : `${pendingAdsCount} ads awaiting review or renewal`,
              )}
            </p>
            <p className="text-xs text-amber-800/80 mt-0.5">
              {pick(
                invoiceLanguage,
                "راجع طلبات الإعلانات الجديدة وطلبات إعادة تشغيل الإعلانات السابقة لاعتمادها وإصدار الفاتورة.",
                "Review new ad requests and saved-ad renewal requests to approve and issue invoices.",
              )}
            </p>
          </div>
          <div className="flex gap-2 shrink-0">
            <button
              data-testid="button-open-pending-ads"
              onClick={openPendingAds}
              className="h-10 px-5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-black text-sm flex items-center gap-1.5 transition-colors"
            >
              {pick(invoiceLanguage, "مراجعة الإعلانات", "Review ads")} <ChevronRight className={cn("h-4 w-4", invoiceLanguage === "ar" && "rotate-180")} />
            </button>
          </div>
        </div>
      )}

      {/* Tabs — scrollable row to fit 4 tabs */}
      <div className="flex gap-2 bg-muted/40 rounded-2xl p-1.5 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
        {tabs.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => { if (key === "owners") { setOwnerCreatedSince(null); setOwnersInitialFilter("all"); setOwnersTabKey((k) => k + 1); } setTab(key); if (key === "restaurants" || key === "cafes") setRestaurantStatusFilter("approved"); if (key !== "restaurants" && key !== "cafes") { setUnreadMsgFilter(false); setHasAdminNotesFilter(false); setRestaurantSubStatusFilter("all"); setRequiresReApprovalFilter(false); setExpiryFilter("all"); setRestaurantStatusFilter("approved"); setRestaurantCityFilter(""); setRestaurantSearch(""); setRestaurantCreatedFrom(""); setRestaurantCreatedTo(""); } }}
            className={cn(
              "relative shrink-0 flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl text-sm font-bold transition-all whitespace-nowrap",
              tab === key ? "bg-white shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Icon className="h-4 w-4" />
            {label}
            {key === "owners" && pendingOwnersBadge && (
              <span data-testid="badge-pending-owners" className={cn("absolute -top-1 -left-1 min-w-[18px] h-[18px] rounded-full text-white text-[10px] font-black flex items-center justify-center px-1 shadow", pendingOwnersBadge === "!" ? "bg-red-500" : "bg-amber-500")}>
                {pendingOwnersBadge}
              </span>
            )}
            {key === "restaurants" && pendingRestaurantSubCount > 0 && (
              <span className="absolute -top-1 -left-1 min-w-[18px] h-[18px] rounded-full bg-amber-500 text-white text-[10px] font-black flex items-center justify-center px-1 shadow">
                {pendingRestaurantSubCount > 99 ? "99+" : pendingRestaurantSubCount}
              </span>
            )}
            {key === "cafes" && pendingCafeSubCount > 0 && (
              <span className="absolute -top-1 -left-1 min-w-[18px] h-[18px] rounded-full bg-amber-500 text-white text-[10px] font-black flex items-center justify-center px-1 shadow">
                {pendingCafeSubCount > 99 ? "99+" : pendingCafeSubCount}
              </span>
            )}
            {key === "ads" && pendingAdsCount > 0 && (
              <span data-testid="badge-pending-ads" className="absolute -top-1 -left-1 min-w-[18px] h-[18px] rounded-full bg-amber-500 text-white text-[10px] font-black flex items-center justify-center px-1 shadow">
                {pendingAdsCount > 99 ? "99+" : pendingAdsCount}
              </span>
            )}
            {key === "invoices" && (overview.pendingAdInvoices ?? 0) > 0 && (
              <span className="absolute -top-1 -left-1 min-w-[18px] h-[18px] rounded-full bg-amber-500 text-white text-[10px] font-black flex items-center justify-center px-1 shadow">
                {(overview.pendingAdInvoices ?? 0) > 99 ? "99+" : overview.pendingAdInvoices}
              </span>
            )}
            {key === "subscription-invoices" && (overview.pendingSubscriptionRequests ?? 0) > 0 && (
              <span className="absolute -top-1 -left-1 min-w-[18px] h-[18px] rounded-full bg-amber-500 text-white text-[10px] font-black flex items-center justify-center px-1 shadow">
                {(overview.pendingSubscriptionRequests ?? 0) > 99 ? "99+" : overview.pendingSubscriptionRequests}
              </span>
            )}
            {key === "reports" && (overview.openVisitorReportsCount ?? 0) > 0 && (
              <span className="absolute -top-1 -left-1 min-w-[18px] h-[18px] rounded-full bg-red-500 text-white text-[10px] font-black flex items-center justify-center px-1 shadow">
                {(overview.openVisitorReportsCount ?? 0) > 99 ? "99+" : overview.openVisitorReportsCount}
              </span>
            )}
            {key === "messages" && (overview.unreadMessages ?? inboxUnread) > 0 && (
              <span className="absolute -top-1 -left-1 min-w-[18px] h-[18px] rounded-full bg-red-500 text-white text-[10px] font-black flex items-center justify-center px-1 shadow">
                {(overview.unreadMessages ?? inboxUnread) > 99 ? "99+" : (overview.unreadMessages ?? inboxUnread)}
              </span>
            )}
          </button>
        ))}
      </div>

      {me.role === "super_admin" && (unseenDeletions?.unseenCount ?? 0) > 0 && (
        <div role="status" data-testid="alert-owner-deletions" className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex items-center justify-between gap-3 flex-wrap">
          <p className="text-sm font-black text-amber-900 flex items-center gap-2">
            <Bell className="h-4 w-4 shrink-0" />
            عمليات حذف جديدة من ملاك المنشآت: {unseenDeletions?.unseenCount}
          </p>
          <button type="button" onClick={() => { setRegisterRequest((n) => n + 1); setTab("archive"); }}
            className="h-8 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold">
            عرض التفاصيل والطباعة
          </button>
        </div>
      )}

      {tab === "overview" && (() => {
        const fmtN = (n: number) => n.toLocaleString("en-US");
        const totalVisits = (overview as { totalVisitClicks?: number }).totalVisitClicks ?? 0;
        const canSeeCoreKpis = isSuperOrFinance;
        const tooltipStyle = { borderRadius: "0.75rem", fontSize: "0.75rem", border: "1px solid hsl(var(--border))", background: "hsl(var(--background))" };
        const showSignup = me.role === "super_admin" && !!overview.signupTrend && overview.signupTrend.length > 0;
        const showDaily = canAccessRestaurants && !!platformAnalytics?.daily && platformAnalytics.daily.length > 0;
        return (
        <div className="mx-auto w-full max-w-[1400px] space-y-8" data-testid="panel-overview">
          {canSeeCoreKpis && (
            <div className="grid grid-cols-1 min-[402px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
              <AdminKpiCard testId="kpi-open-complaints" label={pick(invoiceLanguage, "الشكاوى", "Complaints")} value={fmtN(overview.openVisitorReportsCount ?? 0)} icon={AlertTriangle} tone="bg-red-100 text-red-600" valueTone="text-red-600" onOpen={canUseKpiAction("reports") ? () => openKpiAction("reports") : undefined} />
              <AdminKpiCard testId="kpi-active-subscriptions" label="الاشتراكات النشطة" value={fmtN(overview.activeSubscriptions)} icon={ShieldCheck} tone="bg-emerald-100 text-emerald-700" valueTone="text-emerald-700" onOpen={canUseKpiAction("active-subscriptions") ? () => openKpiAction("active-subscriptions") : undefined} />
              <AdminKpiCard testId="kpi-pending-joining" label="طلبات انضمام جديدة" value={overviewIsError ? "—" : fmtN(pendingOwnerApprovals ?? 0)} icon={Bell} tone="bg-amber-100 text-amber-700" valueTone="text-amber-600" onOpen={canAccessStaff ? openPendingOwners : undefined} />
              <AdminKpiCard testId="kpi-active-ads" label="الإعلانات النشطة" value={fmtN(overview.totalActiveAds)} icon={Megaphone} tone="bg-rose-100 text-rose-600" valueTone="text-rose-600" onOpen={canUseKpiAction("ads-active") ? () => openKpiAction("ads-active") : undefined} />
              <AdminKpiCard testId="kpi-total-visits" label="إجمالي الزيارات" value={fmtN(totalVisits)} icon={Eye} tone="bg-violet-100 text-violet-600" valueTone="text-violet-600" onOpen={canUseKpiAction("interactions") ? () => openKpiAction("interactions") : undefined} />
            </div>
          )}

      {/* ── Pending Subscription Requests Banner ── */}
      {canAccessSubscriptions && pendingSubRequests.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-amber-600 shrink-0" />
            <span className="font-black text-amber-800 text-sm">{pick(invoiceLanguage, "فواتير اشتراك غير مسددة", "Unpaid subscription invoices")} ({pendingSubRequests.length})</span>
          </div>
          <div className="space-y-2">
            {pendingSubRequests.map((req) => {

              const amount = req.amount;
              return (
                <div key={req.id} className="flex items-center justify-between gap-3 bg-white rounded-xl px-4 py-2.5 border border-amber-100">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-black text-sm text-foreground shrink-0">{req.restaurantName}</span>
                    <span className="text-xs text-amber-700 truncate">{usageLine(req, invoiceLanguage) || req.notes || "—"}</span>
                    <span className="text-xs text-muted-foreground shrink-0">{usd(amount, req.currency)}</span>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button
                      onClick={() => handleSubscriptionInvoiceStatus(req.id, "paid")}
                      disabled={updateSubscriptionInvoice.isPending}
                      className="h-7 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-black flex items-center gap-1 transition-colors disabled:opacity-50"
                    >
                      <CheckCircle className="h-3 w-3" /> {pick(invoiceLanguage, "تسجيل السداد", "Record payment")}
                    </button>
                    <button
                      onClick={() => handleSubscriptionInvoiceStatus(req.id, "cancelled")}
                      disabled={updateSubscriptionInvoice.isPending}
                      className="h-7 px-3 bg-red-100 hover:bg-red-200 text-red-700 rounded-lg text-[11px] font-black flex items-center gap-1 transition-colors disabled:opacity-50"
                    >
                      <XCircle className="h-3 w-3" /> رفض
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

          {me.role === "super_admin" && <OwnerProfileReviews />}

          <AdminAnalyticsDisclosure title="التحليلات المتقدمة" description="مؤشرات ثانوية، الإيرادات التاريخية، المدن، وأفضل المنشآت">
      {/* Secondary KPI Cards — Dedicated Invoice Indicators Column + Operational Grid */}
      {(me.role === "super_admin" || me.role === "finance_manager") && (() => {
        const invoiceKpis = [
          { label: "فواتير اشتراك معلقة", value: overview.pendingSubscriptionRequests, icon: FileText, action: "subscription-invoices-pending", color: "bg-purple-100 text-purple-600", numColor: "text-purple-600", format: "number" as const },
          { label: "فواتير اشتراك متأخرة", value: (overview as { overdueSubscriptionInvoicesCount?: number }).overdueSubscriptionInvoicesCount ?? 0, icon: AlertTriangle, action: "subscription-invoices-overdue", color: "bg-red-100 text-red-600", numColor: "text-red-700", format: "number" as const },
          { label: pick(invoiceLanguage, "فواتير إعلانات (لم يدفع)", "Unpaid ad invoices"), value: (overview as { pendingAdInvoices?: number }).pendingAdInvoices ?? 0, icon: Megaphone, action: "ad-invoices-pending", color: "bg-rose-50 text-rose-700", numColor: "text-rose-700", format: "number" as const },
          { label: "فواتير إعلانات متأخرة", value: (overview as { overdueAdInvoicesCount?: number }).overdueAdInvoicesCount ?? 0, icon: AlertTriangle, action: "ad-invoices-overdue", color: "bg-red-50 text-red-700", numColor: "text-red-700", format: "number" as const },
          { label: pick(invoiceLanguage, `إيرادات اشتراك معلقة (${platformCurrency})`, `Pending subscription revenue (${platformCurrency})`), value: overview.pendingSubscriptionRevenueByCurrency?.find(total => total.currency === platformCurrency)?.amount ?? 0, icon: Banknote, action: "subscription-invoices-pending", color: "bg-amber-100 text-amber-700", numColor: "text-amber-700", format: "sar" as const },
          { label: pick(invoiceLanguage, `إجمالي الإيرادات اليومية للاشتراك (${platformCurrency})`, `Daily subscription revenue (${platformCurrency})`), value: overview.dailySubscriptionRevenueByCurrency?.find(total => total.currency === platformCurrency)?.amount ?? 0, icon: Banknote, action: "subscription-invoices", color: "bg-emerald-100 text-emerald-700", numColor: "text-emerald-700", format: "sar" as const },
          { label: pick(invoiceLanguage, `إجمالي الإيرادات اليومية للإعلانات (${platformCurrency})`, `Daily ad revenue (${platformCurrency})`), value: overview.dailyAdRevenueByCurrency?.find(total => total.currency === platformCurrency)?.amount ?? 0, icon: Megaphone, action: "ad-invoices", color: "bg-sky-100 text-sky-700", numColor: "text-sky-700", format: "sar" as const },
          { label: pick(invoiceLanguage, `إجمالي الإيرادات (${platformCurrency})`, `Total revenue (${platformCurrency})`), value: overview.revenueByCurrency?.find(total => total.currency === platformCurrency)?.amount ?? 0, icon: Banknote, action: "subscription-invoices", color: "bg-teal-100 text-teal-600", numColor: "text-teal-600", format: "sar" as const },
          { label: pick(invoiceLanguage, `سعر اليوم شامل الضريبة (${platformCurrency})`, `Daily rate including tax (${platformCurrency})`), value: overview.subscriptionDailyRate ?? 0, icon: Banknote, action: "subscription-invoices", color: "bg-indigo-100 text-indigo-600", numColor: "text-indigo-600", format: "sar" as const },
        ];
        const subscriptionKpis = [
          { label: "اشتراكات منتهية/غير نشطة", value: overview.expiredOrInactiveSubscriptions ?? 0, icon: EyeOff, action: "expired-subscriptions", color: "bg-red-100 text-red-600", numColor: "text-red-600", format: "number" as const },
          { label: "اشتراكات تنتهي قريباً", value: (overview as { expiring7DaysCount?: number }).expiring7DaysCount ?? 0, icon: AlertTriangle, action: "expiring-soon", color: "bg-yellow-100 text-yellow-600", numColor: "text-yellow-600", format: "number" as const },
          { label: "اشتراكات تنتهي هذا الشهر", value: (overview as { expiringThisMonth?: number }).expiringThisMonth ?? 0, icon: AlertTriangle, action: "expiring-this-month", color: "bg-yellow-100 text-yellow-700", numColor: "text-yellow-700", format: "number" as const },
          { label: "اشتراكات مُلغاة هذا الشهر", value: (overview as { churnedThisMonth?: number }).churnedThisMonth ?? 0, icon: TrendingUp, action: "expired-this-month", color: "bg-orange-100 text-orange-700", numColor: "text-orange-700", format: "number" as const },
        ];
        // Match the venue lists, which show pending requests separately under approvals.
        const pendingVenues = (overview.restaurants ?? []).filter((r) => r.approvalStatus === "pending");
        const listedVenues = (overview.restaurants ?? []).filter((r) => r.approvalStatus !== "pending");
        const venuesAndOwnersKpis = [
          { label: "إجمالي المنشآت", value: overview.totalRestaurants - pendingVenues.length, icon: Store, action: "restaurants", color: "bg-primary/10 text-primary", numColor: "text-primary", format: "number" as const },
          { label: "إجمالي المطاعم", value: listedVenues.filter((r) => r.kind !== "cafe").length, icon: Store, action: "restaurants", color: "bg-emerald-100 text-emerald-700", numColor: "text-emerald-700", format: "number" as const },
          { label: "إجمالي الكفيهات", value: listedVenues.filter((r) => r.kind === "cafe").length, icon: Store, action: "cafes", color: "bg-amber-100 text-amber-700", numColor: "text-amber-700", format: "number" as const },
          { label: "منشآت جديدة هذا الشهر", value: (overview as { newRestaurantsThisMonth?: number }).newRestaurantsThisMonth ?? 0, icon: Store, action: "new-restaurants", color: "bg-lime-100 text-lime-700", numColor: "text-lime-700", format: "number" as const },
          { label: "منشآت مخفية", value: (overview as { hiddenRestaurantsCount?: number }).hiddenRestaurantsCount ?? 0, icon: EyeOff, action: "hidden-restaurants", color: "bg-slate-100 text-slate-600", numColor: "text-slate-600", format: "number" as const },
          { label: "منشآت محذوفة", value: overview.deletedRestaurants ?? 0, icon: Trash2, action: "archive", color: "bg-zinc-100 text-zinc-600", numColor: "text-zinc-500", format: "number" as const },
          { label: "إجمالي الملاك", value: (overview as { ownerAccountsCount?: number; totalOwnerAccounts?: number }).ownerAccountsCount ?? (overview as { ownerAccountsCount?: number; totalOwnerAccounts?: number }).totalOwnerAccounts ?? 0, icon: User, action: "owners", color: "bg-sky-100 text-sky-700", numColor: "text-sky-700", format: "number" as const },
          { label: "ملاك جدد هذا الشهر", value: (overview as { newOwnersThisMonth?: number }).newOwnersThisMonth ?? 0, icon: User, action: "new-owners", color: "bg-blue-100 text-blue-700", numColor: "text-blue-700", format: "number" as const },
        ];
        const engagementKpis = [
          { label: "نسبة القبول", value: overview.totalRestaurants > 0 ? Math.round(((overview.restaurants ?? []).filter((r) => r.approvalStatus === "approved").length / Math.max(overview.totalRestaurants, 1)) * 100) : 0, icon: TrendingUp, action: "approved-restaurants", color: "bg-green-100 text-green-700", numColor: "text-green-700", format: "percent" as const },
          { label: "طلبات اعتماد فروع معلقة", value: overview.pendingApprovals, icon: Calendar, action: "pending-approvals", color: "bg-amber-100 text-amber-600", numColor: "text-amber-600", format: "number" as const },
          { label: "تحتاج مراجعة", value: overview.pendingReApprovals ?? 0, icon: AlertTriangle, action: "needs-review", color: "bg-orange-100 text-orange-600", numColor: "text-orange-600", format: "number" as const },
          { label: "نقرات التفاعل", value: overview.totalCallClicks + overview.totalLocationClicks + (overview.totalShareClicks ?? 0), icon: Activity, action: "interactions", color: "bg-blue-100 text-blue-600", numColor: "text-blue-600", format: "number" as const },
          { label: "تفاعلات اليوم", value: (overview as { todayEvents?: number }).todayEvents ?? 0, icon: TrendingUp, action: "interactions", color: "bg-cyan-100 text-cyan-600", numColor: "text-cyan-600", format: "number" as const },
        ];
        const renderKpiCard = (kpi: (typeof invoiceKpis)[number] | (typeof subscriptionKpis)[number] | (typeof venuesAndOwnersKpis)[number] | (typeof engagementKpis)[number]) => {
          const Icon = kpi.icon;
          const displayValue = kpi.format === "sar" ? usd(kpi.value, platformCurrency)
            : kpi.format === "percent"
            ? `${Number(kpi.value).toLocaleString("en-US")}%`
            : Number(kpi.value).toLocaleString("en-US");
          const isClickable = canUseKpiAction(kpi.action);
          return (
            <Card
              key={kpi.label}
              role={isClickable ? "button" : undefined}
              tabIndex={isClickable ? 0 : undefined}
              aria-label={isClickable ? `فتح ${kpi.label}` : undefined}
              className={`rounded-2xl border-border/50 shadow-sm bg-white ${isClickable ? "cursor-pointer hover:shadow-md transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" : ""}`}
              onClick={isClickable ? () => openKpiAction(kpi.action) : undefined}
              onKeyDown={isClickable ? (e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  openKpiAction(kpi.action);
                }
              } : undefined}
            >
              <CardContent className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-muted-foreground mb-0.5 truncate">{kpi.label}</p>
                  <h3 className={`text-xl font-black truncate ${kpi.numColor}`}>{displayValue}</h3>
                </div>
                <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 shadow-sm ${kpi.color}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </CardContent>
            </Card>
          );
        };
        return (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
            {/* Dedicated Invoice Indicators Column */}
            <div className="xl:col-span-1 rounded-2xl border border-border/60 bg-muted/20 p-3 space-y-2.5">
              <div className="flex items-center gap-2 px-1 pb-1 border-b border-border/50">
                <FileText className="h-4 w-4 text-primary shrink-0" />
              <h4 className="text-xs font-black text-foreground">{pick(invoiceLanguage, "مؤشرات الفواتير والإيرادات", "Invoices and revenue metrics")}</h4>
              </div>
              <div className="flex flex-col gap-2.5">
                {invoiceKpis.map(renderKpiCard)}
              </div>
            </div>
            {/* Dedicated Venues & Owners Indicators Column */}
            <div className="xl:col-span-1 rounded-2xl border border-border/60 bg-muted/20 p-3 space-y-2.5">
              <div className="flex items-center gap-2 px-1 pb-1 border-b border-border/50">
                <Store className="h-4 w-4 text-amber-600 shrink-0" />
                <h4 className="text-xs font-black text-foreground">{pick(invoiceLanguage, "مؤشرات المنشآت والملاك", "Venue and owner metrics")}</h4>
              </div>
              <div className="flex flex-col gap-2.5">
                {venuesAndOwnersKpis.map(renderKpiCard)}
              </div>
            </div>
            {/* Engagement & Acceptance Column */}
            <div className="xl:col-span-1 rounded-2xl border border-border/60 bg-muted/20 p-3 space-y-2.5">
              <div className="flex items-center gap-2 px-1 pb-1 border-b border-border/50">
                <Activity className="h-4 w-4 text-blue-600 shrink-0" />
                <h4 className="text-xs font-black text-foreground">{pick(invoiceLanguage, "مؤشرات التفاعل والقبول", "Engagement and approval metrics")}</h4>
              </div>
              <div className="flex flex-col gap-2.5">
                {engagementKpis.map(renderKpiCard)}
              </div>
            </div>
            {/* Dedicated Subscriptions Indicators Column */}
            <div className="xl:col-span-1 rounded-2xl border border-border/60 bg-muted/20 p-3 space-y-2.5">
              <div className="flex items-center gap-2 px-1 pb-1 border-b border-border/50">
                <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                <h4 className="text-xs font-black text-foreground">{pick(invoiceLanguage, "مؤشرات الاشتراكات", "Subscription metrics")}</h4>
              </div>
              <div className="flex flex-col gap-2.5">
                {subscriptionKpis.map(renderKpiCard)}
              </div>
            </div>
          </div>
        );
      })()}


      {/* City Breakdown Chart */}
      {me.role === "super_admin" && overview.restaurantsByCity && overview.restaurantsByCity.length > 0 && (
        <Card className="rounded-2xl border-border/50 shadow-sm bg-white">
          <CardHeader className="pb-2 pt-4 px-5">
            <CardTitle className="text-sm font-black flex items-center gap-2">
              <MapPin className="h-4 w-4 text-primary" />
              {pick(invoiceLanguage, "المنشآت المعتمدة حسب المدينة", "Approved establishments by city")}
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4">
            <ResponsiveContainer width="100%" height={Math.max(280, overview.restaurantsByCity.length * 32)}>
              <BarChart data={overview.restaurantsByCity} layout="vertical" margin={{ top: 4, right: 32, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 9, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} allowDecimals={false} />
                <YAxis type="category" dataKey={invoiceLanguage === "en" ? "cityNameEn" : "cityNameAr"} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} width={70} />
                <Tooltip
                  contentStyle={{ borderRadius: "0.75rem", fontSize: "0.75rem", border: "1px solid var(--border)", background: "var(--background)" }}
                  formatter={(v: number, name: string) => [v, name === "activeCount" ? "اشتراك نشط" : "إجمالي"]}
                />
                <Legend wrapperStyle={{ fontSize: "10px", paddingTop: "4px" }} formatter={(v: string) => v === "activeCount" ? "اشتراك نشط" : "الإجمالي"} />
                <Bar dataKey="count" fill="hsl(var(--muted-foreground) / 0.25)" radius={[0, 4, 4, 0]} maxBarSize={20} minPointSize={4} name="الإجمالي" style={{ cursor: "pointer" }} onClick={(d: { cityId?: number }) => { if (d?.cityId) { setRestaurantCityFilter(String(d.cityId)); setTab("restaurants"); } }} />
                <Bar dataKey={(r: { activeCount?: number }) => r.activeCount ?? 0} name="activeCount" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]} maxBarSize={20} minPointSize={4} style={{ cursor: "pointer" }} onClick={(d: { cityId?: number }) => { if (d?.cityId) { setRestaurantCityFilter(String(d.cityId)); setTab("restaurants"); } }}>
                  <LabelList dataKey={(r: { activeCount?: number }) => r.activeCount ?? 0} position="right" style={{ fontSize: "9px", fill: "var(--muted-foreground)", fontWeight: "bold" }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}


      {/* Monthly Statistics Chart */}
      {isSuperOrFinance && monthlyStats && monthlyStats.months && monthlyStats.months.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="rounded-2xl border-border/50 shadow-sm bg-white">
            <CardHeader className="pb-2 pt-4 px-5">
              <CardTitle className="text-sm font-black flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-primary" />
                التسجيلات الشهرية — آخر 12 شهر
              </CardTitle>
            </CardHeader>
            <CardContent className="px-4 pb-4">
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={monthlyStats.months} margin={{ top: 4, right: 4, left: -28, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 8, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize: 9, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{ borderRadius: "0.75rem", fontSize: "0.75rem", border: "1px solid var(--border)", background: "var(--background)" }}
                    formatter={(v: number) => [v, "منشأة"]}
                  />
                  <Bar dataKey="signups" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
          <Card className="rounded-2xl border-border/50 shadow-sm bg-white">
            <CardHeader className="pb-2 pt-4 px-5">
              <CardTitle className="text-sm font-black flex items-center gap-2">
                <Banknote className="h-4 w-4 text-teal-600" />
                {pick(invoiceLanguage, "الإيرادات الشهرية — آخر 12 شهر", "Monthly revenue — last 12 months")} ({monthlyStats.currency ?? "SAR"})
              </CardTitle>
            </CardHeader>
            <CardContent className="px-4 pb-4">
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={monthlyStats.months} margin={{ top: 4, right: 4, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 8, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize: 9, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{ borderRadius: "0.75rem", fontSize: "0.75rem", border: "1px solid var(--border)", background: "var(--background)" }}
                    formatter={(v: number, name: string) => {
                      const labels: Record<string, string> = { subscriptionRevenue: "اشتراكات", adRevenue: "إعلانات", revenue: "إجمالي" };
                      return [usd(v, monthlyStats.currency ?? "SAR"), labels[name] ?? name];
                    }}
                  />
                  <Bar dataKey="subscriptionRevenue" name="subscriptionRevenue" stackId="rev" fill="hsl(142 76% 36%)" radius={[0, 0, 0, 0]} maxBarSize={28} />
                  <Bar dataKey="adRevenue" name="adRevenue" stackId="rev" fill="hsl(200 80% 45%)" radius={[4, 4, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>
      )}


            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Recently Registered Restaurants */}
      {(overview as { recentlyRegistered?: { id: number; name: string; nameEn?: string | null; approvalStatus: string; cityNameAr: string; cityNameEn?: string; createdAt: string }[] }).recentlyRegistered && (overview as { recentlyRegistered?: { id: number; name: string; nameEn?: string | null; approvalStatus: string; cityNameAr: string; cityNameEn?: string; createdAt: string }[] }).recentlyRegistered!.length > 0 && (
        <Card className="rounded-2xl border-border/50 shadow-sm bg-white">
          <CardHeader className="pb-2 pt-5 px-5">
            <CardTitle className="font-black text-base flex items-center gap-2">
              <Plus className="h-4 w-4 text-emerald-500" />
              {pick(invoiceLanguage, "أحدث المنشآت المسجّلة", "Latest Registered Establishments")}
            </CardTitle>
          </CardHeader>
          <CardContent className="px-5 pb-5">
            <div className="space-y-2">
              {(overview as { recentlyRegistered?: { id: number; name: string; nameEn?: string | null; approvalStatus: string; cityNameAr: string; cityNameEn?: string; createdAt: string }[] }).recentlyRegistered!.map((r) => (
                <div key={r.id} className="flex items-center gap-3 cursor-pointer hover:bg-muted/30 rounded-xl px-2 py-1.5 transition-colors" onClick={() => { setAdminDetailId(r.id); setTab("restaurants"); }}>
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-sm truncate" data-no-translate>{invoiceLanguage === "en" ? r.nameEn || r.name : r.name}</div>
                    <div className="text-[10px] text-muted-foreground" data-no-translate>{invoiceLanguage === "en" ? r.cityNameEn || r.cityNameAr : r.cityNameAr}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge variant="outline" className={`text-[10px] rounded-full px-2 ${r.approvalStatus === "approved" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : r.approvalStatus === "pending" ? "bg-amber-50 text-amber-700 border-amber-200" : "bg-muted text-muted-foreground"}`}>
                      {r.approvalStatus === "approved" ? "معتمد" : r.approvalStatus === "pending" ? "معلق" : r.approvalStatus}
                    </Badge>
                    <span className="text-[10px] text-muted-foreground">{adminDate(r.createdAt, { month: "short", day: "numeric" }, invoiceLanguage)}</span>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}


      {/* Top Restaurants Leaderboard */}
      {overview.topRestaurantsByVisits && overview.topRestaurantsByVisits.length > 0 && (
        <Card className="rounded-2xl border-border/50 shadow-sm bg-white">
          <CardHeader className="pb-2 pt-5 px-5">
            <CardTitle className="font-black text-base flex items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-500" />
              {pick(invoiceLanguage, "أفضل 10 منشآت بالزيارات", "Top 10 Most Visited Establishments")}
            </CardTitle>
          </CardHeader>
          <CardContent className="px-5 pb-5">
            <div className="space-y-2">
              {overview.topRestaurantsByVisits.map((r, i) => (
                <div key={r.id} className="flex items-center gap-3 cursor-pointer hover:bg-muted/30 rounded-xl px-2 py-1.5 transition-colors" onClick={() => { setAdminDetailId(r.id); setTab("restaurants"); }}>
                  <span className={`w-6 text-center font-black text-sm ${i === 0 ? "text-amber-500" : i === 1 ? "text-slate-400" : i === 2 ? "text-amber-700" : "text-muted-foreground"}`}>{i + 1}</span>
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-sm truncate" data-no-translate>{invoiceLanguage === "en" ? r.nameEn || r.name : r.name}</div>
                    <div className="text-[10px] text-muted-foreground" data-no-translate>{invoiceLanguage === "en" ? r.cityNameEn || r.cityNameAr : r.cityNameAr}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-bold flex items-center gap-1"><Eye className="h-3 w-3 text-primary" />{r.visitClicks.toLocaleString("en-US")}</div>
                    <div className="text-[10px] text-muted-foreground flex items-center gap-1"><PhoneCall className="h-2.5 w-2.5" />{r.callClicks.toLocaleString("en-US")}</div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}


            </div>
          </AdminAnalyticsDisclosure>

          {(showSignup || showDaily) && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {showSignup && (
                <AdminChartCard title="التسجيلات — آخر 30 يوم" subtitle="منشآت جديدة وملاك جدد يومياً" icon={TrendingUp}>
                  <ResponsiveContainer width="100%" height={290}>
                    <BarChart data={overview.signupTrend} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                      <XAxis dataKey="day" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} tickFormatter={(v: string) => v.slice(5)} minTickGap={12} />
                      <YAxis tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} allowDecimals={false} />
                      <Tooltip contentStyle={tooltipStyle} labelFormatter={(v: string) => v} formatter={(v: number, name: string) => [fmtN(v), name === "owners" ? "ملاك جدد" : "منشآت جديدة"]} />
                      <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} formatter={(v: string) => v === "owners" ? "ملاك جدد" : "منشآت جديدة"} />
                      <Bar dataKey="count" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} maxBarSize={22} name="count" />
                      <Bar dataKey="owners" fill="#0ea5e9" radius={[6, 6, 0, 0]} maxBarSize={22} name="owners" />
                    </BarChart>
                  </ResponsiveContainer>
                </AdminChartCard>
              )}
              {showDaily && (
                <AdminChartCard title="التفاعل اليومي — آخر 30 يوم" subtitle="زيارات واتصالات وخرائط ومشاركات" icon={Activity}>
                  <ResponsiveContainer width="100%" height={290}>
                    <LineChart data={platformAnalytics!.daily} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                      <XAxis dataKey="day" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} tickFormatter={(v: string) => v.slice(5)} minTickGap={12} />
                      <YAxis tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} allowDecimals={false} />
                      <Tooltip contentStyle={tooltipStyle} labelFormatter={(v: string) => v} formatter={(v: number, name: string) => [fmtN(v), ({ visitClicks: "زيارات", callClicks: "اتصالات", locationClicks: "خرائط", shareClicks: "مشاركات" } as Record<string, string>)[name] ?? name]} />
                      <Legend formatter={(v: string) => ({ visitClicks: "زيارات", callClicks: "اتصالات", locationClicks: "خرائط", shareClicks: "مشاركات" } as Record<string, string>)[v] ?? v} wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
                      <Line type="monotone" dataKey="visitClicks" stroke="hsl(var(--primary))" strokeWidth={2} dot={false} />
                      <Line type="monotone" dataKey="callClicks" stroke="hsl(142 76% 36%)" strokeWidth={2} dot={false} />
                      <Line type="monotone" dataKey="locationClicks" stroke="hsl(200 80% 45%)" strokeWidth={2} dot={false} />
                      <Line type="monotone" dataKey="shareClicks" stroke="hsl(30 80% 50%)" strokeWidth={2} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </AdminChartCard>
              )}
            </div>
          )}
        </div>
        );
      })()}

      {/* ── SHARED TABLE: Restaurants and Cafes ── */}
      {(tab === "restaurants" || tab === "cafes") && (() => {
        const q = normalizeArabicSearch(restaurantSearch);
        const byKind = overview.restaurants.filter((r) => tab === "restaurants" ? r.kind !== "cafe" : r.kind === "cafe");
        const managementRows = requiresReApprovalFilter ? byKind : byKind.filter((r) => r.approvalStatus !== "pending");
        const byStatus = restaurantStatusFilter === "all"
          ? managementRows
          : byKind.filter((r) => r.approvalStatus === restaurantStatusFilter);
        const bySubStatus = restaurantSubStatusFilter === "all" ? byStatus : byStatus.filter((r) => r.subscriptionStatus === restaurantSubStatusFilter);
        const byCity = restaurantCityFilter ? bySubStatus.filter((r) => String(r.cityId) === restaurantCityFilter) : bySubStatus;
        const byCuisine = restaurantCuisineFilter ? byCity.filter((r) => r.cuisineType === restaurantCuisineFilter) : byCity;
        const byRating = restaurantMinRating ? byCuisine.filter((r) => parseFloat(String(r.rating)) >= parseFloat(restaurantMinRating)) : byCuisine;
        const byCreated = (() => {
          const from = restaurantCreatedFrom ? new Date(restaurantCreatedFrom).getTime() : null;
          const to = restaurantCreatedTo ? new Date(restaurantCreatedTo).getTime() + 86_399_999 : null; // inclusive end of day
          return byRating.filter((r) => {
            const t = r.createdAt ? new Date(r.createdAt).getTime() : null;
            if (!t) return !from && !to;
            if (from && t < from) return false;
            if (to && t > to) return false;
            return true;
          });
        })();
        const byReApproval = requiresReApprovalFilter ? byCreated.filter((r) => r.requiresReApproval) : byCreated;
        const byExpiry = expiryFilter === "all" ? byReApproval : byReApproval.filter((r) => {
          if (expiryFilter === "expired") {
            if (r.subscriptionStatus === "inactive" || r.subscriptionStatus === "expired") return true;
            const days = Math.ceil((new Date(r.subscriptionEndsAt).getTime() - Date.now()) / 86_400_000);
            return days < 0;
          }
          // expiring30: active subscription ending within next 30 days
          if (r.subscriptionStatus !== "active") return false;
          const days = Math.ceil((new Date(r.subscriptionEndsAt).getTime() - Date.now()) / 86_400_000);
          return days >= 0 && days <= 30;
        });
        const byUnread = unreadMsgFilter ? byExpiry.filter((r) => (r.unreadMessageCount ?? 0) > 0) : byExpiry;
        const byAdminNotes = hasAdminNotesFilter ? byUnread.filter((r) => !!(r as { adminNotes?: string | null }).adminNotes?.trim()) : byUnread;
        const bySearch = q
          ? byAdminNotes.filter((r) =>
              normalizeArabicSearch(r.name).includes(q) ||
              normalizeArabicSearch(r.cityNameAr ?? "").includes(q) ||
              normalizeArabicSearch(r.email ?? "").includes(q) ||
              normalizeArabicSearch(r.phone ?? "").includes(q) ||
              normalizeArabicSearch(r.cuisineType ?? "").includes(q) ||
              normalizeArabicSearch(r.ownerName ?? "").includes(q) ||
              normalizeArabicSearch(r.ownerEmail ?? "").includes(q) ||
              normalizeArabicSearch(r.ownerPhone ?? "").includes(q) ||
              normalizeArabicSearch((r as { commercialRegNumber?: string | null }).commercialRegNumber ?? "").includes(q)
            )
          : byAdminNotes;
        const SUB_SORT_ORDER: Record<string, number> = { active: 0, expired: 1, inactive: 2 };
        const rows = [...bySearch].sort((a, b) => {
          if (restaurantSort === "name") return (a.name ?? "").localeCompare(b.name ?? "", "ar");
          if (restaurantSort === "ownerName") return (a.ownerName ?? "").localeCompare(b.ownerName ?? "", "ar");
          if (restaurantSort === "rating") return (Number(b.rating) || 0) - (Number(a.rating) || 0);
          if (restaurantSort === "ratingCount") return (b.ratingCount ?? 0) - (a.ratingCount ?? 0);
          if (restaurantSort === "createdAt") return (b.createdAt ?? "").localeCompare(a.createdAt ?? "");
          if (restaurantSort === "subscriptionStatus") return (SUB_SORT_ORDER[a.subscriptionStatus] ?? 9) - (SUB_SORT_ORDER[b.subscriptionStatus] ?? 9);
          if (restaurantSort === "city") return (a.cityNameAr ?? "").localeCompare(b.cityNameAr ?? "", "ar");
          return (b.updatedAt ?? b.createdAt ?? "").localeCompare(a.updatedAt ?? a.createdAt ?? "");
        });
        const allRows = restaurantStatusFilter === "all"
          ? managementRows
          : byKind.filter((r) => r.approvalStatus === restaurantStatusFilter);
        const emptyLabel = requiresReApprovalFilter
          ? "لا توجد فروع تحتاج مراجعة"
          : restaurantStatusFilter === "pending"
          ? "لا توجد طلبات اعتماد بانتظار المراجعة"
          : tab === "restaurants" ? "لا يوجد مطاعم معتمدة حالياً" : "لا يوجد كفيهات معتمدة حالياً";
        return (
          <Card className="rounded-[1.5rem] border-border/60 shadow-sm overflow-hidden">
            <CardHeader className="border-b px-5 md:px-7 py-6 space-y-5">
              {(() => {
                const cityName = (cities ?? []).find((c) => String(c.id) === restaurantCityFilter)?.nameAr ?? restaurantCityFilter;
                const STATUS_L: Record<string, string> = { pending: "بانتظار الاعتماد", approved: "معتمد", rejected: "مرفوض", hidden: "مخفي" };
                const SUB_L: Record<string, string> = { active: "اشتراك نشط", expired: "اشتراك منتهٍ", inactive: "غير نشط" };
                const chips: { key: string; label: string; clear: () => void }[] = [
                  ...(restaurantSearch.trim() ? [{ key: "q", label: `بحث: ${restaurantSearch.trim()}`, clear: () => setRestaurantSearch("") }] : []),
                  ...(restaurantStatusFilter !== "all" ? [{ key: "st", label: `الحالة: ${STATUS_L[restaurantStatusFilter] ?? restaurantStatusFilter}`, clear: () => setRestaurantStatusFilter("all") }] : []),
                  ...(expiryFilter !== "all" ? [{ key: "ex", label: expiryFilter === "expiring30" ? "تنتهي خلال 30 يوم" : "اشتراكات منتهية", clear: () => setExpiryFilter("all") }] : []),
                  ...(restaurantSubStatusFilter !== "all" ? [{ key: "sub", label: SUB_L[restaurantSubStatusFilter] ?? restaurantSubStatusFilter, clear: () => setRestaurantSubStatusFilter("all") }] : []),
                  ...(restaurantCityFilter ? [{ key: "city", label: `المدينة: ${cityName}`, clear: () => setRestaurantCityFilter("") }] : []),
                  ...(restaurantMinRating ? [{ key: "rt", label: `التقييم ${restaurantMinRating}+`, clear: () => setRestaurantMinRating("") }] : []),
                  ...(restaurantCuisineFilter ? [{ key: "cu", label: `المطبخ: ${restaurantCuisineFilter}`, clear: () => setRestaurantCuisineFilter("") }] : []),
                  ...(restaurantCreatedFrom ? [{ key: "cf", label: `من ${restaurantCreatedFrom}`, clear: () => setRestaurantCreatedFrom("") }] : []),
                  ...(restaurantCreatedTo ? [{ key: "ct", label: `إلى ${restaurantCreatedTo}`, clear: () => setRestaurantCreatedTo("") }] : []),
                  ...(requiresReApprovalFilter ? [{ key: "ra", label: "تحتاج مراجعة", clear: () => setRequiresReApprovalFilter(false) }] : []),
                  ...(unreadMsgFilter ? [{ key: "um", label: "رسائل غير مقروءة", clear: () => setUnreadMsgFilter(false) }] : []),
                  ...(hasAdminNotesFilter ? [{ key: "an", label: "لها ملاحظات", clear: () => setHasAdminNotesFilter(false) }] : []),
                ];
                const advancedCount = chips.filter((c) => c.key !== "q").length;
                const resetAll = () => { setRestaurantStatusFilter("all"); setRestaurantSubStatusFilter("all"); setRestaurantCityFilter(""); setRestaurantCuisineFilter(""); setRestaurantMinRating(""); setExpiryFilter("all"); setRequiresReApprovalFilter(false); setUnreadMsgFilter(false); setHasAdminNotesFilter(false); setRestaurantSearch(""); setRestaurantCreatedFrom(""); setRestaurantCreatedTo(""); };
                return (
                  <>
                    <div className="flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
                      <CardTitle className="font-black text-xl flex items-center gap-2">
                        <Store className="h-5 w-5 text-primary" />
                        {requiresReApprovalFilter ? "فروع تحتاج مراجعة" : restaurantStatusFilter === "pending" ? "طلبات اعتماد الفروع" : tab === "restaurants" ? "إدارة المطاعم" : "إدارة الكفيهات"}
                        <Badge variant="outline" className="rounded-full text-xs tabular-nums" data-testid="badge-venue-count">
                          {rows.length !== allRows.length ? <>{rows.length} <span className="opacity-60">/ {allRows.length}</span></> : allRows.length}
                        </Badge>
                      </CardTitle>
                      {me.role === "super_admin" && (
                        <button
                          data-testid="button-create-venue"
                          onClick={() => { setShowCreateRestaurant(true); setCreateRestaurantForm({ name: "", cityId: "", kind: tab === "restaurants" ? "restaurant" : "cafe", phone: "", googleMapsUrl: "", logoUrl: "", summary: "", cuisineType: "", email: "", approvalStatus: "approved" }); }}
                          className="h-10 px-4 bg-primary text-primary-foreground rounded-xl text-sm font-bold flex items-center justify-center gap-1.5 hover:bg-primary/90 transition-colors shrink-0"
                        >
                          <Plus className="h-4 w-4" /> إضافة منشأة
                        </button>
                      )}
                    </div>
                    <div className="flex flex-col md:flex-row gap-3">
                      <div className="relative flex-1">
                        <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                        <input
                          type="text"
                          data-testid="input-venue-search"
                          placeholder="بحث باسم المنشأة أو المالك أو البريد أو السجل..."
                          value={restaurantSearch}
                          onChange={(e) => setRestaurantSearch(e.target.value)}
                          className="w-full h-11 pr-10 pl-3 rounded-xl border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                          dir="rtl"
                        />
                      </div>
                      <div className="flex gap-3">
                        <button
                          type="button"
                          data-testid="button-toggle-filters"
                          aria-expanded={showRestaurantFilters}
                          onClick={() => setShowRestaurantFilters((v) => !v)}
                          className={cn("h-11 px-4 rounded-xl border text-sm font-bold flex items-center gap-2 transition-colors", showRestaurantFilters || advancedCount > 0 ? "bg-primary/10 border-primary/30 text-primary" : "bg-white hover:bg-muted")}
                        >
                          <SlidersHorizontal className="h-4 w-4" /> الفلاتر
                          {advancedCount > 0 && <span className="min-w-[20px] h-5 px-1 rounded-full bg-primary text-primary-foreground text-[11px] font-black flex items-center justify-center tabular-nums">{advancedCount}</span>}
                        </button>
                  <select
                    value={restaurantSort}
                    onChange={(e) => setRestaurantSort(e.target.value as typeof restaurantSort)}
                    className="h-11 pr-3 pl-2 rounded-xl border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                    dir="rtl"
                  >
                    <option value="updatedAt">الأحدث تحديثاً</option>
                    <option value="createdAt">الأحدث تسجيلاً</option>
                    <option value="name">الاسم</option>
                    <option value="ownerName">اسم المالك</option>
                    <option value="rating">التقييم</option>
                    <option value="ratingCount">عدد التقييمات</option>
                    <option value="subscriptionStatus">حالة الاشتراك</option>
                  <option value="city">المدينة</option>
                  </select>
                      </div>
                    </div>
                    {showRestaurantFilters && (
                      <div className="rounded-2xl border bg-muted/20 p-4 md:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3" data-testid="panel-advanced-filters">
                  <select
                    value={restaurantStatusFilter}
                    onChange={(e) => setRestaurantStatusFilter(e.target.value as typeof restaurantStatusFilter)}
                    className="h-10 w-full pr-3 pl-2 rounded-xl border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                    dir="rtl"
                  >
                    <option value="all">{requiresReApprovalFilter ? "كل الحالات المطابقة" : "كل المنشآت دون طلبات الاعتماد"}</option>
                    <option value="pending">طلبات بانتظار الاعتماد</option>
                    <option value="approved">معتمد</option>
                    <option value="rejected">مرفوض</option>
                    <option value="hidden">مخفي</option>
                  </select>
                  <select
                    value={expiryFilter}
                    onChange={(e) => setExpiryFilter(e.target.value as typeof expiryFilter)}
                    className="h-10 w-full pr-3 pl-2 rounded-xl border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                    dir="rtl"
                  >
                    <option value="all">جميع الاشتراكات</option>
                    <option value="expiring30">تنتهي خلال 30 يوم</option>
                    <option value="expired">منتهية</option>
                  </select>
                  <select
                    value={restaurantSubStatusFilter}
                    onChange={(e) => setRestaurantSubStatusFilter(e.target.value as typeof restaurantSubStatusFilter)}
                    className="h-10 w-full pr-3 pl-2 rounded-xl border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                    dir="rtl"
                  >
                    <option value="all">حالة الاشتراك: الكل</option>
                    <option value="active">اشتراك نشط</option>
                    <option value="expired">اشتراك منتهٍ</option>
                    <option value="inactive">غير نشط</option>
                  </select>
                  <select
                    value={restaurantCityFilter}
                    onChange={(e) => setRestaurantCityFilter(e.target.value)}
                    className="h-10 w-full pr-3 pl-2 rounded-xl border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                    dir="rtl"
                  >
                    <option value="">المدينة: الكل</option>
                    {(cities ?? []).map((c) => <option key={c.id} value={String(c.id)}>{c.nameAr}</option>)}
                  </select>
                  <select
                    value={restaurantMinRating}
                    onChange={(e) => setRestaurantMinRating(e.target.value)}
                    className="h-10 w-full pr-3 pl-2 rounded-xl border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                    dir="rtl"
                  >
                    <option value="">التقييم: الكل</option>
                    {["1","2","3","4","4.5"].map((v) => <option key={v} value={v}>{v}+ نجوم</option>)}
                  </select>
                  <select
                    value={restaurantCuisineFilter}
                    onChange={(e) => setRestaurantCuisineFilter(e.target.value)}
                    className="h-10 w-full pr-3 pl-2 rounded-xl border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                    dir="rtl"
                  >
                    <option value="">نوع المطبخ: الكل</option>
                    {Array.from(new Set((overview?.restaurants ?? []).map((r: { cuisineType?: string | null }) => r.cuisineType).filter(Boolean))).sort().map((c) => (
                      <option key={c as string} value={c as string}>{c as string}</option>
                    ))}
                  </select>
                  <input
                    type="date"
                    value={restaurantCreatedFrom}
                    onChange={(e) => setRestaurantCreatedFrom(e.target.value)}
                    title="تاريخ التسجيل من"
                    className="h-10 w-full pr-2 pl-2 rounded-xl border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                  <input
                    type="date"
                    value={restaurantCreatedTo}
                    onChange={(e) => setRestaurantCreatedTo(e.target.value)}
                    title="تاريخ التسجيل إلى"
                    className="h-10 w-full pr-2 pl-2 rounded-xl border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                  <button
                    onClick={() => setRequiresReApprovalFilter((v) => !v)}
                    className={`h-10 px-3 rounded-xl border text-sm font-medium transition-colors text-right ${requiresReApprovalFilter ? "bg-orange-100 text-orange-700 border-orange-300" : "bg-background text-muted-foreground hover:text-foreground"}`}
                    dir="rtl"
                  >
                    تحتاج مراجعة
                  </button>
                  <button
                    onClick={() => setUnreadMsgFilter((v) => !v)}
                    className={`h-10 px-3 rounded-xl border text-sm font-medium transition-colors text-right ${unreadMsgFilter ? "bg-blue-100 text-blue-700 border-blue-300" : "bg-background text-muted-foreground hover:text-foreground"}`}
                    dir="rtl"
                  >
                    رسائل غير مقروءة
                  </button>
                  <button
                    onClick={() => setHasAdminNotesFilter((v) => !v)}
                    className={`h-10 px-3 rounded-xl border text-sm font-medium transition-colors text-right ${hasAdminNotesFilter ? "bg-yellow-100 text-yellow-800 border-yellow-300" : "bg-background text-muted-foreground hover:text-foreground"}`}
                    dir="rtl"
                  >
                    لها ملاحظات
                  </button>
                      </div>
                    )}
                    {chips.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2" data-testid="active-filter-chips">
                        <span className="text-xs font-bold text-muted-foreground">الفلاتر النشطة ({chips.length}):</span>
                        {chips.map((c) => <FilterChip key={c.key} label={c.label} onRemove={c.clear} />)}
                        <button type="button" data-testid="button-reset-filters" onClick={resetAll} className="h-8 px-3 rounded-full text-xs font-bold text-red-600 hover:bg-red-50 transition-colors">إعادة تعيين الكل</button>
                      </div>
                    )}
                  </>
                );
              })()}
            </CardHeader>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/20">
                    {[
                      { label: "المنشأة", sortKey: "name" as const },
                      { label: "المدينة", sortKey: null },
                      { label: "النوع", sortKey: null },
                      { label: "الظهور", sortKey: null },
                      { label: "الاشتراك", sortKey: "subscriptionStatus" as const },
                      { label: "التقييم", sortKey: "rating" as const },
                      { label: "التفاعل", sortKey: null },
                      { label: "تاريخ التسجيل", sortKey: "createdAt" as const },
                      { label: "إجراءات", sortKey: null },
                    ].map(({ label, sortKey }) => (
                      <TableHead
                        key={label}
                        className={`text-right font-bold ${sortKey ? "cursor-pointer select-none hover:bg-muted/40 transition-colors" : ""}`}
                        onClick={sortKey ? (e) => { e.stopPropagation(); setRestaurantSort(restaurantSort === sortKey ? "updatedAt" : sortKey); } : undefined}
                      >
                        <span className="inline-flex items-center gap-1">
                          {label}
                          {sortKey && restaurantSort === sortKey && <span className="text-primary text-[10px]">▲</span>}
                          {sortKey && restaurantSort !== sortKey && <span className="text-muted-foreground/40 text-[10px]">▾</span>}
                        </span>
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((restaurant) => (
                    <React.Fragment key={restaurant.id}>
                      <TableRow onClick={() => setAdminDetailId(restaurant.id)} className={cn("hover:bg-muted/20 transition-colors cursor-pointer", (() => {
                        if (restaurant.requiresReApproval) return "bg-orange-50/60";
                        if (restaurant.subscriptionStatus !== "active") return "";
                        const days = Math.ceil((new Date(restaurant.subscriptionEndsAt).getTime() - Date.now()) / 86_400_000);
                        return days < 0 ? "bg-red-50/40" : days <= 7 ? "bg-amber-50/40" : "";
                      })())}>
                        <TableCell className="font-bold whitespace-nowrap">
                          <div>
                            <div className="flex items-center gap-1.5">
                              {(restaurant as { coverImageUrl?: string | null }).coverImageUrl && (
                                <img src={(restaurant as { coverImageUrl?: string | null }).coverImageUrl!} alt="" className="w-7 h-7 rounded-lg object-cover shrink-0 border" />
                              )}
                              <button type="button" data-testid={`link-venue-${restaurant.id}`} onClick={(e) => { e.stopPropagation(); setAdminDetailId(restaurant.id); }} title={restaurant.adminNotes ?? "فتح الملف الكامل"} className="font-black text-foreground hover:text-primary hover:underline underline-offset-4 text-right">{restaurant.name}</button>
                              {restaurant.adminNotes && (
                                <span title={restaurant.adminNotes} className="inline-flex items-center rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 border border-slate-200 cursor-help">ملاحظة</span>
                              )}
                              {restaurant.requiresReApproval && (
                                <span title="يحتاج إعادة مراجعة" className="inline-flex items-center rounded-full bg-orange-100 px-1.5 py-0.5 text-[10px] font-semibold text-orange-700 border border-orange-200">مراجعة</span>
                              )}
                              {(restaurant.unreadMessageCount ?? 0) > 0 && (
                                <span title={`${restaurant.unreadMessageCount} رسالة غير مقروءة`} className="inline-flex items-center rounded-full bg-blue-500 text-white px-1.5 py-0.5 text-[10px] font-black">
                                  <MessageSquare className="h-2.5 w-2.5 me-0.5" /> {restaurant.unreadMessageCount}
                                </span>
                              )}
                            </div>
                            {restaurant.email && (
                              <p className="text-xs text-muted-foreground font-normal mt-0.5">{restaurant.email}</p>
                            )}
                            {restaurant.phone && (
                              <p className="text-xs text-muted-foreground font-normal mt-0.5 font-mono" dir="ltr">{restaurant.phone}</p>
                            )}
                            {restaurant.ownerName && (
                              <p className="text-xs text-primary/70 font-normal mt-0.5 flex items-center gap-1 flex-wrap">
                                <User className="h-3 w-3 opacity-60" />
                                <button
                                  onClick={(e) => { e.stopPropagation(); setRestaurantSearch(restaurant.ownerName ?? ""); }}
                                  className="hover:underline font-medium"
                                  title="فلترة حسب هذا المالك"
                                >
                                  {restaurant.ownerName}
                                </button>
                                {restaurant.ownerPhone && (
                                  <span className="font-mono text-muted-foreground" dir="ltr">· {restaurant.ownerPhone}</span>
                                )}
                                {restaurant.ownerAccountId && (
                                  <button
                                    onClick={(e) => { e.stopPropagation(); setTab("owners" as typeof tab); }}
                                    className="text-violet-600 hover:text-violet-800 font-bold text-[10px] bg-violet-50 hover:bg-violet-100 rounded px-1 py-0.5 transition-colors"
                                    title="الانتقال إلى ملف المالك"
                                  >
                                    ملف المالك
                                  </button>
                                )}
                              </p>
                            )}
                            {restaurant.commercialRegNumber && (
                              <p className="text-[10px] text-muted-foreground/60 font-mono mt-0.5" dir="ltr" title="رقم السجل التجاري">CR: {restaurant.commercialRegNumber}</p>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-muted-foreground" data-no-translate>{cityLabel(restaurant.cityNameAr, restaurant.cityNameEn)}</TableCell>
                        <TableCell className="whitespace-nowrap">
                          <div className="flex flex-col gap-0.5">
                            <Badge variant="outline" className="rounded-full text-xs w-fit">
                              {restaurant.kind === "cafe" ? "كفيه" : "مطعم"}
                            </Badge>
                            {restaurant.kind === "restaurant" && restaurant.cuisineType && (
                              <span className="text-[10px] text-muted-foreground">{restaurant.cuisineType}</span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          {restaurant.startDate && <p className="text-xs font-bold mb-1 text-amber-800" data-testid={`admin-start-${restaurant.id}`}>
                            {pick(invoiceLanguage, restaurant.startDate > vendorBillingDate() ? "مجدول: " : "تاريخ البدء: ", restaurant.startDate > vendorBillingDate() ? "Scheduled: " : "Start date: ")}
                            <bdi dir="ltr" data-no-translate>{vendorDate(restaurant.startDate)}</bdi>
                          </p>}
                          {restaurant.approvalStatus === "approved" && restaurant.subscriptionStatus === "active" && (!restaurant.startDate || restaurant.startDate <= vendorBillingDate()) ? (
                            <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100 border-none rounded-full px-3 gap-1">
                              <Eye className="w-3 h-3" /> منشور
                            </Badge>
                          ) : restaurant.approvalStatus === "approved" ? (
                            <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100 border-none rounded-full px-3 gap-1">
                              <EyeOff className="w-3 h-3" /> {restaurant.subscriptionStatus === "active" && restaurant.startDate && restaurant.startDate > vendorBillingDate()
                                ? pick(invoiceLanguage, "بانتظار تاريخ البدء", "Awaiting start date") : "بانتظار الاشتراك"}
                            </Badge>
                          ) : restaurant.approvalStatus === "hidden" ? (
                            <Badge variant="secondary" className="rounded-full px-3 gap-1">
                              <EyeOff className="w-3 h-3" /> مخفي
                            </Badge>
                          ) : restaurant.approvalStatus === "rejected" ? (
                            <Badge className="bg-red-100 text-red-700 hover:bg-red-100 border-none rounded-full px-3 gap-1">
                              <XCircle className="w-3 h-3" /> مرفوض
                            </Badge>
                          ) : (
                            <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100 border-none rounded-full px-3">معلق</Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          {(() => {
                            const endsAt = restaurant.subscriptionEndsAt ? new Date(restaurant.subscriptionEndsAt) : null;
                            const daysLeft = endsAt ? Math.ceil((endsAt.getTime() - Date.now()) / 86400000) : null;
                            const isExpiring = !restaurant.subscriptionAutomatic && daysLeft !== null && daysLeft >= 0 && daysLeft <= 7 && restaurant.subscriptionStatus === "active";
                            const badge =
                              restaurant.subscriptionStatus === "active" && !isExpiring
                                ? { label: "نشط", cls: "bg-emerald-100 text-emerald-700 border-emerald-200" }
                                : isExpiring
                                ? { label: `${daysLeft} يوم`, cls: "bg-amber-100 text-amber-700 border-amber-200" }
                                : restaurant.subscriptionStatus === "expired"
                                ? { label: "منتهي", cls: "bg-red-100 text-red-700 border-red-200" }
                                : { label: "غير نشط", cls: "bg-zinc-100 text-zinc-500 border-zinc-200" };
                            return (
                              <div className="space-y-0.5">
                                <button
                                  className={cn("inline-block text-[10px] font-black px-1.5 py-0.5 rounded-full border hover:opacity-80 transition-opacity cursor-pointer", badge.cls)}
                                  onClick={() => { setTab("subscription-invoices"); setSubInvoiceRestaurantId(String(restaurant.id)); setSubInvoiceSearch(""); }}
                                  title="عرض فواتير الاشتراك"
                                >{badge.label}</button>
                                {restaurant.subscriptionPricingKind && <span className="block text-[10px] font-bold" data-no-translate>{
                                  restaurant.subscriptionPricingKind === "standard" ? pick(invoiceLanguage, "عادي", "Standard")
                                  : restaurant.subscriptionPricingKind === "free" ? pick(invoiceLanguage, "مجاني", "Free")
                                  : pick(invoiceLanguage, "اشتراك سابق", "Legacy")
                                }</span>}
                                {restaurant.subscriptionAutomatic ? <span className="block text-[10px] text-muted-foreground" data-no-translate>{pick(invoiceLanguage, "حتى الإيقاف", "Until stopped")}</span>
                                  : endsAt && <span className="block text-[10px] text-muted-foreground" data-no-translate dir="ltr">{endsAt.toISOString().slice(0, 10)}</span>}
                              </div>
                            );
                          })()}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-sm">
                          {(restaurant.ratingCount ?? 0) > 0 ? (
                            <span className="flex items-center gap-1">
                              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                              <span className="font-bold">{parseFloat(String(restaurant.rating ?? "0")).toFixed(1)}</span>
                              <span className="text-muted-foreground text-xs">({restaurant.ratingCount ?? 0})</span>
                            </span>
                          ) : (
                            <span className="text-muted-foreground text-xs">—</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col gap-0.5 text-xs text-muted-foreground">
                            <span className="flex items-center gap-1"><Eye className="h-3 w-3 text-slate-400" /> {restaurant.analytics.visitClicks}</span>
                            <span className="flex items-center gap-1"><PhoneCall className="h-3 w-3 text-primary" /> {restaurant.analytics.callClicks}</span>
                            <span className="flex items-center gap-1"><MapPin className="h-3 w-3 text-indigo-500" /> {restaurant.analytics.locationClicks}</span>
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                          {adminDate(restaurant.createdAt, undefined, invoiceLanguage)}
                        </TableCell>
                        <TableCell className="w-14">
                          <VenueRowActions
                            venueName={restaurant.name}
                            approvalStatus={restaurant.approvalStatus}
                            isApproved={restaurant.approvalStatus === "approved"}
                            canArchive={canAccessStaff}
                            canManageApproval={canManageApproval}
                            canManageSubscription={canAccessSubscriptions}
                            subscriptionTier={restaurant.subscriptionPricingKind}
                            dailyRate={overview.subscriptionDailyRate ?? 37.5}
                            currency={overview.subscriptionCurrency ?? "SAR"}
                            onOpenDetails={() => setAdminDetailId(restaurant.id)}
                            onOpenInvoices={canAccessSubscriptions ? () => { setTab("subscription-invoices"); setSubInvoiceRestaurantId(String(restaurant.id)); setSubInvoiceSearch(""); } : undefined}
                            onArchive={() => handleDeleteRestaurant(restaurant.id, restaurant.name)}
                            onApprove={() => handleApproval(restaurant.id, "approved")}
                            onReject={() => { setRejectReason(""); setRejectDialog({ restaurantId: restaurant.id, restaurantName: restaurant.name }); }}
                            onSetStatus={(st) => handleApproval(restaurant.id, st)}
                            onActivate={() => handleSubscription(restaurant.id, "active", "standard")}
                            onActivateFree={me.role === "super_admin" ? () => handleSubscription(restaurant.id, "active", "free") : undefined}
                            onEnd={() => handleSubscription(restaurant.id, "expired")}
                          />
                        </TableCell>
                      </TableRow>
                      {restaurant.approvalStatus === "rejected" && restaurant.rejectionReason && (
                        <TableRow key={`${restaurant.id}-rejected`} className="bg-red-50/60">
                          <TableCell colSpan={9} className="py-2 px-6">
                            <div className="flex items-start gap-2 text-xs">
                              <span className="text-red-600 font-bold shrink-0">سبب الرفض:</span>
                              <span className="text-red-700">{restaurant.rejectionReason}</span>
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                      {canAccessSubscriptions && pendingSubRestaurantIds.has(restaurant.id) && (() => {
                        const req = pendingSubRequests.find((inv) => inv.restaurantId === restaurant.id);
                        if (!req) return null;

                        return (
                          <TableRow key={`${restaurant.id}-sub-request`} className="bg-amber-50/80 border-amber-200">
                            <TableCell colSpan={7} className="py-2 px-6">
                              <div className="flex items-center gap-2 text-xs">
                                <Bell className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                                <span className="text-amber-800 font-black">{pick(invoiceLanguage, "فاتورة اشتراك غير مسددة", "Unpaid subscription invoice")}</span>
                                <span className="text-amber-700">—</span>
                                <span className="text-amber-700">{usageLine(req, invoiceLanguage) || req.notes || "—"}</span>
                              </div>
                            </TableCell>
                            <TableCell colSpan={2} className="py-2 px-4">
                              <div className="flex gap-2">
                                <button
                                  onClick={() => handleSubscriptionInvoiceStatus(req.id, "paid")}
                                  disabled={updateSubscriptionInvoice.isPending}
                                  className="h-7 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-black flex items-center gap-1 transition-colors whitespace-nowrap disabled:opacity-60"
                                >
                                  <CheckCircle className="h-3 w-3" /> {pick(invoiceLanguage, "تسجيل السداد", "Record payment")}
                                </button>
                                <button
                                  onClick={() => updateSubscriptionInvoice.mutate({ invoiceId: req.id, data: { status: "cancelled" } }, { onSuccess: () => invalidateAll() })}
                                  disabled={updateSubscriptionInvoice.isPending}
                                  className="h-7 px-3 bg-red-100 hover:bg-red-200 text-red-700 rounded-lg text-[11px] font-black flex items-center gap-1 transition-colors whitespace-nowrap disabled:opacity-60"
                                >
                                  <XCircle className="h-3 w-3" /> رفض
                                </button>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })()}
                    </React.Fragment>
                  ))}
                  {rows.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={9} className="text-center py-12 text-muted-foreground">{emptyLabel}</TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
              {rows.length > 0 && (
                <div className="px-4 py-2 border-t text-xs text-muted-foreground text-right">
                  {rows.length !== allRows.length ? `${rows.length.toLocaleString("en-US")} من ${allRows.length.toLocaleString("en-US")} نتيجة` : `${rows.length.toLocaleString("en-US")} منشأة`}
                </div>
              )}
            </div>
          </Card>
        );
      })()}

      {/* ── TAB: Ads ── */}
      {tab === "ads" && (
        <div className="space-y-4">
          {/* Create Ad Form */}
          <Card className="rounded-[1.5rem] border-border/60 shadow-sm">
            <CardHeader className="border-b px-6 py-4 bg-muted/30">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <CardTitle className="font-black text-xl flex items-center gap-2">
                  <Megaphone className="h-5 w-5 text-primary" />
                  إدارة الإعلانات
                </CardTitle>
                <div className="flex items-center gap-2 flex-wrap">
                  {/* Default price setting */}
                  <div className="flex items-center gap-1.5 bg-amber-50 border border-amber-200 rounded-xl px-3 h-9">
                    <span className="text-xs font-bold text-amber-700 whitespace-nowrap">السعر الافتراضي:</span>
                    <input
                      type="text" inputMode="decimal" lang="en"
                      min="1"
                      max="1000000"
                      placeholder="0"
                      value={defaultAdPriceInput}
                      onChange={(e) => setDefaultAdPriceInput(normalizeDigits(e.target.value))}
                      className="w-20 bg-transparent text-sm font-black text-amber-800 outline-none text-center [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                     <span className="text-xs text-amber-600" dir="ltr" data-no-translate>{platformCurrency}</span>
                    <button
                      onClick={() => {
                        const v = defaultAdPriceInput.trim();
                        setDefaultAdPrice(v);
                        localStorage.setItem(`adDefaultPrice:${platformCurrency}`, v);
                        toast({ title: pick(invoiceLanguage, "تم حفظ السعر الافتراضي", "Default ad price saved"), description: usd(v, platformCurrency) });
                      }}
                      className="h-6 px-2 bg-amber-500 text-white rounded-lg text-[10px] font-black hover:bg-amber-600 transition-colors"
                    >
                      حفظ
                    </button>
                  </div>
                  {me.role === "super_admin" && (
                    <button
                      type="button"
                      data-testid="button-toggle-ad-pricing"
                      onClick={() => setShowAdPricingEditor((v) => !v)}
                      className={`flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-bold border transition-colors ${
                        showAdPricingEditor
                          ? "bg-amber-500 text-white border-amber-500"
                          : "bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100"
                      }`}
                    >
                      <Star className="h-3.5 w-3.5" />
                      {pick(invoiceLanguage, "تعديل أسعار الخانات", "Edit Slot Pricing")}
                    </button>
                  )}
                  <button
                    onClick={() => {
                      if (!showAdForm && adsPlacementTab !== "all") {
                        setAdForm((f) => ({ ...f, placement: adsPlacementTab }));
                      }
                      setShowAdForm(!showAdForm);
                    }}
                    className="flex items-center gap-2 h-9 px-4 bg-primary text-white rounded-xl text-sm font-bold hover:bg-primary/90 transition-all"
                  >
                    <Plus className="h-4 w-4" />
                    إعلان جديد
                  </button>
                </div>
              </div>
              {/* Placement sections: إعلان الظهور الأول / إعلان الخريطة / إعلان الصفحة */}
              <div className="flex items-center gap-2 flex-wrap pt-3">
                {(
                  [
                    { key: "priority" as const, label: "إعلان الظهور الأول", icon: Star },
                    { key: "map" as const, label: "إعلان الخريطة", icon: MapPin },
                    { key: "page" as const, label: "إعلان الصفحة", icon: Megaphone },
                    { key: "all" as const, label: "الكل", icon: ClipboardList },
                  ]
                ).map((section) => {
                  const Icon = section.icon;
                  const sectionAds = (allAds ?? []).filter((a) =>
                    section.key === "all" ? true : (a.placement ?? "page") === section.key
                  );
                  const pendingCnt = sectionAds.filter((a) => isAdPendingReview(effectiveAdStatus(a))).length;
                  const active = adsPlacementTab === section.key;
                  return (
                    <button
                      key={section.key}
                      type="button"
                      onClick={() => {
                        setAdsPlacementTab(section.key);
                        if (section.key !== "all") {
                          setAdForm((f) => ({ ...f, placement: section.key }));
                        }
                      }}
                      className={`h-9 px-3.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors border ${
                        active
                          ? "bg-primary text-white border-primary shadow-sm"
                          : "bg-background text-foreground border-border/70 hover:bg-muted/60"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{section.label}</span>
                      <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${active ? "bg-white/20 text-white" : "bg-muted text-muted-foreground"}`}>
                        {sectionAds.length}
                      </span>
                      {pendingCnt > 0 && (
                        <span
                          title="بانتظار المراجعة / موقوف"
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${active ? "bg-amber-300 text-amber-950" : "bg-amber-100 text-amber-800"}`}
                        >
                          {pendingCnt} معلق
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </CardHeader>

            {me.role === "super_admin" && showAdPricingEditor && (
              <div className="p-6 border-b bg-amber-50/30">
                <AdPricingSettingsCard en={invoiceLanguage === "en"} />
              </div>
            )}

            {adsPlacementTab !== "all" && !showAdForm && (
              <div className="px-6 pt-4 pb-2 border-b bg-muted/5">
                <AdSlotPricingGuide
                  placement={adsPlacementTab}
                  readOnly
                  en={invoiceLanguage === "en"}
                />
              </div>
            )}

            {showAdForm && (
              <div className="p-6 border-b bg-muted/10">
                <h3 className="font-black text-base mb-4">بيانات الإعلان الجديد</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  <AdPlacementSelect value={adForm.placement} onChange={placement => setAdForm(form => ({ ...form, placement, preferredSlot: 1 }))} />
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-muted-foreground">المنشأة *</label>
                      <Select value={adForm.restaurantId} onValueChange={(v) => setAdForm((p) => {
                        const venue = overview?.restaurants.find(restaurant => restaurant.id === Number(v));
                        return { ...p, restaurantId: v, cityId: venue ? String(venue.cityId) : p.cityId, kind: venue?.kind === "cafe" ? "cafe" : "restaurant" };
                      })}>
                      <SelectTrigger className="rounded-xl"><SelectValue placeholder="اختر مطعم/كفيه" /></SelectTrigger>
                      <SelectContent>
                        {overview.restaurants.map((r) => (
                          <SelectItem key={r.id} value={String(r.id)}>{invoiceLanguage === "en" ? r.nameEn || r.name : r.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-muted-foreground">المدينة *</label>
                    <Select value={adForm.cityId} onValueChange={(v) => setAdForm((p) => ({ ...p, cityId: v }))}>
                      <SelectTrigger className="rounded-xl"><SelectValue placeholder="اختر مدينة" /></SelectTrigger>
                      <SelectContent>
                        {(cities ?? []).map((c) => (
                          <SelectItem key={c.id} value={String(c.id)}>{invoiceLanguage === "en" ? c.nameEn || c.nameAr : c.nameAr}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-muted-foreground">نوع الإعلان *</label>
                    <Select value={adForm.kind} onValueChange={(v: string) => setAdForm((p) => ({ ...p, kind: v as "restaurant" | "cafe" }))}>
                      <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="restaurant">مطاعم</SelectItem>
                        <SelectItem value="cafe">كفيهات</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="md:col-span-2 lg:col-span-3">
                    <AdSlotPricingGuide
                      placement={adForm.placement}
                      selectedSlot={adForm.preferredSlot}
                      onSelectSlot={(slot) => {
                        const est = computeEstimatedAdPrice(adPricing, adForm.placement, adForm.startDate, adForm.endDate, slot);
                        setAdForm((f) => ({ ...f, preferredSlot: slot, price: est.total > 0 ? String(est.total) : f.price }));
                      }}
                      startDate={adForm.startDate || undefined}
                      endDate={adForm.endDate || undefined}
                      en={invoiceLanguage === "en"}
                    />
                  </div>
                  <div className="md:col-span-2 lg:col-span-3">
                    <AdSlotAvailability
                      placement={adForm.placement}
                      cityId={adForm.cityId}
                      kind={adForm.kind}
                      fromDate={adForm.startDate || undefined}
                      en={invoiceLanguage === "en"}
                    />
                  </div>
                  {adForm.placement !== "priority" && (
                    <>
                      <div className="space-y-1 md:col-span-2">
                        <label className="text-xs font-bold text-muted-foreground">صورة الإعلان *</label>
                        <ImageUploadButton
                          existingUrl={adForm.imageUrl}
                          onUploaded={(url) => setAdForm((p) => ({ ...p, imageUrl: url }))}
                          onRemove={() => setAdForm((p) => ({ ...p, imageUrl: "" }))}
                          label="رفع صورة الإعلان"
                          aspectRatio={3}
                          maxWidth={1200}
                          maxHeight={400}
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-bold text-muted-foreground">عنوان الإعلان *</label>
                        <input
                          className="w-full h-10 rounded-xl border bg-background px-3 text-sm"
                          placeholder="عنوان الإعلان"
                          value={adForm.title}
                          onChange={(e) => setAdForm((p) => ({ ...p, title: e.target.value }))}
                          maxLength={100}
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-bold text-muted-foreground">{pick(invoiceLanguage, "عنوان الإعلان بالإنجليزية", "Ad title in English")}</label>
                        <input
                          dir="ltr" lang="en"
                          className="w-full h-10 rounded-xl border bg-background px-3 text-sm"
                          placeholder={pick(invoiceLanguage, "اكتب عنوان الإعلان بالإنجليزية", "Ad title")}
                          value={adForm.titleEn}
                          onChange={(e) => setAdForm((p) => ({ ...p, titleEn: e.target.value }))}
                          maxLength={100}
                        />
                      </div>
                      <div className="space-y-1 md:col-span-2">
                        <label className="text-xs font-bold text-muted-foreground">وصف الإعلان</label>
                        <input
                          className="w-full h-10 rounded-xl border bg-background px-3 text-sm"
                          placeholder="وصف مختصر للإعلان"
                          value={adForm.description}
                          onChange={(e) => setAdForm((p) => ({ ...p, description: e.target.value }))}
                          maxLength={300}
                        />
                      </div>
                      <div className="space-y-1 md:col-span-2">
                        <label className="text-xs font-bold text-muted-foreground">{pick(invoiceLanguage, "وصف الإعلان بالإنجليزية", "Ad description in English")}</label>
                        <input
                          dir="ltr" lang="en"
                          className="w-full h-10 rounded-xl border bg-background px-3 text-sm"
                          placeholder={pick(invoiceLanguage, "اكتب وصف الإعلان بالإنجليزية", "Ad description")}
                          value={adForm.descriptionEn}
                          onChange={(e) => setAdForm((p) => ({ ...p, descriptionEn: e.target.value }))}
                          maxLength={300}
                        />
                      </div>
                      {adForm.placement === "map" && (
                        <div className="md:col-span-2 lg:col-span-3">
                          <MapAdSlidesEditor
                            slides={adminMapExtraSlides}
                            onChange={setAdminMapExtraSlides}
                            en={invoiceLanguage === "en"}
                          />
                        </div>
                      )}
                    </>
                  )}
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-muted-foreground">تاريخ البداية *</label>
                    <input
                      type="date"
                      className="w-full h-10 rounded-xl border bg-background px-3 text-sm"
                      value={adForm.startDate}
                      min={new Date().toISOString().slice(0, 10)}
                      onChange={(e) => setAdForm((p) => ({ ...p, startDate: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-muted-foreground">تاريخ الانتهاء *</label>
                    <input
                      type="date"
                      className="w-full h-10 rounded-xl border bg-background px-3 text-sm"
                      value={adForm.endDate}
                      min={adForm.startDate || new Date().toISOString().slice(0, 10)}
                      onChange={(e) => setAdForm((p) => ({ ...p, endDate: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-muted-foreground">{pick(invoiceLanguage, "تكلفة الإعلان (SAR) *", "Advertisement cost (SAR) *")}</label>
                    <input
                      type="text" inputMode="decimal" lang="en"
                      min="1"
                      max="1000000"
                      className="w-full h-10 rounded-xl border bg-background px-3 text-sm"
                      placeholder="0"
                      value={adForm.price}
                      onChange={(e) => setAdForm((p) => ({ ...p, price: e.target.value }))}
                    />
                  </div>
                </div>
                <div className="flex gap-3 mt-5">
                  <button
                    onClick={handleCreateAd}
                    disabled={createAd.isPending}
                    className="h-10 px-6 bg-primary text-white rounded-xl font-bold text-sm disabled:opacity-60"
                  >
                    {createAd.isPending ? "جاري الحفظ..." : "حفظ الإعلان"}
                  </button>
                  <button
                    onClick={() => setShowAdForm(false)}
                    className="h-10 px-6 bg-muted text-foreground rounded-xl font-bold text-sm"
                  >
                    إلغاء
                  </button>
                </div>
              </div>
            )}

            {/* Ads filter row */}
            <div className="flex items-center gap-2 flex-wrap px-6 py-3 border-b bg-muted/10">
              <select
                value={adsListFilter}
                onChange={(e) => setAdsListFilter(e.target.value as typeof adsListFilter)}
                className="h-9 pr-3 pl-2 rounded-xl border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                dir={invoiceLanguage === "en" ? "ltr" : "rtl"}
                data-no-translate
              >
                <option value="all">{pick(invoiceLanguage, "جميع الإعلانات", "All ads")}</option>
                <option value="pending_review">{pick(invoiceLanguage, "بانتظار المراجعة", "Pending review")}</option>
                <option value="active">{pick(invoiceLanguage, "نشطة", "Active")}</option>
                <option value="paused">{pick(invoiceLanguage, "موقوفة", "Paused")}</option>
                <option value="expired">{pick(invoiceLanguage, "منتهية", "Expired")}</option>
              </select>
              <select
                value={adsListSort}
                onChange={(e) => setAdsListSort(e.target.value as typeof adsListSort)}
                className="h-9 pr-3 pl-2 rounded-xl border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                dir="rtl"
              >
                <option value="newest">الأحدث أولاً</option>
                <option value="oldest">الأقدم أولاً</option>
                <option value="price_desc">الأعلى سعراً</option>
                <option value="price_asc">الأقل سعراً</option>
              </select>
              <div className="relative w-full sm:w-64">
                <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                <input
                  type="text"
                  placeholder="بحث بالعنوان أو المنشأة..."
                  value={adsListSearch}
                  onChange={(e) => setAdsListSearch(e.target.value)}
                  className="w-full h-9 pr-9 pl-3 rounded-xl border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                  dir="rtl"
                />
              </div>
              {(adsListFilter !== "all" || adsListSearch.trim() || adsPlacementTab !== "all") && (
                <span className="text-xs text-muted-foreground">
                  {(allAds ?? [])
                    .filter((a) => adsPlacementTab === "all" || (a.placement ?? "page") === adsPlacementTab)
                    .filter((a) => matchesAdsListFilter(effectiveAdStatus(a)))
                    .filter((a) => !adsListSearch.trim() || [a.title, a.titleEn, a.restaurantName, a.restaurantNameEn].some((value) => value?.toLowerCase().includes(adsListSearch.trim().toLowerCase())))
                    .length} / {(allAds ?? []).filter((a) => adsPlacementTab === "all" || (a.placement ?? "page") === adsPlacementTab).length}
                </span>
              )}
            </div>

            <div className="overflow-x-auto">
              {adsLoading ? (
                <div className="p-8 text-center text-muted-foreground">جاري التحميل...</div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/20">
                      <TableHead className="text-right font-bold">صورة</TableHead>
                      <TableHead className="text-right font-bold">العنوان</TableHead>
                      <TableHead className="text-right font-bold">المنشأة</TableHead>
                      <TableHead className="text-right font-bold">المدينة</TableHead>
                      <TableHead className="text-right font-bold">النوع</TableHead>
                      <TableHead className="text-right font-bold">المدة</TableHead>
                      <TableHead className="text-right font-bold">التكلفة</TableHead>
                      <TableHead className="text-right font-bold">الحالة</TableHead>
                      <TableHead className="text-right font-bold">إجراءات</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(allAds ?? [])
                      .filter((a) => adsPlacementTab === "all" || (a.placement ?? "page") === adsPlacementTab)
                      .filter((a) => matchesAdsListFilter(effectiveAdStatus(a)))
                      .filter((a) => !adsListSearch.trim() || [a.title, a.titleEn, a.restaurantName, a.restaurantNameEn].some((value) => value?.toLowerCase().includes(adsListSearch.trim().toLowerCase())))
                      .slice().sort((a, b) => {
                        const groupDiff = adSortGroup(effectiveAdStatus(a)) - adSortGroup(effectiveAdStatus(b));
                        if (groupDiff !== 0) return groupDiff;
                        if (adsListSort === "oldest") return new Date(a.startDate).getTime() - new Date(b.startDate).getTime();
                        if (adsListSort === "price_desc") return Number(b.price ?? 0) - Number(a.price ?? 0);
                        if (adsListSort === "price_asc") return Number(a.price ?? 0) - Number(b.price ?? 0);
                        return new Date(b.startDate).getTime() - new Date(a.startDate).getTime();
                      })
                      .map((ad) => {
                        const adStatus = effectiveAdStatus(ad);
                        return (
                      <TableRow key={ad.id} className="hover:bg-muted/20 transition-colors">
                        <TableCell>
                          {ad.imageUrl ? (
                            <button
                              type="button"
                              onClick={() => openPreviewAd(ad)}
                              className="w-20 rounded-lg overflow-hidden block relative group"
                              style={{ aspectRatio: "406/136" }}
                            >
                              <img src={ad.imageUrl} alt={localized(ad.title, ad.titleEn, invoiceLanguage)} className="w-full h-full object-cover" />
                              <span className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-colors flex items-center justify-center">
                                <Eye className="h-4 w-4 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                              </span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openPreviewAd(ad)}
                              className="w-12 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center hover:bg-primary/15 transition-colors"
                              title="معاينة الإعلان"
                            >
                              <Star className="h-4 w-4" />
                            </button>
                          )}
                        </TableCell>
                        <TableCell className="font-bold max-w-[190px]">
                          <span {...noTranslate} className="block truncate">{localized(ad.title, ad.titleEn, invoiceLanguage)}</span>
                          <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                            <span className="text-xs font-normal text-muted-foreground">{adPlacementLabel(ad.placement, invoiceLanguage === "en")}</span>
                            <AdSlotBadge summary={(ad as { slotSummary?: AdSlotSummary | null }).slotSummary} placement={ad.placement} en={invoiceLanguage === "en"} />
                            {!(ad as { slotSummary?: AdSlotSummary | null }).slotSummary?.bookingStatus &&
                              (ad as { preferredSlot?: number | null }).preferredSlot &&
                              ad.placement !== "map" && (
                                <span data-no-translate className="inline-flex items-center rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 text-[10px] font-bold">
                                  {invoiceLanguage === "en"
                                    ? `Requested #${(ad as { preferredSlot?: number | null }).preferredSlot}`
                                    : `الخانة المطلوبة #${(ad as { preferredSlot?: number | null }).preferredSlot}`}
                                </span>
                              )}
                          </div>
                        </TableCell>
                        <TableCell className="text-muted-foreground whitespace-nowrap">
                          <button
                            onClick={() => { setAdminDetailId(ad.restaurantId); setTab("restaurants"); }}
                            className="text-primary hover:underline font-medium text-right"
                          >
                            <span {...noTranslate}>{localized(ad.restaurantName, ad.restaurantNameEn, invoiceLanguage)}</span>
                          </button>
                        </TableCell>
                        <TableCell className="text-muted-foreground whitespace-nowrap" {...noTranslate}>{cityLabel(ad.cityNameAr, ad.cityNameEn)}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="rounded-full text-xs">
                            {ad.kind === "cafe" ? "كفيهات" : "مطاعم"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                          <div dir="ltr" className="whitespace-nowrap" data-no-translate>{adminDate(ad.startDate, undefined, invoiceLanguage)} – {adminDate(ad.endDate, undefined, invoiceLanguage)}</div>
                        </TableCell>
                        <TableCell className="font-black text-primary whitespace-nowrap"><bdi dir="ltr" data-no-translate>{usd(ad.price, ad.currency)}</bdi></TableCell>
                        <TableCell>
                          {adStatus === "active" ? (
                            <Badge className="bg-emerald-100 text-emerald-700 border-none rounded-full gap-1">
                              <CheckCircle className="w-3 h-3" /> نشط
                            </Badge>
                          ) : isAdPendingReview(adStatus) ? (
                            <Badge data-no-translate className="bg-amber-100 text-amber-800 border-none rounded-full gap-1">
                              <Bell className="w-3 h-3" /> {pick(invoiceLanguage, "قيد المراجعة", "Pending review")}
                            </Badge>
                          ) : adStatus === "ended" || adStatus === "expired" ? (
                            <Badge data-no-translate variant="secondary" className="rounded-full gap-1">
                              <XCircle className="w-3 h-3" /> {pick(invoiceLanguage, "منتهي", "Expired")}
                            </Badge>
                          ) : (
                            <Badge variant="secondary" className="rounded-full gap-1">
                              <XCircle className="w-3 h-3" /> غير مشترك
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => openPreviewAd(ad)}
                              className="h-8 w-8 flex items-center justify-center rounded-xl bg-muted text-foreground hover:bg-muted/70 transition-colors border"
                              title="معاينة الإعلان"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            <Select onValueChange={(v: string) => handleAdStatus(ad.id, v as "active" | "paused" | "ended" | "pending")} value={adStatus}>
                              <SelectTrigger className="h-8 w-28 text-xs rounded-xl border-2">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="active">تفعيل</SelectItem>
                                <SelectItem value="pending">{pick(invoiceLanguage, "قيد المراجعة", "Pending review")}</SelectItem>
                                <SelectItem value="paused">إيقاف</SelectItem>
                                <SelectItem value="ended">إنهاء</SelectItem>
                              </SelectContent>
                            </Select>
                            <button
                              onClick={() => handleDeleteAd(ad.id)}
                              className="h-8 w-8 flex items-center justify-center rounded-xl bg-red-50 text-red-500 hover:bg-red-100 transition-colors border border-red-100"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </TableCell>
                      </TableRow>
                        );
                      })}
                    {(() => {
                      const filtered = (allAds ?? [])
                        .filter((a) => adsPlacementTab === "all" || (a.placement ?? "page") === adsPlacementTab)
                        .filter((a) => matchesAdsListFilter(effectiveAdStatus(a)))
                        .filter((a) => !adsListSearch.trim() || [a.title, a.titleEn, a.restaurantName, a.restaurantNameEn].some((value) => value?.toLowerCase().includes(adsListSearch.trim().toLowerCase())));
                      if (filtered.length === 0) return (
                        <TableRow>
                          <TableCell colSpan={9} className="text-center py-12 text-muted-foreground">
                            {(allAds ?? []).length === 0 ? "لا توجد إعلانات — أنشئ إعلانك الأول" : "لا توجد إعلانات في هذا القسم تطابق الفلتر الحالي"}
                          </TableCell>
                        </TableRow>
                      );
                      return (
                        <TableRow className="bg-muted/10 font-black border-t-2">
                          <TableCell colSpan={6} className="text-right text-xs text-muted-foreground py-2">{filtered.length} إعلان</TableCell>
                          <TableCell className="font-black text-primary py-2">{moneyTotals(filtered.map(ad => ({ amount: ad.price ?? 0, currency: ad.currency })))}</TableCell>
                          <TableCell colSpan={2} />
                        </TableRow>
                      );
                    })()}
                  </TableBody>
                </Table>
              )}
            </div>
          </Card>
        </div>
      )}

      {/* ── TAB: Invoices ── */}
      {tab === "invoices" && (
        <Card className="rounded-[1.5rem] border-border/60 shadow-sm overflow-hidden">
          <CardHeader className="bg-muted/30 border-b px-6 py-4 flex flex-col gap-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <CardTitle className="font-black text-xl flex items-center gap-2">
                <FileText className="h-5 w-5 text-primary" />
                فواتير الإعلانات
                <Badge variant="outline" className="rounded-full text-xs mr-2">{(invoices ?? []).length}</Badge>
              </CardTitle>
              <Badge className="bg-primary/10 text-primary border-none rounded-full text-xs">
                مستقلة عن الاشتراكات
              </Badge>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={adInvoiceFilter}
                onChange={(e) => setAdInvoiceFilter(e.target.value as typeof adInvoiceFilter)}
                className="h-9 pr-3 pl-2 rounded-xl border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                dir="rtl"
              >
                <option value="all">جميع الفواتير</option>
                <option value="pending">{pick(invoiceLanguage, "لم يدفع فقط", "Unpaid only")}</option>
                <option value="overdue">متأخرة فقط</option>
                <option value="paid">مدفوعة</option>
                <option value="cancelled">ملغاة</option>
              </select>
              <div className="relative w-full sm:w-56">
                <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                <input
                  type="text"
                  placeholder="بحث باسم المنشأة..."
                  value={adInvoiceSearch}
                  onChange={(e) => setAdInvoiceSearch(e.target.value)}
                  className="w-full h-9 pr-9 pl-3 rounded-xl border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                  dir="rtl"
                />
              </div>
            </div>
          </CardHeader>
          <div className="overflow-x-auto">
            {invoicesLoading ? (
              <div className="p-8 text-center text-muted-foreground">جاري التحميل...</div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/20">
                    <TableHead className="text-right font-bold">رقم الفاتورة</TableHead>
                    <TableHead className="text-right font-bold">المنشأة</TableHead>
                    <TableHead className="text-right font-bold">الإعلان</TableHead>
                    <TableHead className="text-right font-bold">المبلغ</TableHead>
                    <TableHead className="text-right font-bold">الاستحقاق</TableHead>
                    <TableHead className="text-right font-bold">تاريخ الدفع</TableHead>
                    <TableHead className="text-right font-bold">الملاحظات</TableHead>
                    <TableHead className="text-right font-bold">الحالة</TableHead>
                    <TableHead className="text-right font-bold">إجراءات</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(invoices ?? [])
                    .map((inv) => { const isAdOverdue = inv.status === "pending" && inv.dueDate && new Date(inv.dueDate).getTime() < Date.now(); return (
                    <TableRow key={inv.id} className={cn("hover:bg-muted/20 transition-colors", isAdOverdue ? "bg-red-50/40" : "")}>
                      <TableCell className="font-black text-primary">#INV-{String(inv.id).padStart(4, "0")}</TableCell>
                      <TableCell className="font-bold whitespace-nowrap">
                        <div>
                          <span {...noTranslate}>{localized(inv.restaurantName, inv.restaurantNameEn, invoiceLanguage)}</span>
                          {inv.restaurantPhone && (
                            <p className="text-[10px] font-mono text-muted-foreground mt-0.5" dir="ltr">{inv.restaurantPhone}</p>
                          )}
                          {inv.ownerName && (
                            <p className="text-xs text-primary/70 font-normal mt-0.5">👤 {inv.ownerName}
                              {inv.ownerPhone && <span className="font-mono text-muted-foreground" dir="ltr"> · {inv.ownerPhone}</span>}
                            </p>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground max-w-[140px] truncate"><span {...noTranslate}>{localized(inv.adTitle, inv.adTitleEn, invoiceLanguage)}</span></TableCell>
                      <TableCell className="font-black whitespace-nowrap"><bdi dir="ltr" data-no-translate>{usd(inv.amount, inv.currency)}</bdi></TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {adminDate(inv.dueDate, undefined, invoiceLanguage)}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {adminDate(inv.paidAt, undefined, invoiceLanguage)}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-[120px] truncate"><span {...noTranslate}>{(invoiceLanguage === "en" ? inv.notesEn : inv.notes) || "—"}</span></TableCell>
                      <TableCell>
                        {inv.status === "paid" ? (
                          <Badge className="bg-emerald-100 text-emerald-700 border-none rounded-full gap-1">
                            <CheckCircle className="w-3 h-3" /> مدفوعة
                          </Badge>
                        ) : inv.status === "cancelled" ? (
                          <Badge variant="secondary" className="rounded-full gap-1">
                            <XCircle className="w-3 h-3" /> ملغاة
                          </Badge>
                        ) : (
                          (() => { const od = inv.dueDate && new Date(inv.dueDate).getTime() < Date.now(); return od ? <Badge className="bg-red-100 text-red-700 border-none rounded-full">متأخرة</Badge> : <Badge data-no-translate className="bg-amber-100 text-amber-700 border-none rounded-full">{pick(invoiceLanguage, "لم يدفع", "Unpaid")}</Badge>; })()
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-1.5 flex-wrap">
                          {inv.status === "pending" && (
                            <>
                              <button
                                onClick={() => handleInvoiceStatus(inv.id, "paid")}
                                className="h-8 px-3 text-xs bg-emerald-50 text-emerald-600 rounded-xl font-bold border border-emerald-100 hover:bg-emerald-100 transition-colors whitespace-nowrap"
                              >
                                <CheckCircle className="h-3 w-3 inline ml-1" />
                                دفع
                              </button>
                              <button
                                onClick={() => handleInvoiceStatus(inv.id, "cancelled")}
                                className="h-8 px-3 text-xs bg-red-50 text-red-500 rounded-xl font-bold border border-red-100 hover:bg-red-100 transition-colors whitespace-nowrap"
                              >
                                إلغاء
                              </button>
                            </>
                          )}
                          <button
                            onClick={() => openInvoicePrintWindow({
                              id: inv.id,
                              restaurantId: inv.restaurantId,
                              restaurantName: inv.restaurantName,
                              amount: inv.amount,
                              discount: inv.discount,
                              currency: inv.currency,
                              status: inv.status,
                              dueDate: inv.dueDate,
                              paidAt: inv.paidAt ?? null,
                              notes: inv.notes,
                              notesEn: inv.notesEn,
                              createdAt: inv.createdAt,
                              type: "AD",
                            })}
                            className="h-8 px-3 text-xs bg-muted text-foreground rounded-xl font-bold border hover:bg-muted/80 transition-colors whitespace-nowrap flex items-center gap-1"
                          >
                            <Download className="h-3 w-3" /> PDF
                          </button>
                          {me.role === "super_admin" && inv.status === "pending" && (
                            <button type="button" data-no-translate data-testid={`discount-ad-${inv.id}`} onClick={() => setDiscountTarget({ ...inv, type: "ad" })}
                              className="h-8 px-3 text-xs bg-primary/10 text-primary rounded-xl font-bold border hover:bg-primary/15 transition-colors whitespace-nowrap">
                              {pick(invoiceLanguage, "الخصم على الفاتورة", "Invoice discount")}
                            </button>
                          )}
                          <button
                            onClick={() => { setConfirmDeleteInvoiceId(inv.id); setConfirmDeleteInvoiceType("ad"); }}
                            className="h-8 px-3 text-xs bg-red-50 text-red-600 rounded-xl font-bold border border-red-100 hover:bg-red-100 transition-colors whitespace-nowrap flex items-center gap-1"
                          >
                            <Trash2 className="h-3 w-3" /> حذف
                          </button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ); })}
                  {(() => {
                    const filtered = (invoices ?? [])
                      .filter((inv) => adInvoiceFilter === "all" || (adInvoiceFilter === "overdue" ? inv.status === "pending" && inv.dueDate && new Date(inv.dueDate).getTime() < Date.now() : inv.status === adInvoiceFilter))
                      .filter((inv) => { const q3 = adInvoiceSearch.trim().toLowerCase(); return !q3 || [inv.restaurantName, inv.restaurantNameEn, inv.adTitle, inv.adTitleEn, inv.ownerName].some((value) => value?.toLowerCase().includes(q3)); });
                    if (filtered.length === 0) return (
                      <TableRow>
                        <TableCell colSpan={9} className="text-center py-12 text-muted-foreground">
                          {(invoices ?? []).length === 0
                            ? "لا توجد فواتير إعلانات بعد — أنشئ إعلاناً وأصدر له فاتورة"
                            : "لا توجد نتائج تطابق الفلتر الحالي"}
                        </TableCell>
                      </TableRow>
                    );
                    const adRowColor = adInvoiceFilter === "paid" ? "bg-teal-50/50" : adInvoiceFilter === "overdue" ? "bg-red-50/50" : "bg-rose-50/50";
                    const adTextColor = adInvoiceFilter === "paid" ? "text-teal-800" : adInvoiceFilter === "overdue" ? "text-red-800" : "text-rose-800";
                    const adTotalLabel = adInvoiceFilter === "paid" ? "إجمالي فواتير الإعلانات المدفوعة" : adInvoiceFilter === "overdue" ? "إجمالي فواتير الإعلانات المتأخرة" : "إجمالي فواتير الإعلانات المعروضة";
                    return (
                      <TableRow className={`${adRowColor} font-bold`}>
                        <TableCell colSpan={2} className={`text-right font-black text-sm py-3 ${adTextColor}`}>{adTotalLabel} ({filtered.length})</TableCell>
                        <TableCell className={`font-black whitespace-nowrap ${adTextColor}`}>{moneyTotals(filtered)}</TableCell>
                        <TableCell colSpan={6} />
                      </TableRow>
                    );
                  })()}
                </TableBody>
              </Table>
            )}
          </div>
        </Card>
      )}

      {tab === "subscription-invoices" && (
        <Card className="rounded-[1.5rem] border-border/60 shadow-sm overflow-hidden">
          <CardHeader className="bg-muted/30 border-b px-6 py-4 flex flex-col gap-3">
            <div className="flex flex-row items-center justify-between gap-4 flex-wrap">
            <CardTitle className="font-black text-xl flex items-center gap-2">
              <FileText className="h-5 w-5 text-primary" />
              فواتير الاشتراكات
              <Badge variant="outline" className="rounded-full text-xs mr-2">{(subscriptionInvoices ?? []).length}</Badge>
            </CardTitle>
            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center bg-emerald-50 border border-emerald-200 rounded-xl px-3 min-h-9 text-xs font-bold text-emerald-700" data-no-translate>
                {pick(invoiceLanguage, "تصدر فواتير الاستخدام الفعلي في أول الشهر التالي", "Actual usage is invoiced on the 1st of the following month")}
              </div>
            </div>
            </div>
            {/* Filter row */}
            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={subInvoiceFilter}
                onChange={(e) => setSubInvoiceFilter(e.target.value as typeof subInvoiceFilter)}
                className="h-9 pr-3 pl-2 rounded-xl border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                dir="rtl"
              >
                <option value="all">جميع الفواتير</option>
                <option value="overdue">متأخرة فقط</option>
                <option value="pending">معلقة فقط</option>
                <option value="paid">مدفوعة</option>
                <option value="cancelled">ملغاة</option>
              </select>
              <select
                value={subInvoiceSort}
                onChange={(e) => setSubInvoiceSort(e.target.value as typeof subInvoiceSort)}
                className="h-9 pr-3 pl-2 rounded-xl border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                dir="rtl"
              >
                <option value="createdAt">الأحدث أولاً</option>
                <option value="dueDate">تاريخ الاستحقاق</option>
                <option value="amount">المبلغ</option>
              </select>
              <div className="relative w-full sm:w-56">
                <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                <input
                  type="text"
                  placeholder="بحث باسم المنشأة..."
                  value={subInvoiceSearch}
                  onChange={(e) => setSubInvoiceSearch(e.target.value)}
                  className="w-full h-9 pr-9 pl-3 rounded-xl border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                  dir="rtl"
                />
              </div>
              <a
                href={`${import.meta.env.BASE_URL}api/admin/export/invoices`}
                download
                className="h-9 px-3 rounded-xl bg-blue-50 text-blue-700 hover:bg-blue-100 font-black text-[11px] transition-colors flex items-center gap-1.5 shrink-0"
              >
                <Download className="w-3.5 h-3.5" /> CSV
              </a>
              {subInvoiceRestaurantId && (
                <div className="flex items-center gap-1.5 h-9 px-2.5 rounded-xl border bg-primary/5 text-xs font-bold text-primary">
                  <span>منشأة #{subInvoiceRestaurantId}</span>
                  <button onClick={() => setSubInvoiceRestaurantId("")} className="text-muted-foreground hover:text-red-500 transition-colors text-base leading-none">×</button>
                </div>
              )}
            </div>
          </CardHeader>

          <div className="overflow-x-auto">
            {subscriptionInvoicesLoading ? (
              <div className="p-8 text-center text-muted-foreground">جاري التحميل...</div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/20">
                    <TableHead className="text-right font-bold">رقم الفاتورة</TableHead>
                    <TableHead className="text-right font-bold">المنشأة</TableHead>
                    <TableHead className="text-right font-bold">المدينة</TableHead>
                    <TableHead className="text-right font-bold">المبلغ</TableHead>
                    <TableHead className="text-right font-bold">الاستحقاق</TableHead>
                    <TableHead className="text-right font-bold">تاريخ الدفع</TableHead>
                    <TableHead className="text-right font-bold">انتهاء الاشتراك</TableHead>
                    <TableHead className="text-right font-bold">الملاحظات</TableHead>
                    <TableHead className="text-right font-bold">الحالة</TableHead>
                    <TableHead className="text-right font-bold">إجراءات</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(subscriptionInvoices ?? [])
                    .map((inv) => { const isSubOverdue = inv.status === "pending" && inv.dueDate && new Date(inv.dueDate).getTime() < Date.now(); return (
                    <TableRow key={inv.id} className={cn("hover:bg-muted/20 transition-colors", isSubOverdue ? "bg-red-50/40" : "")}>
                      <TableCell className="font-black text-primary">#SUB-{String(inv.id).padStart(4, "0")}</TableCell>
                      <TableCell className="font-bold whitespace-nowrap">
                        <div>
                          <button
                            onClick={() => { setAdminDetailId(inv.restaurantId); setTab("restaurants"); }}
                            className="text-primary hover:underline font-bold text-right"
                          >
                            {inv.restaurantName}
                          </button>
                          {inv.ownerName && (
                            <p className="text-xs text-primary/70 font-normal mt-0.5">👤 {inv.ownerName}</p>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap" data-no-translate>{cityLabel(inv.cityNameAr)}</TableCell>
                      <TableCell className="font-black whitespace-nowrap"><bdi dir="ltr" data-no-translate>{usd(inv.amount, inv.currency)}</bdi></TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {adminDate(inv.dueDate, undefined, invoiceLanguage)}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {adminDate(inv.paidAt, undefined, invoiceLanguage)}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {adminDate(inv.subscriptionEndsAt, undefined, invoiceLanguage)}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-[120px] truncate">{inv.notes || "—"}</TableCell>
                      <TableCell>
                        {inv.status === "paid" ? (
                          <Badge className="bg-emerald-100 text-emerald-700 border-none rounded-full gap-1">
                            <CheckCircle className="w-3 h-3" /> مدفوعة
                          </Badge>
                        ) : inv.status === "cancelled" ? (
                          <Badge variant="secondary" className="rounded-full gap-1">
                            <XCircle className="w-3 h-3" /> ملغاة
                          </Badge>
                        ) : (
                          isSubOverdue
                            ? <Badge className="bg-red-100 text-red-700 border-none rounded-full">متأخرة</Badge>
                            : <Badge className="bg-amber-100 text-amber-700 border-none rounded-full">معلقة</Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-1.5 flex-wrap">
                          {inv.status === "pending" && (
                            <>
                              <button
                                onClick={() => handleSubscriptionInvoiceStatus(inv.id, "paid")}
                                className="h-8 px-3 text-xs bg-emerald-50 text-emerald-600 rounded-xl font-bold border border-emerald-100 hover:bg-emerald-100 transition-colors whitespace-nowrap"
                              >
                                <CheckCircle className="h-3 w-3 inline ml-1" />
                                دفع
                              </button>
                              <button
                                onClick={() => handleSubscriptionInvoiceStatus(inv.id, "cancelled")}
                                className="h-8 px-3 text-xs bg-red-50 text-red-500 rounded-xl font-bold border border-red-100 hover:bg-red-100 transition-colors whitespace-nowrap"
                              >
                                إلغاء
                              </button>
                            </>
                          )}
                          <button
                            onClick={() => openInvoicePrintWindow({
                              id: inv.id,
                              restaurantId: inv.restaurantId,
                              restaurantName: inv.restaurantName ?? "",
                              amount: inv.amount,
                              status: inv.status,
                              dueDate: inv.dueDate,
                              paidAt: inv.paidAt ?? null,
                              notes: inv.notes ?? null,
                              issueDate: inv.issueDate, periodStart: inv.periodStart, periodEnd: inv.periodEnd,
                              usageDays: inv.usageDays, dailyRateUsd: inv.dailyRateUsd, dailyRate: inv.dailyRate, currency: inv.currency, taxInclusive: inv.taxInclusive,
                              createdAt: inv.createdAt,
                              type: "SUB",
                              discount: inv.discount,
                            })}
                            className="h-8 px-3 text-xs bg-muted text-foreground rounded-xl font-bold border hover:bg-muted/80 transition-colors whitespace-nowrap flex items-center gap-1"
                          >
                            <Download className="h-3 w-3" /> PDF
                          </button>
                          {me.role === "super_admin" && inv.status === "pending" && (
                            <button type="button" data-no-translate data-testid={`discount-subscription-${inv.id}`} onClick={() => setDiscountTarget({ ...inv, type: "subscription" })}
                              className="h-8 px-3 text-xs bg-primary/10 text-primary rounded-xl font-bold border hover:bg-primary/15 transition-colors whitespace-nowrap">
                              {pick(invoiceLanguage, "الخصم على الفاتورة", "Invoice discount")}
                            </button>
                          )}
                          <button
                            onClick={() => setPrintInvoice(inv as SubInvoice)}
                            className="h-8 px-3 text-xs bg-muted text-foreground rounded-xl font-bold border hover:bg-muted/80 transition-colors whitespace-nowrap flex items-center gap-1"
                          >
                            <Printer className="h-3 w-3" />
                            طباعة
                          </button>
                          {!inv.issueDate && inv.status !== "paid" && <button
                            onClick={() => { setConfirmDeleteInvoiceId(inv.id); setConfirmDeleteInvoiceType("sub"); }}
                            className="h-8 px-3 text-xs bg-red-50 text-red-600 rounded-xl font-bold border border-red-100 hover:bg-red-100 transition-colors whitespace-nowrap flex items-center gap-1"
                          >
                            <Trash2 className="h-3 w-3" /> حذف
                          </button>}
                        </div>
                      </TableCell>
                    </TableRow>
                  ); })}
                  {(() => {
                    const filtered = (subscriptionInvoices ?? [])
                      .filter((inv) => subInvoiceFilter === "all" || (subInvoiceFilter === "overdue" ? inv.status === "pending" && inv.dueDate && new Date(inv.dueDate).getTime() < Date.now() : inv.status === subInvoiceFilter))
                      .filter((inv) => { const sq = subInvoiceSearch.trim().toLowerCase(); return !sq || (inv.restaurantName ?? "").toLowerCase().includes(sq) || (inv.ownerName ?? "").toLowerCase().includes(sq) || ((inv as { restaurantPhone?: string | null }).restaurantPhone ?? "").toLowerCase().includes(sq) || ((inv as { ownerPhone?: string | null }).ownerPhone ?? "").toLowerCase().includes(sq); });
                    const filteredTotals = filtered.reduce<Record<string, number>>((totals, inv) => {
                      const currency = inv.currency ?? "USD";
                      totals[currency] = (totals[currency] ?? 0) + Math.round(inv.amount * 100);
                      return totals;
                    }, {});
                    const filteredTotal = Object.entries(filteredTotals).map(([currency, minor]) => usd(minor / 100, currency)).join(" + ");
                    if (filtered.length === 0) return (
                      <TableRow>
                        <TableCell colSpan={9} className="text-center py-12 text-muted-foreground">
                          {(subscriptionInvoices ?? []).length === 0
                            ? "لا توجد فواتير اشتراكات بعد — أصدر فاتورة اشتراك لمنشأة"
                            : "لا توجد نتائج تطابق الفلتر الحالي"}
                        </TableCell>
                      </TableRow>
                    );
                    const rowColor = subInvoiceFilter === "paid" ? "bg-teal-50/50" : subInvoiceFilter === "overdue" ? "bg-red-50/50" : "bg-amber-50/50";
                    const textColor = subInvoiceFilter === "paid" ? "text-teal-800" : subInvoiceFilter === "overdue" ? "text-red-800" : "text-amber-800";
                    const totalLabel = subInvoiceFilter === "paid" ? "إجمالي الفواتير المدفوعة" : subInvoiceFilter === "overdue" ? "إجمالي الفواتير المتأخرة" : subInvoiceFilter === "cancelled" ? "إجمالي الفواتير الملغاة" : "إجمالي الفواتير المعروضة";
                    return (
                      <TableRow className={`${rowColor} font-bold`}>
                        <TableCell colSpan={2} className={`text-right font-black text-sm py-3 ${textColor}`}>{totalLabel} ({filtered.length})</TableCell>
                        <TableCell className={`font-black whitespace-nowrap ${textColor}`} dir="ltr" data-no-translate>{filteredTotal}</TableCell>
                        <TableCell colSpan={6} />
                      </TableRow>
                    );
                  })()}
                </TableBody>
              </Table>
            )}
          </div>
        </Card>
      )}

      {/* ── TAB: Archive ── */}
      {tab === "archive" && (
        <AdminArchivePanel
          key={registerRequest}
          openRegister={registerRequest > 0}
          role={me.role}
          archivedRestaurants={archivedRestaurants ?? []}
          archivedRestaurantsLoading={archivedLoading}
          onViewRestaurant={(id) => setAdminDetailId(id)}
          onRestoreRestaurant={(id, name) => { setRestoreId(id); setRestoreName(name); }}
          onPermanentDeleteRestaurant={(id, name) => { setPermanentDeleteId(id); setPermanentDeleteName(name); }}
          onChanged={invalidateAll}
        />
      )}

      {/* ── TAB: Visitor Reports & Complaints ── */}
      {tab === "reports" && canAccessReports && (
        <AdminVisitorReportsPanel onUpdated={() => void refetchOverview()} />
      )}

      {/* ── Messages Section ── */}
      {tab === "messages" && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">

          {/* ── Left: Accounts list ── */}
          <Card className="rounded-[1.5rem] border-border/60 shadow-sm overflow-hidden md:col-span-1">
            <CardHeader className="bg-muted/30 border-b px-5 py-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="font-black text-base flex items-center gap-2">
                  <MessageSquare className="h-4 w-4 text-primary" />
                  صناديق الحسابات
                  {totalInboxUnread > 0 && (
                    <span className="min-w-[20px] h-5 rounded-full bg-red-500 text-white text-[10px] font-black flex items-center justify-center px-1">
                      {totalInboxUnread}
                    </span>
                  )}
                </CardTitle>
                {totalInboxUnread > 0 && (
                  <button
                    onClick={() => { void markAllInboxRead(); }}
                    disabled={markAllInboxPending}
                    className="text-[10px] font-bold text-muted-foreground hover:text-foreground border rounded-lg px-2 py-1 hover:bg-muted/40 transition-colors shrink-0"
                    title="تعيين الكل كمقروء"
                  >
                    {markAllInboxPending ? "جارٍ الحفظ..." : "✓ قراءة الكل"}
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                  <input
                    type="text"
                    placeholder="بحث..."
                    value={messagesSearch}
                    onChange={(e) => setMessagesSearch(e.target.value)}
                    className="w-full h-8 pr-8 pl-3 rounded-xl border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                    dir="rtl"
                  />
                </div>
                <button
                  onClick={() => setMessagesUnreadOnly((v) => !v)}
                  className={`h-8 px-3 rounded-xl border text-xs font-bold transition-colors shrink-0 ${messagesUnreadOnly ? "bg-red-100 text-red-700 border-red-300" : "bg-background text-muted-foreground hover:text-foreground"}`}
                  title="غير مقروءة فقط"
                >
                  غير مقروءة
                </button>
              </div>
            </CardHeader>
            <div className="divide-y max-h-[600px] overflow-y-auto">
              {filteredAccountList.length === 0 ? (
                <div className="text-center py-10">
                  <p className="text-sm text-muted-foreground font-medium">{accountList.length === 0 ? "لا يوجد حسابات" : "لا توجد نتائج"}</p>
                </div>
              ) : filteredAccountList.map((acc) => (
                <button
                  key={acc.id}
                  onClick={() => {
                    setSelectedConvId(acc.id);
                    setShowMsgForm(false);
                    setMsgForm((f) => ({ ...f, restaurantId: String(acc.id) }));
                    markConversationRead(acc.id);
                  }}
                  className={cn(
                    "w-full text-right px-5 py-3.5 transition-colors flex items-start gap-3",
                    selectedConvId === acc.id ? "bg-primary/10" : "hover:bg-muted/30"
                  )}
                >
                  <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
                    <Store className="h-4 w-4 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <span {...noTranslate} dir="auto" className="font-black text-sm truncate">{localized(acc.name, acc.nameEn, invoiceLanguage)}</span>
                      {acc.unread > 0 && (
                        <span className="min-w-[18px] h-[18px] rounded-full bg-red-500 text-white text-[10px] font-black flex items-center justify-center px-1 shrink-0">
                          {acc.unread}
                        </span>
                      )}
                    </div>
                    {acc.latestPreview ? (
                      <p className="text-xs text-muted-foreground truncate mt-0.5">{acc.latestPreview}</p>
                    ) : (
                      <p className="text-xs text-muted-foreground/50 mt-0.5">لا يوجد رسائل بعد</p>
                    )}
                    {acc.latestAt && (
                      <p className="text-[10px] text-muted-foreground/60 mt-0.5">
                        {adminDate(acc.latestAt, undefined, invoiceLanguage)}
                      </p>
                    )}
                  </div>
                  {selectedConvId === acc.id && <ChevronRight className="h-4 w-4 text-primary shrink-0 mt-2.5" />}
                </button>
              ))}
            </div>
          </Card>

          {/* ── Right: Conversation thread ── */}
          <Card className="rounded-[1.5rem] border-border/60 shadow-sm overflow-hidden md:col-span-2">
            {selectedConvId === null ? (
              <div className="flex flex-col items-center justify-center py-24 gap-4">
                <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center">
                  <MessageSquare className="h-7 w-7 text-muted-foreground/40" />
                </div>
                <p className="text-muted-foreground font-bold">اختر حساباً لعرض المراسلات</p>
                <p className="text-xs text-muted-foreground/60">كل حساب له صندوق مراسلات خاص</p>
              </div>
            ) : (() => {
              const acc = accountList.find((a) => a.id === selectedConvId);
              return (
                <>
                  {/* Thread header */}
                  <CardHeader className="bg-muted/30 border-b px-6 py-4">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center">
                          <Store className="h-4 w-4 text-primary" />
                        </div>
                        <div>
                          <p {...noTranslate} dir="auto" className="font-black text-base">{localized(acc?.name, acc?.nameEn, invoiceLanguage)}</p>
                          <div className="flex items-center gap-2 flex-wrap mt-0.5">
                            {acc?.phone && <span className="text-[10px] text-muted-foreground font-mono" dir="ltr">{acc.phone}</span>}
                            {acc?.cityNameAr && <span className="text-[10px] text-muted-foreground" data-no-translate>📍 {cityLabel(acc.cityNameAr, acc.cityNameEn)}</span>}
                            {acc?.subscriptionStatus && (
                              <span className={`text-[10px] font-bold ${acc.subscriptionStatus === "active" ? "text-emerald-600" : "text-red-500"}`}>
                                {acc.subscriptionStatus === "active" ? "✓ نشط" : acc.subscriptionStatus === "expired" ? "منتهٍ" : "غير نشط"}
                              </span>
                            )}
                            <Lock className="h-3 w-3 text-amber-600" />
                            <span className="text-[10px] font-bold text-amber-700">أرشيف قانوني</span>
                          </div>
                        </div>
                      </div>
                      <button
                        onClick={() => setShowMsgForm((v) => !v)}
                        className="flex items-center gap-1.5 h-9 px-4 rounded-xl bg-primary text-primary-foreground text-sm font-bold hover:bg-primary/90 transition-colors"
                      >
                        <Send className="h-3.5 w-3.5" />
                        {showMsgForm ? "إلغاء" : "رسالة جديدة"}
                      </button>
                    </div>
                  </CardHeader>

                  {/* Compose form */}
                  {showMsgForm && (
                    <div className="border-b bg-primary/5 px-6 py-4 space-y-3">
                      <div className="space-y-1">
                        <input
                          value={msgForm.subject}
                          onChange={(e) => setMsgForm((f) => ({ ...f, subject: e.target.value.slice(0, 200) }))}
                          placeholder="موضوع الرسالة"
                          maxLength={200}
                          className="w-full h-10 rounded-xl border-2 bg-background px-3 text-sm font-medium focus:outline-none focus:border-primary"
                          dir="rtl"
                        />
                        {msgForm.subject.length > 150 && (
                          <p className="text-[10px] text-muted-foreground text-left">{msgForm.subject.length}/200</p>
                        )}
                      </div>
                      <div className="space-y-1">
                        <textarea
                          value={msgForm.body}
                          onChange={(e) => setMsgForm((f) => ({ ...f, body: e.target.value.slice(0, 2000) }))}
                          placeholder="نص الرسالة..."
                          rows={3}
                          maxLength={2000}
                          className="w-full rounded-xl border-2 bg-background px-3 py-2 text-sm font-medium focus:outline-none focus:border-primary resize-none"
                          dir="rtl"
                        />
                        {msgForm.body.length > 1500 && (
                          <p className="text-[10px] text-muted-foreground text-left">{msgForm.body.length}/2000</p>
                        )}
                      </div>
                      <div className="flex justify-end">
                        <button
                          disabled={!msgForm.subject.trim() || !msgForm.body.trim() || sendMessage.isPending}
                          onClick={() => {
                            sendMessage.mutate(
                              { data: { restaurantId: selectedConvId, subject: msgForm.subject.trim(), body: msgForm.body.trim() } },
                              {
                                onSuccess: () => {
                                  toast({ title: "تم الإرسال ✓", description: "الرسالة وصلت للمنشأة" });
                                  setShowMsgForm(false);
                                  setMsgForm((f) => ({ ...f, subject: "", body: "" }));
                                  void refetchAdminMessages();
                                },
                                onError: () => toast({ variant: "destructive", title: "خطأ في الإرسال" }),
                              }
                            );
                          }}
                          className="h-9 px-5 rounded-xl bg-primary text-primary-foreground text-sm font-bold hover:bg-primary/90 transition-colors flex items-center gap-1.5 disabled:opacity-50"
                        >
                          {sendMessage.isPending
                            ? <><div className="w-3.5 h-3.5 rounded-full border-2 border-white/30 border-t-white animate-spin" /> جاري الإرسال...</>
                            : <><Send className="h-3.5 w-3.5" /> إرسال</>}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Thread messages */}
                  <div className="p-5 space-y-4 max-h-[480px] overflow-y-auto flex flex-col" dir="rtl">
                    {convThread.length === 0 ? (
                      <div className="text-center py-16">
                        <Inbox className="h-10 w-10 text-muted-foreground/20 mx-auto mb-3" />
                        <p className="text-muted-foreground font-bold text-sm">لا يوجد رسائل بعد</p>
                        <p className="text-xs text-muted-foreground/60 mt-1">ابدأ المراسلة بالضغط على "رسالة جديدة"</p>
                      </div>
                    ) : convThread.map((msg) => (
                      <div key={`${msg.from}-${msg.id}`} className={cn("flex gap-3", msg.from === "admin" ? "flex-row-reverse" : "flex-row")}>
                        <div className={cn("w-8 h-8 rounded-full flex items-center justify-center shrink-0 mt-1",
                          msg.from === "admin" ? "bg-primary text-primary-foreground" : "bg-muted")}>
                          {msg.from === "admin"
                            ? <ShieldCheck className="h-3.5 w-3.5" />
                            : <User className="h-3.5 w-3.5 text-muted-foreground" />}
                        </div>
                        <div className={cn("max-w-[75%] space-y-1", msg.from === "admin" ? "items-end" : "items-start")}>
                          <div className={cn("rounded-2xl px-4 py-3 text-sm leading-relaxed",
                            msg.from === "admin"
                              ? "bg-primary text-primary-foreground rounded-tl-sm"
                              : "bg-muted text-foreground rounded-tr-sm")}>
                            <p className="font-bold text-xs opacity-70 mb-1">{msg.subject}</p>
                            {msg.from === "admin" && msg.senderAdminName && (
                              <p className="text-[10px] opacity-60 mb-1">بواسطة: {msg.senderAdminName}</p>
                            )}
                            <p>{msg.body}</p>
                          </div>
                          <div className={cn("flex items-center gap-1.5 px-1", msg.from === "admin" ? "justify-end" : "justify-start")}>
                            <span className="text-[10px] text-muted-foreground">
                              {adminDate(msg.createdAt, { year: "numeric", month: "short", day: "numeric" }, invoiceLanguage)}
                            </span>
                            {msg.from === "admin" && (
                              msg.isRead
                                ? <CheckCircle className="h-3 w-3 text-emerald-500" />
                                : <Bell className="h-3 w-3 text-amber-500" />
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              );
            })()}
          </Card>
        </div>
      )}

      {/* ── Restaurant Preview Modal ── */}
      {previewId !== null && (
        <RestaurantPreviewModal
          restaurantId={previewId}
          onClose={() => setPreviewId(null)}
          onApprove={() => handleApproval(previewId, "approved")}
          onReject={(reason) => handleApproval(previewId, "rejected", reason)}
          isPending={updateApproval.isPending}
        />
      )}

      {adminDetailId !== null && (
        <AdminRestaurantDetailPanel
          restaurantId={adminDetailId}
          onClose={() => { setAdminDetailId(null); setApprovalFocusId(null); }}
          onApprovalChange={handleApproval}
          approvalBusy={updateApproval.isPending}
          focusApproval={approvalFocusId === adminDetailId}
          onSubscriptionChange={handleSubscription}
          subscriptionBusy={updateSub.isPending}
          adminRole={me.role}
          onInvoiceDiscount={setDiscountTarget}
          onViewOwnerRestaurants={(ownerName) => { setAdminDetailId(null); setRestaurantSearch(ownerName); setTab("restaurants"); }}
          onGoToOwner={(ownerId) => { setAdminDetailId(null); setTab("owners"); }}
        />
      )}

      {/* ── Delete Invoice Confirmation Dialog ── */}
      {confirmDeleteInvoiceId !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200" dir="rtl">
          <div className="bg-background rounded-[1.5rem] border shadow-2xl max-w-sm w-full p-6 space-y-5 animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center shrink-0">
                <Trash2 className="h-6 w-6 text-red-600" />
              </div>
              <div>
                <h3 className="font-black text-lg">نقل الفاتورة إلى الأرشيف</h3>
                <p className="text-xs text-muted-foreground mt-0.5">يمكنك استعادتها لاحقاً أو حذفها نهائياً</p>
              </div>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              سيتم نقل هذه الفاتورة إلى «الأرشيف والمحذوفات» وإخفاؤها من القائمة النشطة. يمكنك استعادتها أو حذفها نهائياً في أي وقت.
            </p>
            <div className="flex gap-3">
              <button
                onClick={handleDeleteInvoice}
                disabled={deleteAdInvoiceMutation.isPending || deleteSubscriptionInvoiceMutation.isPending}
                className="flex-1 h-11 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                <Archive className="h-4 w-4" /> نقل إلى الأرشيف
              </button>
              <button
                onClick={() => setConfirmDeleteInvoiceId(null)}
                className="flex-1 h-11 rounded-xl border font-bold text-sm hover:bg-muted/50 transition-colors"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Delete Confirmation Dialog ── */}
      {confirmDeleteId !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200" dir="rtl">
          <div className="bg-background rounded-[1.5rem] border shadow-2xl max-w-sm w-full p-6 space-y-5 animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center shrink-0">
                <AlertTriangle className="h-6 w-6 text-red-600" />
              </div>
              <div>
                <h3 className="font-black text-lg">أرشفة المنشأة</h3>
                <p className="text-xs text-muted-foreground mt-0.5">هذا الإجراء لا يمكن التراجع عنه</p>
              </div>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              سيتم نقل <span className="font-bold text-foreground">"{confirmDeleteName}"</span> إلى الأرشيف وإخفاؤها عن المستخدمين. تأكيد الأرشفة يوقف اشتراكها وإعلاناتها ويلغي الفواتير المعلقة، حتى لو كانت نشطة أو قيد المراجعة. لا يغيّر هذا حالة اعتمادها، ويمكن استعادتها من الأرشيف.
            </p>
            <div className="flex gap-3">
              <button
                onClick={confirmDelete}
                disabled={deleteRestaurant.isPending}
                className="flex-1 h-11 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                {deleteRestaurant.isPending
                  ? <><div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" /> جاري...</>
                  : <><Archive className="h-4 w-4" /> تأكيد الأرشفة</>}
              </button>
              <button
                onClick={() => setConfirmDeleteId(null)}
                className="flex-1 h-11 rounded-xl border-2 font-bold text-sm hover:bg-muted transition-colors"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Rejection Reason Dialog ── */}
      {rejectDialog !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200" dir="rtl">
          <div className="bg-background rounded-[1.5rem] border shadow-2xl max-w-sm w-full p-6 space-y-5 animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center shrink-0">
                <AlertTriangle className="h-6 w-6 text-red-600" />
              </div>
              <div>
                <h3 className="font-black text-lg">رفض المنشأة</h3>
                <p className="text-xs text-muted-foreground mt-0.5">"{rejectDialog.restaurantName}"</p>
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-muted-foreground">سبب الرفض *</label>
              <textarea
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                className="w-full rounded-xl border-2 px-3 py-2 text-sm resize-none focus:border-primary outline-none"
                rows={3}
                maxLength={500}
                placeholder="اذكر سبباً واضحاً لإبلاغ المنشأة..."
                autoFocus
              />
              {rejectReason.trim() === "" && (
                <p className="text-xs text-destructive">سبب الرفض إلزامي</p>
              )}
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => {
                  if (!rejectReason.trim()) return;
                  handleApproval(rejectDialog.restaurantId, "rejected", rejectReason.trim());
                  setRejectDialog(null);
                  setRejectReason("");
                }}
                disabled={updateApproval.isPending || !rejectReason.trim()}
                className="flex-1 h-11 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                {updateApproval.isPending
                  ? <><div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" /> جاري...</>
                  : "تأكيد الرفض"}
              </button>
              <button
                onClick={() => { setRejectDialog(null); setRejectReason(""); }}
                className="flex-1 h-11 rounded-xl border-2 font-bold text-sm hover:bg-muted transition-colors"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Delete Ad Confirmation Dialog ── */}
      {deleteAdConfirm && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200" dir="rtl">
          <div className="bg-background rounded-[1.5rem] border shadow-2xl max-w-sm w-full p-6 space-y-5 animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center shrink-0">
                <Trash2 className="h-6 w-6 text-red-600" />
              </div>
              <div>
                <h3 className="font-black text-lg text-red-700">نقل الإعلان إلى الأرشيف</h3>
                <p className="text-xs text-muted-foreground mt-0.5">يمكنك استعادته لاحقاً أو حذفه نهائياً</p>
              </div>
            </div>
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">العنوان</span>
                <span {...noTranslate} className="font-black truncate max-w-[180px]">{localized(deleteAdConfirm.title, deleteAdConfirm.titleEn, invoiceLanguage)}</span>
              </div>
              {deleteAdConfirm.restaurantName && (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">المنشأة</span>
                  <span {...noTranslate} className="font-bold">{localized(deleteAdConfirm.restaurantName, deleteAdConfirm.restaurantNameEn, invoiceLanguage)}</span>
                </div>
              )}
            </div>
            <div className="flex gap-3">
              <button
                onClick={confirmDeleteAd}
                disabled={deleteAd.isPending}
                className="flex-1 h-11 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                {deleteAd.isPending
                  ? <><div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" /> جاري الأرشفة...</>
                  : <><Archive className="h-4 w-4" /> نقل إلى الأرشيف</>}
              </button>
              <button
                onClick={() => setDeleteAdConfirm(null)}
                className="flex-1 h-11 rounded-xl border-2 font-bold text-sm hover:bg-muted transition-colors"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Ad Invoice Pay Confirmation Dialog ── */}
      {adPayConfirm && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200" dir={invoiceLanguage === "ar" ? "rtl" : "ltr"}>
          <div className="bg-background rounded-[1.5rem] border shadow-2xl max-w-sm w-full p-6 space-y-5 animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center shrink-0">
                <CheckCircle className="h-6 w-6 text-blue-600" />
              </div>
              <div>
                <h3 className="font-black text-lg text-blue-700">تأكيد تسجيل الدفع</h3>
                <p className="text-xs text-muted-foreground mt-0.5">تسجيل دفع فاتورة إعلان</p>
              </div>
            </div>
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">المنشأة</span>
                <span {...noTranslate} className="font-black">{localized(adPayConfirm.restaurantName, adPayConfirm.restaurantNameEn, invoiceLanguage)}</span>
              </div>
              <div className="flex items-center justify-between text-sm border-t border-blue-200 pt-2 mt-2">
                <span className="text-muted-foreground font-bold">المبلغ</span>
                <bdi dir="ltr" data-no-translate className="font-black text-blue-800 text-base">{usd(adPayConfirm.amount, adPayConfirm.currency)}</bdi>
              </div>
              {adPayConfirm.amount === 0 && <p className="text-xs" data-no-translate>{pick(invoiceLanguage, "لا يوجد مبلغ مستحق.", "No payment is due.")}</p>}
            </div>
            <div className="flex gap-3">
              <button
                onClick={confirmAdPay}
                disabled={updateInvoice.isPending}
                className="flex-1 h-11 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                {updateInvoice.isPending
                  ? <><div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" /> جاري...</>
                  : <><CheckCircle className="h-4 w-4" /> تأكيد الدفع</>}
              </button>
              <button
                onClick={() => setAdPayConfirm(null)}
                className="flex-1 h-11 rounded-xl border-2 font-bold text-sm hover:bg-muted transition-colors"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Subscription Pay Confirmation Dialog ── */}
      {subPayConfirm && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200" dir={invoiceLanguage === "ar" ? "rtl" : "ltr"}>
          <div className="bg-background rounded-[1.5rem] border shadow-2xl max-w-sm w-full p-6 space-y-5 animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-emerald-100 flex items-center justify-center shrink-0">
                <CheckCircle className="h-6 w-6 text-emerald-600" />
              </div>
              <div>
                <h3 className="font-black text-lg text-emerald-700" data-no-translate>{pick(invoiceLanguage, "تأكيد تسوية الفاتورة", "Confirm invoice settlement")}</h3>
                <p className="text-xs text-muted-foreground mt-0.5" data-no-translate>{pick(invoiceLanguage, "راجع المبلغ النهائي قبل التأكيد.", "Review the final amount before confirming.")}</p>
              </div>
            </div>
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">المنشأة</span>
                <span className="font-black">{subPayConfirm.restaurantName}</span>
              </div>
              <div className="flex items-center justify-between text-sm border-t border-emerald-200 pt-2 mt-2">
                <span className="text-muted-foreground font-bold" data-no-translate>{pick(invoiceLanguage, "المبلغ النهائي", "Final amount")}</span>
                <bdi dir="ltr" data-no-translate className="font-black text-emerald-800 text-base">{usd(subPayConfirm.amount, subPayConfirm.currency)}</bdi>
              </div>
              {subPayConfirm.amount === 0 && <p className="text-xs" data-no-translate>{pick(invoiceLanguage, "لا يوجد مبلغ مستحق.", "No payment is due.")}</p>}
            </div>
            <div className="flex gap-3">
              <button
                onClick={confirmSubPay}
                data-testid="confirm-sub-invoice-settlement"
                data-no-translate
                disabled={updateSubscriptionInvoice.isPending}
                className="flex-1 h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                {updateSubscriptionInvoice.isPending
                  ? <><div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" /> {pick(invoiceLanguage, "جارٍ التسجيل…", "Recording…")}</>
                  : <><CheckCircle className="h-4 w-4" /> {pick(invoiceLanguage, "تأكيد التسوية", "Confirm settlement")}</>}
              </button>
              <button
                onClick={() => setSubPayConfirm(null)}
                className="flex-1 h-11 rounded-xl border-2 font-bold text-sm hover:bg-muted transition-colors"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Restore Confirmation Dialog ── */}
      {restoreId !== null && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200" dir="rtl">
          <div className="bg-background rounded-[1.5rem] border shadow-2xl max-w-sm w-full p-6 space-y-5 animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-emerald-100 flex items-center justify-center shrink-0">
                <CheckCircle className="h-6 w-6 text-emerald-600" />
              </div>
              <div>
                <h3 className="font-black text-lg text-emerald-700">استعادة المنشأة</h3>
                <p className="text-xs text-muted-foreground mt-0.5">ستعود المنشأة للظهور في النظام</p>
              </div>
            </div>
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3">
              <p className="text-sm text-emerald-800 leading-relaxed">
                هل تريد استعادة <span className="font-black">"{restoreName}"</span> من الأرشيف؟ ستعود المنشأة نشطة في النظام وستظهر للمراجعين.
              </p>
            </div>
            <div className="flex gap-3">
              <button
                onClick={confirmRestore}
                disabled={restoreRestaurantMutation.isPending}
                className="flex-1 h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                {restoreRestaurantMutation.isPending
                  ? <><div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" /> جاري الاستعادة...</>
                  : <><CheckCircle className="h-4 w-4" /> تأكيد الاستعادة</>}
              </button>
              <button
                onClick={() => setRestoreId(null)}
                className="flex-1 h-11 rounded-xl border-2 font-bold text-sm hover:bg-muted transition-colors"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Permanent Delete Confirmation Dialog ── */}
      {permanentDeleteId !== null && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200" dir="rtl">
          <div className="bg-background rounded-[1.5rem] border shadow-2xl max-w-sm w-full p-6 space-y-5 animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center shrink-0">
                <Trash2 className="h-6 w-6 text-red-600" />
              </div>
              <div>
                <h3 className="font-black text-lg text-red-700">حذف نهائي</h3>
                <p className="text-xs text-muted-foreground mt-0.5">لا يمكن التراجع عن هذا الإجراء أبداً</p>
              </div>
            </div>
            <div className="bg-red-50 border border-red-200 rounded-xl p-3">
              <p className="text-sm text-red-700 leading-relaxed">
                سيتم حذف <span className="font-black">"{permanentDeleteName}"</span> بشكل نهائي وكامل من قاعدة البيانات بما في ذلك جميع الصور والعروض والمنيو وبيانات الاشتراك. <strong>لا يمكن استرجاع هذه البيانات.</strong>
              </p>
            </div>
            <div className="flex gap-3">
              <button
                onClick={confirmPermanentDelete}
                disabled={permanentDelete.isPending}
                className="flex-1 h-11 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                {permanentDelete.isPending
                  ? <><div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" /> جاري الحذف...</>
                  : <><Trash2 className="h-4 w-4" /> تأكيد الحذف النهائي</>}
              </button>
              <button
                onClick={() => setPermanentDeleteId(null)}
                className="flex-1 h-11 rounded-xl border-2 font-bold text-sm hover:bg-muted transition-colors"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Ad Preview Dialog ── */}
      {previewAd && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200" dir={invoiceLanguage === "en" ? "ltr" : "rtl"}>
          <div className="bg-background rounded-[1.5rem] border shadow-2xl max-w-md w-full max-h-[92dvh] overflow-y-auto animate-in zoom-in-95 duration-200">
            <div className="relative w-full bg-muted" style={{ aspectRatio: "406/136" }}>
              <img src={previewAd.imageUrl} alt={localized(previewAd.title, previewAd.titleEn, invoiceLanguage)} className="w-full h-full object-cover" />
              <button
                onClick={() => setPreviewAd(null)}
                className="absolute top-2 left-2 w-8 h-8 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/80"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <h3 {...noTranslate} className="font-black text-xl">{localized(previewAd.title, previewAd.titleEn, invoiceLanguage)}</h3>
                {effectiveAdStatus(previewAd) === "active" ? (
                  <Badge className="bg-emerald-100 text-emerald-700 border-none rounded-full gap-1 shrink-0">
                    <CheckCircle className="w-3 h-3" /> نشط
                  </Badge>
                ) : isAdPendingReview(effectiveAdStatus(previewAd)) ? (
                  <Badge data-no-translate className="bg-amber-100 text-amber-800 border-none rounded-full gap-1 shrink-0">
                    <Bell className="w-3 h-3" /> {pick(invoiceLanguage, "قيد المراجعة", "Pending review")}
                  </Badge>
                ) : effectiveAdStatus(previewAd) === "ended" || effectiveAdStatus(previewAd) === "expired" ? (
                  <Badge data-no-translate variant="secondary" className="rounded-full gap-1 shrink-0">
                    <XCircle className="w-3 h-3" /> {pick(invoiceLanguage, "منتهي", "Expired")}
                  </Badge>
                ) : (
                  <Badge variant="secondary" className="rounded-full gap-1 shrink-0">
                    <XCircle className="w-3 h-3" /> غير مشترك
                  </Badge>
                )}
              </div>
              {localized(previewAd.description, previewAd.descriptionEn, invoiceLanguage) && (
                <p {...noTranslate} className="text-sm text-muted-foreground leading-relaxed">{localized(previewAd.description, previewAd.descriptionEn, invoiceLanguage)}</p>
              )}
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl bg-muted/40 p-3">
                  <div className="text-xs text-muted-foreground">المنشأة</div>
                  <div {...noTranslate} className="font-bold">{localized(previewAd.restaurantName, previewAd.restaurantNameEn, invoiceLanguage)}</div>
                </div>
                <div className="rounded-xl bg-muted/40 p-3">
                  <div className="text-xs text-muted-foreground">المدينة</div>
                  <div {...noTranslate} className="font-bold">{cityLabel(previewAd.cityNameAr, previewAd.cityNameEn)}</div>
                </div>
                <div className="rounded-xl bg-muted/40 p-3">
                  <div className="text-xs text-muted-foreground">الفترة</div>
                  <div className="font-bold">
                    <bdi dir="ltr" data-no-translate>
                      {adminDate(previewCalculated?.effectiveStart ?? previewAd.startDate, undefined, invoiceLanguage)} – {adminDate(previewAd.endDate, undefined, invoiceLanguage)}
                    </bdi>
                  </div>
                </div>
                <div className="rounded-xl bg-muted/40 p-3">
                  <div className="text-xs text-muted-foreground mb-1">{pick(invoiceLanguage, "التكلفة (SAR)", "Cost (SAR)")}</div>
                  {previewComplimentary ? (
                    <div className="space-y-0.5">
                      <div className="font-black text-primary text-base" dir="ltr" data-no-translate>{usd(0, "SAR")}</div>
                      {Number(previewAdAmount) > 0 && (
                        <div className="text-[11px] text-muted-foreground line-through" dir="ltr" data-no-translate>
                          {usd(Number(previewAdAmount), "SAR")}
                        </div>
                      )}
                    </div>
                  ) : previewDiscount.valid && previewDiscount.deducted > 0 && previewDiscount.total !== null ? (
                    <div className="space-y-1">
                      <div className="font-black text-primary text-base" dir="ltr" data-no-translate data-testid="preview-ad-discounted-cost">
                        {usd(previewDiscount.total, "SAR")}
                      </div>
                      <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
                        <span className="shrink-0">{pick(invoiceLanguage, "قبل الخصم:", "Before discount:")}</span>
                        <input
                          type="text" inputMode="decimal" lang="en"
                          min="0"
                          value={previewAdAmount}
                          onChange={(e) => setPreviewAdAmount(normalizeDigits(e.target.value).replace(/[\u066b,]/g, "."))}
                          className="w-16 bg-transparent font-bold text-muted-foreground line-through outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                          placeholder="0"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1">
                      <input
                        type="text" inputMode="decimal" lang="en"
                        min="0"
                        value={previewAdAmount}
                        onChange={(e) => setPreviewAdAmount(normalizeDigits(e.target.value).replace(/[\u066b,]/g, "."))}
                        className="w-full bg-transparent font-black text-primary text-base outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        placeholder="0"
                      />
                      <span className="text-xs text-muted-foreground shrink-0">SAR</span>
                    </div>
                  )}
                </div>
                {previewCalculated && (
                  <div className="col-span-2 rounded-xl border border-primary/20 bg-primary/[0.04] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="space-y-0.5">
                      <div className="font-black text-foreground flex items-center gap-1.5 flex-wrap">
                        <span>{adPlacementLabel(previewCalculated.placement, invoiceLanguage === "en")}</span>
                        {previewCalculated.slot !== null && (
                          <span data-no-translate className="rounded-full bg-primary/15 text-primary px-2 py-0.5 text-[10px] font-black">
                            {invoiceLanguage === "en" ? `Slot #${previewCalculated.slot}` : `الخانة #${previewCalculated.slot}`}
                          </span>
                        )}
                      </div>
                      <p dir="ltr" data-no-translate className="text-[11px] text-muted-foreground tabular-nums">
                        {previewCalculated.days > 0
                          ? `${previewCalculated.days} × ${previewCalculated.dailyPrice} SAR = ${previewCalculated.total} SAR`
                          : `${previewCalculated.dailyPrice} SAR / day`}
                      </p>
                    </div>
                    {!previewComplimentary && previewCalculated.days > 0 && Number(previewAdAmount) !== previewCalculated.total && (
                      <button
                        type="button"
                        onClick={() => setPreviewAdAmount(String(previewCalculated.total))}
                        className="text-[11px] font-black text-primary underline hover:opacity-80"
                      >
                        {pick(invoiceLanguage, `تطبيق السعر المحسوب (${previewCalculated.total} SAR)`, `Use calculated (${previewCalculated.total} SAR)`)}
                      </button>
                    )}
                  </div>
                )}
              </div>
              {me.role === "super_admin" && previewAd.status !== "active" && (
                <div className="space-y-3">
                  <div className="space-y-1">
                    <label className="block text-sm font-bold">{pick(invoiceLanguage, "تاريخ بداية النشر", "Publication start date")}</label>
                    <IsoDateInput
                      testId="input-ad-approval-start"
                      value={previewStartDate}
                      max={previewAd.endDate.slice(0, 10)}
                      onChange={(nextStart) => {
                        setPreviewStartDate(nextStart);
                        if (previewAd && adPricing && /^\d{4}-\d{2}-\d{2}$/.test(nextStart)) {
                          const nextCalc = resolveAdCalculatedPricing(previewAd, nextStart);
                          if (nextCalc.days > 0) {
                            setPreviewAdAmount(String(nextCalc.total));
                          }
                        }
                      }}
                    />
                  </div>
                  <label className="flex items-center gap-2 text-sm">
                    <input data-testid="checkbox-ad-complimentary" type="checkbox" checked={previewComplimentary} disabled={createInvoice.isPending}
                      onChange={event => setPreviewComplimentary(event.target.checked)} />
                    {pick(invoiceLanguage, "تفعيل مجاني بقرار المشرف العام", "Complimentary activation by Super Admin")}
                  </label>
                  {!previewComplimentary && <AdApprovalDiscount subtotal={Number(previewAdAmount)} draft={previewAdDiscount} onChange={setPreviewAdDiscount}
                    language={invoiceLanguage} currency="SAR" disabled={createInvoice.isPending} />}
                  {previewComplimentary && <p className="text-sm font-bold" dir="ltr">0.00 SAR</p>}
                </div>
              )}
              <p data-no-translate className="text-xs text-muted-foreground">{pick(invoiceLanguage,
                previewComplimentary ? "عند التأكيد يُعتمد الإعلان وتصدر فاتورة بقيمة 0 SAR توثق التفعيل المجاني." : "عند التأكيد يُعتمد الإعلان وتُصدر فاتورة بانتظار السداد بالمبلغ النهائي بعد الخصم.",
                previewComplimentary ? "Confirmation schedules the ad with a 0 SAR complimentary invoice." : "Confirmation approves the ad and issues a pending invoice for the final discounted amount.")}</p>
              <div className="flex gap-3 pt-1">
                <button
                  onClick={() => {
                    handleCreateInvoice(previewAd.id, previewAd.restaurantId, Number(previewAdAmount) || 0, previewAd.title, true);
                  }}
                  disabled={previewAd.status === "active" || (!previewComplimentary && !previewDiscount.valid) || updateAd.isPending || createInvoice.isPending}
                  className="flex-1 h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                >
                  <CheckCircle className="h-4 w-4" /> موافقة وإصدار فاتورة
                </button>
                <button
                  onClick={() => setPreviewAd(null)}
                  className="flex-1 h-11 rounded-xl border-2 font-bold text-sm hover:bg-muted transition-colors"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Invoice confirm dialog (from table "فاتورة" button) */}
      {invoiceDialog && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200" dir={invoiceLanguage === "en" ? "ltr" : "rtl"}>
          <div className="bg-background rounded-[1.5rem] border shadow-2xl max-w-sm w-full p-6 space-y-5 animate-in zoom-in-95 duration-200">
            <div className="flex items-start justify-between gap-3">
              <h3 className="font-black text-lg">إصدار فاتورة إعلان</h3>
              <button onClick={() => setInvoiceDialog(null)} className="h-8 w-8 rounded-xl bg-muted hover:bg-muted/80 flex items-center justify-center shrink-0">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p {...noTranslate} className="text-sm text-muted-foreground">{localized(invoiceDialog.title, invoiceDialog.titleEn, invoiceLanguage)}</p>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-muted-foreground">{pick(invoiceLanguage, `المبلغ (${platformCurrency})`, `Amount (${platformCurrency})`)}</label>
              <div className="flex items-center gap-2 border-2 rounded-xl px-4 h-12 focus-within:border-primary transition-colors">
                <input
                  type="text" inputMode="decimal" lang="en"
                  min="1"
                  max="1000000"
                  value={invoiceDialog.amount}
                  onChange={(e) => setInvoiceDialog((d) => d ? { ...d, amount: e.target.value } : d)}
                  className="flex-1 bg-transparent text-xl font-black outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  placeholder="0"
                  autoFocus
                />
                <span className="text-sm text-muted-foreground">{platformCurrency}</span>
              </div>
              {defaultAdPrice && (
                <p className="text-xs text-amber-600 font-medium">
                  السعر الافتراضي: {usd(defaultAdPrice, platformCurrency)}
                  {invoiceDialog.amount !== defaultAdPrice && (
                    <button onClick={() => setInvoiceDialog((d) => d ? { ...d, amount: defaultAdPrice } : d)} className="mr-2 underline">إعادة تعيين</button>
                  )}
                </p>
              )}
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => handleCreateInvoice(invoiceDialog.adId, invoiceDialog.restaurantId, Number(invoiceDialog.amount) || 0, invoiceDialog.title)}
                disabled={createInvoice.isPending || !Number.isFinite(Number(invoiceDialog.amount)) || Number(invoiceDialog.amount) <= 0}
                className="flex-1 h-11 rounded-xl bg-primary text-primary-foreground font-black text-sm flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-60 transition-opacity"
              >
                <FileText className="h-4 w-4" />
                {createInvoice.isPending ? "جاري الإصدار..." : "إصدار الفاتورة"}
              </button>
              <button
                onClick={() => setInvoiceDialog(null)}
                className="h-11 px-5 rounded-xl border-2 font-bold text-sm hover:bg-muted transition-colors"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
      
      {/* ── Staff Tab ── */}
      {tab === "staff" && <StaffTab />}

      {/* ── Owner Accounts Tab ── */}
      {tab === "owners" && <OwnerAccountsTab key={ownersTabKey} initialFilter={ownersInitialFilter} pendingTotal={pendingOwnerApprovals} pendingTotalError={overviewIsError} onReviewRegistration={me.role === "super_admin" ? (agreementId) => { setReviewAgreementId(agreementId); setTab("company"); } : undefined} createdSince={ownerCreatedSince} onOpenArchive={canAccessStaff ? () => setTab("archive") : undefined} onArchiveRestaurant={canAccessStaff ? handleDeleteRestaurant : undefined} onDeleteArchivedRestaurant={canAccessStaff ? (id, name) => { setPermanentDeleteId(id); setPermanentDeleteName(name); } : undefined} onViewOwnerRestaurants={(ownerName) => { setRestaurantSearch(ownerName); setTab("restaurants"); }} />}

      {/* ── Cities Tab ── */}
      {tab === "cities" && <div className="space-y-6">{me.role === "super_admin" && <AdminVisitorCurrencies />}<CitiesTab /></div>}

      {/* ── Company Settings & Agreements Tab ── */}
      {tab === "company" && me.role === "super_admin" && (
        <CompanySettingsAndAgreementsTab
          defaultCurrency={platformCurrency}
          restaurants={overview.restaurants.map((restaurant) => ({ id: restaurant.id, name: restaurant.name }))}
          selectedAgreementId={reviewAgreementId}
          onSelectedAgreementHandled={() => setReviewAgreementId(null)}
        />
      )}

      {/* ── Audit Tab ── */}
      {tab === "audit" && <AuditTab />}

      {printInvoice && <PrintableInvoice invoice={printInvoice} onClose={() => setPrintInvoice(null)} />}
      {discountTarget && me.role === "super_admin" && (
        <InvoiceDiscountEditor key={`${discountTarget.type}-${discountTarget.id}`} invoice={discountTarget} lang={invoiceLanguage}
          onClose={() => setDiscountTarget(null)} onSaved={(saved) => {
            const target = discountTarget;
            if (!target) return;
            queryClient.setQueriesData<Array<{ id: number; amount: number; discount?: InvoiceDiscount }>>({
              queryKey: target.type === "ad" ? getListAdInvoicesQueryKey() : getListSubscriptionInvoicesQueryKey(),
            }, rows => rows?.map(invoice => invoice.id === target.id ? { ...invoice, amount: saved.amount, discount: saved.discount } : invoice));
            invalidateAll();
            if (adminDetailId !== null) void queryClient.invalidateQueries({ queryKey: ["admin-full", adminDetailId] });
            setDiscountTarget(null);
            toast({ title: pick(invoiceLanguage, "تم تحديث خصم الفاتورة", "Invoice discount updated") });
          }} />
      )}

      {/* ── Create Restaurant Dialog ── */}
      {showCreateRestaurant && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/60 backdrop-blur-sm" dir="rtl">
          <div className="relative w-full max-w-lg bg-background rounded-t-[2rem] md:rounded-[2rem] shadow-2xl flex flex-col max-h-[96dvh] md:max-h-[90vh]">
            <div className="flex items-center gap-3 px-5 py-4 border-b shrink-0">
              <Plus className="h-5 w-5 text-primary" />
              <h2 className="font-black text-base flex-1">إضافة منشأة جديدة</h2>
              <button onClick={() => setShowCreateRestaurant(false)} className="w-9 h-9 rounded-full bg-muted flex items-center justify-center hover:bg-muted/80 transition-colors shrink-0"><X className="h-4 w-4" /></button>
            </div>
            <div className="overflow-y-auto flex-1 p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-muted-foreground mb-1 block">النوع</label>
                  <select value={createRestaurantForm.kind} onChange={e => setCreateRestaurantForm(f => ({ ...f, kind: e.target.value as "restaurant" | "cafe" }))} className="w-full h-10 rounded-xl border px-3 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-primary/30">
                    <option value="restaurant">مطعم</option>
                    <option value="cafe">كفيه</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="text-xs font-bold text-muted-foreground mb-1 block">حالة الاعتماد</label>
                <select value={createRestaurantForm.approvalStatus ?? "approved"} onChange={e => setCreateRestaurantForm(f => ({ ...f, approvalStatus: e.target.value as "approved" | "pending" | "draft" | "rejected" | "hidden" }))} className="w-full h-10 rounded-xl border px-3 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-primary/30">
                  <option value="approved">معتمد</option>
                  <option value="pending">معلق</option>
                  <option value="draft">مسودة</option>
                  <option value="rejected">مرفوض</option>
                  <option value="hidden">مخفي</option>
                </select>
              </div>
              {[
                { key: "name", label: "اسم المنشأة *", placeholder: "مطعم الأصيل", type: "text" },
                { key: "phone", label: "رقم الجوال *", placeholder: "05XXXXXXXX", type: "text" },
                { key: "email", label: "البريد الإلكتروني", placeholder: "info@example.com", type: "email" },
                { key: "logoUrl", label: "رابط الشعار *", placeholder: "https://...", type: "url" },
                { key: "googleMapsUrl", label: "رابط خرائط جوجل *", placeholder: "https://maps.google.com/...", type: "url" },
              ].map(({ key, label, placeholder, type }) => (
                <div key={key}>
                  <label className="text-xs font-bold text-muted-foreground mb-1 block">{label}</label>
                  <input type={type} value={(createRestaurantForm as Record<string, string>)[key]} onChange={e => setCreateRestaurantForm(f => ({ ...f, [key]: e.target.value }))} placeholder={placeholder} className="w-full h-10 rounded-xl border px-3 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-primary/30" />
                </div>
              ))}
              <div>
                <label className="text-xs font-bold text-muted-foreground mb-1 block">المدينة *</label>
                <select value={createRestaurantForm.cityId} onChange={e => setCreateRestaurantForm(f => ({ ...f, cityId: e.target.value }))} className="w-full h-10 rounded-xl border px-3 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-primary/30">
                  <option value="">اختر مدينة</option>
                  {(cities ?? []).map(c => <option key={c.id} value={c.id}>{c.nameAr}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-muted-foreground mb-1 block">نوع المطبخ</label>
                <select value={createRestaurantForm.cuisineType} onChange={e => setCreateRestaurantForm(f => ({ ...f, cuisineType: e.target.value }))} className="w-full h-10 rounded-xl border px-3 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-primary/30">
                  <option value="">اختر نوع المطبخ</option>
                  {["عالمي","سعودي","إماراتي","كويتي","قطري","بحريني","عُماني","سوري","لبناني","أردني","فلسطيني","عراقي","يمني","مصري","مغربي","تونسي","جزائري","ليبي","سوداني","صومالي","تركي","إيراني","أفغاني","هندي","باكستاني","بنغلاديشي","سريلانكي","نيبالي","آسيوي","صيني","ياباني","كوري","تايلندي","فيتنامي","إندونيسي","ماليزي","فلبيني","سنغافوري","منغولي","أوزبكي","إيطالي","فرنسي","إسباني","يوناني","بريطاني","ألماني","روسي","برتغالي","هولندي","سويسري","بولندي","أوكراني","صربي","بلجيكي","أمريكي","مكسيكي","برازيلي","أرجنتيني","كولومبي","بيروفي","كاريبي","كندي","إثيوبي","نيجيري","كيني","جنوب أفريقي","غاني","أسترالي","نيوزيلندي","مأكولات بحرية","مشويات","بيتزا","برجر","ستيك","سوشي","حلويات","معجنات","قهوة مختصة","فطور","نباتي","صحي"].map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-muted-foreground mb-1 block">وصف المنشأة *</label>
                <textarea value={createRestaurantForm.summary} onChange={e => setCreateRestaurantForm(f => ({ ...f, summary: e.target.value.slice(0, 500) }))} placeholder="وصف مختصر عن المنشأة..." rows={3} maxLength={500} className="w-full rounded-xl border px-3 py-2 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none" />
                {createRestaurantForm.summary.length > 400 && <p className="text-[10px] text-muted-foreground text-left">{createRestaurantForm.summary.length}/500</p>}
              </div>
            </div>
            <div className="flex gap-3 px-5 py-4 border-t shrink-0">
              <button
                onClick={() => {
                  const f = createRestaurantForm;
                  if (!f.name.trim() || !f.cityId || !f.phone.trim() || !f.logoUrl.trim() || !f.googleMapsUrl.trim() || !f.summary.trim()) {
                    toast({ title: "يرجى تعبئة جميع الحقول المطلوبة (*)", variant: "destructive" }); return;
                  }
                  if (!f.logoUrl.startsWith("https://")) { toast({ title: "رابط الشعار يجب أن يبدأ بـ https://", variant: "destructive" }); return; }
                  if (!f.googleMapsUrl.startsWith("https://")) { toast({ title: "رابط الخريطة يجب أن يبدأ بـ https://", variant: "destructive" }); return; }
                  adminCreateRestaurant.mutate({ data: { cityId: Number(f.cityId), name: f.name.trim(), phone: f.phone.trim(), logoUrl: f.logoUrl.trim(), googleMapsUrl: f.googleMapsUrl.trim(), summary: f.summary.trim(), kind: f.kind, approvalStatus: f.approvalStatus, ...(f.cuisineType ? { cuisineType: f.cuisineType } : {}), ...(f.email ? { email: f.email.trim() } : {}) } }, {
                    onSuccess: () => { toast({ title: "✅ تمت إضافة المنشأة بنجاح" }); setShowCreateRestaurant(false); queryClient.invalidateQueries({ queryKey: getGetAdminOverviewQueryKey() }); queryClient.invalidateQueries({ queryKey: getListAdminRestaurantsQueryKey() }); },
                    onError: (err: Error) => { const isDup = err.message.includes("409") || err.message.toLowerCase().includes("duplicate") || err.message.toLowerCase().includes("email"); toast({ title: isDup ? "البريد الإلكتروني مسجل مسبقاً" : "خطأ في الإضافة", description: isDup ? "يوجد حساب آخر بنفس البريد الإلكتروني، جرّب بريداً آخر" : err.message, variant: "destructive" }); },
                  });
                }}
                disabled={adminCreateRestaurant.isPending}
                className="flex-1 h-10 bg-primary text-primary-foreground rounded-xl font-bold text-sm hover:bg-primary/90 transition-colors disabled:opacity-60"
              >
                {adminCreateRestaurant.isPending ? "جاري الإضافة…" : "إضافة المنشأة"}
              </button>
              <button onClick={() => setShowCreateRestaurant(false)} className="h-10 px-5 rounded-xl border font-bold text-sm hover:bg-muted/50 transition-colors">إلغاء</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminDashboard() {
  const { language } = useLanguage();
  const { data: me, error, isLoading: isMeLoading, isError: isMeError, refetch } = useGetAdminMe({
    query: { retry: false, networkMode: "always", queryKey: getGetAdminMeQueryKey() },
  });

  if (isMeLoading) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-muted/30">
        <div className="w-8 h-8 rounded-full border-4 border-primary/30 border-t-primary animate-spin" />
      </div>
    );
  }

  const status = (error as { status?: number } | null)?.status;
  const unauthorized = status === 401 || status === 403;
  if (isMeError && !unauthorized && !me) {
    return <div role="alert" className="p-6 text-center">
      <p>{language === "en" ? "Could not verify your session. Check your connection and retry." : "تعذر التحقق من الجلسة. تحقق من اتصالك وحاول مجددًا."}</p>
      <button type="button" className="mt-4 rounded-xl border px-4 py-3" onClick={() => void refetch()}>{language === "en" ? "Retry" : "إعادة المحاولة"}</button>
    </div>;
  }
  // Keep mounted forms when only a background session refresh failed.
  if (unauthorized || !me) {
    return <AdminLoginScreen onLoginSuccess={refetch} />;
  }

  return <AdminDashboardContent me={me} />;
}
