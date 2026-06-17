import React from "react";
import {
  useGetAdminOverview,
  useUpdateRestaurantApproval,
  useUpdateRestaurantSubscription,
  useListAdminAds,
  useCreateAd,
  useUpdateAd,
  useDeleteAd,
  useListAdInvoices,
  useCreateAdInvoice,
  useUpdateAdInvoice,
  useListCities,
  getGetAdminOverviewQueryKey,
  getListAdminAdsQueryKey,
  getListAdInvoicesQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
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
} from "lucide-react";

type AdminTab = "restaurants" | "cafes" | "ads" | "invoices";

export default function AdminDashboard() {
  const [tab, setTab] = useState<AdminTab>("restaurants");
  const [showAdForm, setShowAdForm] = useState(false);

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
  const { data: invoices, isLoading: invoicesLoading } = useListAdInvoices();
  const { data: cities } = useListCities();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const updateApproval = useUpdateRestaurantApproval();
  const updateSub = useUpdateRestaurantSubscription();
  const createAd = useCreateAd();
  const updateAd = useUpdateAd();
  const deleteAd = useDeleteAd();
  const updateInvoice = useUpdateAdInvoice();
  const createInvoice = useCreateAdInvoice();

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: getGetAdminOverviewQueryKey() });
    queryClient.invalidateQueries({ queryKey: getListAdminAdsQueryKey() });
    queryClient.invalidateQueries({ queryKey: getListAdInvoicesQueryKey() });
  };

  const handleApproval = (id: number, status: "approved" | "pending" | "hidden") => {
    updateApproval.mutate(
      { restaurantId: id, data: { approvalStatus: status } },
      { onSuccess: () => { queryClient.invalidateQueries({ queryKey: getGetAdminOverviewQueryKey() }); toast({ title: "تم التحديث" }); } }
    );
  };

  const handleSubscription = (id: number, status: "active" | "expired") => {
    const end = new Date();
    if (status === "active") end.setDate(end.getDate() + 30);
    updateSub.mutate(
      { restaurantId: id, data: { subscriptionStatus: status, subscriptionEndsAt: end.toISOString() } },
      { onSuccess: () => { queryClient.invalidateQueries({ queryKey: getGetAdminOverviewQueryKey() }); toast({ title: "تم التحديث" }); } }
    );
  };

  const handleCreateAd = () => {
    if (!adForm.restaurantId || !adForm.cityId || !adForm.imageUrl || !adForm.title || !adForm.startDate || !adForm.endDate || !adForm.price) {
      toast({ title: "يرجى ملء جميع الحقول المطلوبة", variant: "destructive" });
      return;
    }
    createAd.mutate(
      {
        data: {
          restaurantId: Number(adForm.restaurantId),
          cityId: Number(adForm.cityId),
          kind: adForm.kind,
          imageUrl: adForm.imageUrl,
          title: adForm.title,
          description: adForm.description,
          startDate: adForm.startDate,
          endDate: adForm.endDate,
          price: Number(adForm.price),
        },
      },
      {
        onSuccess: () => {
          invalidateAll();
          setShowAdForm(false);
          setAdForm({ restaurantId: "", cityId: "", kind: "restaurant", imageUrl: "", title: "", description: "", startDate: "", endDate: "", price: "" });
          toast({ title: "تم إنشاء الإعلان", description: "الإعلان نشط الآن" });
        },
      }
    );
  };

  const handleAdStatus = (adId: number, status: "active" | "paused" | "expired") => {
    updateAd.mutate(
      { adId, data: { status } },
      { onSuccess: () => { invalidateAll(); toast({ title: "تم تحديث حالة الإعلان" }); } }
    );
  };

  const handleDeleteAd = (adId: number) => {
    deleteAd.mutate(
      { adId },
      { onSuccess: () => { invalidateAll(); toast({ title: "تم حذف الإعلان" }); } }
    );
  };

  const handleInvoiceStatus = (invoiceId: number, status: "paid" | "cancelled") => {
    updateInvoice.mutate(
      { invoiceId, data: { status } },
      { onSuccess: () => { invalidateAll(); toast({ title: status === "paid" ? "تم تسجيل الدفع" : "تم إلغاء الفاتورة" }); } }
    );
  };

  const handleCreateInvoice = (adId: number, restaurantId: number, price: number, title: string) => {
    const due = new Date();
    due.setDate(due.getDate() + 7);
    createInvoice.mutate(
      {
        data: {
          adId,
          restaurantId,
          amount: price,
          dueDate: due.toISOString(),
          notes: `فاتورة إعلان: ${title}`,
        },
      },
      { onSuccess: () => { invalidateAll(); toast({ title: "تم إصدار الفاتورة" }); } }
    );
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

  const tabs: { key: AdminTab; label: string; icon: typeof Store }[] = [
    { key: "restaurants", label: "المطاعم", icon: Store },
    { key: "cafes", label: "الكفيهات", icon: Store },
    { key: "ads", label: "الإعلانات", icon: Megaphone },
    { key: "invoices", label: "فواتير الإعلانات", icon: FileText },
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-20 md:pb-0">

      {/* Header */}
      <div className="relative overflow-hidden rounded-[2rem] bg-[linear-gradient(135deg,hsl(var(--primary)/0.15),hsl(var(--primary)/0.06)_40%,hsl(var(--background))_100%)] border shadow-[0_16px_50px_-25px_hsl(var(--primary)/0.4)] p-6 md:p-8">
        <div className="absolute -top-10 left-10 h-32 w-32 rounded-full bg-primary/10 blur-3xl" />
        <div className="relative space-y-1">
          <p className="text-sm text-muted-foreground font-medium">لوحة الإدارة المركزية</p>
          <h1 className="text-3xl font-black tracking-tight">إدارة المطاعم والإعلانات</h1>
          <p className="text-muted-foreground text-sm">نظرة شاملة على النظام والاشتراكات والإعلانات</p>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          { label: "إجمالي المطاعم", value: overview.totalRestaurants, icon: Store, color: "bg-primary/10 text-primary", numColor: "" },
          { label: "اشتراكات نشطة", value: overview.activeSubscriptions, icon: ShieldCheck, color: "bg-emerald-100 text-emerald-600", numColor: "text-emerald-600" },
          { label: "إجمالي النقرات", value: overview.totalCallClicks + overview.totalLocationClicks, icon: Activity, color: "bg-blue-100 text-blue-600", numColor: "text-blue-600" },
          { label: "طلبات معلقة", value: overview.pendingApprovals, icon: Calendar, color: "bg-amber-100 text-amber-600", numColor: "text-amber-600" },
          { label: "إعلانات نشطة", value: overview.totalActiveAds, icon: Megaphone, color: "bg-rose-100 text-rose-600", numColor: "text-rose-600" },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label} className="rounded-[1.5rem] border-border/60 shadow-sm bg-card/90 backdrop-blur">
              <CardContent className="p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-0.5">{kpi.label}</p>
                  <h3 className={`text-2xl font-black ${kpi.numColor}`}>{kpi.value}</h3>
                </div>
                <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 shadow-sm ${kpi.color}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Tabs — scrollable row to fit 4 tabs */}
      <div className="flex gap-2 bg-muted/40 rounded-2xl p-1.5 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
        {tabs.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={cn(
              "shrink-0 flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl text-sm font-bold transition-all whitespace-nowrap",
              tab === key ? "bg-white shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {/* ── SHARED TABLE: Restaurants and Cafes ── */}
      {(tab === "restaurants" || tab === "cafes") && (() => {
        const rows = overview.restaurants.filter((r) => tab === "restaurants" ? r.kind !== "cafe" : r.kind === "cafe");
        const emptyLabel = tab === "restaurants" ? "لا يوجد مطاعم حالياً" : "لا يوجد كفيهات حالياً";
        return (
          <Card className="rounded-[1.5rem] border-border/60 shadow-sm overflow-hidden">
            <CardHeader className="bg-muted/30 border-b px-6 py-4">
              <CardTitle className="font-black text-xl flex items-center gap-2">
                <Store className="h-5 w-5 text-primary" />
                {tab === "restaurants" ? "إدارة المطاعم" : "إدارة الكفيهات"}
                <Badge variant="outline" className="rounded-full text-xs mr-2">{rows.length}</Badge>
              </CardTitle>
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
                      <TableRow className="hover:bg-muted/20 transition-colors">
                        <TableCell className="font-bold whitespace-nowrap">
                          <div>
                            {restaurant.name}
                            {restaurant.email && (
                              <p className="text-xs text-muted-foreground font-normal mt-0.5">{restaurant.email}</p>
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
                          {restaurant.approvalStatus === "approved" ? (
                            <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100 border-none rounded-full px-3 gap-1">
                              <Eye className="w-3 h-3" /> منشور
                            </Badge>
                          ) : restaurant.approvalStatus === "hidden" ? (
                            <Badge variant="secondary" className="rounded-full px-3 gap-1">
                              <EyeOff className="w-3 h-3" /> مخفي
                            </Badge>
                          ) : (
                            <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100 border-none rounded-full px-3">معلق</Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          {restaurant.subscriptionStatus === "active" ? (
                            <div className="text-xs">
                              <span className="text-emerald-600 font-black block">نشط</span>
                              <span className="text-muted-foreground">{new Date(restaurant.subscriptionEndsAt).toLocaleDateString("ar-SA")}</span>
                            </div>
                          ) : (
                            <Badge variant="destructive" className="rounded-full px-3">منتهي</Badge>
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
                            {restaurant.approvalStatus === "pending" && (
                              <button
                                onClick={() => handleApproval(restaurant.id, "approved")}
                                className="h-8 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors"
                              >
                                <CheckCircle className="h-3.5 w-3.5" /> قبول / اعتماد
                              </button>
                            )}
                            <div className="flex items-center gap-2">
                              <Select onValueChange={(v: any) => handleApproval(restaurant.id, v)} defaultValue={restaurant.approvalStatus}>
                                <SelectTrigger className="h-9 w-28 text-xs rounded-xl border-2">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="approved">نشر</SelectItem>
                                  <SelectItem value="hidden">إخفاء</SelectItem>
                                  <SelectItem value="pending">تعليق</SelectItem>
                                </SelectContent>
                              </Select>
                              <Select onValueChange={(v: any) => handleSubscription(restaurant.id, v)} defaultValue={restaurant.subscriptionStatus}>
                                <SelectTrigger className="h-9 w-32 text-xs rounded-xl border-2">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="active">تفعيل +30 يوم</SelectItem>
                                  <SelectItem value="expired">إنهاء الاشتراك</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                        </TableCell>
                      </TableRow>
                      {restaurant.approvalStatus === "pending" && restaurant.commercialRegImageUrl && (
                        <TableRow key={`${restaurant.id}-reg`} className="bg-amber-50/50">
                          <TableCell colSpan={7} className="py-2 px-6">
                            <div className="flex items-center gap-3 text-xs">
                              <span className="text-amber-700 font-bold">📋 السجل التجاري:</span>
                              <a
                                href={restaurant.commercialRegImageUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-primary underline underline-offset-2 hover:text-primary/80"
                              >
                                عرض صورة السجل التجاري
                              </a>
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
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
              <div className="flex items-center justify-between">
                <CardTitle className="font-black text-xl flex items-center gap-2">
                  <Megaphone className="h-5 w-5 text-primary" />
                  إدارة الإعلانات
                </CardTitle>
                <button
                  onClick={() => setShowAdForm(!showAdForm)}
                  className="flex items-center gap-2 h-9 px-4 bg-primary text-white rounded-xl text-sm font-bold hover:bg-primary/90 transition-all"
                >
                  <Plus className="h-4 w-4" />
                  إعلان جديد
                </button>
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
                    <Select value={adForm.kind} onValueChange={(v: any) => setAdForm((p) => ({ ...p, kind: v }))}>
                      <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="restaurant">مطاعم</SelectItem>
                        <SelectItem value="cafe">كفيهات</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1 md:col-span-2">
                    <label className="text-xs font-bold text-muted-foreground">رابط صورة الإعلان *</label>
                    <input
                      className="w-full h-10 rounded-xl border bg-background px-3 text-sm"
                      placeholder="https://..."
                      value={adForm.imageUrl}
                      onChange={(e) => setAdForm((p) => ({ ...p, imageUrl: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-muted-foreground">عنوان الإعلان *</label>
                    <input
                      className="w-full h-10 rounded-xl border bg-background px-3 text-sm"
                      placeholder="عنوان الإعلان"
                      value={adForm.title}
                      onChange={(e) => setAdForm((p) => ({ ...p, title: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-1 md:col-span-2">
                    <label className="text-xs font-bold text-muted-foreground">وصف الإعلان</label>
                    <input
                      className="w-full h-10 rounded-xl border bg-background px-3 text-sm"
                      placeholder="وصف مختصر للإعلان"
                      value={adForm.description}
                      onChange={(e) => setAdForm((p) => ({ ...p, description: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-muted-foreground">تاريخ البداية *</label>
                    <input
                      type="date"
                      className="w-full h-10 rounded-xl border bg-background px-3 text-sm"
                      value={adForm.startDate}
                      onChange={(e) => setAdForm((p) => ({ ...p, startDate: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-muted-foreground">تاريخ الانتهاء *</label>
                    <input
                      type="date"
                      className="w-full h-10 rounded-xl border bg-background px-3 text-sm"
                      value={adForm.endDate}
                      onChange={(e) => setAdForm((p) => ({ ...p, endDate: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-muted-foreground">تكلفة الإعلان (ريال) *</label>
                    <input
                      type="number"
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
                    {(allAds ?? []).map((ad) => (
                      <TableRow key={ad.id} className="hover:bg-muted/20 transition-colors">
                        <TableCell>
                          {ad.imageUrl && (
                            <div className="w-20 rounded-lg overflow-hidden" style={{ aspectRatio: "406/136" }}>
                              <img src={ad.imageUrl} alt={ad.title} className="w-full h-full object-cover" />
                            </div>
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
                              <XCircle className="w-3 h-3" /> منتهي
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            <Select onValueChange={(v: any) => handleAdStatus(ad.id, v)} defaultValue={ad.status}>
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
                              onClick={() => handleCreateInvoice(ad.id, ad.restaurantId, ad.price, ad.title)}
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
                    {(allAds ?? []).length === 0 && (
                      <TableRow>
                        <TableCell colSpan={9} className="text-center py-12 text-muted-foreground">
                          لا توجد إعلانات — أنشئ إعلانك الأول
                        </TableCell>
                      </TableRow>
                    )}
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
          <CardHeader className="bg-muted/30 border-b px-6 py-4">
            <CardTitle className="font-black text-xl flex items-center gap-2">
              <FileText className="h-5 w-5 text-primary" />
              فواتير الإعلانات
              <Badge className="bg-primary/10 text-primary border-none rounded-full text-xs mr-2">
                مستقلة عن الاشتراكات
              </Badge>
            </CardTitle>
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
                  {(invoices ?? []).map((inv) => (
                    <TableRow key={inv.id} className="hover:bg-muted/20 transition-colors">
                      <TableCell className="font-black text-primary">#INV-{String(inv.id).padStart(4, "0")}</TableCell>
                      <TableCell className="font-bold whitespace-nowrap">{inv.restaurantName}</TableCell>
                      <TableCell className="text-muted-foreground max-w-[140px] truncate">{inv.adTitle}</TableCell>
                      <TableCell className="font-black whitespace-nowrap">{inv.amount} ريال</TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {new Date(inv.dueDate).toLocaleDateString("ar-SA")}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {inv.paidAt ? new Date(inv.paidAt).toLocaleDateString("ar-SA") : "—"}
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
                        {inv.status === "pending" && (
                          <div className="flex gap-1.5">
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
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                  {(invoices ?? []).length === 0 && (
                    <TableRow>
                      <TableCell colSpan={9} className="text-center py-12 text-muted-foreground">
                        لا توجد فواتير إعلانات بعد — أنشئ إعلاناً وأصدر له فاتورة
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
