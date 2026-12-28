import React, { useState } from "react";
import { moneyTotals, usd } from "@/lib/billing-format";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent } from "@/components/ui/card";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel,
  AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ShieldCheck, Lock, UserPlus, FileText, CheckCircle, XCircle, Trash2, Edit, KeyRound, X, Users, Store, Eye, RefreshCw, Ban, MessageSquare, Send, Pencil, Save, MapPin, Plus, Banknote, Download, Globe2 } from "lucide-react";
import { ACTION_LABELS, ROLE_LABELS, apiErrorMsg, syncApiErrorMsg, checkPasswordStrength } from "./admin-constants";
import { cn } from "@/lib/utils";
import { adminDate, adminDateTime } from "@/lib/admin-format";
import { useLanguage } from "@/lib/i18n";
import { Logo } from "@/components/logo";
import {
  useAdminLogin,
  useListAdminStaff,
  useCreateAdminStaff,
  useUpdateAdminStaff,
  useDeleteAdminStaff,
  useGetAdminAuditLog,
  useChangeAdminPassword,
  getListAdminStaffQueryKey,
  useListAdminOwnerAccounts,
  useGetAdminOwnerAccount,
  useResetOwnerPassword,
  useDeleteAdminOwnerAccount,
  useUpdateOwnerAccount,
  useToggleOwnerStatus,
  useSendAdminMessage,
  useCreateAdminOwnerAccount,
  getListAdminOwnerAccountsQueryKey,
  getGetAdminOwnerAccountQueryKey,
  useListCities,
  useCreateCity,
  useUpdateCity,
  useDeleteCity,
  getListCitiesQueryKey,
  useListCountries,
  useCreateCountry,
  useUpdateCountry,
  getListCountriesQueryKey,
  type AdminRole,
  type AdminAccount,
} from "@workspace/api-client-react";

