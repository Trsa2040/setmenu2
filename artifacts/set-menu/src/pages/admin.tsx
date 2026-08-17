import React from "react";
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
  useCreateSubscriptionInvoice,
  useUpdateSubscriptionInvoice,
  useDeleteSubscriptionInvoice,
  useListCities,
  useListAdminMessages,
  useSendAdminMessage,
  useListAdminInbox,
  useMarkInboxMessageRead,
  useResetRestaurantRating,
  getGetAdminOverviewQueryKey,
  getGetAdminRestaurantFullQueryKey,
  getListAdminAdsQueryKey,
  getListAdInvoicesQueryKey,
  getListSubscriptionInvoicesQueryKey,
  getGetArchivedRestaurantsQueryKey,
  getListAdminMessagesQueryKey,
  getListAdminInboxQueryKey,
  getGetAdminMeQueryKey,
  type AdminSessionInfo,
  type ApprovalStatus,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useState, useMemo, useEffect } from "react";
import { AdminLoginScreen, StaffTab, AuditTab, ChangePasswordModal, OwnerAccountsTab, CitiesTab } from "@/components/admin-extensions";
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
  Link,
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
  DollarSign,
  RefreshCw,
  Receipt,
} from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { ImageUploadButton } from "@/components/image-upload";

function RestaurantInvoicesTab({ restaurantId, restaurantName, adminRole }: { restaurantId: number; restaurantName: string; adminRole?: string }) {
  const canManageSub = ["super_admin", "finance_manager"].includes(adminRole || "");
  const { data: subInvoices, isLoading: subLoading } = useListSubscriptionInvoices({ restaurantId });
  const { data: adInvoices, isLoading: adLoading } = useListAdInvoices({ restaurantId });
  const SUB_STATUS: Record<string, string> = { pending: "معلقة", paid: "مدفوعة", cancelled: "ملغية" };
  const SUB_STATUS_COLOR: Record<string, string> = { pending: "text-amber-700 bg-amber-50 border-amber-200", paid: "text-green-700 bg-green-50 border-green-200", cancelled: "text-gray-500 bg-gray-50 border-gray-200" };
  const fmt = (d?: string | null) => d ? new Date(d).toLocaleDateString("ar-SA", { year: "numeric", month: "short", day: "numeric" }) : "—";
  return (
    <div className="p-5 space-y-6">
      <div>
        <h3 className="font-black text-sm mb-3 flex items-center gap-2"><Receipt className="h-4 w-4 text-primary" /> فواتير الاشتراك</h3>
        {subLoading ? <div className="text-xs text-muted-foreground">جاري التحميل…</div> : (
          (!subInvoices || subInvoices.length === 0)
            ? <p className="text-xs text-muted-foreground">لا توجد فواتير اشتراك لهذه المنشأة</p>
            : <div className="space-y-2">
                {subInvoices.map(inv => (
                  <div key={inv.id} className="flex items-center justify-between rounded-xl border p-3 text-xs gap-2">
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <span className="font-bold">SUB-{String(inv.id).padStart(4, "0")}</span>
                      <span className="text-muted-foreground">استحقاق: {fmt(inv.dueDate)}</span>
                      {inv.paidAt && <span className="text-muted-foreground">دفع: {fmt(inv.paidAt)}</span>}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-black text-sm">{inv.amount} ر.س</span>
                      <span className={`px-2 py-0.5 rounded-full border font-bold ${SUB_STATUS_COLOR[inv.status] ?? ""}`}>{SUB_STATUS[inv.status] ?? inv.status}</span>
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
                    <div key={inv.id} className="flex items-center justify-between rounded-xl border p-3 text-xs gap-2">
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <span className="font-bold">AD-{String(inv.id).padStart(4, "0")}</span>
                        <span className="text-muted-foreground truncate max-w-[160px]">{inv.adTitle ?? "—"}</span>
                        <span className="text-muted-foreground">استحقاق: {fmt(inv.dueDate)}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-black text-sm">{inv.amount} ر.س</span>
                        <span className={`px-2 py-0.5 rounded-full border font-bold ${SUB_STATUS_COLOR[inv.status] ?? ""}`}>{SUB_STATUS[inv.status] ?? inv.status}</span>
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

type SubInvoice = { id: number; restaurantId: number; restaurantName: string; amount: number; status: string; dueDate: string; paidAt: string | null; notes: string | null; createdAt: string };

type InvoicePDFData = {
  id: number;
  restaurantId: number;
  restaurantName: string;
  amount: number;
  status: string;
  dueDate: string | Date;
  paidAt?: string | null;
  notes?: string | null;
  createdAt: string;
  type: "AD" | "SUB";
};

function buildInvoiceHTML(invoice: InvoicePDFData): string {
  const prefix = invoice.type === "AD" ? "AD" : "SUB";
  const invoiceNo = `${prefix}-${String(invoice.id).padStart(4, "0")}`;
  const fmt = (d: string | Date) =>
    new Date(d).toLocaleDateString("ar-SA", { year: "numeric", month: "long", day: "numeric" });
  const statusLabel =
    invoice.status === "paid" ? "مدفوعة" : invoice.status === "cancelled" ? "ملغاة" : "معلقة";
  const statusBg =
    invoice.status === "paid" ? "#d1fae5" : invoice.status === "cancelled" ? "#f1f5f9" : "#fef3c7";
  const statusClr =
    invoice.status === "paid" ? "#059669" : invoice.status === "cancelled" ? "#6b7280" : "#d97706";
  const desc = invoice.notes || (invoice.type === "AD" ? "فاتورة إعلان" : "اشتراك في منصة سيت منيو");
  const amountStr = invoice.amount > 0 ? `${invoice.amount} ريال` : "—";
  const dates = [
    { label: "تاريخ الإصدار", val: fmt(invoice.createdAt) },
    { label: "تاريخ الاستحقاق", val: fmt(invoice.dueDate) },
    { label: "تاريخ الدفع", val: invoice.paidAt ? fmt(invoice.paidAt) : "—" },
  ];

  return `<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
<meta charset="UTF-8">
<title>فاتورة #${invoiceNo}</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:'Tahoma','Arial',sans-serif;direction:rtl;color:#1e293b;background:#fff;padding:32px}
  @media print{@page{margin:15mm;size:A4}body{padding:0}}
</style>
</head>
<body>
<div style="display:flex;justify-content:space-between;align-items:flex-start;padding-bottom:24px;border-bottom:2px solid #e2e8f0;margin-bottom:24px">
  <div>
    <p style="font-size:28px;font-weight:900;color:#f97316;margin:0">سيت منيو</p>
    <p style="font-size:11px;color:#94a3b8;margin-top:4px">Set Menu — منصة اكتشاف المطاعم والمقاهي</p>
  </div>
  <div style="text-align:left">
    <p style="font-size:11px;color:#94a3b8;margin:0">رقم الفاتورة</p>
    <p style="font-size:22px;font-weight:900;margin:4px 0">#${invoiceNo}</p>
    <span style="display:inline-block;padding:2px 12px;border-radius:999px;font-size:11px;font-weight:700;background:${statusBg};color:${statusClr}">${statusLabel}</span>
  </div>
</div>
<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;margin-bottom:24px">
  ${dates.map(({ label, val }) => `<div style="background:#f8fafc;border-radius:12px;padding:12px"><p style="font-size:11px;color:#94a3b8;margin:0 0 4px 0">${label}</p><p style="font-weight:700;font-size:13px;margin:0">${val}</p></div>`).join("")}
</div>
<div style="margin-bottom:24px">
  <p style="font-size:11px;font-weight:700;color:#94a3b8;margin:0 0 8px 0">إلى</p>
  <div style="background:#f8fafc;border-radius:12px;padding:16px">
    <p style="font-weight:900;font-size:18px;margin:0">${invoice.restaurantName}</p>
    <p style="font-size:13px;color:#94a3b8;margin:4px 0 0 0">رقم الحساب: #RST-${String(invoice.restaurantId).padStart(4, "0")}</p>
  </div>
</div>
<table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:24px">
  <thead><tr style="border-bottom:2px solid #e2e8f0">
    <th style="text-align:right;font-weight:700;color:#94a3b8;padding-bottom:8px;font-size:11px">الوصف</th>
    <th style="text-align:left;font-weight:700;color:#94a3b8;padding-bottom:8px;font-size:11px">المبلغ</th>
  </tr></thead>
  <tbody><tr style="border-bottom:1px solid #e2e8f0">
    <td style="padding:16px 0;line-height:1.6">${desc}</td>
    <td style="padding:16px 0;text-align:left;font-weight:900;white-space:nowrap">${amountStr}</td>
  </tr></tbody>
</table>
<div style="display:flex;justify-content:flex-end;margin-bottom:24px">
  <div style="background:#fff7ed;border-radius:12px;padding:16px 24px;min-width:200px">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:32px">
      <span style="font-weight:700;font-size:13px">الإجمالي</span>
      <span style="font-size:20px;font-weight:900;color:#f97316">${amountStr}</span>
    </div>
  </div>
</div>
<div style="border-top:1px solid #e2e8f0;padding-top:20px;text-align:center;font-size:11px;color:#94a3b8">
  <p style="font-weight:700;color:#1e293b;margin:0 0 4px 0">سيت منيو — Set Menu</p>
  <p style="margin:0 0 4px 0">منصة اكتشاف المطاعم والمقاهي في المملكة العربية السعودية</p>
  <p style="font-size:10px;color:#cbd5e1;margin:0">هذه الفاتورة صادرة إلكترونياً ولا تحتاج إلى توقيع</p>
</div>
</body></html>`;
}

function openInvoicePrintWindow(invoice: InvoicePDFData) {
  const html = buildInvoiceHTML(invoice);
  const win = window.open("", "_blank", "width=820,height=960");
  if (!win) return;
  win.document.write(html);
  win.document.close();
  // Wait for content to render, then open print dialog (user saves as PDF)
  const doPrint = () => { win.focus(); win.print(); };
  win.onload = doPrint;
  setTimeout(doPrint, 600);
}

function PrintableInvoice({ invoice, onClose }: { invoice: SubInvoice; onClose: () => void }) {
  const invoiceNo = `SUB-${String(invoice.id).padStart(4, "0")}`;
  const statusLabel = invoice.status === "paid" ? "مدفوعة" : invoice.status === "cancelled" ? "ملغاة" : "معلقة";
  const statusColor = invoice.status === "paid" ? "#059669" : invoice.status === "cancelled" ? "#6b7280" : "#d97706";
  const fmt = (d: string) => new Date(d).toLocaleDateString("ar-SA", { year: "numeric", month: "long", day: "numeric" });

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
                  restaurantName: invoice.restaurantName,
                  amount: invoice.amount,
                  status: invoice.status,
                  dueDate: invoice.dueDate,
                  paidAt: invoice.paidAt,
                  notes: invoice.notes,
                  createdAt: invoice.createdAt,
                  type: "SUB",
                })}
                className="h-9 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-black flex items-center gap-2 transition-colors"
              >
                <Download className="w-4 h-4" /> حفظ PDF
              </button>
              <button onClick={() => window.print()} className="h-9 px-4 bg-primary text-primary-foreground rounded-xl text-sm font-black hover:opacity-90 flex items-center gap-2">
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
            <div className="flex justify-between items-start pb-6 border-b-2">
              <div>
                <p className="text-3xl font-black text-primary tracking-tight">سيت منيو</p>
                <p className="text-xs text-muted-foreground mt-1">Set Menu — منصة اكتشاف المطاعم والمقاهي</p>
              </div>
              <div className="text-left">
                <p className="text-xs text-muted-foreground">رقم الفاتورة</p>
                <p className="text-2xl font-black">#{invoiceNo}</p>
                <span className="inline-block mt-1 px-3 py-0.5 rounded-full text-xs font-black" style={{ background: `${statusColor}18`, color: statusColor }}>{statusLabel}</span>
              </div>
            </div>

            {/* dates */}
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: "تاريخ الإصدار", val: fmt(invoice.createdAt) },
                { label: "تاريخ الاستحقاق", val: fmt(invoice.dueDate) },
                { label: "تاريخ الدفع", val: invoice.paidAt ? fmt(invoice.paidAt) : "—" },
              ].map(({ label, val }) => (
                <div key={label} className="bg-muted/30 rounded-xl p-3">
                  <p className="text-xs text-muted-foreground mb-1">{label}</p>
                  <p className="font-bold text-sm">{val}</p>
                </div>
              ))}
            </div>

            {/* bill to */}
            <div>
              <p className="text-xs font-bold text-muted-foreground mb-2">إلى</p>
              <div className="bg-muted/20 rounded-xl p-4">
                <p className="font-black text-lg">{invoice.restaurantName}</p>
                <p className="text-sm text-muted-foreground">رقم الحساب: #RST-{String(invoice.restaurantId).padStart(4, "0")}</p>
              </div>
            </div>

            {/* line items */}
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b-2">
                  <th className="text-right font-bold text-muted-foreground pb-2 text-xs">الوصف</th>
                  <th className="text-left font-bold text-muted-foreground pb-2 text-xs">المبلغ</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b">
                  <td className="py-4 leading-relaxed text-sm max-w-xs">{invoice.notes || "اشتراك في منصة سيت منيو"}</td>
                  <td className="py-4 text-left font-black whitespace-nowrap">{invoice.amount > 0 ? `${invoice.amount} ريال` : "—"}</td>
                </tr>
              </tbody>
            </table>

            {/* total */}
            <div className="flex justify-end">
              <div className="bg-primary/5 rounded-xl px-6 py-4 min-w-52">
                <div className="flex justify-between items-center gap-8">
                  <span className="font-bold text-sm">الإجمالي</span>
                  <span className="text-xl font-black text-primary">{invoice.amount > 0 ? `${invoice.amount} ريال` : "—"}</span>
                </div>
              </div>
            </div>

            {/* footer */}
            <div className="border-t pt-5 text-center text-xs text-muted-foreground space-y-1">
              <p className="font-bold text-foreground">سيت منيو — Set Menu</p>
              <p>منصة اكتشاف المطاعم والمقاهي في المملكة العربية السعودية</p>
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
                                    <span className="text-xs font-black text-primary whitespace-nowrap shrink-0">{pkg.price} ر</span>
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

function SubscriptionActivationControl({ onActivate, onEnd, isApproved }: { onActivate: () => void; onEnd: () => void; isApproved: boolean }) {
  return (
    <div className="space-y-2">
      {!isApproved && (
        <p className="text-xs text-amber-600 font-bold bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          لا يمكن تفعيل الاشتراك إلا بعد نشر المنشأة
        </p>
      )}
      <div className="flex gap-2">
        <button
          onClick={onActivate}
          disabled={!isApproved}
          className="flex-1 h-10 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black transition-colors disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-emerald-600"
        >
          ✅ تفعيل (حتى نهاية الشهر)
        </button>
        <button
          onClick={onEnd}
          className="flex-1 h-10 bg-red-500 hover:bg-red-600 text-white rounded-xl text-xs font-black transition-colors"
        >
          ❌ إنهاء الاشتراك
        </button>
      </div>
    </div>
  );
}

function CompactSubscriptionControl({ onActivate, onEnd, isApproved }: { onActivate: () => void; onEnd: () => void; isApproved: boolean }) {
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1.5">
        <button
          onClick={onActivate}
          disabled={!isApproved}
          title={!isApproved ? "لا يمكن التفعيل إلا بعد النشر" : "تفعيل حتى نهاية الشهر الحالي"}
          className="h-9 px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black transition-colors whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-emerald-600"
        >
          تفعيل
        </button>
        <button
          onClick={onEnd}
          className="h-9 px-2.5 bg-red-500 hover:bg-red-600 text-white rounded-xl text-xs font-black transition-colors whitespace-nowrap"
        >
          إنهاء
        </button>
      </div>
      {!isApproved && (
        <p className="text-[10px] text-amber-600 font-bold">التفعيل متاح بعد النشر فقط</p>
      )}
    </div>
  );
}

function InfoRow({ icon: Icon, label, value, href }: { icon: React.ElementType; label: string; value?: string | null; href?: string }) {
  if (!value) return null;
  return (
    <div className="flex items-start gap-3 py-2.5 border-b last:border-0">
      <div className="w-8 h-8 rounded-lg bg-primary/8 flex items-center justify-center shrink-0 mt-0.5">
        <Icon className="h-4 w-4 text-primary" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs text-muted-foreground mb-0.5">{label}</p>
        {href
          ? <a href={href} target="_blank" rel="noopener noreferrer" className="text-sm font-bold text-primary underline underline-offset-2 break-all">{value}</a>
          : <p className="text-sm font-bold break-all">{value}</p>}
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

function AdminRestaurantDetailPanel({
  restaurantId,
  onClose,
  onApprovalChange,
  onSubscriptionChange,
  adminRole,
}: {
  restaurantId: number;
  onClose: () => void;
  onApprovalChange: (id: number, status: string, reason?: string) => void;
  onSubscriptionChange: (id: number, status: "active" | "expired") => void;
  adminRole?: string;
}) {
  const { data: r, isLoading } = useGetAdminRestaurantFull(restaurantId, {
    query: { enabled: !!restaurantId, queryKey: ["admin-full", restaurantId] },
  });
  const [detailTab, setDetailTab] = useState<DetailTab>("overview");
  const [rejectReason, setRejectReason] = useState("");
  const [showRejectField, setShowRejectField] = useState(false);
  const [adminNotesText, setAdminNotesText] = useState<string>("");
  const [notesSaved, setNotesSaved] = useState(false);
  const updateNotes = useUpdateRestaurantAdminNotes();

  // Sync adminNotes from fetched data
  React.useEffect(() => {
    if (r?.adminNotes !== undefined) setAdminNotesText(r.adminNotes ?? "");
  }, [r?.adminNotes]);

  const kindLabel = r?.kind === "cafe" ? "مقهى" : "مطعم";
  const venueLabel = r?.venueType === "hotel" ? "فندقي" : "مستقل";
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
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/60 backdrop-blur-sm" dir="rtl">
      <div className="relative w-full max-w-2xl bg-background rounded-t-[2rem] md:rounded-[2rem] shadow-2xl flex flex-col max-h-[96dvh] md:max-h-[90vh]">

        {/* Header */}
        <div className="flex items-center gap-3 px-5 py-4 border-b shrink-0">
          {r?.logoUrl
            ? <img src={r.logoUrl} alt="" className="w-10 h-10 rounded-xl object-cover border border-border" />
            : <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center font-black text-primary text-lg">{r?.name?.charAt(0) ?? "?"}</div>}
          <div className="flex-1 min-w-0">
            <h2 className="font-black text-base leading-tight truncate">{isLoading ? "جاري التحميل…" : (r?.name ?? "—")}</h2>
            {r && <p className="text-xs text-muted-foreground">{kindLabel} · {r.cityNameAr}</p>}
          </div>
          <button onClick={onClose} className="w-9 h-9 rounded-full bg-muted flex items-center justify-center hover:bg-muted/80 transition-colors shrink-0">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tab bar */}
        <div className="flex border-b shrink-0 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
          {tabs.map(t => (
            <button
              key={t.id}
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
                  {kindLabel} · {venueLabel}
                </span>
              </div>

              {/* Basic info */}
              <div className="bg-muted/30 rounded-2xl p-4">
                <h3 className="font-black text-sm mb-3 flex items-center gap-2"><Building2 className="h-4 w-4 text-primary" /> البيانات الأساسية</h3>
                <InfoRow icon={Hash}      label="رقم المنشأة (ID)"     value={String(r.id)} />
                <InfoRow icon={Building2} label="الاسم التجاري"        value={r.name} />
                <InfoRow icon={MapPin}    label="المدينة"               value={r.cityNameAr} />
                <InfoRow icon={Info}      label="النوع"                 value={`${kindLabel} · ${venueLabel}`} />
                <InfoRow icon={Star}      label="نوع المطبخ"            value={r.cuisineType ?? undefined} />
                <InfoRow icon={FileText}  label="نبذة"                  value={r.summary} />
                <InfoRow icon={Phone}     label="رقم الجوال"           value={r.phone} href={`tel:${r.phone}`} />
                <InfoRow icon={User}      label="البريد الإلكتروني"    value={r.email ?? undefined} href={r.email ? `mailto:${r.email}` : undefined} />
                <InfoRow icon={Globe}     label="رابط الموقع على الخريطة" value={r.googleMapsUrl} href={r.googleMapsUrl} />
                <InfoRow icon={Star}      label="التقييم"               value={`${parseFloat(r.rating).toFixed(1)} ⭐ (${r.ratingCount} تقييم)`} />
                {isSuperAdmin && <RatingResetButton restaurantId={r.id} restaurantName={r.name} />}
                <InfoRow icon={Calendar}  label="تاريخ التسجيل"         value={new Date(r.createdAt).toLocaleDateString("ar-SA", { year: "numeric", month: "long", day: "numeric" })} />
                <InfoRow icon={Calendar}  label="انتهاء الاشتراك"       value={new Date(r.subscriptionEndsAt).toLocaleDateString("ar-SA", { year: "numeric", month: "long", day: "numeric" })} />
              </div>

              {/* Owner account info */}
              {r.owner && (
                <div className="bg-muted/30 rounded-2xl p-4">
                  <h3 className="font-black text-sm mb-3 flex items-center gap-2"><User className="h-4 w-4 text-primary" /> حساب المالك</h3>
                  <InfoRow icon={User}    label="الاسم"             value={r.owner.name} />
                  <InfoRow icon={User}    label="البريد الإلكتروني" value={r.owner.email} href={`mailto:${r.owner.email}`} />
                  {r.owner.phone && <InfoRow icon={Phone} label="رقم الجوال" value={r.owner.phone} href={`tel:${r.owner.phone}`} />}
                  <InfoRow icon={Info}    label="حالة الحساب"       value={r.owner.isActive ? "نشط ✅" : "معطّل ❌"} />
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
                  <p className="text-xs font-bold text-muted-foreground mb-2">صورة السجل التجاري</p>
                  {r.commercialRegImageUrl ? (
                    <div>
                      <a href={r.commercialRegImageUrl} target="_blank" rel="noopener noreferrer">
                        <img src={r.commercialRegImageUrl} alt="صورة السجل التجاري" className="w-full max-h-48 object-contain rounded-xl border bg-white" />
                      </a>
                      <a href={r.commercialRegImageUrl} target="_blank" rel="noopener noreferrer"
                        className="mt-2 flex items-center gap-1.5 text-xs text-primary font-bold underline underline-offset-2">
                        <Link className="h-3.5 w-3.5" /> فتح صورة السجل التجاري في تبويب جديد
                      </a>
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">لم يتم رفع صورة السجل التجاري</p>
                  )}
                </div>
                <div className="mt-4">
                  <p className="text-xs font-bold text-muted-foreground mb-2">صورة رخصة المحل</p>
                  {r.shopLicenseImageUrl ? (
                    <div>
                      <a href={r.shopLicenseImageUrl} target="_blank" rel="noopener noreferrer">
                        <img src={r.shopLicenseImageUrl} alt="صورة رخصة المحل" className="w-full max-h-48 object-contain rounded-xl border bg-white" />
                      </a>
                      <a href={r.shopLicenseImageUrl} target="_blank" rel="noopener noreferrer"
                        className="mt-2 flex items-center gap-1.5 text-xs text-primary font-bold underline underline-offset-2">
                        <Link className="h-3.5 w-3.5" /> فتح صورة رخصة المحل في تبويب جديد
                      </a>
                    </div>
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
              <div className="bg-muted/30 rounded-2xl p-4">
                <h3 className="font-black text-sm mb-4 flex items-center gap-2"><UtensilsCrossed className="h-4 w-4 text-primary" /> عروض الوجبات ({r.packages.length})</h3>
                {r.packages.length === 0
                  ? <p className="text-sm text-muted-foreground">لا توجد عروض مضافة</p>
                  : <div className="space-y-3">
                      {mealTypes.map(mt => {
                        const Icon = MEAL_ICONS[mt] ?? Sun;
                        const pkgs = r.packages.filter(p => p.mealType === mt);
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
                                        <span className="text-primary font-black text-sm shrink-0">{pkg.price} ر</span>
                                      </div>
                                      <p className="text-xs text-muted-foreground mt-0.5">{pkg.shortDescription}</p>
                                      <span className={cn("mt-1.5 inline-block text-xs font-bold px-2 py-0.5 rounded-full", pkg.isActive ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-gray-500")}>
                                        {pkg.isActive ? "نشط" : "معطّل"}
                                      </span>
                                    </div>
                                  </div>
                                ))}
                          </div>
                        );
                      })}
                    </div>}
              </div>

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
            <RestaurantInvoicesTab restaurantId={r.id} restaurantName={r.name} adminRole={adminRole} />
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
                </div>
              </div>

              {/* Approval control */}
              {canManageApproval && (
              <div className="bg-muted/30 rounded-2xl p-4">
                <h3 className="font-black text-sm mb-4 flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-primary" /> حالة الاعتماد</h3>
                <div className="flex flex-wrap gap-2">
                  {[
                    { v: "approved", label: "✅ اعتماد ونشر",   cls: "bg-emerald-600 hover:bg-emerald-700 text-white" },
                    { v: "pending",  label: "⏸ تعليق",          cls: "bg-amber-500 hover:bg-amber-600 text-white" },
                    { v: "hidden",   label: "🙈 إخفاء",          cls: "bg-slate-500 hover:bg-slate-600 text-white" },
                  ].map(opt => (
                    <button
                      key={opt.v}
                      onClick={() => { setShowRejectField(false); onApprovalChange(r.id, opt.v); }}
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

              {/* Subscription control */}
              {canManageSub && (
              <div className="bg-muted/30 rounded-2xl p-4">
                <h3 className="font-black text-sm mb-4 flex items-center gap-2"><Calendar className="h-4 w-4 text-primary" /> الاشتراك</h3>
                <div className="flex items-center justify-between bg-white rounded-xl p-3 border mb-3">
                  <div>
                    <p className="text-xs text-muted-foreground">الحالة</p>
                    <span className={cn("text-sm font-black",
                      r.approvalStatus === "pending" ? "text-amber-600" :
                      r.subscriptionStatus === "active" ? "text-emerald-600" : "text-red-600")}>
                      {r.approvalStatus === "pending" ? "معلق" : SUB_LABELS[r.subscriptionStatus]?.label}
                    </span>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">الانتهاء</p>
                    <p className="text-sm font-black">{new Date(r.subscriptionEndsAt).toLocaleDateString("ar-SA")}</p>
                  </div>
                </div>
                <SubscriptionActivationControl
                  onActivate={() => onSubscriptionChange(r.id, "active")}
                  onEnd={() => onSubscriptionChange(r.id, "expired")}
                  isApproved={r.approvalStatus === "approved"}
                />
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
                        { onSuccess: () => setNotesSaved(true) },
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

type AdminTab = "restaurants" | "cafes" | "ads" | "invoices" | "subscription-invoices" | "archive" | "messages" | "staff" | "owners" | "audit" | "cities";

function AdminDashboardContent({ me }: { me: AdminSessionInfo }) {
  const [tab, setTab] = useState<AdminTab>("restaurants");
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [showAdForm, setShowAdForm] = useState(false);
  const [previewId, setPreviewId] = useState<number | null>(null);
  const [adminDetailId, setAdminDetailId] = useState<number | null>(null);

  const [adForm, setAdForm] = useState({
    restaurantId: "",
    cityId: "",
    kind: "restaurant" as "restaurant" | "cafe",
    imageUrl: "",
    title: "",
    description: "",
    startDate: "",
    endDate: "",
    price: "",
  });

  const { data: overview, isLoading } = useGetAdminOverview();
  const { data: allAds, isLoading: adsLoading } = useListAdminAds();
  const { data: cities } = useListCities();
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
  const createSubscriptionInvoice = useCreateSubscriptionInvoice();
  const deleteSubscriptionInvoiceMutation = useDeleteSubscriptionInvoice();
  const { data: archivedRestaurants, isLoading: archivedLoading } = useGetArchivedRestaurants();
  const { data: adminMessages = [], refetch: refetchAdminMessages } = useListAdminMessages();
  const { data: adminInbox = [], refetch: refetchAdminInbox } = useListAdminInbox({
    query: { queryKey: getListAdminInboxQueryKey(), refetchInterval: 30_000, refetchOnWindowFocus: true },
  });
  const sendMessage = useSendAdminMessage();
  const markInboxRead = useMarkInboxMessageRead();

  const [restaurantSearch, setRestaurantSearch] = useState("");
  const [restaurantStatusFilter, setRestaurantStatusFilter] = useState<"all" | "pending" | "approved" | "rejected" | "hidden" | "draft">("all");
  const [expiryFilter, setExpiryFilter] = useState<"all" | "expiring30" | "expired">("all");
  const [subInvoiceFilter, setSubInvoiceFilter] = useState<"all" | "pending" | "paid" | "cancelled">("all");
  const [subInvoiceSearch, setSubInvoiceSearch] = useState("");
  const [adInvoiceFilter, setAdInvoiceFilter] = useState<"all" | "pending" | "paid" | "cancelled">("all");
  const [adInvoiceSearch, setAdInvoiceSearch] = useState("");

  // Invoice hooks — params are passed server-side so filtering is done on the DB, not client-side
  const { data: invoices, isLoading: invoicesLoading } = useListAdInvoices({
    ...(adInvoiceFilter !== "all" ? { status: adInvoiceFilter as "pending" | "paid" | "cancelled" } : {}),
    ...(adInvoiceSearch.trim() ? { search: adInvoiceSearch.trim() } : {}),
  });
  const { data: subscriptionInvoices, isLoading: subscriptionInvoicesLoading } = useListSubscriptionInvoices({
    ...(subInvoiceFilter !== "all" ? { status: subInvoiceFilter as "pending" | "paid" | "cancelled" } : {}),
    ...(subInvoiceSearch.trim() ? { search: subInvoiceSearch.trim() } : {}),
  });
  const [adPayConfirm, setAdPayConfirm] = useState<{ invoiceId: number; restaurantName: string; amount: number } | null>(null);
  const [adsListSearch, setAdsListSearch] = useState("");
  const [adsListFilter, setAdsListFilter] = useState<"all" | "active" | "paused" | "expired">("all");
  const [deleteAdConfirm, setDeleteAdConfirm] = useState<{ adId: number; title: string; restaurantName: string } | null>(null);
  const [messagesSearch, setMessagesSearch] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [confirmDeleteName, setConfirmDeleteName] = useState("");
  const [permanentDeleteId, setPermanentDeleteId] = useState<number | null>(null);
  const [restoreId, setRestoreId] = useState<number | null>(null);
  const [restoreName, setRestoreName] = useState("");
  const [subPayConfirm, setSubPayConfirm] = useState<{ invoiceId: number; restaurantName: string; days: number; amount: number } | null>(null);
  const [confirmDeleteInvoiceId, setConfirmDeleteInvoiceId] = useState<number | null>(null);
  const [confirmDeleteInvoiceType, setConfirmDeleteInvoiceType] = useState<"ad" | "sub">("ad");
  const [rejectDialog, setRejectDialog] = useState<{ restaurantId: number; restaurantName: string } | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [previewAd, setPreviewAd] = useState<NonNullable<typeof allAds>[number] | null>(null);
  const [permanentDeleteName, setPermanentDeleteName] = useState("");
  const [showSubscriptionInvoiceForm, setShowSubscriptionInvoiceForm] = useState(false);
  const [printInvoice, setPrintInvoice] = useState<SubInvoice | null>(null);
  const [defaultAdPrice, setDefaultAdPrice] = useState<string>(() => localStorage.getItem("adDefaultPrice") ?? "");
  const [defaultAdPriceInput, setDefaultAdPriceInput] = useState<string>(() => localStorage.getItem("adDefaultPrice") ?? "");
  const [subscriptionDailyRate, setSubscriptionDailyRate] = useState<string>(() => localStorage.getItem("subscriptionDailyRate") ?? "25");
  const [subscriptionDailyRateInput, setSubscriptionDailyRateInput] = useState<string>(() => localStorage.getItem("subscriptionDailyRate") ?? "25");
  const [invoiceDialog, setInvoiceDialog] = useState<{ adId: number; restaurantId: number; title: string; amount: string } | null>(null);
  const [previewAdAmount, setPreviewAdAmount] = useState<string>("");
  const [showMsgForm, setShowMsgForm] = useState(false);
  const [msgForm, setMsgForm] = useState({ restaurantId: "", subject: "", body: "" });
  const [msgTab, setMsgTab] = useState<"outbox" | "inbox">("inbox");
  const [selectedConvId, setSelectedConvId] = useState<number | null>(null);
  const inboxUnread = adminInbox.filter((m) => !m.isRead).length;

  // Per-account conversation data
  const accountList = useMemo(() => {
    const map = new Map<number, { id: number; name: string; unread: number; latestAt: string; latestPreview: string }>();
    const allR = overview?.restaurants ?? [];
    for (const r of allR) {
      map.set(r.id, { id: r.id, name: r.name, unread: 0, latestAt: "", latestPreview: "" });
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

  const convThread = useMemo(() => {
    if (selectedConvId === null) return [];
    type Msg = { id: number; from: "admin" | "owner"; subject: string; body: string; isRead: boolean; createdAt: string };
    const msgs: Msg[] = [
      ...adminMessages.filter((m) => m.restaurantId === selectedConvId).map((m) => ({ ...m, from: "admin" as const })),
      ...adminInbox.filter((m) => m.restaurantId === selectedConvId).map((m) => ({ ...m, from: "owner" as const })),
    ];
    return msgs.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }, [selectedConvId, adminMessages, adminInbox]);
  const [subscriptionInvoiceForm, setSubscriptionInvoiceForm] = useState({
    restaurantId: "",
    amount: "",
    dueDate: "",
    notes: "",
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: getGetAdminOverviewQueryKey() });
    queryClient.invalidateQueries({ queryKey: getListAdminAdsQueryKey() });
    queryClient.invalidateQueries({ queryKey: getListAdInvoicesQueryKey() });
    queryClient.invalidateQueries({ queryKey: getListSubscriptionInvoicesQueryKey() });
    queryClient.invalidateQueries({ queryKey: getGetArchivedRestaurantsQueryKey() });
    queryClient.invalidateQueries({ queryKey: getListAdminMessagesQueryKey() });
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
          queryClient.invalidateQueries({ queryKey: getGetArchivedRestaurantsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetAdminOverviewQueryKey() });
        },
        onError: () => toast({ variant: "destructive", title: "خطأ", description: "تعذّر الحذف النهائي" }),
      }
    );
  };

  const confirmDelete = () => {
    if (!confirmDeleteId) return;
    deleteRestaurant.mutate(
      { restaurantId: confirmDeleteId },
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

  const handleApproval = (id: number, status: string, rejectionReason?: string) => {
    updateApproval.mutate(
      { restaurantId: id, data: { approvalStatus: status as ApprovalStatus, rejectionReason: rejectionReason ?? null } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetAdminOverviewQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetAdminRestaurantFullQueryKey(id) });
          setPreviewId(null);
          toast({ title: status === "approved" ? "✅ تم القبول والاعتماد" : status === "rejected" ? "❌ تم الرفض وإرسال السبب" : "تم التحديث" });
        },
        onError: () => {
          toast({ variant: "destructive", title: "خطأ", description: "تعذّر تنفيذ العملية، يرجى المحاولة مرة أخرى" });
        },
      }
    );
  };

  const handleSubscription = (id: number, status: "active" | "expired") => {
    const now = new Date();
    const end = status === "active"
      ? new Date(now.getFullYear(), now.getMonth() + 1, 0)
      : now;
    updateSub.mutate(
      { restaurantId: id, data: { subscriptionStatus: status, subscriptionEndsAt: end.toISOString() } },
      {
        onSuccess: () => { queryClient.invalidateQueries({ queryKey: getGetAdminOverviewQueryKey() }); toast({ title: "تم التحديث" }); },
        onError: () => toast({ variant: "destructive", title: "خطأ", description: "تعذّر تحديث حالة الاشتراك" }),
      }
    );
  };

  const handleCreateAd = () => {
    const trimmedTitle = adForm.title.trim();
    const price = Number(adForm.price);
    const startTs = adForm.startDate ? new Date(adForm.startDate).getTime() : NaN;
    const endTs = adForm.endDate ? new Date(adForm.endDate).getTime() : NaN;

    if (!adForm.restaurantId || !adForm.cityId || !adForm.imageUrl || !trimmedTitle || !adForm.startDate || !adForm.endDate || !adForm.price) {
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
    createAd.mutate(
      {
        data: {
          restaurantId: Number(adForm.restaurantId),
          cityId: Number(adForm.cityId),
          kind: adForm.kind,
          imageUrl: adForm.imageUrl,
          title: trimmedTitle,
          description: adForm.description,
          startDate: new Date(adForm.startDate).toISOString(),
          endDate: new Date(adForm.endDate).toISOString(),
          price,
        },
      },
      {
        onSuccess: () => {
          invalidateAll();
          setShowAdForm(false);
          setAdForm({ restaurantId: "", cityId: "", kind: "restaurant", imageUrl: "", title: "", description: "", startDate: "", endDate: "", price: "" });
          toast({ title: "تم إنشاء الإعلان", description: "الإعلان نشط الآن" });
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
    setDeleteAdConfirm({ adId, title: ad?.title ?? "الإعلان", restaurantName: ad?.restaurantName ?? "" });
  };

  const confirmDeleteAd = () => {
    if (!deleteAdConfirm) return;
    deleteAd.mutate(
      { adId: deleteAdConfirm.adId },
      {
        onSuccess: () => { invalidateAll(); toast({ title: "تم حذف الإعلان" }); setDeleteAdConfirm(null); },
        onError: () => toast({ variant: "destructive", title: "خطأ", description: "تعذّر حذف الإعلان" }),
      }
    );
  };

  const handleInvoiceStatus = (invoiceId: number, status: "paid" | "cancelled") => {
    if (status === "paid") {
      const inv = (invoices ?? []).find((i) => i.id === invoiceId);
      setAdPayConfirm({ invoiceId, restaurantName: inv?.restaurantName ?? "المنشأة", amount: Number(inv?.amount ?? 0) });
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
      { invoiceId: adPayConfirm.invoiceId, data: { status: "paid" } },
      {
        onSuccess: () => {
          invalidateAll();
          toast({ title: `✅ تم تسجيل دفع الفاتورة — ${adPayConfirm.amount.toLocaleString("ar-SA")} ريال` });
          setAdPayConfirm(null);
        },
        onError: () => toast({ variant: "destructive", title: "خطأ", description: "تعذّر تسجيل الدفع" }),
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
          toast({ title: "تم حذف الفاتورة" });
          setConfirmDeleteInvoiceId(null);
        },
        onError: () => toast({ variant: "destructive", title: "خطأ", description: "تعذّر حذف الفاتورة" }),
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
          dueDate: due.toISOString(),
          notes: `فاتورة إعلان: ${title}`,
        },
      },
      {
        onSuccess: (created) => {
          if (markAsPaid && created?.id) {
            updateInvoice.mutate(
              { invoiceId: created.id, data: { status: "paid" } },
              {
                onSuccess: () => {
                  invalidateAll();
                  setInvoiceDialog(null);
                  toast({ title: "تم التفعيل وتسجيل الدفع" });
                  if (created) {
                    openInvoicePrintWindow({
                      id: created.id,
                      restaurantId: created.restaurantId,
                      restaurantName: created.restaurantName,
                      amount: created.amount,
                      status: "paid",
                      dueDate: created.dueDate,
                      paidAt: new Date().toISOString(),
                      notes: created.notes,
                      createdAt: created.createdAt,
                      type: "AD",
                    });
                  }
                },
              }
            );
          } else {
            invalidateAll();
            setInvoiceDialog(null);
            toast({ title: "تم إصدار الفاتورة" });
            if (created) {
              openInvoicePrintWindow({
                id: created.id,
                restaurantId: created.restaurantId,
                restaurantName: created.restaurantName,
                amount: created.amount,
                status: created.status,
                dueDate: created.dueDate,
                paidAt: created.paidAt ?? null,
                notes: created.notes,
                createdAt: created.createdAt,
                type: "AD",
              });
            }
          }
        },
      }
    );
  };

  const handleSubscriptionInvoiceStatus = (invoiceId: number, status: "paid" | "cancelled") => {
    const inv = (subscriptionInvoices ?? []).find((i) => i.id === invoiceId);
    const daysMatch = inv?.notes?.match(/(\d+)\s*يوم/);
    const days = daysMatch ? Number(daysMatch[1]) : 30;
    const amount = status === "paid" ? days * Number(subscriptionDailyRate || 25) : undefined;
    if (status === "paid") {
      setSubPayConfirm({ invoiceId, restaurantName: inv?.restaurantName ?? "المنشأة", days, amount: amount ?? 0 });
      return;
    }
    updateSubscriptionInvoice.mutate(
      { invoiceId, data: { status, ...(amount !== undefined ? { amount } : {}) } },
      { onSuccess: () => { invalidateAll(); toast({ title: "تم إلغاء الفاتورة" }); } }
    );
  };

  const confirmSubPay = () => {
    if (!subPayConfirm) return;
    const { invoiceId, days, amount } = subPayConfirm;
    updateSubscriptionInvoice.mutate(
      { invoiceId, data: { status: "paid", amount } },
      {
        onSuccess: () => {
          invalidateAll();
          toast({ title: `✅ تم تفعيل الاشتراك — ${days} يوم | ${amount.toLocaleString("ar-SA")} ريال` });
          setSubPayConfirm(null);
        },
        onError: () => toast({ variant: "destructive", title: "خطأ", description: "تعذّر تفعيل الاشتراك" }),
      }
    );
  };

  const handleCreateSubscriptionInvoice = () => {
    const restaurantId = Number(subscriptionInvoiceForm.restaurantId);
    const amount = Number(subscriptionInvoiceForm.amount);
    const dueTs = subscriptionInvoiceForm.dueDate ? new Date(subscriptionInvoiceForm.dueDate).getTime() : NaN;

    if (!restaurantId || !subscriptionInvoiceForm.dueDate) {
      toast({ title: "الرجاء تعبئة جميع الحقول المطلوبة", variant: "destructive" });
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      toast({ variant: "destructive", title: "مبلغ غير صالح", description: "يجب أن يكون المبلغ رقماً موجباً" });
      return;
    }
    if (!Number.isFinite(dueTs)) {
      toast({ variant: "destructive", title: "تاريخ غير صالح", description: "يرجى إدخال تاريخ استحقاق صحيح" });
      return;
    }
    createSubscriptionInvoice.mutate(
      {
        data: {
          restaurantId,
          amount,
          dueDate: new Date(subscriptionInvoiceForm.dueDate).toISOString(),
          notes: subscriptionInvoiceForm.notes,
        },
      },
      {
        onSuccess: () => {
          invalidateAll();
          toast({ title: "تم إصدار فاتورة الاشتراك" });
          setShowSubscriptionInvoiceForm(false);
          setSubscriptionInvoiceForm({ restaurantId: "", amount: "", dueDate: "", notes: "" });
        },
        onError: () => toast({ variant: "destructive", title: "خطأ", description: "تعذّر إصدار الفاتورة، يرجى المحاولة مرة أخرى" }),
      }
    );
  };

  const canAccessRestaurants = ["super_admin", "verifier", "support_agent"].includes(me.role);
  const canManageApproval = ["super_admin", "verifier"].includes(me.role);
  const canAccessSubscriptions = ["super_admin", "finance_manager"].includes(me.role);
  const canAccessAds = ["super_admin", "ads_specialist"].includes(me.role);
  const canAccessMessages = ["super_admin", "support_agent"].includes(me.role);
  const canAccessStaff = ["super_admin"].includes(me.role);

  const tabs = [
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
    ...(["super_admin"].includes(me.role) ? [
      { key: "archive" as const, label: "الأرشيف", icon: Archive },
    ] : []),
    ...(canAccessMessages ? [
      { key: "messages" as const, label: "المراسلات", icon: MessageSquare },
    ] : []),
    ...(canAccessStaff ? [
      { key: "staff" as const, label: "فريق العمل", icon: User },
      { key: "owners" as const, label: "الحسابات المشتركة", icon: User },
      { key: "cities" as const, label: "المدن", icon: MapPin },
    ] : []),
    { key: "audit" as const, label: "سجل الأنشطة", icon: ClipboardList },
  ];

  useEffect(() => {
    if (tab && !tabs.find(t => t.key === tab) && tabs.length > 0) {
      setTab(tabs[0].key);
    }
  }, [me.role, tab]);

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

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-20 md:pb-0">

      {showChangePassword && <ChangePasswordModal onClose={() => setShowChangePassword(false)} />}

      {/* Header */}
      <div className="relative overflow-hidden rounded-[2rem] bg-[linear-gradient(135deg,hsl(var(--primary)/0.15),hsl(var(--primary)/0.06)_40%,hsl(var(--background))_100%)] border shadow-[0_16px_50px_-25px_hsl(var(--primary)/0.4)] p-6 md:p-8">
        <div className="absolute -top-10 left-10 h-32 w-32 rounded-full bg-primary/10 blur-3xl" />
        <div className="relative flex justify-between items-start flex-col md:flex-row gap-6">
          <div className="space-y-1">
            <p className="text-sm text-muted-foreground font-medium">لوحة الإدارة المركزية</p>
            <h1 className="text-3xl font-black tracking-tight">إدارة المنشآت والإعلانات</h1>
            <p className="text-muted-foreground text-sm">نظرة شاملة على النظام والاشتراكات والإعلانات</p>
          </div>
          <div className="flex items-center gap-4 bg-white/50 backdrop-blur-sm px-5 py-3 rounded-2xl border border-white/20 shadow-sm">
            <div className="text-left flex flex-col items-end">
              <p className="font-black text-sm">{me.name}</p>
              <span className="text-xs font-bold text-primary mt-0.5">{ROLE_LABELS[me.role] || me.role}</span>
            </div>
            <div className="w-px h-10 bg-black/10 mx-1" />
            {(me.role === "super_admin" || me.role === "finance_manager") && (
              <div className="flex items-center gap-2">
                {me.role === "super_admin" && (
                  <a
                    href={`${import.meta.env.BASE_URL}api/admin/export/restaurants`}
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

      {/* KPI Cards */}
      {me.role === "super_admin" && (
      <div className="grid grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3">
        {([
          { label: "إجمالي المنشآت", value: overview.totalRestaurants, icon: Store, color: "bg-primary/10 text-primary", numColor: "", format: "number" },
          { label: "اشتراكات نشطة", value: overview.activeSubscriptions, icon: ShieldCheck, color: "bg-emerald-100 text-emerald-600", numColor: "text-emerald-600", format: "number" },
         { label: "اشتراكات منتهية/غير نشطة", value: overview.expiredOrInactiveSubscriptions ?? 0, icon: EyeOff, color: "bg-red-100 text-red-600", numColor: "text-red-600", format: "number" },
         { label: "منشآت محذوفة", value: overview.deletedRestaurants ?? 0, icon: Trash2, color: "bg-zinc-100 text-zinc-600", numColor: "text-zinc-500", format: "number" },
          { label: "إيرادات الاشتراكات", value: overview.totalSubscriptionRevenue ?? 0, icon: DollarSign, color: "bg-teal-100 text-teal-600", numColor: "text-teal-600", format: "currency" },
          { label: "إجمالي الزيارات", value: (overview as { totalVisitClicks?: number }).totalVisitClicks ?? 0, icon: Eye, color: "bg-violet-100 text-violet-600", numColor: "text-violet-600", format: "number" },
          { label: "نقرات التفاعل", value: overview.totalCallClicks + overview.totalLocationClicks, icon: Activity, color: "bg-blue-100 text-blue-600", numColor: "text-blue-600", format: "number" },
          { label: "طلبات معلقة", value: overview.pendingApprovals, icon: Calendar, color: "bg-amber-100 text-amber-600", numColor: "text-amber-600", format: "number" },
          { label: "إعلانات نشطة", value: overview.totalActiveAds, icon: Megaphone, color: "bg-rose-100 text-rose-600", numColor: "text-rose-600", format: "number" },
        ] as const).map((kpi) => {
          const Icon = kpi.icon;
          const displayValue = kpi.format === "currency"
            ? `${Number(kpi.value).toLocaleString("ar-SA")} ر.س`
            : Number(kpi.value).toLocaleString("ar-SA");
          return (
            <Card key={kpi.label} className="rounded-[1.5rem] border-border/60 shadow-sm bg-card/90 backdrop-blur">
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
        })}
      </div>
      )}

      {/* Signup Trend Chart */}
      {me.role === "super_admin" && overview.signupTrend && overview.signupTrend.length > 0 && (
        <Card className="rounded-[1.5rem] border-border/60 shadow-sm">
          <CardHeader className="pb-2 pt-4 px-5">
            <CardTitle className="text-sm font-black flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-primary" />
              التسجيلات — آخر 30 يوم
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4">
            <ResponsiveContainer width="100%" height={120}>
              <BarChart data={overview.signupTrend} margin={{ top: 4, right: 4, left: -28, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="day" tick={{ fontSize: 9, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false}
                  tickFormatter={(v: string) => v.slice(5)} />
                <YAxis tick={{ fontSize: 9, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{ borderRadius: "0.75rem", fontSize: "0.75rem", border: "1px solid var(--border)", background: "var(--background)" }}
                  labelFormatter={(v: string) => v}
                  formatter={(v: number) => [v, "منشآت جديدة"]}
                />
                <Bar dataKey="count" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} maxBarSize={24} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      {/* ── Pending Subscription Requests Banner ── */}
      {pendingSubRequests.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-amber-600 shrink-0" />
            <span className="font-black text-amber-800 text-sm">طلبات اشتراك معلقة ({pendingSubRequests.length})</span>
          </div>
          <div className="space-y-2">
            {pendingSubRequests.map((req) => {
              const daysMatch = req.notes?.match(/(\d+)\s*يوم/);
              const days = daysMatch ? Number(daysMatch[1]) : 30;
              const amount = days * Number(subscriptionDailyRate || 25);
              return (
                <div key={req.id} className="flex items-center justify-between gap-3 bg-white rounded-xl px-4 py-2.5 border border-amber-100">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-black text-sm text-foreground shrink-0">{req.restaurantName}</span>
                    <span className="text-xs text-amber-700 truncate">{req.notes || `${days} يوم`}</span>
                    <span className="text-xs text-muted-foreground shrink-0">{amount} ريال</span>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button
                      onClick={() => handleSubscriptionInvoiceStatus(req.id, "paid")}
                      disabled={updateSubscriptionInvoice.isPending}
                      className="h-7 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-black flex items-center gap-1 transition-colors disabled:opacity-50"
                    >
                      <CheckCircle className="h-3 w-3" /> موافقة وتفعيل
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

      {/* Tabs — scrollable row to fit 4 tabs */}
      <div className="flex gap-2 bg-muted/40 rounded-2xl p-1.5 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
        {tabs.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={cn(
              "relative shrink-0 flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl text-sm font-bold transition-all whitespace-nowrap",
              tab === key ? "bg-white shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Icon className="h-4 w-4" />
            {label}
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
            {key === "ads" && (() => { const n = (allAds ?? []).filter((a) => a.status === "paused").length; return n > 0 ? (
              <span className="absolute -top-1 -left-1 min-w-[18px] h-[18px] rounded-full bg-amber-500 text-white text-[10px] font-black flex items-center justify-center px-1 shadow">
                {n > 99 ? "99+" : n}
              </span>
            ) : null; })()}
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
            {key === "messages" && (overview.unreadMessages ?? inboxUnread) > 0 && (
              <span className="absolute -top-1 -left-1 min-w-[18px] h-[18px] rounded-full bg-red-500 text-white text-[10px] font-black flex items-center justify-center px-1 shadow">
                {(overview.unreadMessages ?? inboxUnread) > 99 ? "99+" : (overview.unreadMessages ?? inboxUnread)}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* ── SHARED TABLE: Restaurants and Cafes ── */}
      {(tab === "restaurants" || tab === "cafes") && (() => {
        const q = restaurantSearch.trim().toLowerCase();
        const byKind = overview.restaurants.filter((r) => tab === "restaurants" ? r.kind !== "cafe" : r.kind === "cafe");
        const byStatus = restaurantStatusFilter === "all" ? byKind : byKind.filter((r) => r.approvalStatus === restaurantStatusFilter);
        const byExpiry = expiryFilter === "all" ? byStatus : byStatus.filter((r) => {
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
        const rows = q
          ? byExpiry.filter((r) =>
              r.name.toLowerCase().includes(q) ||
              (r.cityNameAr ?? "").toLowerCase().includes(q) ||
              (r.email ?? "").toLowerCase().includes(q) ||
              (r.ownerName ?? "").toLowerCase().includes(q) ||
              (r.ownerEmail ?? "").toLowerCase().includes(q)
            )
          : byExpiry;
        const allRows = byKind;
        const emptyLabel = tab === "restaurants" ? "لا يوجد مطاعم حالياً" : "لا يوجد كفيهات حالياً";
        return (
          <Card className="rounded-[1.5rem] border-border/60 shadow-sm overflow-hidden">
            <CardHeader className="bg-muted/30 border-b px-6 py-4">
              <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between flex-wrap">
                <CardTitle className="font-black text-xl flex items-center gap-2">
                  <Store className="h-5 w-5 text-primary" />
                  {tab === "restaurants" ? "إدارة المطاعم" : "إدارة الكفيهات"}
                  <Badge variant="outline" className="rounded-full text-xs mr-2">{allRows.length}</Badge>
                  {rows.length !== allRows.length && (
                    <span className="text-xs font-normal text-muted-foreground">({rows.length} نتيجة)</span>
                  )}
                </CardTitle>
                <div className="flex gap-2 flex-wrap">
                  <select
                    value={restaurantStatusFilter}
                    onChange={(e) => setRestaurantStatusFilter(e.target.value as typeof restaurantStatusFilter)}
                    className="h-9 pr-3 pl-2 rounded-xl border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                    dir="rtl"
                  >
                    <option value="all">جميع الحالات</option>
                    <option value="pending">معلق</option>
                    <option value="approved">معتمد</option>
                    <option value="rejected">مرفوض</option>
                    <option value="hidden">مخفي</option>
                    <option value="draft">مسودة</option>
                  </select>
                  <select
                    value={expiryFilter}
                    onChange={(e) => setExpiryFilter(e.target.value as typeof expiryFilter)}
                    className="h-9 pr-3 pl-2 rounded-xl border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                    dir="rtl"
                  >
                    <option value="all">جميع الاشتراكات</option>
                    <option value="expiring30">تنتهي خلال 30 يوم</option>
                    <option value="expired">منتهية</option>
                  </select>
                  <div className="relative w-full sm:w-64">
                    <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                    <input
                      type="text"
                      placeholder="بحث باسم المنشأة أو المالك أو البريد..."
                      value={restaurantSearch}
                      onChange={(e) => setRestaurantSearch(e.target.value)}
                      className="w-full h-9 pr-9 pl-3 rounded-xl border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                      dir="rtl"
                    />
                  </div>
                </div>
              </div>
            </CardHeader>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/20">
                    <TableHead className="text-right font-bold">المنشأة</TableHead>
                    <TableHead className="text-right font-bold">المدينة</TableHead>
                    <TableHead className="text-right font-bold">{tab === "restaurants" ? "نوع المطبخ" : "النوع"}</TableHead>
                    <TableHead className="text-right font-bold">الظهور</TableHead>
                    <TableHead className="text-right font-bold">الاشتراك</TableHead>
                    <TableHead className="text-right font-bold">التفاعل</TableHead>
                    <TableHead className="text-right font-bold">إجراءات</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((restaurant) => (
                    <React.Fragment key={restaurant.id}>
                      <TableRow className={cn("hover:bg-muted/20 transition-colors", (() => {
                        if (restaurant.subscriptionStatus !== "active") return "";
                        const days = Math.ceil((new Date(restaurant.subscriptionEndsAt).getTime() - Date.now()) / 86_400_000);
                        return days < 0 ? "bg-red-50/40" : days <= 7 ? "bg-amber-50/40" : "";
                      })())}>
                        <TableCell className="font-bold whitespace-nowrap">
                          <div>
                            {restaurant.name}
                            {restaurant.email && (
                              <p className="text-xs text-muted-foreground font-normal mt-0.5">{restaurant.email}</p>
                            )}
                            {restaurant.ownerName && (
                              <p className="text-xs text-primary/70 font-normal mt-0.5 flex items-center gap-1">
                                <span className="opacity-60">👤</span>{restaurant.ownerName}
                              </p>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-muted-foreground">{restaurant.cityNameAr}</TableCell>
                        <TableCell className="whitespace-nowrap">
                          <Badge variant="outline" className="rounded-full text-xs">
                            {restaurant.kind === "cafe" ? "كفيه" : (restaurant.cuisineType || "مطعم")}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {restaurant.approvalStatus === "approved" && restaurant.subscriptionStatus === "active" ? (
                            <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100 border-none rounded-full px-3 gap-1">
                              <Eye className="w-3 h-3" /> منشور
                            </Badge>
                          ) : restaurant.approvalStatus === "approved" ? (
                            <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100 border-none rounded-full px-3 gap-1">
                              <EyeOff className="w-3 h-3" /> بانتظار الاشتراك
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
                          {restaurant.subscriptionStatus === "active" ? (() => {
                            const endsAt = new Date(restaurant.subscriptionEndsAt);
                            const daysLeft = Math.ceil((endsAt.getTime() - Date.now()) / 86400000);
                            const isExpiring = daysLeft >= 0 && daysLeft <= 7;
                            const isExpired = daysLeft < 0;
                            return (
                              <div className="text-xs space-y-0.5">
                                <span className={`font-black block ${isExpired ? "text-red-600" : isExpiring ? "text-amber-600" : "text-emerald-600"}`}>
                                  {isExpired ? "منتهي" : isExpiring ? `⚠ ${daysLeft} يوم` : "نشط"}
                                </span>
                                <span className={isExpired ? "text-red-500" : isExpiring ? "text-amber-500" : "text-muted-foreground"}>{endsAt.toLocaleDateString("ar-SA")}</span>
                              </div>
                            );
                          })() : (
                            <Badge variant="destructive" className="rounded-full px-3">غير مشترك</Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col gap-0.5 text-xs text-muted-foreground">
                            <span className="flex items-center gap-1"><PhoneCall className="h-3 w-3 text-primary" /> {restaurant.analytics.callClicks}</span>
                            <span className="flex items-center gap-1"><MapPin className="h-3 w-3 text-indigo-500" /> {restaurant.analytics.locationClicks}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col gap-2">
                            <button
                              onClick={() => setAdminDetailId(restaurant.id)}
                              className="h-7 px-2 w-fit bg-primary hover:bg-primary/90 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors whitespace-nowrap"
                            >
                              <Eye className="h-3 w-3" /> الملف الكامل
                            </button>
                            <div className="flex items-center gap-2">
                              {canAccessStaff && (
                              <button
                                onClick={() => handleDeleteRestaurant(restaurant.id, restaurant.name)}
                                className="h-9 w-9 flex items-center justify-center rounded-xl border-2 border-red-200 text-red-400 hover:bg-red-50 hover:text-red-600 hover:border-red-400 transition-colors shrink-0"
                                title="أرشفة المنشأة"
                              >
                                <Archive className="h-3.5 w-3.5" />
                              </button>
                              )}
                              {canManageApproval && (
                              <Select
                                onValueChange={(v: string) => {
                                  if (v === "rejected") {
                                    setRejectReason("");
                                    setRejectDialog({ restaurantId: restaurant.id, restaurantName: restaurant.name });
                                  } else {
                                    handleApproval(restaurant.id, v);
                                  }
                                }}
                                value={restaurant.approvalStatus}
                              >
                                <SelectTrigger className="h-9 w-28 text-xs rounded-xl border-2">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="approved">نشر</SelectItem>
                                  <SelectItem value="hidden">إخفاء</SelectItem>
                                  <SelectItem value="pending">تعليق</SelectItem>
                                  <SelectItem value="rejected">مرفوض</SelectItem>
                                </SelectContent>
                              </Select>
                              )}
                            </div>
                            {canAccessSubscriptions && (
                            <CompactSubscriptionControl
                              onActivate={() => handleSubscription(restaurant.id, "active")}
                              onEnd={() => handleSubscription(restaurant.id, "expired")}
                              isApproved={restaurant.approvalStatus === "approved"}
                            />
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                      {restaurant.approvalStatus === "rejected" && restaurant.rejectionReason && (
                        <TableRow key={`${restaurant.id}-rejected`} className="bg-red-50/60">
                          <TableCell colSpan={7} className="py-2 px-6">
                            <div className="flex items-start gap-2 text-xs">
                              <span className="text-red-600 font-bold shrink-0">❌ سبب الرفض:</span>
                              <span className="text-red-700">{restaurant.rejectionReason}</span>
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                      {pendingSubRestaurantIds.has(restaurant.id) && (() => {
                        const req = pendingSubRequests.find((inv) => inv.restaurantId === restaurant.id);
                        if (!req) return null;
                        // Extract days from notes e.g. "تفعيل ذاتي — 16 يوم"
                        const daysMatch = req.notes?.match(/(\d+)\s*يوم/);
                        const days = daysMatch ? Number(daysMatch[1]) : 30;
                        return (
                          <TableRow key={`${restaurant.id}-sub-request`} className="bg-amber-50/80 border-amber-200">
                            <TableCell colSpan={5} className="py-2 px-6">
                              <div className="flex items-center gap-2 text-xs">
                                <Bell className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                                <span className="text-amber-800 font-black">طلب اشتراك معلق</span>
                                <span className="text-amber-700">—</span>
                                <span className="text-amber-700">{req.notes || `${days} يوم`}</span>
                              </div>
                            </TableCell>
                            <TableCell colSpan={2} className="py-2 px-4">
                              <div className="flex gap-2">
                                <button
                                  onClick={() => {
                                    // The PATCH route activates subscription + calculates end date automatically.
                                    // We only need to pass the amount (days × daily rate).
                                    const amount = days * Number(subscriptionDailyRate || 25);
                                    updateSubscriptionInvoice.mutate(
                                      { invoiceId: req.id, data: { status: "paid", amount } },
                                      { onSuccess: () => { invalidateAll(); toast({ title: `تمت الموافقة — ${days} يوم | المبلغ: ${amount} ريال` }); } }
                                    );
                                  }}
                                  disabled={updateSubscriptionInvoice.isPending}
                                  className="h-7 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-black flex items-center gap-1 transition-colors whitespace-nowrap disabled:opacity-60"
                                >
                                  <CheckCircle className="h-3 w-3" /> موافقة وتفعيل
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
                      <TableCell colSpan={7} className="text-center py-12 text-muted-foreground">{emptyLabel}</TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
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
                      type="number"
                      min="1"
                      max="1000000"
                      placeholder="0"
                      value={defaultAdPriceInput}
                      onChange={(e) => setDefaultAdPriceInput(e.target.value)}
                      className="w-20 bg-transparent text-sm font-black text-amber-800 outline-none text-center [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                    <span className="text-xs text-amber-600">ر</span>
                    <button
                      onClick={() => {
                        const v = defaultAdPriceInput.trim();
                        setDefaultAdPrice(v);
                        localStorage.setItem("adDefaultPrice", v);
                        toast({ title: `تم حفظ السعر الافتراضي: ${v} ريال` });
                      }}
                      className="h-6 px-2 bg-amber-500 text-white rounded-lg text-[10px] font-black hover:bg-amber-600 transition-colors"
                    >
                      حفظ
                    </button>
                  </div>
                  <button
                    onClick={() => setShowAdForm(!showAdForm)}
                    className="flex items-center gap-2 h-9 px-4 bg-primary text-white rounded-xl text-sm font-bold hover:bg-primary/90 transition-all"
                  >
                    <Plus className="h-4 w-4" />
                    إعلان جديد
                  </button>
                </div>
              </div>
            </CardHeader>

            {showAdForm && (
              <div className="p-6 border-b bg-muted/10">
                <h3 className="font-black text-base mb-4">بيانات الإعلان الجديد</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-muted-foreground">المنشأة *</label>
                    <Select value={adForm.restaurantId} onValueChange={(v) => setAdForm((p) => ({ ...p, restaurantId: v }))}>
                      <SelectTrigger className="rounded-xl"><SelectValue placeholder="اختر مطعم/كفيه" /></SelectTrigger>
                      <SelectContent>
                        {overview.restaurants.map((r) => (
                          <SelectItem key={r.id} value={String(r.id)}>{r.name}</SelectItem>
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
                          <SelectItem key={c.id} value={String(c.id)}>{c.nameAr}</SelectItem>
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
                    <label className="text-xs font-bold text-muted-foreground">تكلفة الإعلان (ريال) *</label>
                    <input
                      type="number"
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
                dir="rtl"
              >
                <option value="all">جميع الإعلانات</option>
                <option value="active">نشطة</option>
                <option value="paused">موقوفة</option>
                <option value="expired">منتهية</option>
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
              {(adsListFilter !== "all" || adsListSearch.trim()) && (
                <span className="text-xs text-muted-foreground">
                  {(allAds ?? [])
                    .filter((a) => adsListFilter === "all" || a.status === adsListFilter)
                    .filter((a) => !adsListSearch.trim() || a.title.toLowerCase().includes(adsListSearch.trim().toLowerCase()) || a.restaurantName.toLowerCase().includes(adsListSearch.trim().toLowerCase()))
                    .length} / {(allAds ?? []).length}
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
                      .filter((a) => adsListFilter === "all" || a.status === adsListFilter)
                      .filter((a) => !adsListSearch.trim() || a.title.toLowerCase().includes(adsListSearch.trim().toLowerCase()) || a.restaurantName.toLowerCase().includes(adsListSearch.trim().toLowerCase()))
                      .map((ad) => (
                      <TableRow key={ad.id} className="hover:bg-muted/20 transition-colors">
                        <TableCell>
                          {ad.imageUrl && (
                            <button
                              type="button"
                              onClick={() => { setPreviewAd(ad); setPreviewAdAmount(defaultAdPrice || String(ad.price)); }}
                              className="w-20 rounded-lg overflow-hidden block relative group"
                              style={{ aspectRatio: "406/136" }}
                            >
                              <img src={ad.imageUrl} alt={ad.title} className="w-full h-full object-cover" />
                              <span className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-colors flex items-center justify-center">
                                <Eye className="h-4 w-4 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                              </span>
                            </button>
                          )}
                        </TableCell>
                        <TableCell className="font-bold whitespace-nowrap max-w-[150px] truncate">{ad.title}</TableCell>
                        <TableCell className="text-muted-foreground whitespace-nowrap">{ad.restaurantName}</TableCell>
                        <TableCell className="text-muted-foreground whitespace-nowrap">{ad.cityNameAr}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="rounded-full text-xs">
                            {ad.kind === "cafe" ? "كفيهات" : "مطاعم"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                          <div>{new Date(ad.startDate).toLocaleDateString("ar-SA")}</div>
                          <div>← {new Date(ad.endDate).toLocaleDateString("ar-SA")}</div>
                        </TableCell>
                        <TableCell className="font-black text-primary whitespace-nowrap">{ad.price} ر</TableCell>
                        <TableCell>
                          {ad.status === "active" ? (
                            <Badge className="bg-emerald-100 text-emerald-700 border-none rounded-full gap-1">
                              <CheckCircle className="w-3 h-3" /> نشط
                            </Badge>
                          ) : ad.status === "paused" ? (
                            <Badge className="bg-amber-100 text-amber-700 border-none rounded-full gap-1">
                              <PauseCircle className="w-3 h-3" /> موقوف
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
                              onClick={() => { setPreviewAd(ad); setPreviewAdAmount(defaultAdPrice || String(ad.price)); }}
                              className="h-8 w-8 flex items-center justify-center rounded-xl bg-muted text-foreground hover:bg-muted/70 transition-colors border"
                              title="معاينة الإعلان"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            <Select onValueChange={(v: string) => handleAdStatus(ad.id, v as "active" | "paused" | "ended" | "pending")} defaultValue={ad.status}>
                              <SelectTrigger className="h-8 w-28 text-xs rounded-xl border-2">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="active">تفعيل</SelectItem>
                                <SelectItem value="paused">إيقاف</SelectItem>
                                <SelectItem value="expired">إنهاء</SelectItem>
                              </SelectContent>
                            </Select>
                            <button
                              onClick={() => setInvoiceDialog({ adId: ad.id, restaurantId: ad.restaurantId, title: ad.title, amount: defaultAdPrice || String(ad.price) })}
                              className="h-8 px-2 text-xs bg-blue-50 text-blue-600 rounded-xl font-bold border border-blue-100 hover:bg-blue-100 transition-colors whitespace-nowrap"
                            >
                              <FileText className="h-3 w-3 inline ml-1" />
                              فاتورة
                            </button>
                            <button
                              onClick={() => handleDeleteAd(ad.id)}
                              className="h-8 w-8 flex items-center justify-center rounded-xl bg-red-50 text-red-500 hover:bg-red-100 transition-colors border border-red-100"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                    {(() => {
                      const filtered = (allAds ?? [])
                        .filter((a) => adsListFilter === "all" || a.status === adsListFilter)
                        .filter((a) => !adsListSearch.trim() || a.title.toLowerCase().includes(adsListSearch.trim().toLowerCase()) || a.restaurantName.toLowerCase().includes(adsListSearch.trim().toLowerCase()));
                      if (filtered.length === 0) return (
                        <TableRow>
                          <TableCell colSpan={9} className="text-center py-12 text-muted-foreground">
                            {(allAds ?? []).length === 0 ? "لا توجد إعلانات — أنشئ إعلانك الأول" : "لا توجد نتائج تطابق الفلتر الحالي"}
                          </TableCell>
                        </TableRow>
                      );
                      return null;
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
                <option value="pending">معلقة فقط</option>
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
                    .map((inv) => (
                    <TableRow key={inv.id} className="hover:bg-muted/20 transition-colors">
                      <TableCell className="font-black text-primary">#INV-{String(inv.id).padStart(4, "0")}</TableCell>
                      <TableCell className="font-bold whitespace-nowrap">
                        <div>
                          {inv.restaurantName}
                          {inv.ownerName && (
                            <p className="text-xs text-primary/70 font-normal mt-0.5">👤 {inv.ownerName}</p>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground max-w-[140px] truncate">{inv.adTitle}</TableCell>
                      <TableCell className="font-black whitespace-nowrap">{Number.isFinite(Number(inv.amount)) ? Number(inv.amount).toLocaleString("ar-SA") : "—"} ريال</TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {(() => { const d = new Date(inv.dueDate); return isNaN(d.getTime()) ? "—" : d.toLocaleDateString("ar-SA"); })()}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {inv.paidAt ? (() => { const d = new Date(inv.paidAt); return isNaN(d.getTime()) ? "—" : d.toLocaleDateString("ar-SA"); })() : "—"}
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
                          <Badge className="bg-amber-100 text-amber-700 border-none rounded-full">معلقة</Badge>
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
                              status: inv.status,
                              dueDate: inv.dueDate,
                              paidAt: inv.paidAt ?? null,
                              notes: inv.notes,
                              createdAt: inv.createdAt,
                              type: "AD",
                            })}
                            className="h-8 px-3 text-xs bg-muted text-foreground rounded-xl font-bold border hover:bg-muted/80 transition-colors whitespace-nowrap flex items-center gap-1"
                          >
                            <Download className="h-3 w-3" /> PDF
                          </button>
                          <button
                            onClick={() => { setConfirmDeleteInvoiceId(inv.id); setConfirmDeleteInvoiceType("ad"); }}
                            className="h-8 px-3 text-xs bg-red-50 text-red-600 rounded-xl font-bold border border-red-100 hover:bg-red-100 transition-colors whitespace-nowrap flex items-center gap-1"
                          >
                            <Trash2 className="h-3 w-3" /> حذف
                          </button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  {(() => {
                    const filtered = (invoices ?? [])
                      .filter((inv) => adInvoiceFilter === "all" || inv.status === adInvoiceFilter)
                      .filter((inv) => { const q3 = adInvoiceSearch.trim().toLowerCase(); return !q3 || inv.restaurantName.toLowerCase().includes(q3) || (inv.ownerName ?? "").toLowerCase().includes(q3); });
                    if (filtered.length === 0) return (
                      <TableRow>
                        <TableCell colSpan={9} className="text-center py-12 text-muted-foreground">
                          {(invoices ?? []).length === 0
                            ? "لا توجد فواتير إعلانات بعد — أنشئ إعلاناً وأصدر له فاتورة"
                            : "لا توجد نتائج تطابق الفلتر الحالي"}
                        </TableCell>
                      </TableRow>
                    );
                    return null;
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
              {/* Subscription daily rate control */}
              <div className="flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 rounded-xl px-3 h-9">
                <span className="text-xs font-bold text-emerald-700 whitespace-nowrap">سعر اليوم:</span>
                <input
                  type="number"
                  min="0"
                  placeholder="25"
                  value={subscriptionDailyRateInput}
                  onChange={(e) => setSubscriptionDailyRateInput(e.target.value)}
                  className="w-16 bg-transparent text-sm font-black text-emerald-800 outline-none text-center [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
                <span className="text-xs text-emerald-600">ر.س</span>
                <button
                  onClick={() => {
                    const v = subscriptionDailyRateInput.trim();
                    setSubscriptionDailyRate(v);
                    localStorage.setItem("subscriptionDailyRate", v);
                    toast({ title: `تم حفظ سعر اليوم: ${v} ر.س` });
                  }}
                  className="h-6 px-2 bg-emerald-500 text-white rounded-lg text-[10px] font-black hover:bg-emerald-600 transition-colors"
                >
                  حفظ
                </button>
              </div>
              <button
                onClick={() => setShowSubscriptionInvoiceForm((v) => !v)}
                className="h-10 px-4 rounded-xl bg-primary text-primary-foreground font-black text-sm hover:opacity-90 transition-opacity"
              >
                {showSubscriptionInvoiceForm ? "إلغاء" : "+ إصدار فاتورة اشتراك"}
              </button>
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
                <option value="pending">معلقة فقط</option>
                <option value="paid">مدفوعة</option>
                <option value="cancelled">ملغاة</option>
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
            </div>
          </CardHeader>

          {showSubscriptionInvoiceForm && (
            <div className="p-6 border-b bg-muted/10 grid grid-cols-1 md:grid-cols-4 gap-3">
              <div className="md:col-span-1">
                <label className="text-xs font-bold text-muted-foreground mb-1 block">المنشأة</label>
                <Select
                  value={subscriptionInvoiceForm.restaurantId}
                  onValueChange={(v) => setSubscriptionInvoiceForm((f) => ({ ...f, restaurantId: v }))}
                >
                  <SelectTrigger className="rounded-xl h-10">
                    <SelectValue placeholder="اختر المنشأة" />
                  </SelectTrigger>
                  <SelectContent>
                    {(overview?.restaurants ?? []).map((r) => (
                      <SelectItem key={r.id} value={String(r.id)}>{r.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-xs font-bold text-muted-foreground mb-1 block">المبلغ (ريال)</label>
                <input
                  type="number"
                  min="1"
                  max="1000000"
                  value={subscriptionInvoiceForm.amount}
                  onChange={(e) => setSubscriptionInvoiceForm((f) => ({ ...f, amount: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border bg-white text-sm"
                  placeholder="500"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-muted-foreground mb-1 block">تاريخ الاستحقاق</label>
                <input
                  type="date"
                  value={subscriptionInvoiceForm.dueDate}
                  onChange={(e) => setSubscriptionInvoiceForm((f) => ({ ...f, dueDate: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border bg-white text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-muted-foreground mb-1 block">ملاحظات</label>
                <input
                  type="text"
                  value={subscriptionInvoiceForm.notes}
                  onChange={(e) => setSubscriptionInvoiceForm((f) => ({ ...f, notes: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border bg-white text-sm"
                  placeholder="اختياري"
                  maxLength={500}
                />
              </div>
              <div className="md:col-span-4 flex justify-end">
                <button
                  onClick={handleCreateSubscriptionInvoice}
                  disabled={createSubscriptionInvoice.isPending}
                  className="h-10 px-6 rounded-xl bg-primary text-primary-foreground font-black text-sm hover:opacity-90 disabled:opacity-50 transition-opacity"
                >
                  إصدار الفاتورة
                </button>
              </div>
            </div>
          )}

          <div className="overflow-x-auto">
            {subscriptionInvoicesLoading ? (
              <div className="p-8 text-center text-muted-foreground">جاري التحميل...</div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/20">
                    <TableHead className="text-right font-bold">رقم الفاتورة</TableHead>
                    <TableHead className="text-right font-bold">المنشأة</TableHead>
                    <TableHead className="text-right font-bold">المبلغ</TableHead>
                    <TableHead className="text-right font-bold">الاستحقاق</TableHead>
                    <TableHead className="text-right font-bold">تاريخ الدفع</TableHead>
                    <TableHead className="text-right font-bold">الملاحظات</TableHead>
                    <TableHead className="text-right font-bold">الحالة</TableHead>
                    <TableHead className="text-right font-bold">إجراءات</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(subscriptionInvoices ?? [])
                    .map((inv) => (
                    <TableRow key={inv.id} className="hover:bg-muted/20 transition-colors">
                      <TableCell className="font-black text-primary">#SUB-{String(inv.id).padStart(4, "0")}</TableCell>
                      <TableCell className="font-bold whitespace-nowrap">
                        <div>
                          {inv.restaurantName}
                          {inv.ownerName && (
                            <p className="text-xs text-primary/70 font-normal mt-0.5">👤 {inv.ownerName}</p>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="font-black whitespace-nowrap">{Number.isFinite(Number(inv.amount)) ? Number(inv.amount).toLocaleString("ar-SA") : "—"} ريال</TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {(() => { const d = new Date(inv.dueDate); return isNaN(d.getTime()) ? "—" : d.toLocaleDateString("ar-SA"); })()}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {inv.paidAt ? (() => { const d = new Date(inv.paidAt); return isNaN(d.getTime()) ? "—" : d.toLocaleDateString("ar-SA"); })() : "—"}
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
                          <Badge className="bg-amber-100 text-amber-700 border-none rounded-full">معلقة</Badge>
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
                              restaurantName: inv.restaurantName,
                              amount: inv.amount,
                              status: inv.status,
                              dueDate: inv.dueDate,
                              paidAt: inv.paidAt ?? null,
                              notes: inv.notes ?? null,
                              createdAt: inv.createdAt,
                              type: "SUB",
                            })}
                            className="h-8 px-3 text-xs bg-muted text-foreground rounded-xl font-bold border hover:bg-muted/80 transition-colors whitespace-nowrap flex items-center gap-1"
                          >
                            <Download className="h-3 w-3" /> PDF
                          </button>
                          <button
                            onClick={() => setPrintInvoice(inv as SubInvoice)}
                            className="h-8 px-3 text-xs bg-muted text-foreground rounded-xl font-bold border hover:bg-muted/80 transition-colors whitespace-nowrap flex items-center gap-1"
                          >
                            <Printer className="h-3 w-3" />
                            طباعة
                          </button>
                          <button
                            onClick={() => { setConfirmDeleteInvoiceId(inv.id); setConfirmDeleteInvoiceType("sub"); }}
                            className="h-8 px-3 text-xs bg-red-50 text-red-600 rounded-xl font-bold border border-red-100 hover:bg-red-100 transition-colors whitespace-nowrap flex items-center gap-1"
                          >
                            <Trash2 className="h-3 w-3" /> حذف
                          </button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  {(() => {
                    const filtered = (subscriptionInvoices ?? [])
                      .filter((inv) => subInvoiceFilter === "all" || inv.status === subInvoiceFilter)
                      .filter((inv) => !subInvoiceSearch.trim() || inv.restaurantName.toLowerCase().includes(subInvoiceSearch.trim().toLowerCase()));
                    if (filtered.length === 0) return (
                      <TableRow>
                        <TableCell colSpan={8} className="text-center py-12 text-muted-foreground">
                          {(subscriptionInvoices ?? []).length === 0
                            ? "لا توجد فواتير اشتراكات بعد — أصدر فاتورة اشتراك لمنشأة"
                            : "لا توجد نتائج تطابق الفلتر الحالي"}
                        </TableCell>
                      </TableRow>
                    );
                    return null;
                  })()}
                </TableBody>
              </Table>
            )}
          </div>
        </Card>
      )}

      {/* ── TAB: Archive ── */}
      {tab === "archive" && (
        <Card className="rounded-[1.5rem] border-border/60 shadow-sm overflow-hidden">
          <CardHeader className="bg-muted/30 border-b px-6 py-4">
            <CardTitle className="font-black text-xl flex items-center gap-2">
              <Archive className="h-5 w-5 text-muted-foreground" />
              أرشيف المنشآت المحذوفة
              <Badge variant="outline" className="rounded-full text-xs mr-2">{(archivedRestaurants ?? []).length}</Badge>
            </CardTitle>
            <p className="text-xs text-muted-foreground mt-1">المنشآت المحفوظة هنا للأغراض القانونية فقط — لا تظهر للمستخدمين</p>
          </CardHeader>
          <div className="overflow-x-auto">
            {archivedLoading ? (
              <div className="p-8 text-center text-muted-foreground">جاري التحميل...</div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/20">
                    <TableHead className="text-right font-bold">#</TableHead>
                    <TableHead className="text-right font-bold">المنشأة</TableHead>
                    <TableHead className="text-right font-bold">المدينة</TableHead>
                    <TableHead className="text-right font-bold">النوع</TableHead>
                    <TableHead className="text-right font-bold">البريد</TableHead>
                    <TableHead className="text-right font-bold">تاريخ الأرشفة</TableHead>
                    <TableHead className="text-right font-bold">الإجراءات</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(archivedRestaurants ?? []).map((r) => (
                    <TableRow key={r.id} className="hover:bg-muted/20 transition-colors opacity-80">
                      <TableCell className="text-muted-foreground text-xs font-mono">{r.id}</TableCell>
                      <TableCell className="font-bold">
                        <div>
                          {r.name}
                          {r.ownerName && (
                            <p className="text-xs text-primary/70 font-normal mt-0.5">👤 {r.ownerName}</p>
                          )}
                          {r.ownerEmail && (
                            <p className="text-xs text-muted-foreground font-normal">✉️ {r.ownerEmail}</p>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{r.cityNameAr}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="rounded-full text-xs">
                          {r.kind === "cafe" ? "كفيه" : "مطعم"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground text-xs">{r.email ?? "—"}</TableCell>
                      <TableCell className="text-xs text-red-500 font-bold whitespace-nowrap">
                        {new Date(r.deletedAt).toLocaleDateString("ar-SA", { year: "numeric", month: "short", day: "numeric" })}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => setAdminDetailId(r.id)}
                            className="h-7 px-2 w-fit bg-primary hover:bg-primary/90 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors whitespace-nowrap"
                          >
                            <Eye className="h-3 w-3" /> الملف الكامل
                          </button>
                          <button
                            onClick={() => { setRestoreId(r.id); setRestoreName(r.name); }}
                            className="h-8 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap"
                          >
                            <CheckCircle className="h-3.5 w-3.5" /> استعادة
                          </button>
                          <button
                            onClick={() => { setPermanentDeleteId(r.id); setPermanentDeleteName(r.name); }}
                            className="h-8 px-3 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap"
                          >
                            <Trash2 className="h-3.5 w-3.5" /> حذف نهائي
                          </button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  {(archivedRestaurants ?? []).length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-12 text-muted-foreground">
                        <Archive className="h-8 w-8 mx-auto mb-2 opacity-30" />
                        لا توجد منشآت مؤرشفة
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            )}
          </div>
        </Card>
      )}

      {/* ── Messages Section ── */}
      {tab === "messages" && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">

          {/* ── Left: Accounts list ── */}
          <Card className="rounded-[1.5rem] border-border/60 shadow-sm overflow-hidden md:col-span-1">
            <CardHeader className="bg-muted/30 border-b px-5 py-4 space-y-3">
              <CardTitle className="font-black text-base flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-primary" />
                صناديق الحسابات
                {inboxUnread > 0 && (
                  <span className="min-w-[20px] h-5 rounded-full bg-red-500 text-white text-[10px] font-black flex items-center justify-center px-1">
                    {inboxUnread}
                  </span>
                )}
              </CardTitle>
              <div className="relative">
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
            </CardHeader>
            <div className="divide-y max-h-[600px] overflow-y-auto">
              {accountList.filter((a) => !messagesSearch.trim() || a.name.toLowerCase().includes(messagesSearch.trim().toLowerCase())).length === 0 ? (
                <div className="text-center py-10">
                  <p className="text-sm text-muted-foreground font-medium">{accountList.length === 0 ? "لا يوجد حسابات" : "لا توجد نتائج"}</p>
                </div>
              ) : accountList.filter((a) => !messagesSearch.trim() || a.name.toLowerCase().includes(messagesSearch.trim().toLowerCase())).map((acc) => (
                <button
                  key={acc.id}
                  onClick={() => {
                    setSelectedConvId(acc.id);
                    setShowMsgForm(false);
                    setMsgForm((f) => ({ ...f, restaurantId: String(acc.id) }));
                    // Mark unread inbox messages for this restaurant as read
                    adminInbox
                      .filter((m) => m.restaurantId === acc.id && !m.isRead)
                      .forEach((m) => markInboxRead.mutate({ messageId: m.id }, { onSuccess: () => void refetchAdminInbox() }));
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
                      <span className="font-black text-sm truncate">{acc.name}</span>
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
                        {new Date(acc.latestAt).toLocaleDateString("ar-SA")}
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
                          <p className="font-black text-base">{acc?.name}</p>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <Lock className="h-3 w-3 text-amber-600" />
                            <span className="text-[10px] font-bold text-amber-700 uppercase tracking-wide">أرشيف قانوني — محمي من الحذف</span>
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
                            <p>{msg.body}</p>
                          </div>
                          <div className={cn("flex items-center gap-1.5 px-1", msg.from === "admin" ? "justify-end" : "justify-start")}>
                            <span className="text-[10px] text-muted-foreground">
                              {new Date(msg.createdAt).toLocaleDateString("ar-SA", { year: "numeric", month: "short", day: "numeric" })}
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
          onClose={() => setAdminDetailId(null)}
          onApprovalChange={(id, status, reason) => handleApproval(id, status, reason)}
          onSubscriptionChange={(id, status) => handleSubscription(id, status)}
          adminRole={me.role}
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
                <h3 className="font-black text-lg">حذف الفاتورة</h3>
                <p className="text-xs text-muted-foreground mt-0.5">سيتم الحذف بشكل نهائي</p>
              </div>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              هل أنت متأكد من حذف هذه الفاتورة نهائياً؟ لا يمكن التراجع عن هذا الإجراء.
            </p>
            <div className="flex gap-3">
              <button
                onClick={handleDeleteInvoice}
                disabled={deleteAdInvoiceMutation.isPending || deleteSubscriptionInvoiceMutation.isPending}
                className="flex-1 h-11 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                <Trash2 className="h-4 w-4" /> تأكيد الحذف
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
              سيتم نقل <span className="font-bold text-foreground">"{confirmDeleteName}"</span> إلى الأرشيف وإخفاؤها نهائياً عن المستخدمين. تبقى محفوظة للأغراض القانونية فقط.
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
                <h3 className="font-black text-lg text-red-700">حذف الإعلان</h3>
                <p className="text-xs text-muted-foreground mt-0.5">لا يمكن التراجع عن هذا الإجراء</p>
              </div>
            </div>
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">العنوان</span>
                <span className="font-black truncate max-w-[180px]">{deleteAdConfirm.title}</span>
              </div>
              {deleteAdConfirm.restaurantName && (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">المنشأة</span>
                  <span className="font-bold">{deleteAdConfirm.restaurantName}</span>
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
                  ? <><div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" /> جاري الحذف...</>
                  : <><Trash2 className="h-4 w-4" /> حذف الإعلان</>}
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
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200" dir="rtl">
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
                <span className="font-black">{adPayConfirm.restaurantName}</span>
              </div>
              <div className="flex items-center justify-between text-sm border-t border-blue-200 pt-2 mt-2">
                <span className="text-muted-foreground font-bold">المبلغ</span>
                <span className="font-black text-blue-800 text-base">{adPayConfirm.amount.toLocaleString("ar-SA")} ريال</span>
              </div>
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
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200" dir="rtl">
          <div className="bg-background rounded-[1.5rem] border shadow-2xl max-w-sm w-full p-6 space-y-5 animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-emerald-100 flex items-center justify-center shrink-0">
                <CheckCircle className="h-6 w-6 text-emerald-600" />
              </div>
              <div>
                <h3 className="font-black text-lg text-emerald-700">تأكيد تفعيل الاشتراك</h3>
                <p className="text-xs text-muted-foreground mt-0.5">هذا الإجراء سيفعّل الاشتراك فوراً</p>
              </div>
            </div>
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">المنشأة</span>
                <span className="font-black">{subPayConfirm.restaurantName}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">مدة الاشتراك</span>
                <span className="font-bold text-emerald-700">{subPayConfirm.days} يوم</span>
              </div>
              <div className="flex items-center justify-between text-sm border-t border-emerald-200 pt-2 mt-2">
                <span className="text-muted-foreground font-bold">المبلغ المحتسب</span>
                <span className="font-black text-emerald-800 text-base">{subPayConfirm.amount.toLocaleString("ar-SA")} ريال</span>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                onClick={confirmSubPay}
                disabled={updateSubscriptionInvoice.isPending}
                className="flex-1 h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                {updateSubscriptionInvoice.isPending
                  ? <><div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" /> جاري التفعيل...</>
                  : <><CheckCircle className="h-4 w-4" /> تأكيد الدفع والتفعيل</>}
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
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200" dir="rtl">
          <div className="bg-background rounded-[1.5rem] border shadow-2xl max-w-md w-full overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="relative w-full bg-muted" style={{ aspectRatio: "406/136" }}>
              <img src={previewAd.imageUrl} alt={previewAd.title} className="w-full h-full object-cover" />
              <button
                onClick={() => setPreviewAd(null)}
                className="absolute top-2 left-2 w-8 h-8 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/80"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-black text-xl">{previewAd.title}</h3>
                {previewAd.status === "active" ? (
                  <Badge className="bg-emerald-100 text-emerald-700 border-none rounded-full gap-1 shrink-0">
                    <CheckCircle className="w-3 h-3" /> نشط
                  </Badge>
                ) : previewAd.status === "paused" ? (
                  <Badge className="bg-amber-100 text-amber-700 border-none rounded-full gap-1 shrink-0">
                    <PauseCircle className="w-3 h-3" /> موقوف
                  </Badge>
                ) : (
                  <Badge variant="secondary" className="rounded-full gap-1 shrink-0">
                    <XCircle className="w-3 h-3" /> غير مشترك
                  </Badge>
                )}
              </div>
              {previewAd.description && (
                <p className="text-sm text-muted-foreground leading-relaxed">{previewAd.description}</p>
              )}
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl bg-muted/40 p-3">
                  <div className="text-xs text-muted-foreground">المنشأة</div>
                  <div className="font-bold">{previewAd.restaurantName}</div>
                </div>
                <div className="rounded-xl bg-muted/40 p-3">
                  <div className="text-xs text-muted-foreground">المدينة</div>
                  <div className="font-bold">{previewAd.cityNameAr}</div>
                </div>
                <div className="rounded-xl bg-muted/40 p-3">
                  <div className="text-xs text-muted-foreground">الفترة</div>
                  <div className="font-bold">
                    {new Date(previewAd.startDate).toLocaleDateString("ar-SA")} ← {new Date(previewAd.endDate).toLocaleDateString("ar-SA")}
                  </div>
                </div>
                <div className="rounded-xl bg-muted/40 p-3">
                  <div className="text-xs text-muted-foreground mb-1">التكلفة (ريال)</div>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min="0"
                      value={previewAdAmount}
                      onChange={(e) => setPreviewAdAmount(e.target.value)}
                      className="w-full bg-transparent font-black text-primary text-base outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      placeholder="0"
                    />
                    <span className="text-xs text-muted-foreground shrink-0">ر</span>
                  </div>
                </div>
              </div>
              <div className="flex gap-3 pt-1">
                <button
                  onClick={() => {
                    handleAdStatus(previewAd.id, "active");
                    handleCreateInvoice(previewAd.id, previewAd.restaurantId, Number(previewAdAmount) || 0, previewAd.title, true);
                    setPreviewAd(null);
                  }}
                  disabled={previewAd.status === "active" || updateAd.isPending || createInvoice.isPending}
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
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200" dir="rtl">
          <div className="bg-background rounded-[1.5rem] border shadow-2xl max-w-sm w-full p-6 space-y-5 animate-in zoom-in-95 duration-200">
            <div className="flex items-start justify-between gap-3">
              <h3 className="font-black text-lg">إصدار فاتورة إعلان</h3>
              <button onClick={() => setInvoiceDialog(null)} className="h-8 w-8 rounded-xl bg-muted hover:bg-muted/80 flex items-center justify-center shrink-0">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-sm text-muted-foreground">{invoiceDialog.title}</p>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-muted-foreground">المبلغ (ريال)</label>
              <div className="flex items-center gap-2 border-2 rounded-xl px-4 h-12 focus-within:border-primary transition-colors">
                <input
                  type="number"
                  min="1"
                  max="1000000"
                  value={invoiceDialog.amount}
                  onChange={(e) => setInvoiceDialog((d) => d ? { ...d, amount: e.target.value } : d)}
                  className="flex-1 bg-transparent text-xl font-black outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  placeholder="0"
                  autoFocus
                />
                <span className="text-sm text-muted-foreground">ريال</span>
              </div>
              {defaultAdPrice && (
                <p className="text-xs text-amber-600 font-medium">
                  السعر الافتراضي: {defaultAdPrice} ريال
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
      {tab === "owners" && <OwnerAccountsTab />}

      {/* ── Cities Tab ── */}
      {tab === "cities" && <CitiesTab />}

      {/* ── Audit Tab ── */}
      {tab === "audit" && <AuditTab />}

      {printInvoice && <PrintableInvoice invoice={printInvoice} onClose={() => setPrintInvoice(null)} />}
    </div>
  );
}

export default function AdminDashboard() {
  const { data: me, isLoading: isMeLoading, isError: isMeError, refetch } = useGetAdminMe({
    query: { retry: false, queryKey: getGetAdminMeQueryKey() },
  });

  if (isMeLoading) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-muted/30">
        <div className="w-8 h-8 rounded-full border-4 border-primary/30 border-t-primary animate-spin" />
      </div>
    );
  }

  if (isMeError || !me) {
    return <AdminLoginScreen onLoginSuccess={refetch} />;
  }

  return <AdminDashboardContent me={me} />;
}
