import { useGetAdminOverview, useUpdateRestaurantApproval, useUpdateRestaurantSubscription, getGetAdminOverviewQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Store, ShieldCheck, Calendar, Activity, Eye, EyeOff, PhoneCall, MapPin } from "lucide-react";

export default function AdminDashboard() {
  const { data: overview, isLoading } = useGetAdminOverview();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const updateApproval = useUpdateRestaurantApproval();
  const updateSub = useUpdateRestaurantSubscription();

  const handleApproval = (id: number, status: "approved" | "pending" | "hidden") => {
    updateApproval.mutate(
      { restaurantId: id, data: { approvalStatus: status } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetAdminOverviewQueryKey() });
          toast({ title: "تم التحديث", description: "تم تحديث حالة الظهور للمطعم" });
        },
      }
    );
  };

  const handleSubscription = (id: number, status: "active" | "expired") => {
    const end = new Date();
    if (status === "active") end.setDate(end.getDate() + 30);
    updateSub.mutate(
      { restaurantId: id, data: { subscriptionStatus: status, subscriptionEndsAt: end.toISOString() } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetAdminOverviewQueryKey() });
          toast({ title: "تم التحديث", description: "تم تحديث حالة الاشتراك للمطعم" });
        },
      }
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

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-20 md:pb-0">

      {/* Header */}
      <div className="relative overflow-hidden rounded-[2rem] bg-[linear-gradient(135deg,hsl(var(--primary)/0.15),hsl(var(--primary)/0.06)_40%,hsl(var(--background))_100%)] border shadow-[0_16px_50px_-25px_hsl(var(--primary)/0.4)] p-6 md:p-8">
        <div className="absolute -top-10 left-10 h-32 w-32 rounded-full bg-primary/10 blur-3xl" />
        <div className="relative space-y-2">
          <p className="text-sm text-muted-foreground font-medium">لوحة الإدارة المركزية</p>
          <h1 className="text-3xl font-black tracking-tight">إدارة المطاعم والاشتراكات</h1>
          <p className="text-muted-foreground">نظرة شاملة على النظام والمطاعم المشتركة في المنصة</p>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "إجمالي المطاعم", value: overview.totalRestaurants, icon: Store, color: "bg-primary/10 text-primary", numColor: "" },
          { label: "اشتراكات نشطة", value: overview.activeSubscriptions, icon: ShieldCheck, color: "bg-emerald-100 text-emerald-600", numColor: "text-emerald-600" },
          { label: "إجمالي النقرات", value: overview.totalCallClicks + overview.totalLocationClicks, icon: Activity, color: "bg-blue-100 text-blue-600", numColor: "text-blue-600" },
          { label: "طلبات معلقة", value: overview.pendingApprovals, icon: Calendar, color: "bg-amber-100 text-amber-600", numColor: "text-amber-600" },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label} className="rounded-[1.5rem] border-border/60 shadow-sm bg-card/90 backdrop-blur">
              <CardContent className="p-5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-1">{kpi.label}</p>
                  <h3 className={`text-3xl font-black ${kpi.numColor}`}>{kpi.value}</h3>
                </div>
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-sm ${kpi.color}`}>
                  <Icon className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Restaurants Table */}
      <Card className="rounded-[1.5rem] border-border/60 shadow-sm overflow-hidden">
        <CardHeader className="bg-muted/30 border-b px-6 py-5">
          <CardTitle className="font-black text-xl">إدارة المطاعم</CardTitle>
        </CardHeader>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/20">
                <TableHead className="text-right font-bold">المطعم</TableHead>
                <TableHead className="text-right font-bold">المدينة</TableHead>
                <TableHead className="text-right font-bold">النوع</TableHead>
                <TableHead className="text-right font-bold">الظهور</TableHead>
                <TableHead className="text-right font-bold">الاشتراك</TableHead>
                <TableHead className="text-right font-bold">التفاعل</TableHead>
                <TableHead className="text-right font-bold">إجراءات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {overview.restaurants.map((restaurant) => (
                <TableRow key={restaurant.id} className="hover:bg-muted/20 transition-colors">
                  <TableCell className="font-bold whitespace-nowrap">{restaurant.name}</TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">{restaurant.cityNameAr}</TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">{restaurant.cuisineType || restaurant.kind}</TableCell>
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
                      <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100 border-none rounded-full px-3">
                        معلق
                      </Badge>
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
                    <div className="flex flex-col gap-1 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1"><PhoneCall className="h-3 w-3 text-primary" /> {restaurant.analytics.callClicks} اتصال</span>
                      <span className="flex items-center gap-1"><MapPin className="h-3 w-3 text-indigo-500" /> {restaurant.analytics.locationClicks} موقع</span>
                    </div>
                  </TableCell>
                  <TableCell>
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
                  </TableCell>
                </TableRow>
              ))}
              {overview.restaurants.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-12 text-muted-foreground">
                    لا يوجد مطاعم حالياً
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
}
