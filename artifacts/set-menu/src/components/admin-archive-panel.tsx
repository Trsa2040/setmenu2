import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Archive,
  CheckCircle,
  ClipboardList,
  Eye,
  FileText,
  Megaphone,
  RotateCcw,
  Star,
  Store,
  Trash2,
} from "lucide-react";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useListCities } from "@workspace/api-client-react";
import { useLanguage } from "@/lib/i18n";
import { useToast } from "@/hooks/use-toast";
import { adPlacementLabel } from "@/lib/ad-placement";
import { ArchiveOperationsRegister } from "@/components/admin-archive-operations";
import { ARCHIVE_OPERATIONS_KEY, useArchiveOperations } from "@/lib/archive-operations";

export interface ArchivedRestaurantRow {
  id: number;
  name: string;
  ownerName?: string | null;
  ownerEmail?: string | null;
  cityNameAr: string;
  kind: string;
  email?: string | null;
  rating?: number | string | null;
  ratingCount?: number | null;
  deletedAt: string;
}

interface ArchivedAdRow {
  id: number;
  restaurantId: number;
  cityId: number;
  kind: string;
  placement: string;
  imageUrl: string;
  title: string;
  titleEn: string | null;
  description: string;
  startDate: string;
  endDate: string;
  price: number;
  currency: string;
  status: string;
  createdAt: string;
  archivedAt: string;
  restaurantName: string;
  restaurantArchived: boolean;
  cityNameAr: string;
}

interface ArchivedAdInvoiceRow {
  id: number;
  adId: number;
  restaurantId: number;
  amount: number;
  currency: string;
  dueDate: string;
  paidAt: string | null;
  notes: string;
  createdAt: string;
  restaurantName: string;
  adTitle: string;
  placement: string;
}

interface ArchivedSubInvoiceRow {
  id: number;
  restaurantId: number;
  amount: number;
  currency: string;
  dueDate: string;
  paidAt: string | null;
  notes: string;
  createdAt: string;
  restaurantName: string;
}

type ArchiveSubTab = "register" | "restaurants" | "ads" | "ad-invoices" | "sub-invoices";

interface ConfirmTarget {
  mode: "restore" | "permanent";
  kind: "ad" | "ad-invoice" | "sub-invoice";
  id: number;
  label: string;
  subtitle?: string;
}

interface AdminArchivePanelProps {
  role: string;
  archivedRestaurants: ArchivedRestaurantRow[];
  archivedRestaurantsLoading: boolean;
  onViewRestaurant: (id: number) => void;
  onRestoreRestaurant: (id: number, name: string) => void;
  onPermanentDeleteRestaurant: (id: number, name: string) => void;
  onChanged: () => void;
  /** Open directly on the operations register, e.g. from the deletion alert. */
  openRegister?: boolean;
}

const apiUrl = (path: string) => `${import.meta.env.BASE_URL}${path.replace(/^\/+/, "")}`;

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(apiUrl(path), {
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  const text = await res.text();
  let payload: unknown = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }
  if (!res.ok) {
    const msg =
      payload && typeof payload === "object" && "error" in payload && typeof (payload as { error: unknown }).error === "string"
        ? (payload as { error: string }).error
        : "تعذّر إتمام العملية";
    throw new Error(msg);
  }
  return payload as T;
}

