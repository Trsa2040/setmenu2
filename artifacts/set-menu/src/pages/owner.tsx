import { useState, useRef } from "react";
import { useLocation } from "wouter";
import {
  useGetRestaurant,
  useUpdateRestaurantProfile,
  useUpdateMealPackage,
  useReplaceRestaurantGallery,
  getGetRestaurantQueryKey,
} from "@workspace/api-client-react";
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
import {
  Save,
  Image as ImageIcon,
  Plus,
  CheckCircle2,
  PhoneCall,
  MapPin,
  Share2,
  TrendingUp,
  LayoutDashboard,
  UtensilsCrossed,
  UserCog,
  LogOut,
  Lock,
  Trash2,
  GalleryHorizontal,
  Upload,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useUpload } from "@workspace/object-storage-web";
import { ImageUploadButton } from "@/components/image-upload";

export default function OwnerDashboard() {
  const { user, logout } = useAuth();
  const [, navigate] = useLocation();
  const restaurantId = user?.id ?? 0;

  const { data: restaurant, isLoading } = useGetRestaurant(restaurantId, {
    query: { enabled: restaurantId > 0, queryKey: ["restaurant", restaurantId] },
  });
  const updateProfile = useUpdateRestaurantProfile();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const handleLogout = async () => {
    await logout();
    navigate("/management/login");
  };

  const [profileForm, setProfileForm] = useState({
    summary: "",
    phone: "",
    googleMapsUrl: "",
    cuisineType: "",
  });

  const isInit = useRef(false);
  if (restaurant && !isInit.current) {
    setProfileForm({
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
          toast({ title: "تم الحفظ ✓", description: "تم تحديث البيانات بنجاح" });
        },
        onError: () => {
          toast({ variant: "destructive", title: "خطأ", description: "فشل حفظ البيانات" });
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

  const kindLabel: Record<string, string> = {
    restaurant: "مطعم",
    cafe: "كافيه / مقهى",
  };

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
          <TabsTrigger value="gallery" className="flex-1 md:flex-none rounded-[1rem] gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-md data-[state=active]:shadow-primary/20 font-bold">
            <GalleryHorizontal className="h-4 w-4" />
            صور المكان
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
                إجمالي التفاعل مع صفحة مطعمك:{" "}
                <span className="font-black text-foreground">
                  {restaurant.analytics.callClicks + restaurant.analytics.locationClicks + restaurant.analytics.shareClicks}
                </span>{" "}
                ضغطة. كلما كانت عروضك أوضح وأسعارك مناسبة، زاد عدد الزوار.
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

        {/* Gallery Tab */}
        <TabsContent value="gallery">
          <VenueGalleryEditor
            restaurantId={restaurantId}
            images={restaurant.venueGallery || []}
          />
        </TabsContent>

        {/* Profile Tab */}
        <TabsContent value="profile" className="space-y-6">

          {/* Locked Fields */}
          <Card className="rounded-[1.5rem] border-amber-200/60 bg-amber-50/40 shadow-sm">
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-amber-100 flex items-center justify-center">
                  <Lock className="h-4 w-4 text-amber-600" />
                </div>
                <div>
                  <CardTitle className="font-black text-base text-amber-800">بيانات محمية</CardTitle>
                  <CardDescription className="text-amber-600/80 text-xs mt-0.5">
                    هذه الحقول لا يمكن تعديلها — تُدار حصراً من قِبل الإدارة المركزية
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <LockedField label="اسم المنشأة" value={restaurant.name} />
                <LockedField label="نوع المنشأة" value={kindLabel[restaurant.kind] ?? restaurant.kind} />
                <LockedField label="المدينة" value={`رقم المدينة: ${restaurant.cityId}`} />
              </div>
              <LockedField
                label="صورة السجل التجاري"
                value="مستند ثابت — لا يُعدَّل إلا بطلب رسمي للإدارة"
                icon={<ImageIcon className="h-4 w-4 text-amber-500" />}
              />
            </CardContent>
          </Card>

          {/* Editable Fields */}
          <Card className="rounded-[1.5rem] border-border/60 shadow-sm">
            <CardHeader className="pb-4">
              <CardTitle className="font-black text-xl">البيانات القابلة للتعديل</CardTitle>
              <CardDescription>هذه المعلومات تظهر للزوار في صفحة منشأتك — يمكنك تحديثها في أي وقت</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="summary" className="font-bold">وصف قصير عن المنشأة</Label>
                <Textarea
                  id="summary"
                  value={profileForm.summary}
                  onChange={(e) => setProfileForm({ ...profileForm, summary: e.target.value })}
                  className="rounded-xl resize-none min-h-[100px] border-2 focus-visible:ring-primary"
                  placeholder="اكتب وصفاً جذاباً يُعرّف بمنشأتك..."
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="cuisineType" className="font-bold">نوع المطبخ / التخصص</Label>
                <Input
                  id="cuisineType"
                  value={profileForm.cuisineType}
                  onChange={(e) => setProfileForm({ ...profileForm, cuisineType: e.target.value })}
                  className="rounded-xl h-12 border-2 focus-visible:ring-primary"
                  placeholder="مثال: مشويات، مأكولات بحرية، قهوة مختصة..."
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="phone" className="font-bold">رقم التواصل (هاتف / واتساب)</Label>
                  <Input
                    id="phone"
                    value={profileForm.phone}
                    onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                    className="rounded-xl h-12 text-left border-2 focus-visible:ring-primary"
                    dir="ltr"
                    placeholder="+966 5X XXX XXXX"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="map" className="font-bold">رابط خرائط جوجل</Label>
                  <Input
                    id="map"
                    value={profileForm.googleMapsUrl}
                    onChange={(e) => setProfileForm({ ...profileForm, googleMapsUrl: e.target.value })}
                    className="rounded-xl h-12 text-left border-2 focus-visible:ring-primary"
                    dir="ltr"
                    placeholder="https://maps.google.com/..."
                  />
                </div>
              </div>
              <Button
                onClick={handleProfileSave}
                disabled={updateProfile.isPending}
                className="rounded-2xl h-12 px-8 shadow-sm font-bold gap-2"
              >
                {updateProfile.isPending ? "جاري الحفظ..." : <><Save className="ml-2 w-4 h-4" /> حفظ التغييرات</>}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Locked Field Component                                               */
/* ------------------------------------------------------------------ */
function LockedField({ label, value, icon }: { label: string; value: string; icon?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-bold text-amber-700">{label}</span>
      <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-white/60 px-3 h-11 text-sm text-amber-900/70 select-none">
        {icon ?? <Lock className="h-3.5 w-3.5 text-amber-400 shrink-0" />}
        <span className="truncate">{value}</span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Package Editor Component                                             */
/* ------------------------------------------------------------------ */
function PackageEditor({ pkg, restaurantId }: { pkg: any; restaurantId: number }) {
  const [isActive, setIsActive] = useState<boolean>(pkg.isActive);
  const [price, setPrice] = useState<string>(String(pkg.price));
  const [shortDescription, setShortDescription] = useState<string>(pkg.shortDescription || "");
  const [imageUrl, setImageUrl] = useState<string>(pkg.imageUrl || "");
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

  const isDirty =
    isActive !== pkg.isActive ||
    Number(price) !== pkg.price ||
    shortDescription !== (pkg.shortDescription || "") ||
    imageUrl !== (pkg.imageUrl || "");

  const handleSave = () => {
    updatePackage.mutate(
      {
        restaurantId,
        packageId: pkg.id,
        data: {
          isActive,
          price: Number(price),
          shortDescription,
          imageUrl: imageUrl || undefined,
        },
      },
      {
        onSuccess: (data) => {
          queryClient.setQueryData(getGetRestaurantQueryKey(restaurantId), (old: any) => {
            if (!old) return old;
            return { ...old, packages: old.packages.map((p: any) => (p.id === pkg.id ? data : p)) };
          });
          toast({ title: "تم التحديث ✓", description: "تم تحديث الباقة بنجاح" });
        },
        onError: () => {
          toast({ variant: "destructive", title: "خطأ", description: "فشل تحديث الباقة" });
        },
      }
    );
  };

  return (
    <Card className="rounded-[1.5rem] border-border/60 shadow-sm overflow-hidden flex flex-col hover:shadow-lg transition-all duration-300">
      {/* Image Preview */}
      <div className="h-36 bg-muted relative shrink-0 overflow-hidden">
        {imageUrl ? (
          <img src={imageUrl} alt={pkg.title} className="w-full h-full object-cover" />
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
        </div>

        <div className="mt-auto space-y-3 pt-3 border-t border-border/60">
          {/* Description */}
          <div className="space-y-1.5">
            <Label className="font-bold text-xs text-muted-foreground">الوصف</Label>
            <Textarea
              value={shortDescription}
              onChange={(e) => setShortDescription(e.target.value)}
              className="rounded-xl resize-none text-sm border-2 min-h-[72px]"
              placeholder="وصف مختصر للباقة..."
            />
          </div>

          {/* Package Image Upload */}
          <div className="space-y-1.5">
            <Label className="font-bold text-xs text-muted-foreground">صورة الباقة</Label>
            <ImageUploadButton
              existingUrl={imageUrl}
              onUploaded={(url) => setImageUrl(url)}
              onRemove={() => setImageUrl("")}
              label="رفع صورة"
            />
          </div>

          {/* Price */}
          <div className="space-y-1.5">
            <Label className="font-bold text-sm">السعر (ريال)</Label>
            <Input
              type="number"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="rounded-xl font-bold border-2 h-11"
            />
          </div>

          {/* Active toggle */}
          <div className="flex items-center justify-between py-1">
            <Label className="cursor-pointer font-bold text-sm">الباقة متاحة اليوم؟</Label>
            <Switch checked={isActive} onCheckedChange={setIsActive} />
          </div>

          <Button
            onClick={handleSave}
            disabled={updatePackage.isPending || !isDirty}
            className="w-full rounded-2xl h-11 font-bold"
          >
            {updatePackage.isPending ? "جاري الحفظ..." : "حفظ الباقة"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Venue Gallery Editor Component                                       */
/* ------------------------------------------------------------------ */
function VenueGalleryEditor({
  restaurantId,
  images,
}: {
  restaurantId: number;
  images: { url: string; alt: string; sortOrder: number }[];
}) {
  const [gallery, setGallery] = useState(images.map((img) => ({ ...img })));
  const replaceGallery = useReplaceRestaurantGallery();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { uploadFile, isUploading } = useUpload({
    onError: () => {
      toast({ variant: "destructive", title: "خطأ في الرفع", description: "فشل رفع الصورة، حاول مجدداً" });
    },
  });

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    for (const file of files) {
      const result = await uploadFile(file);
      if (result) {
        const serveUrl = `/api/storage${result.objectPath}`;
        setGallery((prev) => [
          ...prev,
          { url: serveUrl, alt: file.name, sortOrder: prev.length },
        ]);
      }
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const removeImage = (idx: number) => {
    setGallery((prev) =>
      prev.filter((_, i) => i !== idx).map((img, i) => ({ ...img, sortOrder: i }))
    );
  };

  const handleSave = () => {
    replaceGallery.mutate(
      { restaurantId, data: { images: gallery } },
      {
        onSuccess: (data) => {
          queryClient.setQueryData(getGetRestaurantQueryKey(restaurantId), data);
          toast({ title: "تم الحفظ ✓", description: "تم تحديث معرض صور المكان" });
        },
        onError: () => {
          toast({ variant: "destructive", title: "خطأ", description: "فشل تحديث الصور" });
        },
      }
    );
  };

  return (
    <Card className="rounded-[1.5rem] border-border/60 shadow-sm">
      <CardHeader className="pb-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <CardTitle className="font-black text-xl">صور المكان</CardTitle>
            <CardDescription className="mt-1">
              الصور التي تظهر في معرض منشأتك للزوار — يمكنك إضافتها وحذفها في أي وقت
            </CardDescription>
          </div>
          {/* Upload Button */}
          <Button
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}
            variant="outline"
            className="shrink-0 rounded-2xl h-11 px-5 font-bold gap-2 border-2 border-primary/30 text-primary hover:bg-primary/5"
          >
            {isUploading ? (
              <>
                <div className="w-4 h-4 rounded-full border-2 border-primary/30 border-t-primary animate-spin" />
                جاري الرفع...
              </>
            ) : (
              <>
                <Upload className="w-4 h-4" />
                إضافة صورة
              </>
            )}
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => { void handleFileChange(e); }}
          />
        </div>
      </CardHeader>
      <CardContent className="space-y-6">

        {/* Image Grid */}
        {gallery.length > 0 ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {gallery.map((img, idx) => (
              <div key={idx} className="relative group rounded-2xl overflow-hidden aspect-square bg-muted">
                <img
                  src={img.url}
                  alt={img.alt || "صورة المكان"}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-all flex items-center justify-center opacity-0 group-hover:opacity-100">
                  <button
                    onClick={() => removeImage(idx)}
                    className="w-9 h-9 rounded-full bg-destructive/90 text-white flex items-center justify-center shadow-lg hover:bg-destructive transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="absolute bottom-2 right-2 bg-black/50 text-white text-xs font-bold px-2 py-0.5 rounded-full">
                  {idx + 1}
                </div>
              </div>
            ))}

            {/* Upload placeholder tile */}
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
              className="rounded-2xl border-2 border-dashed border-primary/30 aspect-square flex flex-col items-center justify-center gap-2 text-primary/60 hover:bg-primary/5 hover:border-primary/50 transition-all disabled:opacity-50"
            >
              <Upload className="w-6 h-6" />
              <span className="text-xs font-bold">إضافة</span>
            </button>
          </div>
        ) : (
          /* Empty state — full clickable upload zone */
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}
            className="w-full rounded-2xl border-2 border-dashed border-primary/30 py-16 flex flex-col items-center gap-3 text-muted-foreground hover:bg-primary/5 hover:border-primary/50 transition-all disabled:opacity-50"
          >
            {isUploading ? (
              <div className="w-10 h-10 rounded-full border-2 border-primary/30 border-t-primary animate-spin" />
            ) : (
              <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center">
                <Upload className="w-7 h-7 text-primary" />
              </div>
            )}
            <p className="font-bold text-sm">{isUploading ? "جاري رفع الصور..." : "اضغط لإضافة صور المكان"}</p>
            <p className="text-xs opacity-60">JPG, PNG, WEBP — يمكنك اختيار أكثر من صورة</p>
          </button>
        )}

        {/* Save Button */}
        <Button
          onClick={handleSave}
          disabled={replaceGallery.isPending}
          className="rounded-2xl h-12 px-8 font-bold gap-2 shadow-sm"
        >
          {replaceGallery.isPending ? "جاري الحفظ..." : <><Save className="ml-2 w-4 h-4" /> حفظ صور المكان</>}
        </Button>
      </CardContent>
    </Card>
  );
}
