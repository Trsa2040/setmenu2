import { useGetAdminOverview, useUpdateRestaurantApproval, useUpdateRestaurantSubscription, getGetAdminOverviewQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Store, ShieldCheck, Check, X, Calendar, Activity, Eye, EyeOff } from "lucide-react";
import { useState } from "react";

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
        }
      }
    );
  };

  const handleSubscription = (id: number, status: "active" | "expired", daysToAdd: number = 30) => {
    const end = new Date();
    if (status === 'active') {
      end.setDate(end.getDate() + daysToAdd);
    }
    
    updateSub.mutate(
      { restaurantId: id, data: { subscriptionStatus: status, subscriptionEndsAt: end.toISOString() } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetAdminOverviewQueryKey() });
          toast({ title: "تم التحديث", description: "تم تحديث حالة الاشتراك للمطعم" });
        }
      }
    );
  };

  if (isLoading) {
    return <div className="p-8 text-center animate-pulse">جاري تحميل الإدارة...</div>;
  }

  if (!overview) {
    return <div className="p-8 text-center">لا يوجد بيانات.</div>;
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-20 md:pb-0">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">لوحة الإدارة المركزية</h1>
        <p className="text-muted-foreground mt-1">نظرة عامة على النظام والمطاعم المشتركة</p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="rounded-2xl border-border/50 shadow-sm">
          <CardContent className="p-6 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground mb-1">إجمالي المطاعم</p>
              <h3 className="text-3xl font-bold">{overview.totalRestaurants}</h3>
            </div>
            <div className="w-12 h-12 bg-primary/10 text-primary rounded-xl flex items-center justify-center"><Store /></div>
          </CardContent>
        </Card>
        <Card className="rounded-2xl border-border/50 shadow-sm">
          <CardContent className="p-6 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground mb-1">اشتراكات نشطة</p>
              <h3 className="text-3xl font-bold text-emerald-600">{overview.activeSubscriptions}</h3>
            </div>
            <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-xl flex items-center justify-center"><ShieldCheck /></div>
          </CardContent>
        </Card>
        <Card className="rounded-2xl border-border/50 shadow-sm">
          <CardContent className="p-6 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground mb-1">إجمالي النقرات</p>
              <h3 className="text-3xl font-bold">{overview.totalCallClicks + overview.totalLocationClicks}</h3>
            </div>
            <div className="w-12 h-12 bg-blue-100 text-blue-600 rounded-xl flex items-center justify-center"><Activity /></div>
          </CardContent>
        </Card>
        <Card className="rounded-2xl border-border/50 shadow-sm">
          <CardContent className="p-6 flex items-center justify-between">
             <div>
              <p className="text-sm font-medium text-muted-foreground mb-1">طلبات معلقة</p>
              <h3 className="text-3xl font-bold text-amber-600">{overview.pendingApprovals}</h3>
            </div>
            <div className="w-12 h-12 bg-amber-100 text-amber-600 rounded-xl flex items-center justify-center"><Calendar /></div>
          </CardContent>
        </Card>
      </div>

      {/* Restaurants Table */}
      <Card className="rounded-2xl border-border/50 shadow-sm overflow-hidden">
        <CardHeader className="bg-muted/30 border-b">
          <CardTitle>إدارة المطاعم</CardTitle>
        </CardHeader>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-right">المطعم</TableHead>
                <TableHead className="text-right">المدينة</TableHead>
                <TableHead className="text-right">الظهور</TableHead>
                <TableHead className="text-right">الاشتراك</TableHead>
                <TableHead className="text-right">التفاعل</TableHead>
                <TableHead className="text-right">إجراءات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {overview.restaurants.map((restaurant) => (
                <TableRow key={restaurant.id}>
                  <TableCell className="font-medium whitespace-nowrap">{restaurant.name}</TableCell>
                  <TableCell className="whitespace-nowrap">{restaurant.cityNameAr}</TableCell>
                  <TableCell>
                    {restaurant.approvalStatus === 'approved' ? (
                      <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100 border-none px-2 py-1"><Eye className="w-3 h-3 ml-1" /> منشور</Badge>
                    ) : restaurant.approvalStatus === 'hidden' ? (
                       <Badge variant="secondary" className="px-2 py-1"><EyeOff className="w-3 h-3 ml-1" /> مخفي</Badge>
                    ) : (
                      <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100 border-none px-2 py-1">معلق</Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    {restaurant.subscriptionStatus === 'active' ? (
                      <div className="text-xs">
                        <span className="text-emerald-600 font-bold block">نشط</span>
                        <span className="text-muted-foreground">{new Date(restaurant.subscriptionEndsAt).toLocaleDateString('ar-SA')}</span>
                      </div>
                    ) : (
                      <Badge variant="destructive" className="px-2 py-1">منتهي</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    <span className="block">{restaurant.analytics.callClicks} اتصال</span>
                    <span className="block">{restaurant.analytics.locationClicks} موقع</span>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                       <Select 
                          onValueChange={(v: any) => handleApproval(restaurant.id, v)} 
                          defaultValue={restaurant.approvalStatus}
                        >
                          <SelectTrigger className="h-8 w-28 text-xs rounded-lg">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="approved">نشر</SelectItem>
                            <SelectItem value="hidden">إخفاء</SelectItem>
                            <SelectItem value="pending">تعليق</SelectItem>
                          </SelectContent>
                        </Select>

                        <Select 
                          onValueChange={(v: any) => handleSubscription(restaurant.id, v as any)} 
                          defaultValue={restaurant.subscriptionStatus}
                        >
                          <SelectTrigger className="h-8 w-28 text-xs rounded-lg">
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
                  <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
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