function formatGregorianDate(value: string, language: "ar" | "en" = "ar"): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value.slice(0, 10);
  return d.toLocaleDateString(language === "en" ? "en-US" : "ar-SA-u-ca-gregory-nu-latn", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function AdminArchivePanel({
  role,
  archivedRestaurants,
  archivedRestaurantsLoading,
  onViewRestaurant,
  onRestoreRestaurant,
  onPermanentDeleteRestaurant,
  onChanged,
  openRegister = false,
}: AdminArchivePanelProps) {
  const { language } = useLanguage();
  const { data: cities } = useListCities();
  const cityLabel = (cityNameAr?: string | null) => {
    if (!cityNameAr) return "—";
    if (language !== "en") return cityNameAr;
    return cities?.find((c) => c.nameAr === cityNameAr)?.nameEn || cityNameAr;
  };
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const isSuperAdmin = role === "super_admin";
  const canSeeAds = isSuperAdmin || role === "ads_specialist";
  const canSeeSubInvoices = isSuperAdmin || role === "finance_manager";

  const availableTabs = useMemo<Array<{ key: ArchiveSubTab; label: string; icon: React.ComponentType<{ className?: string }> }>>(() => {
    const list: Array<{ key: ArchiveSubTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [];
    if (isSuperAdmin) list.push({ key: "restaurants", label: "المنشآت", icon: Store });
    if (canSeeAds) list.push({ key: "ads", label: "الإعلانات", icon: Megaphone });
    if (canSeeAds) list.push({ key: "ad-invoices", label: "فواتير الإعلانات", icon: FileText });
    if (canSeeSubInvoices) list.push({ key: "sub-invoices", label: "فواتير الاشتراكات", icon: FileText });
    if (isSuperAdmin) list.push({ key: "register", label: "سجل العمليات والطباعة", icon: ClipboardList });
    return list;
  }, [isSuperAdmin, canSeeAds, canSeeSubInvoices]);

  const [subTab, setSubTab] = useState<ArchiveSubTab>(() => openRegister ? "register" : availableTabs[0]?.key ?? "restaurants");
  const { data: register } = useArchiveOperations(isSuperAdmin);
  const [confirmTarget, setConfirmTarget] = useState<ConfirmTarget | null>(null);

  const activeSubTab = availableTabs.some((t) => t.key === subTab) ? subTab : (availableTabs[0]?.key ?? "restaurants");

  const { data: archivedAds = [], isLoading: archivedAdsLoading } = useQuery<ArchivedAdRow[]>({
    queryKey: ["admin-archived-ads"],
    queryFn: () => fetchJson<ArchivedAdRow[]>("api/admin/ads/archived"),
    enabled: canSeeAds,
  });

  const { data: archivedAdInvoices = [], isLoading: archivedAdInvLoading } = useQuery<ArchivedAdInvoiceRow[]>({
    queryKey: ["admin-archived-ad-invoices"],
    queryFn: () => fetchJson<ArchivedAdInvoiceRow[]>("api/admin/ad-invoices/archived"),
    enabled: canSeeAds,
  });

  const { data: archivedSubInvoices = [], isLoading: archivedSubInvLoading } = useQuery<ArchivedSubInvoiceRow[]>({
    queryKey: ["admin-archived-sub-invoices"],
    queryFn: () => fetchJson<ArchivedSubInvoiceRow[]>("api/admin/subscription-invoices/archived"),
    enabled: canSeeSubInvoices,
  });

  const invalidateArchive = () => {
    void queryClient.invalidateQueries({ queryKey: ["admin-archived-ads"] });
    void queryClient.invalidateQueries({ queryKey: ["admin-archived-ad-invoices"] });
    void queryClient.invalidateQueries({ queryKey: ["admin-archived-sub-invoices"] });
    void queryClient.invalidateQueries({ queryKey: ARCHIVE_OPERATIONS_KEY });
    onChanged();
  };

  const actionMutation = useMutation({
    mutationFn: async (target: ConfirmTarget) => {
      if (target.kind === "ad") {
        if (target.mode === "restore") {
          return fetchJson(`api/admin/ads/${target.id}/restore`, { method: "POST" });
        }
        return fetchJson(`api/admin/ads/${target.id}/permanent`, { method: "DELETE" });
      }
      if (target.kind === "ad-invoice") {
        if (target.mode === "restore") {
          return fetchJson(`api/admin/ad-invoices/${target.id}/restore`, { method: "POST" });
        }
        return fetchJson(`api/admin/ad-invoices/${target.id}/permanent`, { method: "DELETE" });
      }
      if (target.mode === "restore") {
        return fetchJson(`api/admin/subscription-invoices/${target.id}/restore`, { method: "POST" });
      }
      return fetchJson(`api/admin/subscription-invoices/${target.id}/permanent`, { method: "DELETE" });
    },
    onSuccess: (_data, target) => {
      invalidateArchive();
      setConfirmTarget(null);
      if (target.mode === "restore") {
        toast({ title: "تمت الاستعادة بنجاح", description: `تم استرجاع "${target.label}" من الأرشيف` });
      } else {
        toast({ title: "تم الحذف النهائي", description: `تم حذف "${target.label}" نهائياً من قاعدة البيانات` });
      }
    },
    onError: (err: Error) => {
      toast({ variant: "destructive", title: "تعذّر تنفيذ الإجراء", description: err.message });
    },
  });

  const countFor = (key: ArchiveSubTab) => {
    switch (key) {
      case "register": return register?.total ?? 0;
      case "restaurants": return archivedRestaurants.length;
      case "ads": return archivedAds.length;
      case "ad-invoices": return archivedAdInvoices.length;
      case "sub-invoices": return archivedSubInvoices.length;
    }
  };

  const totalArchived = availableTabs.reduce((sum, item) => sum + (item.key === "register" ? 0 : countFor(item.key)), 0);

  return (
    <>
      <Card id="admin-archive-panel" tabIndex={-1} className="rounded-[1.5rem] border-border/60 shadow-sm overflow-hidden scroll-mt-20">
        <CardHeader className="bg-muted/30 border-b px-6 py-4 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <CardTitle className="font-black text-xl flex items-center gap-2">
                <Archive className="h-5 w-5 text-muted-foreground" />
                الأرشيف والمحذوفات
                <Badge variant="outline" className="rounded-full text-xs mr-1">{totalArchived}</Badge>
              </CardTitle>
              <p className="text-xs text-muted-foreground mt-1">
                جميع العناصر المحذوفة تُحفظ هنا تلقائياً — يمكنك استرجاعها في أي وقت أو حذفها نهائياً
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap pt-1">
            {availableTabs.map((item) => {
              const Icon = item.icon;
              const active = activeSubTab === item.key;
              const cnt = countFor(item.key);
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setSubTab(item.key)}
                  className={`h-9 px-3.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors border ${
                    active
                      ? "bg-primary text-white border-primary shadow-sm"
                      : "bg-background text-foreground border-border/70 hover:bg-muted/60"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                  <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${active ? "bg-white/20 text-white" : "bg-muted text-muted-foreground"}`}>
                    {cnt}
                  </span>
                </button>
              );
            })}
          </div>
        </CardHeader>

        {activeSubTab === "register" && isSuperAdmin && <ArchiveOperationsRegister />}

        {/* ── Sub-tab 1: Archived Restaurants ── */}
        {activeSubTab === "restaurants" && isSuperAdmin && (
          <div className="overflow-x-auto">
            {archivedRestaurantsLoading ? (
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
                    <TableHead className="text-right font-bold">التقييم</TableHead>
                    <TableHead className="text-right font-bold">تاريخ الأرشفة</TableHead>
                    <TableHead className="text-right font-bold">الإجراءات</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {archivedRestaurants.map((r) => (
                    <TableRow key={r.id} className="hover:bg-muted/20 transition-colors opacity-85">
                      <TableCell className="text-muted-foreground text-xs font-mono">{r.id}</TableCell>
                      <TableCell className="font-bold">
                        <div>
                          {r.name}
                          {r.ownerName && (
                            <p className="text-xs text-primary/70 font-normal mt-0.5">{r.ownerName}</p>
                          )}
                          {r.ownerEmail && (
                            <p className="text-xs text-muted-foreground font-normal">{r.ownerEmail}</p>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground" data-no-translate>{cityLabel(r.cityNameAr)}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="rounded-full text-xs">
                          {r.kind === "cafe" ? "كفيه" : "مطعم"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground text-xs">{r.email ?? "—"}</TableCell>
                      <TableCell className="whitespace-nowrap text-sm">
                        {(r.ratingCount ?? 0) > 0 ? (
                          <span className="flex items-center gap-1">
                            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                            <span className="font-bold">{parseFloat(String(r.rating ?? "0")).toFixed(1)}</span>
                            <span className="text-muted-foreground text-xs">({r.ratingCount ?? 0})</span>
                          </span>
                        ) : <span className="text-muted-foreground text-xs">—</span>}
                      </TableCell>
                      <TableCell className="text-xs text-red-500 font-bold whitespace-nowrap">
                        {formatGregorianDate(r.deletedAt, language)}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => onViewRestaurant(r.id)}
                            className="h-7 px-2 w-fit bg-primary hover:bg-primary/90 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors whitespace-nowrap"
                          >
                            <Eye className="h-3 w-3" /> الملف الكامل
                          </button>
                          <button
                            onClick={() => onRestoreRestaurant(r.id, r.name)}
                            className="h-8 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap"
                          >
                            <CheckCircle className="h-3.5 w-3.5" /> استعادة
                          </button>
                          <button
                            onClick={() => onPermanentDeleteRestaurant(r.id, r.name)}
                            className="h-8 px-3 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap"
                          >
                            <Trash2 className="h-3.5 w-3.5" /> حذف نهائي
                          </button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  {archivedRestaurants.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center py-12 text-muted-foreground">
                        <Archive className="h-8 w-8 mx-auto mb-2 opacity-30" />
                        لا توجد منشآت محذوفة في الأرشيف
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            )}
          </div>
        )}

        {/* ── Sub-tab 2: Archived Ads ── */}
        {activeSubTab === "ads" && canSeeAds && (
          <div className="overflow-x-auto">
            {archivedAdsLoading ? (
              <div className="p-8 text-center text-muted-foreground">جاري التحميل...</div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/20">
                    <TableHead className="text-right font-bold">#</TableHead>
                    <TableHead className="text-right font-bold">الإعلان</TableHead>
                    <TableHead className="text-right font-bold">المنشأة</TableHead>
                    <TableHead className="text-right font-bold">المدينة</TableHead>
                    <TableHead className="text-right font-bold">الفترة</TableHead>
                    <TableHead className="text-right font-bold">تاريخ الأرشفة</TableHead>
                    <TableHead className="text-right font-bold">الإجراءات</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {archivedAds.map((ad) => (
                    <TableRow key={ad.id} className="hover:bg-muted/20 transition-colors opacity-90">
                      <TableCell className="text-muted-foreground text-xs font-mono">{ad.id}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2.5">
                          {ad.imageUrl ? (
                            <img src={ad.imageUrl} alt="" className="w-12 h-9 rounded-lg object-cover bg-muted shrink-0" />
                          ) : (
                            <div className="w-12 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                              <Megaphone className="h-4 w-4" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-bold text-sm truncate max-w-[200px]">{ad.title}</p>
                            <Badge variant="outline" className="rounded-full text-[10px] mt-0.5">
                              {adPlacementLabel(ad.placement as "page" | "map" | "priority", language === "en")}
                            </Badge>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="font-bold text-sm">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span>{ad.restaurantName}</span>
                          {ad.restaurantArchived && (
                            <Badge variant="secondary" className="text-[10px] bg-amber-100 text-amber-800 rounded-full">
                              المنشأة مؤرشفة
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground text-sm" data-no-translate>{cityLabel(ad.cityNameAr)}</TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap" dir="ltr">
                        {ad.startDate.slice(0, 10)} → {ad.endDate.slice(0, 10)}
                      </TableCell>
                      <TableCell className="text-xs text-red-500 font-bold whitespace-nowrap">
                        {formatGregorianDate(ad.archivedAt, language)}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => setConfirmTarget({
                              mode: "restore",
                              kind: "ad",
                              id: ad.id,
                              label: ad.title,
                              subtitle: ad.restaurantName,
                            })}
                            className="h-8 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap"
                          >
                            <RotateCcw className="h-3.5 w-3.5" /> استعادة
                          </button>
                          {isSuperAdmin && (
                            <button
                              onClick={() => setConfirmTarget({
                                mode: "permanent",
                                kind: "ad",
                                id: ad.id,
                                label: ad.title,
                                subtitle: ad.restaurantName,
                              })}
                              className="h-8 px-3 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap"
                            >
                              <Trash2 className="h-3.5 w-3.5" /> حذف نهائي
                            </button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  {archivedAds.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-12 text-muted-foreground">
                        <Megaphone className="h-8 w-8 mx-auto mb-2 opacity-30" />
                        لا توجد إعلانات محذوفة في الأرشيف
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            )}
          </div>
        )}

        {/* ── Sub-tab 3: Archived Ad Invoices ── */}
        {activeSubTab === "ad-invoices" && canSeeAds && (
          <div className="overflow-x-auto">
            {archivedAdInvLoading ? (
              <div className="p-8 text-center text-muted-foreground">جاري التحميل...</div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/20">
                    <TableHead className="text-right font-bold">#</TableHead>
                    <TableHead className="text-right font-bold">المنشأة</TableHead>
                    <TableHead className="text-right font-bold">الإعلان</TableHead>
                    <TableHead className="text-right font-bold">المبلغ</TableHead>
                    <TableHead className="text-right font-bold">تاريخ الاستحقاق</TableHead>
                    <TableHead className="text-right font-bold">الإجراءات</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {archivedAdInvoices.map((inv) => (
                    <TableRow key={inv.id} className="hover:bg-muted/20 transition-colors opacity-90">
                      <TableCell className="text-muted-foreground text-xs font-mono">#{inv.id}</TableCell>
                      <TableCell className="font-bold text-sm">{inv.restaurantName}</TableCell>
                      <TableCell className="text-sm text-muted-foreground truncate max-w-[200px]">{inv.adTitle}</TableCell>
                      <TableCell className="font-black text-sm whitespace-nowrap" dir="ltr">
                        {inv.amount.toLocaleString("en-US")} {inv.currency}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {formatGregorianDate(inv.dueDate)}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => setConfirmTarget({
                              mode: "restore",
                              kind: "ad-invoice",
                              id: inv.id,
                              label: `فاتورة إعلان #${inv.id}`,
                              subtitle: inv.restaurantName,
                            })}
                            className="h-8 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap"
                          >
                            <RotateCcw className="h-3.5 w-3.5" /> استعادة
                          </button>
                          {isSuperAdmin && (
                            <button
                              onClick={() => setConfirmTarget({
                                mode: "permanent",
                                kind: "ad-invoice",
                                id: inv.id,
                                label: `فاتورة إعلان #${inv.id}`,
                                subtitle: inv.restaurantName,
                              })}
                              className="h-8 px-3 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap"
                            >
                              <Trash2 className="h-3.5 w-3.5" /> حذف نهائي
                            </button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  {archivedAdInvoices.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-12 text-muted-foreground">
                        <FileText className="h-8 w-8 mx-auto mb-2 opacity-30" />
                        لا توجد فواتير إعلانات محذوفة في الأرشيف
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            )}
          </div>
        )}

        {/* ── Sub-tab 4: Archived Subscription Invoices ── */}
        {activeSubTab === "sub-invoices" && canSeeSubInvoices && (
          <div className="overflow-x-auto">
            {archivedSubInvLoading ? (
              <div className="p-8 text-center text-muted-foreground">جاري التحميل...</div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/20">
                    <TableHead className="text-right font-bold">#</TableHead>
                    <TableHead className="text-right font-bold">المنشأة</TableHead>
                    <TableHead className="text-right font-bold">المبلغ</TableHead>
                    <TableHead className="text-right font-bold">تاريخ الاستحقاق</TableHead>
                    <TableHead className="text-right font-bold">الملاحظات</TableHead>
                    <TableHead className="text-right font-bold">الإجراءات</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {archivedSubInvoices.map((inv) => (
                    <TableRow key={inv.id} className="hover:bg-muted/20 transition-colors opacity-90">
                      <TableCell className="text-muted-foreground text-xs font-mono">#{inv.id}</TableCell>
                      <TableCell className="font-bold text-sm">{inv.restaurantName}</TableCell>
                      <TableCell className="font-black text-sm whitespace-nowrap" dir="ltr">
                        {inv.amount.toLocaleString("en-US")} {inv.currency}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {formatGregorianDate(inv.dueDate)}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground truncate max-w-[220px]">
                        {inv.notes || "—"}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => setConfirmTarget({
                              mode: "restore",
                              kind: "sub-invoice",
                              id: inv.id,
                              label: `فاتورة اشتراك #${inv.id}`,
                              subtitle: inv.restaurantName,
                            })}
                            className="h-8 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap"
                          >
                            <RotateCcw className="h-3.5 w-3.5" /> استعادة
                          </button>
                          {isSuperAdmin && (
                            <button
                              onClick={() => setConfirmTarget({
                                mode: "permanent",
                                kind: "sub-invoice",
                                id: inv.id,
                                label: `فاتورة اشتراك #${inv.id}`,
                                subtitle: inv.restaurantName,
                              })}
                              className="h-8 px-3 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap"
                            >
                              <Trash2 className="h-3.5 w-3.5" /> حذف نهائي
                            </button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  {archivedSubInvoices.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-12 text-muted-foreground">
                        <FileText className="h-8 w-8 mx-auto mb-2 opacity-30" />
                        لا توجد فواتير اشتراكات محذوفة في الأرشيف
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            )}
          </div>
        )}
      </Card>

      {/* ── Restore / Permanent Delete Confirmation Modal ── */}
      {confirmTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200" dir="rtl">
          <div className="bg-background rounded-[1.5rem] border shadow-2xl max-w-sm w-full p-6 space-y-5 animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3">
              <div className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 ${confirmTarget.mode === "restore" ? "bg-emerald-100" : "bg-red-100"}`}>
                {confirmTarget.mode === "restore" ? (
                  <RotateCcw className="h-6 w-6 text-emerald-600" />
                ) : (
                  <AlertTriangle className="h-6 w-6 text-red-600" />
                )}
              </div>
              <div>
                <h3 className={`font-black text-lg ${confirmTarget.mode === "restore" ? "text-emerald-700" : "text-red-700"}`}>
                  {confirmTarget.mode === "restore" ? "استعادة من الأرشيف" : "تأكيد الحذف النهائي"}
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {confirmTarget.mode === "restore"
                    ? "سيعود العنصر إلى القائمة النشطة"
                    : "لا يمكن التراجع عن هذا الإجراء"}
                </p>
              </div>
            </div>

            <div className={`rounded-xl p-4 text-sm space-y-1.5 border ${confirmTarget.mode === "restore" ? "bg-emerald-50 border-emerald-200" : "bg-red-50 border-red-200"}`}>
              <p className="font-black text-foreground">{confirmTarget.label}</p>
              {confirmTarget.subtitle && (
                <p className="text-xs text-muted-foreground">{confirmTarget.subtitle}</p>
              )}
              {confirmTarget.mode === "restore" && confirmTarget.kind === "ad" && (
                <p className="text-xs text-emerald-800 pt-1">
                  سيُستعاد الإعلان بحالة متوقف مؤقتاً لتتمكن من مراجعته وتفعيله.
                </p>
              )}
              {confirmTarget.mode === "permanent" && (
                <p className="text-xs text-red-700 pt-1 font-bold">
                  سيتم الحذف نهائياً من قاعدة البيانات ولا يمكن استرجاعه لاحقاً.
                </p>
              )}
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => actionMutation.mutate(confirmTarget)}
                disabled={actionMutation.isPending}
                className={`flex-1 h-11 rounded-xl text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60 ${
                  confirmTarget.mode === "restore"
                    ? "bg-emerald-600 hover:bg-emerald-700"
                    : "bg-red-600 hover:bg-red-700"
                }`}
              >
                {actionMutation.isPending ? (
                  <><div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" /> جاري التنفيذ...</>
                ) : confirmTarget.mode === "restore" ? (
                  <><RotateCcw className="h-4 w-4" /> تأكيد الاستعادة</>
                ) : (
                  <><Trash2 className="h-4 w-4" /> حذف نهائي</>
                )}
              </button>
              <button
                onClick={() => setConfirmTarget(null)}
                disabled={actionMutation.isPending}
                className="flex-1 h-11 rounded-xl border-2 font-bold text-sm hover:bg-muted transition-colors"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
