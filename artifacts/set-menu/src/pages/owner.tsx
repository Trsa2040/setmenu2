import { useState, useRef } from "react";
import { useGetRestaurant, useUpdateRestaurantProfile, useUpdateMealPackage, useReplaceMenuGallery, getGetRestaurantQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { Save, Store, Image as ImageIcon, Plus, CheckCircle2, TrendingUp, PhoneCall, MapPin, Share2 } from "lucide-react";

// For demo purposes, we'll hardcode owner restaurant ID to 1
const OWNER_RESTAURANT_ID = 1;

export default function OwnerDashboard() {
  const { data: restaurant, isLoading } = useGetRestaurant(OWNER_RESTAURANT_ID, { query: { enabled: true } });
  const updateProfile = useUpdateRestaurantProfile();
  const updatePackage = useUpdateMealPackage();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [profileForm, setProfileForm] = useState({
    name: "",
    summary: "",
    phone: "",
    googleMapsUrl: ""
  });

  // Init form
  const isInit = useRef(false);
  if (restaurant && !isInit.current) {
    setProfileForm({
      name: restaurant.name || "",
      summary: restaurant.summary || "",
      phone: restaurant.phone || "",
      googleMapsUrl: restaurant.googleMapsUrl || ""
    });
    isInit.current = true;
  }

  const handleProfileSave = () => {
    updateProfile.mutate(
      { restaurantId: OWNER_RESTAURANT_ID, data: profileForm },
      {
        onSuccess: (data) => {
          queryClient.setQueryData(getGetRestaurantQueryKey(OWNER_RESTAURANT_ID), data);
          toast({ title: "تم الحفظ", description: "تم تحديث الملف الشخصي بنجاح" });
        },
        onError: () => {
          toast({ variant: "destructive", title: "خطأ", description: "فشل حفظ الملف الشخصي" });
        }
      }
    );
  };

  if (isLoading) {
    return <div className="p-8 text-center animate-pulse">جاري تحميل لوحة التحكم...</div>;
  }

  if (!restaurant) {
    return <div className="p-8 text-center text-muted-foreground">لا يمكن العثور على المطعم</div>;
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-20 md:pb-0">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">إدارة المطعم</h1>
          <p className="text-muted-foreground mt-1">أهلاً بك في لوحة تحكم {restaurant.name}</p>
        </div>
        
        {/* Subscription Status Widget */}
        <div className="bg-card border rounded-xl p-4 flex items-center gap-4 shadow-sm">
          <div className={`w-12 h-12 rounded-full flex items-center justify-center ${restaurant.subscriptionStatus === 'active' ? 'bg-emerald-100 text-emerald-600' : 'bg-destructive/10 text-destructive'}`}>
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <div className="font-bold text-sm">حالة الاشتراك</div>
            <div className={`font-medium ${restaurant.subscriptionStatus === 'active' ? 'text-emerald-600' : 'text-destructive'}`}>
              {restaurant.subscriptionStatus === 'active' ? 'نشط' : 'منتهي'}
            </div>
          </div>
          {restaurant.subscriptionStatus === 'active' && (
            <div className="text-xs text-muted-foreground border-r pr-4 mr-2">
              ينتهي في<br/>{new Date(restaurant.subscriptionEndsAt).toLocaleDateString('ar-SA')}
            </div>
          )}
        </div>
      </div>

      <Tabs defaultValue="overview" className="w-full">
        <TabsList className="w-full md:w-auto flex flex-wrap h-auto p-1 bg-muted/50 rounded-xl mb-6">
          <TabsTrigger value="overview" className="flex-1 md:flex-none rounded-lg data-[state=active]:bg-background data-[state=active]:shadow-sm">نظرة عامة</TabsTrigger>
          <TabsTrigger value="packages" className="flex-1 md:flex-none rounded-lg data-[state=active]:bg-background data-[state=active]:shadow-sm">العروض والوجبات</TabsTrigger>
          <TabsTrigger value="profile" className="flex-1 md:flex-none rounded-lg data-[state=active]:bg-background data-[state=active]:shadow-sm">البيانات الأساسية</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card className="bg-primary/5 border-none shadow-sm">
              <CardContent className="p-6 flex items-center gap-4">
                <div className="bg-background rounded-full p-3 shadow-sm text-primary"><PhoneCall /></div>
                <div>
                  <div className="text-2xl font-bold">{restaurant.analytics.callClicks}</div>
                  <div className="text-sm font-medium text-muted-foreground">نقرات الاتصال</div>
                </div>
              </CardContent>
            </Card>
            <Card className="bg-primary/5 border-none shadow-sm">
              <CardContent className="p-6 flex items-center gap-4">
                <div className="bg-background rounded-full p-3 shadow-sm text-primary"><MapPin /></div>
                <div>
                  <div className="text-2xl font-bold">{restaurant.analytics.locationClicks}</div>
                  <div className="text-sm font-medium text-muted-foreground">نقرات الموقع</div>
                </div>
              </CardContent>
            </Card>
            <Card className="bg-primary/5 border-none shadow-sm">
              <CardContent className="p-6 flex items-center gap-4">
                <div className="bg-background rounded-full p-3 shadow-sm text-primary"><Share2 /></div>
                <div>
                  <div className="text-2xl font-bold">{restaurant.analytics.shareClicks}</div>
                  <div className="text-sm font-medium text-muted-foreground">نقرات المشاركة</div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="profile" className="space-y-6">
          <Card className="border-border/50 shadow-sm rounded-2xl">
            <CardHeader>
              <CardTitle>بيانات المطعم</CardTitle>
              <CardDescription>هذه البيانات تظهر للعملاء في صفحة المطعم</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-2">
                <Label htmlFor="name">اسم المطعم</Label>
                <Input id="name" value={profileForm.name} onChange={e => setProfileForm({...profileForm, name: e.target.value})} className="rounded-xl h-12" />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="summary">وصف قصير</Label>
                <Textarea id="summary" value={profileForm.summary} onChange={e => setProfileForm({...profileForm, summary: e.target.value})} className="rounded-xl resize-none min-h-[100px]" />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="phone">رقم الهاتف للتواصل</Label>
                  <Input id="phone" value={profileForm.phone} onChange={e => setProfileForm({...profileForm, phone: e.target.value})} className="rounded-xl h-12 text-left" dir="ltr" />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="map">رابط خرائط جوجل</Label>
                  <Input id="map" value={profileForm.googleMapsUrl} onChange={e => setProfileForm({...profileForm, googleMapsUrl: e.target.value})} className="rounded-xl h-12 text-left" dir="ltr" />
                </div>
              </div>
              
              <Button onClick={handleProfileSave} disabled={updateProfile.isPending} className="mt-4 rounded-xl px-8 shadow-sm">
                {updateProfile.isPending ? "جاري الحفظ..." : <><Save className="ml-2 w-4 h-4" /> حفظ التغييرات</>}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="packages" className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {restaurant.packages?.map(pkg => (
              <PackageEditor 
                key={pkg.id} 
                pkg={pkg} 
                restaurantId={OWNER_RESTAURANT_ID} 
              />
            ))}
            
            {/* Empty state for demo */}
            {(restaurant.packages?.length || 0) < 3 && (
               <Card className="border-dashed border-2 bg-transparent shadow-none hover:bg-muted/50 transition-colors flex flex-col items-center justify-center min-h-[300px] cursor-pointer rounded-2xl text-muted-foreground">
                 <Plus className="w-8 h-8 mb-2" />
                 <p className="font-medium">إضافة باقة جديدة</p>
               </Card>
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function PackageEditor({ pkg, restaurantId }: { pkg: any, restaurantId: number }) {
  const [isActive, setIsActive] = useState(pkg.isActive);
  const [price, setPrice] = useState(pkg.price);
  const updatePackage = useUpdateMealPackage();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const mealTypeLabel = {
    breakfast: "فطور",
    lunch: "غداء",
    dinner: "عشاء"
  }[pkg.mealType as "breakfast" | "lunch" | "dinner"];

  const handleSave = () => {
    updatePackage.mutate(
      { restaurantId, packageId: pkg.id, data: { isActive, price: Number(price) } },
      {
        onSuccess: (data) => {
           // We need to patch the array inside the restaurant object
           queryClient.setQueryData(getGetRestaurantQueryKey(restaurantId), (old: any) => {
             if (!old) return old;
             return {
               ...old,
               packages: old.packages.map((p: any) => p.id === pkg.id ? data : p)
             };
           });
           toast({ title: "تم التحديث", description: "تم تحديث الباقة بنجاح" });
        }
      }
    );
  };

  return (
    <Card className="rounded-2xl border-border/50 shadow-sm overflow-hidden flex flex-col">
      <div className="h-32 bg-muted relative shrink-0">
         {pkg.imageUrl ? (
           <img src={pkg.imageUrl} alt={pkg.title} className="w-full h-full object-cover" />
         ) : (
           <div className="w-full h-full flex items-center justify-center text-muted-foreground"><ImageIcon className="w-8 h-8 opacity-20" /></div>
         )}
         <div className="absolute top-2 right-2 bg-background/90 backdrop-blur text-foreground text-xs font-bold px-2 py-1 rounded-md shadow-sm">
           {mealTypeLabel}
         </div>
      </div>
      <CardContent className="p-4 flex-1 flex flex-col gap-4">
        <div>
          <h3 className="font-bold text-lg">{pkg.title}</h3>
          <p className="text-xs text-muted-foreground line-clamp-2 mt-1">{pkg.shortDescription}</p>
        </div>
        
        <div className="mt-auto space-y-4 pt-4 border-t">
          <div className="grid gap-2">
            <Label>السعر (ريال)</Label>
            <Input type="number" value={price} onChange={e => setPrice(e.target.value)} className="rounded-lg font-bold" />
          </div>
          
          <div className="flex items-center justify-between">
            <Label className="cursor-pointer">الباقة متاحة اليوم؟</Label>
            <Switch checked={isActive} onCheckedChange={setIsActive} />
          </div>
          
          <Button 
            onClick={handleSave} 
            disabled={updatePackage.isPending || (isActive === pkg.isActive && Number(price) === pkg.price)} 
            className="w-full rounded-lg"
          >
            {updatePackage.isPending ? "جاري الحفظ..." : "حفظ الباقة"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
