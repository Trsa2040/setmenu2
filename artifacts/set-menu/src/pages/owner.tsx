import { useState, useRef } from "react";
import { useLocation } from "wouter";
import { useGetRestaurant, useUpdateRestaurantProfile, useUpdateMealPackage, useReplaceMenuGallery, getGetRestaurantQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Save, Image as ImageIcon, Plus, CheckCircle2, PhoneCall, MapPin, Share2, TrendingUp, LayoutDashboard, UtensilsCrossed, UserCog, LogOut } from "lucide-react";
import { useAuth } from "@/lib/auth";

export default function OwnerDashboard() {
  const { user, logout } = useAuth();
  const [, navigate] = useLocation();
  const restaurantId = user?.id ?? 0;

  const { data: restaurant, isLoading } = useGetRestaurant(restaurantId, { query: { enabled: restaurantId > 0, queryKey: ["restaurant", restaurantId] } });
  const updateProfile = useUpdateRestaurantProfile();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const handleLogout = async () => {
    await logout();
    navigate("/management/login");
  };

  const [profileForm, setProfileForm] = useState({ name: "", summary: "", phone: "", googleMapsUrl: "", cuisineType: "" });

  const isInit = useRef(false);
  if (restaurant && !isInit.current) {
    setProfileForm({
      name: restaurant.name || "",
      summary: restaurant.summary || "",
      phone: restaurant.phone || "",
      googleMapsUrl: restaurant.googleMapsUrl || "",
      cuisineType: restaurant.cuisineType || "",
    });
    isInit.current = true;
  }

  const handleProfileSave = () => {
    updateProfile.mutate(
      { restaurantId, data: profileForm },
      {
        onSuccess: (data) => {
          queryClient.setQueryData(getGetRestaurantQueryKey(restaurantId), data);
          toast({ title: "تم الحفظ", description: "تم تحديث الملف الشخصي بنجاح" });
        },
        onError: () => {
          toast({ variant: "destructive", title: "خطأ", description: "فشل حفظ الملف الشخصي" });
        },
      }
    );
  };

  if (isLoading) {
    return (
      <div className="h-[60dvh] flex flex-col items-center justify-center gap-4">
        <div className="w-16 h-16 rounded-full bg-primary/10 animate-pulse" />
        <p className="text-muted-foreground animate-pulse">جاري تحميل لوحة التحكم...</p>
      </div>
    );
  }

  if (!restaurant) {
    return <div className="p-8 text-center text-muted-foreground">لا يمكن العثور على المطعم</div>;
  }

  const isActive = restaurant.subscriptionStatus === "active";
  const isRejected = restaurant.approvalStatus === "rejected";

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-20 md:pb-0">

      {/* Rejection banner */}
      {isRejected && (
        <div className="rounded-[1.5rem] border border-red-200 bg-red-50 px-5 py-4 flex items-start gap-4">
          <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center shrink-0 mt-0.5">
            <span className="text-red-600 text-lg">✕</span>
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-black text-red-700 text-base mb-1">طلبك مرفوض</p>
            <p className="text-sm text-red-600 leading-relaxed">
              {(restaurant as any).rejectionReason
                ? (restaurant as any).rejectionReason
                : "لم يتم تقديم سبب للرفض. يرجى التواصل مع الإدارة."}
            </p>
            <p className="text-xs text-red-400 mt-2">يمكنك تعديل بياناتك وإعادة التقديم أو التواصل مع فريق الدعم.</p>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="relative overflow-hidden rounded-[2rem] bg-[linear-gradient(135deg,hsl(var(--primary)/0.15),hsl(var(--primary)/0.06)_40%,hsl(var(--background))_100%)] border shadow-[0_16px_50px_-25px_hsl(var(--primary)/0.4)] p-6 md:p-8">
        <div className="absolute -top-10 left-10 h-32 w-32 rounded-full bg-primary/10 blur-3xl" />
        <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 flex-1">
            <p className="text-sm text-muted-foreground font-medium">لوحة تحكم المنشأة</p>
            <h1 className="text-3xl font-black tracking-tight">{restaurant.name}</h1>
            <p className="text-muted-foreground">أهلاً بك — إدارة عروضك اليومية وبيانات منشأتك من هنا</p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => { void handleLogout(); }}
            className="shrink-0 gap-2 rounded-xl text-muted-foreground hover:text-destructive hover:border-destructive/40"
          >
            <LogOut className="h-4 w-4" />
            خروج
          </Button>
          <div className={`flex items-center gap-4 rounded-2xl border px-5 py-4 bg-card/80 backdrop-blur shadow-sm shrink-0 ${isActive ? "border-emerald-200" : "border-destructive/20"}`}>
            <div className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 ${isActive ? "bg-emerald-100 text-emerald-600" : "bg-destructive/10 text-destructive"}`}>
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <div className="text-xs text-muted-foreground font-medium">حالة الاشتراك</div>
              <div className={`font-black text-lg ${isActive ? "text-emerald-600" : "text-destructive"}`}>
                {isActive ? "نشط" : "منتهي"}
              </div>
            </div>
            {isActive && (
              <div className="text-xs text-muted-foreground border-r border-border pr-4 mr-1">
                <span className="block">ينتهي في</span>
                <span className="font-bold text-foreground">{new Date(restaurant.subscriptionEndsAt).toLocaleDateString("ar-SA")}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <Tabs defaultValue="overview" className="w-full">
        <TabsList className="w-full md:w-auto inline-flex flex-wrap h-auto p-1.5 bg-background/85 backdrop-blur border rounded-[1.4rem] shadow-sm mb-6 gap-1">
          <TabsTrigger value="overview" className="flex-1 md:flex-none rounded-[1rem] gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-md data-[state=active]:shadow-primary/20 font-bold">
            <LayoutDashboard className="h-4 w-4" />
            نظرة عامة
          </TabsTrigger>
          <TabsTrigger value="packages" className="flex-1 md:flex-none rounded-[1rem] gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-md data-[state=active]:shadow-primary/20 font-bold">
            <UtensilsCrossed className="h-4 w-4" />
            العروض
          </TabsTrigger>
          <TabsTrigger value="profile" className="flex-1 md:flex-none rounded-[1rem] gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-md data-[state=active]:shadow-primary/20 font-bold">
            <UserCog className="h-4 w-4" />
            البيانات
          </TabsTrigger>
        </TabsList>

        {/* Overview Tab */}
        <TabsContent value="overview" className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              { icon: PhoneCall, label: "نقرات الاتصال", value: restaurant.analytics.callClicks, color: "bg-primary/10 text-primary", numColor: "text-primary" },
              { icon: MapPin, label: "نقرات الموقع", value: restaurant.analytics.locationClicks, color: "bg-indigo-100 text-indigo-600", numColor: "text-indigo-600" },
              { icon: Share2, label: "نقرات المشاركة", value: restaurant.analytics.shareClicks, color: "bg-emerald-100 text-emerald-600", numColor: "text-emerald-600" },
            ].map((stat) => {
              const Icon = stat.icon;
              return (
                <Card key={stat.label} className="rounded-[1.5rem] border-border/60 shadow-sm bg-card/90 backdrop-blur">
                  <CardContent className="p-6 flex items-center gap-5">
                    <div className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 shadow-sm ${stat.color}`}>
                      <Icon className="h-6 w-6" />
                    </div>
                    <div>
                      <div className={`text-3xl font-black ${stat.numColor}`}>{stat.value}</div>
                      <div className="text-sm text-muted-foreground font-medium mt-0.5">{stat.label}</div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
          <Card className="rounded-[1.5rem] border-border/60 shadow-sm bg-primary/5 border-primary/10">
            <CardContent className="p-6 flex items-center gap-4">
              <TrendingUp className="h-5 w-5 text-primary shrink-0" />
              <p className="text-sm text-muted-foreground leading-7">
                إجمالي التفاعل مع صفحة مطعمك: <span className="font-black text-foreground">{restaurant.analytics.callClicks + restaurant.analytics.locationClicks + restaurant.analytics.shareClicks}</span> ضغطة. كلما كانت عروضك أوضح وأسعارك مناسبة، زاد عدد الزوار.
              </p>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Packages Tab */}
        <TabsContent value="packages" className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {restaurant.packages?.map((pkg) => (
              <PackageEditor key={pkg.id} pkg={pkg} restaurantId={restaurantId} />
            ))}
            {(restaurant.packages?.length || 0) < 9 && (
              <Card className="rounded-[1.5rem] border-dashed border-2 bg-transparent shadow-none hover:bg-muted/50 transition-colors flex flex-col items-center justify-center min-h-[280px] cursor-pointer text-muted-foreground">
                <Plus className="w-8 h-8 mb-2" />
                <p className="font-bold">إضافة باقة جديدة</p>
              </Card>
            )}
          </div>
        </TabsContent>

        {/* Profile Tab */}
        <TabsContent value="profile" className="space-y-6">
          <Card className="rounded-[1.5rem] border-border/60 shadow-sm">
            <CardHeader className="pb-4">
              <CardTitle className="font-black text-xl">بيانات المطعم</CardTitle>
              <CardDescription>هذه البيانات تظهر للعملاء في صفحة مطعمك</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="name" className="font-bold">اسم المطعم</Label>
                <Input id="name" value={profileForm.name} onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })} className="rounded-xl h-12 border-2 focus-visible:ring-primary" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="summary" className="font-bold">وصف قصير</Label>
                <Textarea id="summary" value={profileForm.summary} onChange={(e) => setProfileForm({ ...profileForm, summary: e.target.value })} className="rounded-xl resize-none min-h-[100px] border-2 focus-visible:ring-primary" />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="phone" className="font-bold">رقم الهاتف للتواصل</Label>
                  <Input id="phone" value={profileForm.phone} onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })} className="rounded-xl h-12 text-left border-2 focus-visible:ring-primary" dir="ltr" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="map" className="font-bold">رابط خرائط جوجل</Label>
                  <Input id="map" value={profileForm.googleMapsUrl} onChange={(e) => setProfileForm({ ...profileForm, googleMapsUrl: e.target.value })} className="rounded-xl h-12 text-left border-2 focus-visible:ring-primary" dir="ltr" />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="cuisineType" className="font-bold">نوع المطبخ</Label>
                <Input id="cuisineType" value={profileForm.cuisineType} onChange={(e) => setProfileForm({ ...profileForm, cuisineType: e.target.value })} className="rounded-xl h-12 border-2 focus-visible:ring-primary" />
              </div>
              <Button onClick={handleProfileSave} disabled={updateProfile.isPending} className="rounded-2xl h-12 px-8 shadow-sm font-bold gap-2">
                {updateProfile.isPending ? "جاري الحفظ..." : <><Save className="ml-2 w-4 h-4" /> حفظ التغييرات</>}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function PackageEditor({ pkg, restaurantId }: { pkg: any; restaurantId: number }) {
  const [isActive, setIsActive] = useState(pkg.isActive);
  const [price, setPrice] = useState(pkg.price);
  const updatePackage = useUpdateMealPackage();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const mealTypeLabel: Record<string, string> = {
    breakfast: "فطور",
    lunch: "غداء",
    dinner: "عشاء",
    evening: "قهوة مساء",
    coffee: "قهوة",
  };

  const mealColors: Record<string, string> = {
    breakfast: "bg-amber-100 text-amber-700",
    lunch: "bg-orange-100 text-orange-700",
    dinner: "bg-indigo-100 text-indigo-700",
    evening: "bg-rose-100 text-rose-700",
    coffee: "bg-amber-100 text-amber-800",
  };

  const handleSave = () => {
    updatePackage.mutate(
      { restaurantId, packageId: pkg.id, data: { isActive, price: Number(price) } },
      {
        onSuccess: (data) => {
          queryClient.setQueryData(getGetRestaurantQueryKey(restaurantId), (old: any) => {
            if (!old) return old;
            return { ...old, packages: old.packages.map((p: any) => (p.id === pkg.id ? data : p)) };
          });
          toast({ title: "تم التحديث", description: "تم تحديث الباقة بنجاح" });
        },
      }
    );
  };

  return (
    <Card className="rounded-[1.5rem] border-border/60 shadow-sm overflow-hidden flex flex-col hover:shadow-lg transition-all duration-300">
      <div className="h-36 bg-muted relative shrink-0 overflow-hidden">
        {pkg.imageUrl ? (
          <img src={pkg.imageUrl} alt={pkg.title} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-muted-foreground">
            <ImageIcon className="w-10 h-10 opacity-20" />
          </div>
        )}
        <div className={`absolute top-3 right-3 text-xs font-bold px-3 py-1 rounded-full ${mealColors[pkg.mealType] || "bg-background/90 text-foreground"}`}>
          {mealTypeLabel[pkg.mealType] || pkg.mealType}
        </div>
        {!isActive && (
          <div className="absolute inset-0 bg-background/60 backdrop-blur-sm flex items-center justify-center">
            <Badge variant="secondary" className="font-bold">غير متاح</Badge>
          </div>
        )}
      </div>
      <CardContent className="p-5 flex-1 flex flex-col gap-4">
        <div>
          <h3 className="font-black text-lg leading-tight">{pkg.title}</h3>
          <p className="text-xs text-muted-foreground line-clamp-2 mt-1 leading-6">{pkg.shortDescription}</p>
        </div>
        <div className="mt-auto space-y-4 pt-4 border-t border-border/60">
          <div className="space-y-2">
            <Label className="font-bold text-sm">السعر (ريال)</Label>
            <Input type="number" value={price} onChange={(e) => setPrice(e.target.value)} className="rounded-xl font-bold border-2 h-11" />
          </div>
          <div className="flex items-center justify-between py-1">
            <Label className="cursor-pointer font-bold text-sm">الباقة متاحة اليوم؟</Label>
            <Switch checked={isActive} onCheckedChange={setIsActive} />
          </div>
          <Button
            onClick={handleSave}
            disabled={updatePackage.isPending || (isActive === pkg.isActive && Number(price) === pkg.price)}
            className="w-full rounded-2xl h-11 font-bold"
          >
            {updatePackage.isPending ? "جاري الحفظ..." : "حفظ الباقة"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