/** Visual password strength indicator — place below a new-password input. */
export function PasswordStrengthBar({ password }: { password: string }) {
  if (!password) return null;
  const { ok, hasLength, hasDigit, hasSpecialCharacter } = checkPasswordStrength(password);
  const level = !hasLength ? 0 : !(hasDigit && hasSpecialCharacter) ? 1 : 2;
  const colors = ["bg-red-400", "bg-amber-400", "bg-emerald-500"];
  return (
    <div className="mt-2 space-y-1.5">
      <div className="flex gap-1">
        {[0, 1, 2].map((i) => (
          <div key={i} className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${i <= level ? colors[level] : "bg-muted"}`} />
        ))}
      </div>
      <ul className="text-xs text-muted-foreground space-y-0.5 pr-1">
        <li className={`flex items-center gap-1.5 transition-colors ${hasLength ? "text-emerald-600" : "text-muted-foreground"}`}>
          <span className="text-[10px]">{hasLength ? "✓" : "○"}</span> 8 أحرف على الأقل
        </li>
        <li className={`flex items-center gap-1.5 transition-colors ${hasDigit ? "text-emerald-600" : "text-muted-foreground"}`}>
          <span className="text-[10px]">{hasDigit ? "✓" : "○"}</span> رقم واحد على الأقل
        </li>
        <li className={`flex items-center gap-1.5 transition-colors ${hasSpecialCharacter ? "text-emerald-600" : "text-muted-foreground"}`}>
          <span className="text-[10px]">{hasSpecialCharacter ? "✓" : "○"}</span> رمز خاص واحد على الأقل
        </li>
      </ul>
      {!ok && password.length > 0 && (
        <p className="text-xs font-semibold text-amber-600">لن يُقبل هذا البرنامج حتى تستوفي المتطلبات</p>
      )}
    </div>
  );
}


export function AdminLoginScreen({ onLoginSuccess }: { onLoginSuccess: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const login = useAdminLogin();
  const { toast } = useToast();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    login.mutate(
      { data: { email, password } },
      {
        onSuccess: () => {
          onLoginSuccess();
        },
        onError: () => {
          toast({ variant: "destructive", title: "خطأ", description: "البريد الإلكتروني أو كلمة المرور غير صحيحة." });
        },
      }
    );
  };

  return (
    <div className="min-h-screen bg-muted/30 flex flex-col justify-center items-center p-4" dir="rtl">
      <div className="w-full max-w-md bg-background rounded-3xl shadow-xl overflow-hidden border">
        <div className="bg-white border-b border-border/60 p-6 text-center">
          <Logo className="py-1" />
          <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#F59E2D]/10 px-3 py-1 text-xs font-black text-[#3B2414]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#F59E2D]" />
            <span>تسجيل دخول الإدارة</span>
          </div>
        </div>
        <div className="p-8">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-bold mb-2">البريد الإلكتروني</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-12 px-4 rounded-xl border bg-muted/50 focus:bg-background focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all text-sm text-left"
                dir="ltr"
                maxLength={254}
                autoComplete="username"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-bold mb-2">كلمة المرور</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full h-12 px-4 rounded-xl border bg-muted/50 focus:bg-background focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all text-sm text-left"
                dir="ltr"
                maxLength={128}
                autoComplete="current-password"
                required
              />
            </div>
            <button
              type="submit"
              disabled={login.isPending}
              className="w-full h-12 mt-6 rounded-xl bg-primary text-primary-foreground font-black hover:opacity-90 disabled:opacity-60 transition-opacity flex items-center justify-center gap-2"
            >
              {login.isPending ? <div className="w-5 h-5 rounded-full border-2 border-primary-foreground/30 border-t-primary-foreground animate-spin" /> : "دخول"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export function StaffTab() {
  const { data: staffList, isLoading } = useListAdminStaff();
  const createStaff = useCreateAdminStaff();
  const updateStaff = useUpdateAdminStaff();
  const deleteStaff = useDeleteAdminStaff();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [deactivateTargetId, setDeactivateTargetId] = useState<number | null>(null);
  const [staffSearch, setStaffSearch] = useState("");
  const [filterActive, setFilterActive] = useState<"all" | "active" | "inactive">("all");
  const [form, setForm] = useState({ name: "", email: "", phone: "", password: "", role: "verifier" as AdminRole, isActive: true });
  const passwordStrength = checkPasswordStrength(form.password);

  const filteredStaff = (staffList ?? []).filter((s) => {
    const q = staffSearch.toLowerCase();
    const matchesSearch = !q || s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q);
    const matchesActive =
      filterActive === "all" ||
      (filterActive === "active" && s.isActive) ||
      (filterActive === "inactive" && !s.isActive);
    return matchesSearch && matchesActive;
  });

  const resetForm = () => {
    setForm({ name: "", email: "", phone: "", password: "", role: "verifier", isActive: true });
    setEditingId(null);
    setIsFormOpen(false);
  };

  const handleEdit = (s: AdminAccount) => {
    setForm({ name: s.name, email: s.email, phone: s.phone || "", password: "", role: s.role, isActive: s.isActive });
    setEditingId(s.id);
    setIsFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimName  = form.name.trim();
    const trimEmail = form.email.trim().toLowerCase();
    const trimPhone = form.phone.trim();
    if (form.password && !passwordStrength.ok) {
      toast({ variant: "destructive", title: "كلمة المرور ضعيفة", description: "يجب أن تكون 8 أحرف على الأقل، وتحتوي على رقم ورمز خاص." });
      return;
    }

    if (editingId) {
      updateStaff.mutate(
        { staffId: editingId, data: { name: trimName, email: trimEmail, phone: trimPhone || null, role: form.role, isActive: form.isActive, ...(form.password ? { password: form.password } : {}) } },
        {
          onSuccess: () => {
            toast({ title: "تم التعديل بنجاح" });
            queryClient.invalidateQueries({ queryKey: getListAdminStaffQueryKey() });
            resetForm();
          },
          onError: async (err: unknown) => {
            toast({ variant: "destructive", title: "تعذّر التعديل", description: await apiErrorMsg(err) });
          },
        }
      );
    } else {
      createStaff.mutate(
        { data: { name: trimName, email: trimEmail, phone: trimPhone || undefined, role: form.role, password: form.password } },
        {
          onSuccess: () => {
            toast({ title: "تمت الإضافة بنجاح" });
            queryClient.invalidateQueries({ queryKey: getListAdminStaffQueryKey() });
            resetForm();
          },
          onError: async (err: unknown) => {
            toast({ variant: "destructive", title: "تعذّرت الإضافة", description: await apiErrorMsg(err) });
          },
        }
      );
    }
  };

  const confirmDeactivate = () => {
    if (!deactivateTargetId) return;
    deleteStaff.mutate(
      { staffId: deactivateTargetId },
      {
        onSuccess: () => {
          toast({ title: "تم تعطيل الحساب" });
          queryClient.invalidateQueries({ queryKey: getListAdminStaffQueryKey() });
          setDeactivateTargetId(null);
        },
        onError: async (err: unknown) => {
          toast({ variant: "destructive", title: "تعذّر التعطيل", description: await apiErrorMsg(err) });
          setDeactivateTargetId(null);
        },
      }
    );
  };

  if (isLoading) return <div className="p-8 text-center">جاري التحميل...</div>;

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="bg-white p-6 rounded-[1.5rem] shadow-sm border-border/60 backdrop-blur space-y-4">
        <div className="flex justify-between items-center">
          <div>
            <h2 className="text-xl font-black flex items-center gap-2"><Lock className="w-5 h-5 text-primary" /> فريق العمل والصلاحيات</h2>
            <p className="text-sm text-muted-foreground mt-1">إدارة حسابات الموظفين وتحديد صلاحياتهم</p>
          </div>
          <button onClick={() => { resetForm(); setIsFormOpen(true); }} className="h-11 px-5 bg-primary text-white rounded-xl font-bold flex items-center gap-2 text-sm hover:opacity-90 transition-opacity">
            <UserPlus className="w-4 h-4" /> إضافة موظف
          </button>
        </div>
        <div className="flex gap-3 flex-wrap">
          <input
            type="text"
            value={staffSearch}
            onChange={(e) => setStaffSearch(e.target.value)}
            placeholder="بحث بالاسم أو البريد..."
            className="flex-1 min-w-48 h-10 px-4 rounded-xl border bg-muted/50 focus:bg-background focus:ring-2 focus:ring-primary outline-none text-sm"
          />
          <div className="flex gap-1 bg-muted/40 rounded-xl p-1">
            {([["all", "الكل"], ["active", "نشط"], ["inactive", "معطل"]] as const).map(([val, label]) => (
              <button
                key={val}
                onClick={() => setFilterActive(val)}
                className={`h-8 px-3 rounded-lg text-xs font-black transition-colors ${filterActive === val ? "bg-white shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {isFormOpen && (
        <Card className="rounded-[1.5rem] border-primary/20 shadow-md">
          <CardContent className="p-6">
            <h3 className="text-lg font-black mb-4">{editingId ? "تعديل الموظف" : "موظف جديد"}</h3>
            <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold mb-1.5 text-muted-foreground">الاسم</label>
                <input required type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full h-11 px-4 rounded-xl border bg-muted/30 focus:bg-background focus:ring-2 focus:ring-primary focus:border-transparent outline-none text-sm transition-all" maxLength={100} />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1.5 text-muted-foreground">البريد الإلكتروني</label>
                <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full h-11 px-4 rounded-xl border bg-muted/30 focus:bg-background focus:ring-2 focus:ring-primary focus:border-transparent outline-none text-sm text-left transition-all" dir="ltr" maxLength={254} />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1.5 text-muted-foreground">رقم الهاتف (اختياري)</label>
                <input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full h-11 px-4 rounded-xl border bg-muted/30 focus:bg-background focus:ring-2 focus:ring-primary focus:border-transparent outline-none text-sm text-left transition-all" dir="ltr" maxLength={15} />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1.5 text-muted-foreground">كلمة المرور {editingId && <span className="font-normal">(اتركه فارغاً لعدم التغيير)</span>}</label>
                <input
                  required={!editingId}
                  type="password"
                  minLength={form.password ? 8 : undefined}
                  maxLength={128}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="w-full h-11 px-4 rounded-xl border bg-muted/30 focus:bg-background focus:ring-2 focus:ring-primary focus:border-transparent outline-none text-sm text-left transition-all"
                  dir="ltr"
                  autoComplete="new-password"
                />
                <PasswordStrengthBar password={form.password} />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1.5 text-muted-foreground">الدور / الصلاحية</label>
                <Select value={form.role} onValueChange={(val) => setForm({ ...form, role: val as AdminRole })}>
                  <SelectTrigger className="w-full h-11 rounded-xl bg-muted/30 hover:bg-muted/50 transition-colors border-0"><SelectValue /></SelectTrigger>
                  <SelectContent className="rounded-xl">
                    {Object.entries(ROLE_LABELS).map(([k, v]) => <SelectItem key={k} value={k} className="rounded-lg">{v}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              {!!editingId && (
                <div>
                  <label className="block text-xs font-bold mb-1.5 text-muted-foreground">حالة الحساب</label>
                  <Select value={form.isActive ? "true" : "false"} onValueChange={(val) => setForm({ ...form, isActive: val === "true" })}>
                    <SelectTrigger className="w-full h-11 rounded-xl bg-muted/30 hover:bg-muted/50 transition-colors border-0"><SelectValue /></SelectTrigger>
                    <SelectContent className="rounded-xl">
                      <SelectItem value="true" className="rounded-lg">نشط</SelectItem>
                      <SelectItem value="false" className="rounded-lg">معطل</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div className="md:col-span-2 flex gap-3 mt-2">
                <button type="submit" disabled={createStaff.isPending || updateStaff.isPending || (!editingId && !passwordStrength.ok) || (!!editingId && !!form.password && !passwordStrength.ok)} className="h-11 px-8 rounded-xl bg-primary text-white font-bold text-sm hover:opacity-90 disabled:opacity-50 transition-opacity">
                  {editingId ? "حفظ التعديلات" : "إضافة الموظف"}
                </button>
                <button type="button" onClick={resetForm} className="h-11 px-6 rounded-xl border bg-muted/50 font-bold text-sm hover:bg-muted transition-colors">إلغاء</button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <div className="bg-white rounded-[1.5rem] shadow-sm border-border/60 overflow-hidden">
        <Table>
          <TableHeader className="bg-muted/20">
            <TableRow>
              <TableHead className="text-right font-black py-4">الاسم</TableHead>
              <TableHead className="text-right font-black py-4">البريد</TableHead>
              <TableHead className="text-right font-black py-4">الجوال</TableHead>
              <TableHead className="text-right font-black py-4">الدور</TableHead>
              <TableHead className="text-right font-black py-4">الحالة</TableHead>
              <TableHead className="text-left font-black py-4">الإجراءات</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredStaff.map((s) => (
              <TableRow key={s.id} className={!s.isActive ? "bg-red-50/30" : ""}>
                <TableCell className="font-bold py-4">{s.name}</TableCell>
                <TableCell className="text-muted-foreground text-sm" dir="ltr">{s.email}</TableCell>
                <TableCell className="text-muted-foreground text-sm" dir="ltr">{s.phone ?? "—"}</TableCell>
                <TableCell><Badge variant="outline" className="bg-primary/5 text-primary border-primary/20">{ROLE_LABELS[s.role] || s.role}</Badge></TableCell>
                <TableCell>
                  {s.isActive ? <Badge className="bg-emerald-100 text-emerald-700 border-0">نشط</Badge> : <Badge className="bg-red-100 text-red-700 border-0">معطل</Badge>}
                </TableCell>
                <TableCell className="text-left">
                  <div className="flex justify-end gap-2">
                    <button onClick={() => handleEdit(s)} className="w-8 h-8 rounded-lg bg-muted/50 flex items-center justify-center hover:bg-primary hover:text-white transition-colors"><Edit className="w-4 h-4" /></button>
                    {s.role !== "super_admin" && s.isActive && (
                      <button onClick={() => setDeactivateTargetId(s.id)} className="w-8 h-8 rounded-lg bg-red-50 text-red-600 flex items-center justify-center hover:bg-red-500 hover:text-white transition-colors"><Trash2 className="w-4 h-4" /></button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {filteredStaff.length === 0 && !isLoading && (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-12 text-muted-foreground">
                  {staffSearch || filterActive !== "all" ? "لا توجد نتائج مطابقة" : "لا يوجد موظفون مسجلون حتى الآن"}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {/* Deactivate confirmation dialog */}
      <AlertDialog open={deactivateTargetId !== null} onOpenChange={(open) => { if (!open) setDeactivateTargetId(null); }}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle>تعطيل الحساب</AlertDialogTitle>
            <AlertDialogDescription>
              هل أنت متأكد من تعطيل هذا الحساب؟ لن يتمكن الموظف من تسجيل الدخول بعد ذلك.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-row-reverse sm:flex-row-reverse gap-2">
            <AlertDialogCancel disabled={deleteStaff.isPending}>إلغاء</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeactivate}
              disabled={deleteStaff.isPending}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              {deleteStaff.isPending ? "جاري التعطيل…" : "تعطيل"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export function ChangePasswordModal({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const changePassword = useChangeAdminPassword();
  const { toast } = useToast();
  const strength = checkPasswordStrength(form.newPassword);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!strength.ok) {
      toast({ variant: "destructive", title: "كلمة المرور ضعيفة", description: "يجب أن تكون 8 أحرف على الأقل وتحتوي على رقم أو رمز خاص" });
      return;
    }
    if (form.newPassword !== form.confirmPassword) {
      toast({ variant: "destructive", title: "خطأ", description: "كلمة المرور الجديدة وتأكيدها غير متطابقتين" });
      return;
    }
    changePassword.mutate(
      { data: { currentPassword: form.currentPassword, newPassword: form.newPassword, confirmPassword: form.confirmPassword } },
      {
        onSuccess: () => {
          toast({ title: "تم تغيير كلمة المرور بنجاح" });
          onClose();
        },
        onError: async (err: unknown) => {
          toast({ variant: "destructive", title: "خطأ", description: await apiErrorMsg(err) });
        },
      }
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4" dir="rtl">
      <div className="w-full max-w-md bg-background rounded-[1.5rem] shadow-2xl border overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b bg-muted/30">
          <h2 className="font-black text-lg flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-primary" /> تغيير كلمة المرور
          </h2>
          <button onClick={onClose} className="w-8 h-8 rounded-lg hover:bg-muted flex items-center justify-center transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-bold mb-1.5 text-muted-foreground">كلمة المرور الحالية</label>
            <input
              type="password"
              required
              value={form.currentPassword}
              onChange={(e) => setForm({ ...form, currentPassword: e.target.value })}
              className="w-full h-11 px-4 rounded-xl border bg-muted/30 focus:bg-background focus:ring-2 focus:ring-primary focus:border-transparent outline-none text-sm text-left transition-all"
              dir="ltr"
              autoComplete="current-password"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1.5 text-muted-foreground">كلمة المرور الجديدة</label>
            <input
              type="password"
              required
              minLength={8}
              value={form.newPassword}
              onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
              className="w-full h-11 px-4 rounded-xl border bg-muted/30 focus:bg-background focus:ring-2 focus:ring-primary focus:border-transparent outline-none text-sm text-left transition-all"
              dir="ltr"
              autoComplete="new-password"
            />
            <PasswordStrengthBar password={form.newPassword} />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1.5 text-muted-foreground">تأكيد كلمة المرور الجديدة</label>
            <input
              type="password"
              required
              minLength={8}
              value={form.confirmPassword}
              onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
              className={`w-full h-11 px-4 rounded-xl border bg-muted/30 focus:bg-background focus:ring-2 focus:ring-primary focus:border-transparent outline-none text-sm text-left transition-all ${form.confirmPassword && form.confirmPassword !== form.newPassword ? "border-red-300" : ""}`}
              dir="ltr"
              autoComplete="new-password"
            />
            {form.confirmPassword && form.confirmPassword !== form.newPassword && (
              <p className="text-xs text-red-500 mt-1">كلمتا المرور غير متطابقتين</p>
            )}
          </div>
          <div className="flex gap-3 pt-2">
            <button
              type="submit"
              disabled={changePassword.isPending || !strength.ok || form.newPassword !== form.confirmPassword}
              className="flex-1 h-11 rounded-xl bg-primary text-primary-foreground font-black text-sm hover:opacity-90 disabled:opacity-50 transition-opacity flex items-center justify-center gap-2"
            >
              {changePassword.isPending ? <div className="w-4 h-4 rounded-full border-2 border-primary-foreground/30 border-t-primary-foreground animate-spin" /> : "حفظ كلمة المرور"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-11 px-5 rounded-xl border bg-muted/50 font-bold text-sm hover:bg-muted transition-colors"
            >
              إلغاء
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function AuditTab() {
  const [offset, setOffset] = useState(0);
  const [actionFilter, setActionFilter] = useState("");
  const [adminNameFilter, setAdminNameFilter] = useState("");
  const [targetNameFilter, setTargetNameFilter] = useState("");
  const [targetIdFilter, setTargetIdFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const LIMIT = 50;

  const targetIdNum = targetIdFilter.trim() ? parseInt(targetIdFilter.trim(), 10) : undefined;
  const params = {
    limit: LIMIT,
    offset,
    ...(actionFilter ? { action: actionFilter } : {}),
    ...(adminNameFilter.trim() ? { adminName: adminNameFilter.trim() } : {}),
    ...(targetNameFilter.trim() ? { targetName: targetNameFilter.trim() } : {}),
    ...(targetIdNum && !isNaN(targetIdNum) ? { targetId: targetIdNum } : {}),
    ...(dateFrom ? { dateFrom } : {}),
    ...(dateTo ? { dateTo } : {}),
  };

  const { data: logs, isLoading } = useGetAdminAuditLog(params);
  const hasFilters = !!(actionFilter || adminNameFilter.trim() || targetNameFilter.trim() || targetIdFilter.trim() || dateFrom || dateTo);

  const clearFilters = () => { setActionFilter(""); setAdminNameFilter(""); setTargetNameFilter(""); setTargetIdFilter(""); setDateFrom(""); setDateTo(""); setOffset(0); };

  if (isLoading) return <div className="p-8 text-center">جاري التحميل...</div>;

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="bg-white p-6 rounded-[1.5rem] shadow-sm border-border/60 backdrop-blur">
        <h2 className="text-xl font-black flex items-center gap-2"><FileText className="w-5 h-5 text-primary" /> سجل الأنشطة</h2>
        <p className="text-sm text-muted-foreground mt-1">تتبع التغييرات والإجراءات التي تمت عبر الإدارة</p>
      </div>

      <div className="bg-white rounded-[1.5rem] shadow-sm border-border/60 overflow-hidden">
        {/* Filter row */}
        <div className="flex items-center gap-2 px-5 py-3 border-b bg-muted/10 flex-wrap">
          <select
            value={actionFilter}
            onChange={(e) => { setActionFilter(e.target.value); setOffset(0); }}
            className="h-9 pr-3 pl-2 rounded-xl border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            dir="rtl"
          >
            <option value="">جميع الأنشطة</option>
            {Object.entries(ACTION_LABELS).map(([key, label]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </select>
          <input
            value={adminNameFilter}
            onChange={(e) => { setAdminNameFilter(e.target.value); setOffset(0); }}
            placeholder="اسم المسؤول..."
            className="h-9 px-3 rounded-xl border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 w-36"
            dir="rtl"
          />
          <input
            value={targetNameFilter}
            onChange={(e) => { setTargetNameFilter(e.target.value); setOffset(0); }}
            placeholder="اسم المنشأة..."
            className="h-9 px-3 rounded-xl border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 w-36"
            dir="rtl"
          />
          <input
            value={targetIdFilter}
            onChange={(e) => { setTargetIdFilter(e.target.value); setOffset(0); }}
            placeholder="ID المنشأة..."
            className="h-9 px-3 rounded-xl border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 w-28"
            dir="ltr"
            type="text" inputMode="decimal" lang="en"
          />
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => { setDateFrom(e.target.value); setOffset(0); }}
            className="h-9 px-3 rounded-xl border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => { setDateTo(e.target.value); setOffset(0); }}
            className="h-9 px-3 rounded-xl border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
          {hasFilters && (
            <button
              onClick={clearFilters}
              className="h-9 px-3 rounded-xl border bg-background text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              × مسح الفلاتر
            </button>
          )}
        </div>
        <Table>
          <TableHeader className="bg-muted/20">
            <TableRow>
              <TableHead className="text-right font-black py-4">التاريخ والوقت</TableHead>
              <TableHead className="text-right font-black py-4">المسؤول</TableHead>
              <TableHead className="text-right font-black py-4">الإجراء</TableHead>
              <TableHead className="text-right font-black py-4">التفاصيل</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(logs ?? []).map((l) => (
              <TableRow key={l.id}>
                <TableCell className="text-sm text-muted-foreground whitespace-nowrap" dir="ltr">
                  {adminDateTime(l.createdAt)}
                </TableCell>
                <TableCell>
                  <div className="flex flex-col gap-0.5">
                    <span className="font-bold text-sm">{l.adminName}</span>
                    <span className="text-xs text-muted-foreground">{ROLE_LABELS[l.adminRole] || l.adminRole}</span>
                  </div>
                </TableCell>
                <TableCell>
                  <Badge variant="outline" className="bg-slate-50">{ACTION_LABELS[l.actionType] || l.actionType}</Badge>
                </TableCell>
                <TableCell className="text-sm max-w-sm">
                  <div className="font-bold">{l.targetName ? `${l.targetName}` : "—"}</div>
                  {l.details && <div className="text-xs text-muted-foreground truncate">{l.details}</div>}
                </TableCell>
              </TableRow>
            ))}
            {(!logs || logs.length === 0) && (
              <TableRow>
                <TableCell colSpan={4} className="text-center py-12 text-muted-foreground">
                  {!hasFilters ? "لا يوجد سجلات حتى الآن" : "لا توجد نتائج لهذا الفلتر"}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        {/* Pagination controls */}
        <div className="flex items-center justify-between px-6 py-3 border-t bg-muted/20 text-sm">
          <button
            onClick={() => setOffset((p) => Math.max(0, p - LIMIT))}
            disabled={offset === 0}
            className="px-4 py-1.5 rounded-lg bg-white border font-bold disabled:opacity-40 hover:bg-muted/40 transition-colors"
          >
            ← السابق
          </button>
          <span className="text-muted-foreground font-medium">
            {offset + 1} – {offset + (logs?.length ?? 0)}
          </span>
          <button
            onClick={() => setOffset((p) => p + LIMIT)}
            disabled={!logs || logs.length < LIMIT}
            className="px-4 py-1.5 rounded-lg bg-white border font-bold disabled:opacity-40 hover:bg-muted/40 transition-colors"
          >
            التالي →
          </button>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Owner Accounts Tab
// ─────────────────────────────────────────────────────────────

const APPROVAL_LABELS: Record<string, { label: string; className: string }> = {
  approved: { label: "معتمد", className: "bg-emerald-100 text-emerald-700" },
  rejected: { label: "مرفوض", className: "bg-red-100 text-red-700" },
  pending: { label: "معلق", className: "bg-amber-100 text-amber-700" },
  hidden: { label: "مخفي", className: "bg-slate-100 text-slate-600" },
};

const SUB_LABELS: Record<string, { label: string; className: string }> = {
  active: { label: "نشط", className: "bg-emerald-100 text-emerald-700" },
  inactive: { label: "غير نشط", className: "bg-slate-100 text-slate-600" },
  expired: { label: "منتهي", className: "bg-red-100 text-red-700" },
};

type DialogSection = "info" | "edit" | "message" | "password" | "delete";

function OwnerDetailDialog({
  ownerId,
  onClose,
  onViewRestaurants,
}: {
  ownerId: number;
  onClose: () => void;
  onViewRestaurants?: (ownerName: string) => void;
}) {
  const { language } = useLanguage();
  const { data: owner, isLoading } = useGetAdminOwnerAccount(ownerId);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  // Active section
  const [section, setSection] = useState<DialogSection>("info");

  // Edit form state
  const [editForm, setEditForm] = useState({ name: "", email: "", phone: "", commercialRegNumber: "", vatNumber: "" });
  const updateOwner = useUpdateOwnerAccount();

  // Toggle suspend
  const toggleStatus = useToggleOwnerStatus();

  // Reset password
  const [newPassword, setNewPassword] = useState("");
  const resetPassword = useResetOwnerPassword();

  // Send message
  const [msgForm, setMsgForm] = useState({ restaurantId: "", subject: "", body: "" });
  const sendMessage = useSendAdminMessage();

  // Delete
  const [confirmDeleteOwner, setConfirmDeleteOwner] = useState(false);
  const deleteOwner = useDeleteAdminOwnerAccount();

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: getListAdminOwnerAccountsQueryKey() });
    queryClient.invalidateQueries({ queryKey: getGetAdminOwnerAccountQueryKey(ownerId) });
  };

  const openEdit = () => {
    if (!owner) return;
    setEditForm({
      name: owner.name,
      email: owner.email,
      phone: owner.phone ?? "",
      commercialRegNumber: owner.commercialRegNumber ?? "",
      vatNumber: owner.vatNumber ?? "",
    });
    setSection("edit");
  };

  const handleSaveEdit = () => {
    updateOwner.mutate(
      {
        ownerId,
        data: {
          name: editForm.name || undefined,
          email: editForm.email || undefined,
          phone: editForm.phone || null,
          commercialRegNumber: editForm.commercialRegNumber || null,
          vatNumber: editForm.vatNumber || null,
        },
      },
      {
        onSuccess: () => {
          toast({ title: "تم تحديث بيانات الحساب" });
          invalidate();
          setSection("info");
        },
        onError: (err: unknown) => {
          toast({ variant: "destructive", title: "خطأ", description: syncApiErrorMsg(err) });
        },
      }
    );
  };

  const handleToggleStatus = () => {
    toggleStatus.mutate(
      { ownerId },
      {
        onSuccess: (updated) => {
          toast({ title: updated.isActive ? "تم تفعيل الحساب" : "تم تعليق الحساب" });
          invalidate();
        },
        onError: (err: unknown) => {
          toast({ variant: "destructive", title: "خطأ", description: syncApiErrorMsg(err) });
        },
      }
    );
  };

  const handleResetPassword = () => {
    if (!newPassword) return;
    resetPassword.mutate(
      { ownerId, data: { newPassword } },
      {
        onSuccess: () => {
          toast({ title: "تم تغيير كلمة المرور بنجاح" });
          setSection("info");
          setNewPassword("");
        },
        onError: (err: unknown) => {
          toast({ variant: "destructive", title: "خطأ", description: syncApiErrorMsg(err) });
        },
      }
    );
  };

  const handleSendMessage = () => {
    const rid = Number(msgForm.restaurantId);
    if (!rid || !msgForm.subject.trim() || !msgForm.body.trim()) return;
    sendMessage.mutate(
      { data: { restaurantId: rid, subject: msgForm.subject, body: msgForm.body } },
      {
        onSuccess: () => {
          toast({ title: "تم إرسال الرسالة" });
          setMsgForm({ restaurantId: "", subject: "", body: "" });
          setSection("info");
        },
        onError: (err: unknown) => {
          toast({ variant: "destructive", title: "خطأ", description: syncApiErrorMsg(err) });
        },
      }
    );
  };

  const handleDelete = () => {
    deleteOwner.mutate(
      { ownerId },
      {
        onSuccess: () => {
          toast({ title: "تم حذف الحساب" });
          queryClient.invalidateQueries({ queryKey: getListAdminOwnerAccountsQueryKey() });
          onClose();
        },
        onError: (err: unknown) => {
          toast({ variant: "destructive", title: "لا يمكن الحذف", description: syncApiErrorMsg(err) });
          setConfirmDeleteOwner(false);
        },
      }
    );
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200" dir="rtl">
      <div className="bg-background rounded-[1.5rem] border shadow-2xl max-w-lg w-full max-h-[90dvh] overflow-y-auto animate-in zoom-in-95 duration-200">

        {/* ── Header ── */}
        <div className="sticky top-0 bg-background/95 backdrop-blur border-b px-6 py-4 flex items-center justify-between gap-3 rounded-t-[1.5rem]">
          <div className="flex items-center gap-3 min-w-0">
            <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${owner && !owner.isActive ? "bg-red-100" : "bg-primary/10"}`}>
              {owner && !owner.isActive
                ? <Ban className="h-5 w-5 text-red-500" />
                : <Users className="h-5 w-5 text-primary" />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-black text-lg leading-tight truncate">{isLoading ? "..." : owner?.name}</h3>
                {owner && !owner.isActive && (
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-red-100 text-red-600 shrink-0">معلق</span>
                )}
              </div>
              <p className="text-xs text-muted-foreground truncate">{isLoading ? "" : owner?.email}</p>
            </div>
          </div>
          <button onClick={onClose} className="h-8 w-8 rounded-xl bg-muted hover:bg-muted/80 flex items-center justify-center shrink-0">
            <X className="h-4 w-4" />
          </button>
        </div>

        {isLoading ? (
          <div className="p-8 text-center text-muted-foreground">جاري التحميل...</div>
        ) : !owner ? (
          <div className="p-8 text-center text-muted-foreground">لم يتم العثور على الحساب.</div>
        ) : (
          <div className="p-6 space-y-5">

            {/* ── Action buttons row ── */}
            <div className="flex flex-wrap gap-2">
              <button onClick={openEdit} className="h-9 px-4 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 font-black text-xs flex items-center gap-1.5 transition-colors">
                <Pencil className="h-3.5 w-3.5" /> تعديل البيانات
              </button>
              {owner.restaurants.length > 0 && onViewRestaurants && (
                <button onClick={() => onViewRestaurants(owner.name)} className="h-9 px-4 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-black text-xs flex items-center gap-1.5 transition-colors">
                  <Store className="h-3.5 w-3.5" /> عرض المنشآت ({owner.restaurants.length})
                </button>
              )}
              <button
                onClick={handleToggleStatus}
                disabled={toggleStatus.isPending}
                className={`h-9 px-4 rounded-xl font-black text-xs flex items-center gap-1.5 transition-colors disabled:opacity-50 ${owner.isActive ? "bg-amber-50 hover:bg-amber-100 text-amber-700" : "bg-emerald-50 hover:bg-emerald-100 text-emerald-700"}`}
              >
                {toggleStatus.isPending
                  ? <div className="w-3.5 h-3.5 rounded-full border-2 border-current/30 border-t-current animate-spin" />
                  : owner.isActive ? <Ban className="h-3.5 w-3.5" /> : <CheckCircle className="h-3.5 w-3.5" />}
                {owner.isActive ? "تعليق الحساب" : "تفعيل الحساب"}
              </button>
              {owner.restaurants.length > 0 && (
                <button
                  onClick={() => { setMsgForm({ restaurantId: String(owner.restaurants[0].id), subject: "", body: "" }); setSection("message"); }}
                  className="h-9 px-4 rounded-xl bg-primary/10 hover:bg-primary/20 text-primary font-black text-xs flex items-center gap-1.5 transition-colors"
                >
                  <MessageSquare className="h-3.5 w-3.5" /> إرسال رسالة
                </button>
              )}
              <button onClick={() => setSection("password")} className="h-9 px-4 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-700 font-black text-xs flex items-center gap-1.5 transition-colors">
                <KeyRound className="h-3.5 w-3.5" /> تغيير كلمة المرور
              </button>
              <button onClick={() => setSection("delete")} className="h-9 px-4 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 font-black text-xs flex items-center gap-1.5 transition-colors">
                <Trash2 className="h-3.5 w-3.5" /> حذف
              </button>
            </div>

            {/* ── Section: Edit ── */}
            {section === "edit" && (
              <div className="rounded-2xl border-2 border-blue-200 bg-blue-50/40 p-4 space-y-3">
                <h4 className="font-black text-sm flex items-center gap-2 text-blue-700"><Pencil className="h-4 w-4" /> تعديل بيانات الحساب</h4>
                {[
                  { label: "الاسم", key: "name" as const, type: "text", maxLength: 100 },
                  { label: "البريد الإلكتروني", key: "email" as const, type: "email", maxLength: 254 },
                  { label: "الهاتف", key: "phone" as const, type: "tel", maxLength: 15 },
                  { label: "رقم السجل التجاري", key: "commercialRegNumber" as const, type: "text", maxLength: 10 },
                  { label: "الرقم الضريبي", key: "vatNumber" as const, type: "text", maxLength: 15 },
                ].map((f) => (
                  <div key={f.key}>
                    <label className="text-xs font-bold text-muted-foreground block mb-1">{f.label}</label>
                    <input
                      type={f.type}
                      value={editForm[f.key]}
                      onChange={(e) => setEditForm((p) => ({ ...p, [f.key]: e.target.value }))}
                      className="w-full h-10 px-3 rounded-xl border bg-white focus:ring-2 focus:ring-blue-400 outline-none text-sm"
                      dir={f.type === "email" || f.key === "vatNumber" || f.key === "commercialRegNumber" ? "ltr" : "rtl"}
                      maxLength={f.maxLength}
                    />
                  </div>
                ))}
                <div className="flex gap-2 pt-1">
                  <button
                    onClick={handleSaveEdit}
                    disabled={updateOwner.isPending}
                    className="flex-1 h-10 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-sm flex items-center justify-center gap-2 disabled:opacity-50 transition-colors"
                  >
                    <Save className="h-4 w-4" />
                    {updateOwner.isPending ? "جاري الحفظ..." : "حفظ التعديلات"}
                  </button>
                  <button onClick={() => setSection("info")} className="h-10 px-4 rounded-xl border font-bold text-sm hover:bg-muted transition-colors">إلغاء</button>
                </div>
              </div>
            )}

            {/* ── Section: Message ── */}
            {section === "message" && (
              <div className="rounded-2xl border-2 border-primary/20 bg-primary/5 p-4 space-y-3">
                <h4 className="font-black text-sm flex items-center gap-2 text-primary"><MessageSquare className="h-4 w-4" /> إرسال رسالة للمالك</h4>
                {owner.restaurants.length > 1 && (
                  <div>
                    <label className="text-xs font-bold text-muted-foreground block mb-1">المنشأة</label>
                    <select
                      value={msgForm.restaurantId}
                      onChange={(e) => setMsgForm((p) => ({ ...p, restaurantId: e.target.value }))}
                      className="w-full h-10 px-3 rounded-xl border bg-white outline-none text-sm"
                    >
                      {owner.restaurants.map((r) => (
                        <option key={r.id} value={r.id}>{r.name}</option>
                      ))}
                    </select>
                  </div>
                )}
                <div>
                  <label className="text-xs font-bold text-muted-foreground block mb-1">الموضوع</label>
                  <input
                    type="text"
                    value={msgForm.subject}
                    onChange={(e) => setMsgForm((p) => ({ ...p, subject: e.target.value }))}
                    className="w-full h-10 px-3 rounded-xl border bg-white focus:ring-2 focus:ring-primary outline-none text-sm"
                    placeholder="موضوع الرسالة..."
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-muted-foreground block mb-1">نص الرسالة</label>
                  <textarea
                    value={msgForm.body}
                    onChange={(e) => setMsgForm((p) => ({ ...p, body: e.target.value }))}
                    rows={4}
                    className="w-full px-3 py-2.5 rounded-xl border bg-white focus:ring-2 focus:ring-primary outline-none text-sm resize-none"
                    placeholder="اكتب رسالتك هنا..."
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={handleSendMessage}
                    disabled={sendMessage.isPending || !msgForm.subject.trim() || !msgForm.body.trim()}
                    className="flex-1 h-10 rounded-xl bg-primary text-white font-black text-sm flex items-center justify-center gap-2 disabled:opacity-50 transition-colors hover:opacity-90"
                  >
                    <Send className="h-4 w-4" />
                    {sendMessage.isPending ? "جاري الإرسال..." : "إرسال الرسالة"}
                  </button>
                  <button onClick={() => setSection("info")} className="h-10 px-4 rounded-xl border font-bold text-sm hover:bg-muted transition-colors">إلغاء</button>
                </div>
              </div>
            )}

            {/* ── Section: Reset password ── */}
            {section === "password" && (
              <div className="rounded-2xl border-2 border-amber-200 bg-amber-50/40 p-4 space-y-3">
                <h4 className="font-black text-sm flex items-center gap-2 text-amber-700"><KeyRound className="h-4 w-4" /> إعادة تعيين كلمة المرور</h4>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="كلمة المرور الجديدة (8+ أحرف، رقم أو رمز)"
                  className="w-full h-10 px-3 rounded-xl border bg-white focus:ring-2 focus:ring-amber-400 outline-none text-sm"
                  dir="ltr"
                />
                <div className="flex gap-2">
                  <button
                    onClick={handleResetPassword}
                    disabled={resetPassword.isPending || !newPassword}
                    className="flex-1 h-10 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-black text-sm flex items-center justify-center gap-2 disabled:opacity-50 transition-colors"
                  >
                    <RefreshCw className="h-4 w-4" />
                    {resetPassword.isPending ? "جاري التغيير..." : "تأكيد التغيير"}
                  </button>
                  <button onClick={() => { setSection("info"); setNewPassword(""); }} className="h-10 px-4 rounded-xl border font-bold text-sm hover:bg-muted transition-colors">إلغاء</button>
                </div>
              </div>
            )}

            {/* ── Section: Delete ── */}
            {section === "delete" && (
              <div className="rounded-2xl border-2 border-red-200 bg-red-50/40 p-4 space-y-3">
                <h4 className="font-black text-sm flex items-center gap-2 text-red-700"><Trash2 className="h-4 w-4" /> حذف الحساب</h4>
                {confirmDeleteOwner ? (
                  <>
                    <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700">
                      سيتم حذف حساب <span className="font-black">"{owner.name}"</span> نهائياً. إذا كان الحساب مرتبطاً بمنشآت سيتعذر الحذف.
                    </div>
                    <div className="flex gap-2">
                      <button onClick={handleDelete} disabled={deleteOwner.isPending} className="flex-1 h-10 rounded-xl bg-red-600 hover:bg-red-700 text-white font-black text-sm flex items-center justify-center gap-2 disabled:opacity-50 transition-colors">
                        <Trash2 className="h-4 w-4" />
                        {deleteOwner.isPending ? "جاري الحذف..." : "تأكيد الحذف النهائي"}
                      </button>
                      <button onClick={() => setConfirmDeleteOwner(false)} className="h-10 px-4 rounded-xl border font-bold text-sm hover:bg-muted transition-colors">إلغاء</button>
                    </div>
                  </>
                ) : (
                  <div className="flex gap-2">
                    <button onClick={() => setConfirmDeleteOwner(true)} className="flex-1 h-10 rounded-xl bg-red-600 hover:bg-red-700 text-white font-black text-sm flex items-center justify-center gap-2 transition-colors">
                      <Trash2 className="h-4 w-4" /> حذف الحساب نهائياً
                    </button>
                    <button onClick={() => setSection("info")} className="h-10 px-4 rounded-xl border font-bold text-sm hover:bg-muted transition-colors">إلغاء</button>
                  </div>
                )}
              </div>
            )}

            {/* ── Info grid (always visible) ── */}
            <div className="grid grid-cols-2 gap-3 text-sm">
              {[
                { label: "الاسم", value: owner.name },
                { label: "البريد الإلكتروني", value: owner.email },
                { label: "الهاتف", value: owner.phone ?? "—" },
                { label: "رقم السجل التجاري", value: owner.commercialRegNumber ?? "—" },
                { label: "الرقم الضريبي", value: owner.vatNumber ?? "—" },
                { label: "تاريخ التسجيل", value: adminDate(owner.createdAt, undefined, language) },
                { label: "إجمالي الإيرادات المدفوعة", value: moneyTotals(owner.revenueByCurrency ?? []) },
              ].map((item) => (
                <div key={item.label} className="rounded-xl bg-muted/40 p-3">
                  <div className="text-xs text-muted-foreground mb-0.5">{item.label}</div>
                  <div className="font-bold break-all">{item.value}</div>
                </div>
              ))}
            </div>

            {/* Commercial reg file */}
            {owner.commercialRegFileUrl && (
              <a href={owner.commercialRegFileUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-sm text-primary font-bold hover:underline">
                <FileText className="h-4 w-4" /> عرض السجل التجاري
              </a>
            )}

            {/* Restaurants */}
            <div>
              <h4 className="font-black text-sm mb-2 flex items-center gap-2">
                <Store className="h-4 w-4 text-primary" /> المنشآت المرتبطة ({owner.restaurants.length})
              </h4>
              {owner.restaurants.length === 0 ? (
                <p className="text-sm text-muted-foreground">لا توجد منشآت مرتبطة بهذا الحساب.</p>
              ) : (
                <div className="space-y-2">
                  {owner.restaurants.map((r) => {
                    const approval = APPROVAL_LABELS[r.approvalStatus] ?? { label: r.approvalStatus, className: "bg-slate-100 text-slate-600" };
                    const sub = SUB_LABELS[r.subscriptionStatus] ?? { label: r.subscriptionStatus, className: "bg-slate-100 text-slate-600" };
                    return (
                      <div key={r.id} className="flex items-center justify-between gap-3 rounded-xl bg-muted/30 border px-4 py-2.5">
                        <div className="flex items-center gap-3 min-w-0">
                          {r.logoUrl ? (
                            <img src={r.logoUrl} alt={r.name ?? ""} className="w-9 h-9 rounded-lg object-cover border border-border/40 shrink-0" />
                          ) : (
                            <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                              <Store className="h-4 w-4 text-primary" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-bold text-sm truncate">{r.name}</p>
                            <p className="text-xs text-muted-foreground">{r.kind === "cafe" ? "كافيه" : "مطعم"}</p>
                          </div>
                        </div>
                        <div className="flex gap-1.5 shrink-0">
                          <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${approval.className}`}>{approval.label}</span>
                          <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${sub.className}`}>{sub.label}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Subscription Invoices */}
            {owner.invoices && owner.invoices.length > 0 && (
              <div>
                <h4 className="font-black text-sm mb-2 flex items-center gap-2">
                  <Banknote className="h-4 w-4 text-primary" /> فواتير الاشتراك ({owner.invoices.length})
                </h4>
                <div className="space-y-2">
                  {owner.invoices.slice(0, 10).map((inv) => {
                    const statusColors: Record<string, string> = { pending: "text-amber-700 bg-amber-50 border-amber-200", paid: "text-green-700 bg-green-50 border-green-200", cancelled: "text-gray-500 bg-gray-50 border-gray-200" };
                    const statusLabel: Record<string, string> = { pending: "معلقة", paid: "مدفوعة", cancelled: "ملغية" };
                    return (
                      <div key={inv.id} className="flex items-center justify-between gap-3 rounded-xl bg-muted/30 border px-4 py-2.5">
                        <div>
                          <p className="font-bold text-sm">SUB-{String(inv.id).padStart(4, "0")}</p>
                          <p className="text-xs text-muted-foreground">استحقاق: {adminDate(inv.dueDate, undefined, language)}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-black text-sm" dir="ltr" data-no-translate>{usd(inv.amount, inv.currency)}</span>
                          <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${statusColors[inv.status] ?? ""}`}>{statusLabel[inv.status] ?? inv.status}</span>
                        </div>
                      </div>
                    );
                  })}
                  {owner.invoices.length > 10 && <p className="text-xs text-muted-foreground text-center">+{owner.invoices.length - 10} فاتورة أخرى</p>}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function OwnerAccountsTab({
  onViewOwnerRestaurants,
  onOpenArchive,
  onArchiveRestaurant,
  onDeleteArchivedRestaurant,
  createdSince,
  initialFilter = "all",
  onReviewRegistration,
  pendingTotal,
  pendingTotalError = false,
}: {
  /** Global pending-approval count (from admin overview). */
  pendingTotal?: number;
  pendingTotalError?: boolean;
  initialFilter?: "all" | "active" | "suspended" | "pending";
  /** Opens the owner's registration_acceptance agreement for review. Omit to hide the review action. */
  onReviewRegistration?: (agreementId: number) => void;
  onViewOwnerRestaurants?: (ownerName: string) => void;
  onOpenArchive?: () => void;
  onArchiveRestaurant?: (id: number, name: string) => void;
  onDeleteArchivedRestaurant?: (id: number, name: string) => void;
  createdSince?: string | null;
} = {}) {
  const { language } = useLanguage();
  const [filterStatus, setFilterStatus] = useState<"all" | "active" | "suspended" | "pending">(initialFilter);
  const ownersQuery = useListAdminOwnerAccounts(undefined, {
    query: { queryKey: getListAdminOwnerAccountsQueryKey(), refetchInterval: 15_000, refetchOnWindowFocus: true },
  });
  const isPendingMode = filterStatus === "pending";
  const PENDING_PAGE_SIZE = 50;
  const [pendingPage, setPendingPage] = useState(0);
  const [pendingSearch, setPendingSearch] = useState("");
  React.useEffect(() => {
    const t = setTimeout(() => setPendingSearch(searchRef.current.trim()), 350);
    return () => clearTimeout(t);
  });
  const pendingParams = {
    pendingApproval: true,
    limit: PENDING_PAGE_SIZE,
    offset: pendingPage * PENDING_PAGE_SIZE,
    ...(pendingSearch ? { search: pendingSearch } : {}),
  };
  const pendingQuery = useListAdminOwnerAccounts(pendingParams, {
    query: { queryKey: getListAdminOwnerAccountsQueryKey(pendingParams), enabled: isPendingMode, refetchInterval: 15_000, refetchOnWindowFocus: true },
  });
  const activeQuery = isPendingMode ? pendingQuery : ownersQuery;
  const owners = ownersQuery.data ?? [];
  const sourceOwners = activeQuery.data ?? [];
  const isLoading = activeQuery.isLoading;
  const pendingCount = pendingTotal;
  const pendingPageLength = pendingQuery.data?.length ?? 0;
  const hasNextPendingPage = pendingPageLength === PENDING_PAGE_SIZE;
  const [selectedOwnerId, setSelectedOwnerId] = useState<number | null>(null);
  const [search, setSearchState] = useState("");
  const searchRef = React.useRef("");
  searchRef.current = search;
  const setSearch = (value: string) => { setSearchState(value); setPendingPage(0); };
  const [ownerSort, setOwnerSort] = useState<"name" | "restaurantCount" | "createdAt">("createdAt");
  // onViewOwnerRestaurants receives ownerName (string) from OwnerDetailDialog
  const [showCreateOwner, setShowCreateOwner] = useState(false);
  const [createOwnerForm, setCreateOwnerForm] = useState({ name: "", email: "", phone: "", password: "" });
  const createOwner = useCreateAdminOwnerAccount();
  const deleteOwner = useDeleteAdminOwnerAccount();
  const [ownerPendingDeletion, setOwnerPendingDeletion] = useState<{
    id: number;
    name: string;
    email: string;
    restaurantCount: number;
  } | null>(null);
  const { data: deletionOwner, isLoading: deletionOwnerLoading, isError: deletionOwnerError, refetch: refetchDeletionOwner } =
    useGetAdminOwnerAccount(ownerPendingDeletion?.id ?? 0, {
      query: { queryKey: getGetAdminOwnerAccountQueryKey(ownerPendingDeletion?.id ?? 0), enabled: ownerPendingDeletion !== null },
    });
  const linkedRestaurants = deletionOwner?.restaurants ?? [];
  const linkedRestaurantCount = deletionOwner?.restaurantCount ?? ownerPendingDeletion?.restaurantCount ?? 0;
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const confirmPermanentOwnerDelete = () => {
    if (!ownerPendingDeletion || !deletionOwner || deletionOwnerError || linkedRestaurantCount > 0) return;
    deleteOwner.mutate(
      { ownerId: ownerPendingDeletion.id },
      {
        onSuccess: () => {
          toast({ title: "تم حذف حساب المشترك نهائياً", description: `تم حذف "${ownerPendingDeletion.name}" من النظام.` });
          queryClient.invalidateQueries({ queryKey: getListAdminOwnerAccountsQueryKey() });
          setOwnerPendingDeletion(null);
        },
        onError: (err: unknown) => {
          toast({ variant: "destructive", title: "تعذّر الحذف", description: syncApiErrorMsg(err) });
        },
      },
    );
  };

  const filtered = sourceOwners
    .filter((o) => {
      const matchesSearch = isPendingMode ||
        o.name.includes(search) ||
        o.email.toLowerCase().includes(search.toLowerCase()) ||
        (o.phone ?? "").includes(search);
      const matchesStatus =
        filterStatus === "all" || filterStatus === "pending" ||
        (filterStatus === "active" && o.isActive) ||
        (filterStatus === "suspended" && !o.isActive);
      const matchesCreatedSince = !createdSince || o.createdAt.slice(0, 10) >= createdSince;
      return matchesSearch && matchesStatus && matchesCreatedSince;
    })
    .slice()
    .sort((a, b) => {
      if (ownerSort === "name") return a.name.localeCompare(b.name, "ar");
      if (ownerSort === "restaurantCount") return (b.restaurantCount ?? 0) - (a.restaurantCount ?? 0);
      return (b.createdAt ?? "").localeCompare(a.createdAt ?? "");
    });

  const activeCount = owners.filter((o) => o.isActive).length;
  const suspendedCount = owners.filter((o) => !o.isActive).length;

  return (
    <div className="space-y-6 animate-in fade-in duration-500" dir="rtl">
      {selectedOwnerId !== null && (
        <OwnerDetailDialog
          ownerId={selectedOwnerId}
          onClose={() => setSelectedOwnerId(null)}
          onViewRestaurants={(ownerName) => { setSelectedOwnerId(null); onViewOwnerRestaurants?.(ownerName as unknown as never); }}
        />
      )}

      {/* Create Owner Dialog */}
      {showCreateOwner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" dir="rtl">
          <div className="bg-white rounded-[1.5rem] shadow-2xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black">إضافة حساب مالك جديد</h3>
              <button onClick={() => setShowCreateOwner(false)} className="h-8 w-8 flex items-center justify-center rounded-lg hover:bg-muted transition-colors"><X className="h-4 w-4" /></button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold text-muted-foreground mb-1 block">الاسم *</label>
                <input value={createOwnerForm.name} onChange={(e) => setCreateOwnerForm((f) => ({ ...f, name: e.target.value }))} placeholder="الاسم الكامل" className="w-full h-10 px-3 rounded-xl border bg-muted/40 focus:bg-background focus:ring-2 focus:ring-primary outline-none text-sm" maxLength={100} />
              </div>
              <div>
                <label className="text-xs font-bold text-muted-foreground mb-1 block">البريد الإلكتروني *</label>
                <input type="email" value={createOwnerForm.email} onChange={(e) => setCreateOwnerForm((f) => ({ ...f, email: e.target.value }))} placeholder="example@email.com" className="w-full h-10 px-3 rounded-xl border bg-muted/40 focus:bg-background focus:ring-2 focus:ring-primary outline-none text-sm" dir="ltr" maxLength={254} />
              </div>
              <div>
                <label className="text-xs font-bold text-muted-foreground mb-1 block">رقم الهاتف (اختياري)</label>
                <input value={createOwnerForm.phone} onChange={(e) => setCreateOwnerForm((f) => ({ ...f, phone: e.target.value }))} placeholder="05XXXXXXXX" className="w-full h-10 px-3 rounded-xl border bg-muted/40 focus:bg-background focus:ring-2 focus:ring-primary outline-none text-sm" dir="ltr" maxLength={20} />
              </div>
              <div>
                <label className="text-xs font-bold text-muted-foreground mb-1 block">كلمة المرور *</label>
                <input type="password" value={createOwnerForm.password} onChange={(e) => setCreateOwnerForm((f) => ({ ...f, password: e.target.value }))} placeholder="8 أحرف على الأقل مع رقم ورمز" className="w-full h-10 px-3 rounded-xl border bg-muted/40 focus:bg-background focus:ring-2 focus:ring-primary outline-none text-sm" dir="ltr" minLength={8} maxLength={128} />
                <PasswordStrengthBar password={createOwnerForm.password} />
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <button
                onClick={() => {
                  const { name, email, password, phone } = createOwnerForm;
                  if (!name.trim() || !email.trim() || !password) { toast({ title: "يرجى ملء الحقول المطلوبة", variant: "destructive" }); return; }
                  createOwner.mutate(
                    { data: { name: name.trim(), email: email.trim().toLowerCase(), password, ...(phone.trim() ? { phone: phone.trim() } : {}) } },
                    {
                      onSuccess: () => {
                        toast({ title: "✓ تم إنشاء الحساب بنجاح" });
                        setShowCreateOwner(false);
                        queryClient.invalidateQueries({ queryKey: getListAdminOwnerAccountsQueryKey() });
                      },
                      onError: (err) => toast({ title: "خطأ في الإنشاء", description: syncApiErrorMsg(err), variant: "destructive" }),
                    },
                  );
                }}
                disabled={createOwner.isPending}
                className="flex-1 h-10 bg-primary text-primary-foreground rounded-xl text-sm font-bold hover:bg-primary/90 transition-colors disabled:opacity-50"
              >
                {createOwner.isPending ? "جاري الإنشاء…" : "إنشاء الحساب"}
              </button>
              <button onClick={() => setShowCreateOwner(false)} className="h-10 px-4 rounded-xl border text-sm font-bold hover:bg-muted transition-colors">إلغاء</button>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="bg-white p-6 rounded-[1.5rem] shadow-sm border-border/60">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h2 className="text-xl font-black flex items-center gap-2">
              <Users className="w-5 h-5 text-primary" /> الحسابات المشتركة
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              {createdSince ? "حسابات أصحاب المنشآت المسجلة منذ بداية الشهر الحالي" : "جميع حسابات أصحاب المنشآت المسجلة في المنصة"}
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-bold text-muted-foreground bg-muted/60 px-3 py-1.5 rounded-xl">{owners.length} إجمالي</span>
            <span className="text-sm font-bold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-xl">{activeCount} نشط</span>
            {suspendedCount > 0 && (
              <span className="text-sm font-bold text-red-600 bg-red-50 px-3 py-1.5 rounded-xl">{suspendedCount} معلق</span>
            )}
            <a
              href={`${import.meta.env.BASE_URL}api/admin/export/owners`}
              className="h-9 px-3 bg-muted hover:bg-muted/80 text-muted-foreground rounded-xl text-sm font-bold flex items-center gap-1.5 transition-colors"
              title="تصدير بيانات الملاك CSV"
              download
            >
              <Download className="h-4 w-4" /> CSV
            </a>
            <button
              onClick={() => { setShowCreateOwner(true); setCreateOwnerForm({ name: "", email: "", phone: "", password: "" }); }}
              className="h-9 px-4 bg-primary text-primary-foreground rounded-xl text-sm font-bold flex items-center gap-1.5 hover:bg-primary/90 transition-colors"
            >
              <Plus className="h-4 w-4" /> إضافة حساب
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="mt-4 flex gap-3 flex-wrap">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث بالاسم أو البريد أو الهاتف..."
            className="flex-1 min-w-48 h-10 px-4 rounded-xl border bg-muted/50 focus:bg-background focus:ring-2 focus:ring-primary outline-none text-sm"
          />
          <div className="flex gap-1 bg-muted/40 rounded-xl p-1">
            {([["all", "الكل"], ["active", "نشط"], ["suspended", "معلق"], ["pending", "بانتظار الموافقة"]] as const).map(([val, label]) => (
              <button
                key={val}
                data-testid={`filter-owners-${val}`}
                onClick={() => { setFilterStatus(val); setPendingPage(0); }}
                className={`h-8 px-3 rounded-lg text-xs font-black transition-colors inline-flex items-center gap-1.5 ${filterStatus === val ? "bg-white shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"}`}
              >
                {label}
                {val === "pending" && (
                  pendingTotalError
                    ? <span className="min-w-[18px] h-[18px] rounded-full bg-red-100 text-red-700 text-[10px] font-black flex items-center justify-center px-1" title="تعذّر تحديث العدد">!</span>
                    : pendingCount !== undefined && pendingCount > 0
                      ? <span className="min-w-[18px] h-[18px] rounded-full bg-amber-500 text-white text-[10px] font-black flex items-center justify-center px-1">{pendingCount > 99 ? "99+" : pendingCount}</span>
                      : null
                )}
              </button>
            ))}
          </div>
          <select
            value={ownerSort}
            onChange={(e) => setOwnerSort(e.target.value as typeof ownerSort)}
            className="h-10 pr-3 pl-2 rounded-xl border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            dir="rtl"
          >
            <option value="createdAt">الأحدث تسجيلاً</option>
            <option value="name">الاسم أ-ي</option>
            <option value="restaurantCount">الأكثر منشآت</option>
            <option value="totalRevenuePaid">الأعلى إيراداً</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-[1.5rem] shadow-sm border-border/60 overflow-hidden">
        {isPendingMode && (
          <div className="px-5 py-3 border-b bg-amber-50/70 text-xs font-bold text-amber-900 flex items-center gap-2">
            <FileText className="h-4 w-4 shrink-0" />
            حسابات ملاك فعّالة أكملت التسجيل وتنتظر موافقة الإدارة على شروط التسجيل. تتحدث القائمة تلقائياً كل 15 ثانية.
          </div>
        )}
        {isLoading ? (
          <div className="p-12 text-center text-muted-foreground">جاري التحميل...</div>
        ) : activeQuery.isError && !activeQuery.data ? (
          <div className="p-12 text-center space-y-3" data-testid="status-owners-error">
            <p className="text-sm font-bold text-red-600">تعذّر تحميل الحسابات</p>
            <button onClick={() => void activeQuery.refetch()} className="h-9 px-4 rounded-xl bg-primary/10 text-primary font-black text-xs inline-flex items-center gap-1.5 hover:bg-primary hover:text-white transition-colors">
              <RefreshCw className="h-3.5 w-3.5" /> إعادة المحاولة
            </button>
          </div>
        ) : (
          <Table>
            <TableHeader className="bg-muted/20">
              <TableRow>
                <TableHead className="text-right font-black py-4">#</TableHead>
                <TableHead className="text-right font-black py-4">الاسم</TableHead>
                <TableHead className="text-right font-black py-4">البريد الإلكتروني</TableHead>
                <TableHead className="text-right font-black py-4">الهاتف</TableHead>
                <TableHead className="text-right font-black py-4">الحالة</TableHead>
                <TableHead className="text-right font-black py-4">المنشآت</TableHead>
                <TableHead className="text-right font-black py-4">اشتراكات نشطة</TableHead>
                <TableHead className="text-right font-black py-4">الإيرادات المدفوعة</TableHead>
                <TableHead className="text-right font-black py-4">تاريخ التسجيل</TableHead>
                <TableHead className="text-right font-black py-4">إجراءات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((owner) => (
                <TableRow key={owner.id} onClick={() => setSelectedOwnerId(owner.id)} className={`hover:bg-muted/10 transition-colors cursor-pointer ${!owner.isActive ? "bg-red-50/30" : ""}`}>
                  <TableCell className="text-muted-foreground text-sm font-mono">{owner.id}</TableCell>
                  <TableCell>
                    <span className="font-black text-sm">{owner.name}</span>
                  </TableCell>
                  <TableCell className="text-sm" dir="ltr">{owner.email}</TableCell>
                  <TableCell className="text-sm" dir="ltr">
                    {owner.phone ?? <span className="text-muted-foreground">—</span>}
                  </TableCell>
                  <TableCell>
                    {owner.isActive
                      ? <span className="text-[11px] font-black px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700">نشط</span>
                      : <span className="text-[11px] font-black px-2.5 py-1 rounded-full bg-red-100 text-red-600">معلق</span>}
                    {owner.pendingRegistrationApproval && (
                      <span className="mr-1 text-[11px] font-black px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 whitespace-nowrap" data-testid={`status-owner-pending-${owner.id}`}>بانتظار الموافقة</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge className={owner.restaurantCount > 0 ? "bg-primary/10 text-primary border-none" : "bg-muted text-muted-foreground border-none"}>
                      {owner.restaurantCount - ((owner as { archivedRestaurantCount?: number }).archivedRestaurantCount ?? 0)} منشأة
                    </Badge>
                    {((owner as { pendingRestaurantCount?: number }).pendingRestaurantCount ?? 0) > 0 && (
                      <p className="text-[10px] font-bold text-amber-700 mt-1">بانتظار الاعتماد: {(owner as { pendingRestaurantCount?: number }).pendingRestaurantCount}</p>
                    )}
                    {((owner as { archivedRestaurantCount?: number }).archivedRestaurantCount ?? 0) > 0 && (
                      <p className="text-[10px] font-bold text-muted-foreground mt-1">مؤرشفة: {(owner as { archivedRestaurantCount?: number }).archivedRestaurantCount}</p>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1.5">
                      {(owner as { activeSubscriptionCount?: number }).activeSubscriptionCount != null ? (
                        <Badge className={(owner as { activeSubscriptionCount?: number }).activeSubscriptionCount! > 0 ? "bg-emerald-100 text-emerald-700 border-none" : "bg-muted text-muted-foreground border-none"}>
                          {(owner as { activeSubscriptionCount?: number }).activeSubscriptionCount}
                        </Badge>
                      ) : <span className="text-muted-foreground">—</span>}
                      {!owner.isActive && <Badge className="bg-red-100 text-red-700 border-none text-[9px] px-1.5">معطل</Badge>}
                    </div>
                  </TableCell>
                  <TableCell className="text-sm whitespace-nowrap font-bold text-teal-700">
                    {(owner as { totalRevenuePaid?: number }).totalRevenuePaid != null
                      ? moneyTotals(owner.revenueByCurrency ?? [])
                      : "—"}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                    {adminDate(owner.createdAt, undefined, language)}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      {owner.pendingRegistrationApproval && owner.registrationAgreementId != null && onReviewRegistration && (
                        <button
                          data-testid={`button-review-registration-${owner.id}`}
                          onClick={(e) => { e.stopPropagation(); onReviewRegistration(owner.registrationAgreementId as number); }}
                          className="h-8 px-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-black text-xs flex items-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          <FileText className="h-3.5 w-3.5" /> مراجعة الطلب
                        </button>
                      )}
                      <button
                        onClick={(e) => { e.stopPropagation(); setSelectedOwnerId(owner.id); }}
                        className="h-8 px-4 rounded-xl bg-primary/10 hover:bg-primary hover:text-white text-primary font-black text-xs flex items-center gap-1.5 transition-colors"
                      >
                        <Eye className="h-3.5 w-3.5" /> إدارة
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setOwnerPendingDeletion({
                            id: owner.id,
                            name: owner.name,
                            email: owner.email,
                            restaurantCount: owner.restaurantCount ?? 0,
                          });
                        }}
                        className="h-8 w-8 rounded-xl border border-red-200 bg-red-50 text-red-600 hover:bg-red-600 hover:text-white transition-colors flex items-center justify-center"
                        title="حذف حساب المشترك نهائياً"
                        aria-label={`حذف حساب ${owner.name} نهائياً`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={10} className="text-center py-12 text-muted-foreground">
                    {isPendingMode && !search && !createdSince ? "لا توجد طلبات تسجيل بانتظار الموافقة" : search || filterStatus !== "all" || createdSince ? "لا توجد نتائج" : "لا يوجد حسابات مسجلة حتى الآن"}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        )}
        {isPendingMode && !isLoading && !(activeQuery.isError && !activeQuery.data) && (pendingPage > 0 || hasNextPendingPage) && (
          <div className="flex items-center justify-between gap-3 px-5 py-3 border-t bg-muted/10 text-xs">
            <span className="font-bold text-muted-foreground" data-testid="text-pending-page">
              صفحة {pendingPage + 1} — عرض {pendingPage * PENDING_PAGE_SIZE + 1}–{pendingPage * PENDING_PAGE_SIZE + pendingPageLength}
              {!pendingSearch && pendingTotal !== undefined && !pendingTotalError ? ` من ${pendingTotal}` : ""}
            </span>
            <div className="flex gap-2">
              <button data-testid="button-pending-prev" disabled={pendingPage === 0 || pendingQuery.isFetching} onClick={() => setPendingPage((p) => Math.max(0, p - 1))} className="h-8 px-3 rounded-lg border bg-white font-black disabled:opacity-40 hover:bg-muted transition-colors">السابق</button>
              <button data-testid="button-pending-next" disabled={!hasNextPendingPage || pendingQuery.isFetching} onClick={() => setPendingPage((p) => p + 1)} className="h-8 px-3 rounded-lg border bg-white font-black disabled:opacity-40 hover:bg-muted transition-colors">التالي</button>
            </div>
          </div>
        )}
      </div>

      <AlertDialog
        open={ownerPendingDeletion !== null}
        onOpenChange={(open) => {
          if (!open && !deleteOwner.isPending) setOwnerPendingDeletion(null);
        }}
      >
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-red-700">
              <Trash2 className="h-5 w-5" /> حذف حساب المشترك نهائياً
            </AlertDialogTitle>
            <AlertDialogDescription className="text-right leading-6">
              {linkedRestaurantCount > 0
                ? `لا يمكن حذف "${ownerPendingDeletion?.name}" حالياً لأنه مرتبط بـ ${linkedRestaurantCount} منشأة، وقد تشمل منشآت مؤرشفة.`
                : `سيُحذف حساب "${ownerPendingDeletion?.name ?? ""}" (${ownerPendingDeletion?.email ?? ""}) نهائياً ولا يمكن التراجع عن هذا الإجراء.`}
              {linkedRestaurantCount > 0 && (
                <span className="mt-3 block space-y-1">
                  <span className="block">1. أرشف المنشآت غير المؤرشفة من القائمة أدناه. الأرشيف يكون فارغاً إذا لم تُؤرشف أي منشأة بعد.</span>
                  <span className="block">2. احذف المنشآت المؤرشفة نهائياً من القائمة أدناه أو من الأرشيف. الأرشفة وحدها لا تكفي، والحذف النهائي لا يمكن التراجع عنه.</span>
                  <span className="block">3. عُد إلى الحسابات المشتركة وأعد حذف الحساب.</span>
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deletionOwnerLoading && <p className="text-sm text-muted-foreground">جاري تحميل المنشآت المرتبطة...</p>}
          {deletionOwnerError && (
            <div className="text-sm text-red-700">
              تعذّر تحميل المنشآت المرتبطة. لا يمكن تأكيد الحذف قبل التحقق منها.
              <button type="button" onClick={() => refetchDeletionOwner()} className="mr-2 underline">إعادة المحاولة</button>
            </div>
          )}
          {linkedRestaurants.length > 0 && (
            <div className="max-h-56 overflow-y-auto space-y-2" aria-label="المنشآت المرتبطة التي تمنع حذف الحساب">
              {linkedRestaurants.map((restaurant) => {
                const archived = !!restaurant.deletedAt;
                const action = archived ? onDeleteArchivedRestaurant : onArchiveRestaurant;
                return (
                  <div key={restaurant.id} className="rounded-xl border p-3 flex flex-wrap items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-sm break-words">{restaurant.name || `منشأة ${restaurant.id}`}</p>
                      <p className="text-xs text-muted-foreground">{archived ? "مؤرشفة — ما زالت تمنع حذف الحساب" : "غير مؤرشفة — لن تظهر في الأرشيف بعد"}</p>
                    </div>
                    {action && (
                      <button
                        type="button"
                        onClick={() => {
                          setOwnerPendingDeletion(null);
                          action(restaurant.id, restaurant.name || `منشأة ${restaurant.id}`);
                        }}
                        className={cn("rounded-lg px-3 py-2 text-xs font-bold", archived ? "bg-red-100 text-red-700 hover:bg-red-200" : "bg-primary/10 text-primary hover:bg-primary/20")}
                      >
                        {archived ? "حذف نهائي للمنشأة" : "أرشفة المنشأة"}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteOwner.isPending}>إلغاء</AlertDialogCancel>
            {linkedRestaurantCount > 0 && onOpenArchive ? (
              <button
                type="button"
                onClick={() => {
                  setOwnerPendingDeletion(null);
                  onOpenArchive();
                }}
                className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90"
              >
                فتح الأرشيف
              </button>
            ) : (
              <button
              type="button"
              onClick={confirmPermanentOwnerDelete}
              disabled={deleteOwner.isPending || !deletionOwner || deletionOwnerError || linkedRestaurantCount > 0}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-red-600 px-4 text-sm font-bold text-white transition-colors hover:bg-red-700 disabled:pointer-events-none disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" />
              {deleteOwner.isPending ? "جاري الحذف..." : "تأكيد الحذف النهائي"}
              </button>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/* ─────────────────────────────────────────────
   Cities Management Tab
───────────────────────────────────────────── */
export function CitiesTab() {
  const { language } = useLanguage();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data: cities = [], isLoading, isError, refetch: refetchCities } = useListCities();
  const { data: countries = [], isLoading: countriesLoading } = useListCountries();
  const createCountryMut = useCreateCountry();
  const updateCountryMut = useUpdateCountry();
  const createCityMut = useCreateCity();
  const updateCityMut = useUpdateCity();
  const deleteCityMut = useDeleteCity();

  const [countryForm, setCountryForm] = useState({
    isoCode: "", nameAr: "", nameEn: "", currencyCode: "", currencySymbol: "", flagEmoji: "", fallbackRateFromUsd: "1",
  });
  const [form, setForm] = useState({ countryId: "", nameAr: "", nameEn: "" });
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState({ countryId: "", nameAr: "", nameEn: "", isActive: true });
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: getListCitiesQueryKey() });
  const invalidateCountries = () => queryClient.invalidateQueries({ queryKey: getListCountriesQueryKey() });

  const handleCreateCountry = () => {
    const rate = Number(countryForm.fallbackRateFromUsd);
    if (!countryForm.isoCode.trim() || !countryForm.nameAr.trim() || !countryForm.nameEn.trim() || !countryForm.currencyCode.trim() || !countryForm.currencySymbol.trim() || !countryForm.flagEmoji.trim() || !Number.isFinite(rate) || rate <= 0) {
      toast({ variant: "destructive", title: "أكمل جميع بيانات الدولة بشكل صحيح" });
      return;
    }
    createCountryMut.mutate({
      data: {
        isoCode: countryForm.isoCode.trim().toUpperCase(),
        nameAr: countryForm.nameAr.trim(),
        nameEn: countryForm.nameEn.trim(),
        currencyCode: countryForm.currencyCode.trim().toUpperCase(),
        currencySymbol: countryForm.currencySymbol.trim(),
        flagEmoji: countryForm.flagEmoji.trim(),
        fallbackRateFromUsd: rate,
      },
    }, {
      onSuccess: () => {
        setCountryForm({ isoCode: "", nameAr: "", nameEn: "", currencyCode: "", currencySymbol: "", flagEmoji: "", fallbackRateFromUsd: "1" });
        invalidateCountries();
        toast({ title: "تمت إضافة الدولة" });
      },
      onError: (e: unknown) => toast({ variant: "destructive", title: syncApiErrorMsg(e) }),
    });
  };

  const handleCreate = () => {
    const nameAr = form.nameAr.trim();
    const nameEn = form.nameEn.trim();
    const countryId = Number(form.countryId);
    if (!countryId || !nameAr || !nameEn) { toast({ variant: "destructive", title: "الدولة والاسمان مطلوبة" }); return; }
    createCityMut.mutate({ data: { countryId, nameAr, nameEn } }, {
      onSuccess: () => { setForm({ countryId: "", nameAr: "", nameEn: "" }); invalidate(); toast({ title: "تمت إضافة المدينة" }); },
      onError: (e: unknown) => toast({ variant: "destructive", title: syncApiErrorMsg(e) }),
    });
  };

  const startEdit = (c: { id: number; countryId: number; nameAr: string; nameEn: string; isActive: boolean }) => {
    setEditingId(c.id);
    setEditForm({ countryId: String(c.countryId), nameAr: c.nameAr, nameEn: c.nameEn, isActive: c.isActive });
  };

  const handleUpdate = () => {
    if (!editingId) return;
    const nameAr = editForm.nameAr.trim();
    const nameEn = editForm.nameEn.trim();
    if (!nameAr || !nameEn) { toast({ variant: "destructive", title: "الاسمان مطلوبان" }); return; }
    updateCityMut.mutate({ cityId: editingId, data: { countryId: Number(editForm.countryId), nameAr, nameEn, isActive: editForm.isActive } }, {
      onSuccess: () => { setEditingId(null); invalidate(); toast({ title: "تم تحديث المدينة" }); },
      onError: (e: unknown) => toast({ variant: "destructive", title: syncApiErrorMsg(e) }),
    });
  };

  const handleDelete = () => {
    if (!deletingId) return;
    deleteCityMut.mutate({ cityId: deletingId }, {
      onSuccess: () => { setDeletingId(null); invalidate(); toast({ title: "تم حذف المدينة" }); },
      onError: (e: unknown) => { setDeletingId(null); toast({ variant: "destructive", title: syncApiErrorMsg(e) }); },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <MapPin className="h-5 w-5 text-primary" />
        <h2 className="text-lg font-black" data-no-translate="" translate="no">{language === "en" ? "Countries and cities" : "إدارة الدول والمدن"}</h2>
      </div>

      <div className="border rounded-2xl p-4 bg-muted/20 space-y-4">
        <div className="flex items-center gap-2">
          <Globe2 className="h-5 w-5 text-primary" />
          <p className="text-sm font-black" data-no-translate="" translate="no">{language === "en" ? "Countries" : "الدول"}</p>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-7 gap-2">
          <input value={countryForm.flagEmoji} onChange={(e) => setCountryForm({ ...countryForm, flagEmoji: e.target.value })} placeholder="العلم 🇸🇦" maxLength={10} className="h-10 px-3 rounded-xl border bg-background text-sm" />
          <input value={countryForm.isoCode} onChange={(e) => setCountryForm({ ...countryForm, isoCode: e.target.value })} placeholder="ISO: SA" maxLength={2} dir="ltr" className="h-10 px-3 rounded-xl border bg-background text-sm" />
          <input value={countryForm.nameAr} onChange={(e) => setCountryForm({ ...countryForm, nameAr: e.target.value })} placeholder="اسم الدولة" maxLength={100} className="h-10 px-3 rounded-xl border bg-background text-sm" />
          <input value={countryForm.nameEn} onChange={(e) => setCountryForm({ ...countryForm, nameEn: e.target.value })} placeholder="Country name" maxLength={100} dir="ltr" className="h-10 px-3 rounded-xl border bg-background text-sm" />
          <input value={countryForm.currencyCode} onChange={(e) => setCountryForm({ ...countryForm, currencyCode: e.target.value })} placeholder="SAR" maxLength={3} dir="ltr" className="h-10 px-3 rounded-xl border bg-background text-sm" />
          <input value={countryForm.currencySymbol} onChange={(e) => setCountryForm({ ...countryForm, currencySymbol: e.target.value })} placeholder="ر.س" maxLength={10} className="h-10 px-3 rounded-xl border bg-background text-sm" />
          <input value={countryForm.fallbackRateFromUsd} onChange={(e) => setCountryForm({ ...countryForm, fallbackRateFromUsd: e.target.value })} placeholder="سعر الدولار" type="text" inputMode="decimal" lang="en" min="0.0001" step="0.0001" dir="ltr" className="h-10 px-3 rounded-xl border bg-background text-sm" />
        </div>
        <button onClick={handleCreateCountry} disabled={createCountryMut.isPending} className="h-9 px-5 bg-primary text-primary-foreground rounded-xl text-sm font-black flex items-center gap-2 disabled:opacity-60">
          <Plus className="h-4 w-4" /> {language === "en" ? "Add country" : "إضافة دولة"}
        </button>
        <div className="flex flex-wrap gap-2">
          {countriesLoading ? <span className="text-sm text-muted-foreground">{language === "en" ? "Loading countries..." : "جاري تحميل الدول..."}</span> : countries.map((country) => (
            <div key={country.id} className="flex items-center gap-2 rounded-xl border bg-background px-3 py-2">
              <span>{country.flagEmoji}</span>
              <span className="text-sm font-bold" data-no-translate="" translate="no">{language === "en" ? country.nameEn || country.nameAr : country.nameAr}</span>
              <span className="text-[11px] text-muted-foreground" dir="ltr">{country.isoCode} · {country.currencyCode}</span>
              <span className="text-[11px]" data-no-translate="" translate="no">{country.isActive ? (language === "en" ? "Visible" : "ظاهرة") : (language === "en" ? "Hidden" : "مخفية")}</span>
              <button
                type="button"
                disabled={updateCountryMut.isPending}
                data-testid={`toggle-country-${country.id}`}
                aria-pressed={country.isActive}
                aria-label={language === "en" ? `${country.isActive ? "Hide" : "Show"} ${country.nameEn || country.nameAr}` : `${country.isActive ? "إخفاء" : "إظهار"} ${country.nameAr}`}
                data-no-translate=""
                translate="no"
                onClick={() => updateCountryMut.mutate({ countryId: country.id, data: { isActive: !country.isActive } }, {
                  onSuccess: (updated) => {
                    queryClient.setQueryData<typeof countries>(getListCountriesQueryKey(), (current) => (current ?? countries).map((item) => item.id === updated.id ? updated : item));
                    invalidateCountries();
                    toast({ title: updated.isActive ? (language === "en" ? "Country shown" : "تم إظهار الدولة") : (language === "en" ? "Country hidden" : "تم إخفاء الدولة") });
                  },
                  onError: () => toast({ variant: "destructive", title: language === "en" ? "Could not change country visibility. Please try again." : "تعذّر تغيير ظهور الدولة. يرجى المحاولة مجددًا." }),
                })}
                className={cn("text-[11px] font-bold px-2 py-1 rounded-lg disabled:opacity-50", country.isActive ? "bg-emerald-100 text-emerald-700" : "bg-gray-100 text-gray-600")}
              >
                {country.isActive ? (language === "en" ? "Hide" : "إخفاء") : (language === "en" ? "Show" : "إظهار")}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Add city form */}
      <div className="border rounded-2xl p-4 bg-muted/20 space-y-3">
        <p className="text-sm font-bold text-muted-foreground">إضافة مدينة جديدة</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select value={form.countryId} onChange={(e) => setForm({ ...form, countryId: e.target.value })} className="h-10 px-4 rounded-xl border bg-background text-sm">
            <option value="">اختر الدولة</option>
            {countries.filter((country) => country.isActive).map((country) => <option key={country.id} value={country.id}>{country.flagEmoji} {country.nameAr}</option>)}
          </select>
          <input
            value={form.nameAr} onChange={(e) => setForm({ ...form, nameAr: e.target.value })}
            placeholder="الاسم بالعربية" maxLength={100}
            className="h-10 px-4 rounded-xl border bg-background text-sm outline-none focus:ring-2 focus:ring-primary"
            dir="rtl"
          />
          <input
            value={form.nameEn} onChange={(e) => setForm({ ...form, nameEn: e.target.value })}
            placeholder="English Name" maxLength={100}
            className="h-10 px-4 rounded-xl border bg-background text-sm outline-none focus:ring-2 focus:ring-primary"
            dir="ltr"
          />
        </div>
        <button
          onClick={handleCreate} disabled={createCityMut.isPending}
          className="h-10 px-6 bg-primary text-primary-foreground rounded-xl text-sm font-black flex items-center gap-2 hover:opacity-90 disabled:opacity-60 transition-opacity"
        >
          <Plus className="h-4 w-4" />
          إضافة
        </button>
      </div>

      {/* Cities list */}
      {isLoading ? (
        <div className="text-center py-8 text-muted-foreground text-sm">جاري التحميل...</div>
      ) : isError ? (
        <div className="text-center py-8 space-y-3">
          <p className="text-destructive font-bold text-sm">تعذّر تحميل المدن</p>
          <button onClick={() => void refetchCities()} className="h-9 px-4 rounded-xl border text-sm font-bold hover:bg-muted transition-colors">
            إعادة المحاولة
          </button>
        </div>
      ) : (
        <div className="border rounded-2xl overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-right font-bold">الاسم بالعربية</TableHead>
                <TableHead className="text-right font-bold">English Name</TableHead>
                <TableHead className="text-right font-bold">الدولة</TableHead>
                <TableHead className="text-right font-bold">الحالة</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {cities.length === 0 && (
                <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-6">لا توجد مدن مسجلة</TableCell></TableRow>
              )}
              {cities.map((c) =>
                editingId === c.id ? (
                  <TableRow key={c.id} className="bg-primary/5">
                    <TableCell>
                      <input value={editForm.nameAr} onChange={(e) => setEditForm({ ...editForm, nameAr: e.target.value })}
                        maxLength={100} className="w-full h-8 px-3 rounded-lg border text-sm outline-none focus:ring-2 focus:ring-primary" dir="rtl" />
                    </TableCell>
                    <TableCell>
                      <select value={editForm.countryId} onChange={(e) => setEditForm({ ...editForm, countryId: e.target.value })} className="w-full h-8 px-2 rounded-lg border text-xs">
                        {countries.map((country) => <option key={country.id} value={country.id}>{country.flagEmoji} {country.nameAr}</option>)}
                      </select>
                    </TableCell>
                    <TableCell>
                      <input value={editForm.nameEn} onChange={(e) => setEditForm({ ...editForm, nameEn: e.target.value })}
                        maxLength={100} className="w-full h-8 px-3 rounded-lg border text-sm outline-none focus:ring-2 focus:ring-primary" dir="ltr" />
                    </TableCell>
                    <TableCell>
                      <Select value={String(editForm.isActive)} onValueChange={(v) => setEditForm({ ...editForm, isActive: v === "true" })}>
                        <SelectTrigger className="h-8 rounded-lg text-xs w-24"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="true">نشطة</SelectItem>
                          <SelectItem value="false">معطلة</SelectItem>
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <button onClick={handleUpdate} disabled={updateCityMut.isPending}
                          className="h-7 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-black flex items-center gap-1 disabled:opacity-50">
                          <Save className="h-3 w-3" /> حفظ
                        </button>
                        <button onClick={() => setEditingId(null)}
                          className="h-7 px-3 bg-muted hover:bg-muted/80 rounded-lg text-xs font-black flex items-center gap-1">
                          <X className="h-3 w-3" /> إلغاء
                        </button>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">{c.nameAr}</TableCell>
                    <TableCell className="text-muted-foreground">{c.nameEn}</TableCell>
                    <TableCell className="font-medium">{c.countryFlagEmoji} {c.countryNameAr}</TableCell>
                    <TableCell>
                      <Badge variant={c.isActive ? "default" : "secondary"} className="text-xs">
                        {c.isActive ? "نشطة" : "معطلة"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <button onClick={() => startEdit(c)}
                          className="h-7 px-3 bg-muted hover:bg-muted/80 rounded-lg text-xs font-black flex items-center gap-1">
                          <Pencil className="h-3 w-3" /> تعديل
                        </button>
                        <button onClick={() => setDeletingId(c.id)}
                          className="h-7 px-3 bg-red-100 hover:bg-red-200 text-red-700 rounded-lg text-xs font-black flex items-center gap-1">
                          <Trash2 className="h-3 w-3" /> حذف
                        </button>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              )}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Delete confirm dialog */}
      <AlertDialog open={!!deletingId} onOpenChange={(open) => !open && setDeletingId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>تأكيد حذف المدينة</AlertDialogTitle>
            <AlertDialogDescription>
              هل أنت متأكد من حذف هذه المدينة؟ لا يمكن التراجع عن هذا الإجراء.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-red-500 hover:bg-red-600">
              حذف
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
