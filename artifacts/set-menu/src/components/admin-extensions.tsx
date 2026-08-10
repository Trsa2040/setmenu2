import React, { useState } from "react";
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
  getListAdminOwnerAccountsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ShieldCheck, Lock, UserPlus, FileText, CheckCircle, XCircle, Trash2, Edit, KeyRound, X, Users, Store, Eye, RefreshCw } from "lucide-react";

export const ROLE_LABELS: Record<string, string> = {
  super_admin: "مدير عام",
  verifier: "مدقق فروع وسجلات",
  finance_manager: "مدير اشتراكات ومالية",
  ads_specialist: "مدير إعلانات",
  support_agent: "دعم فني",
};

export const ACTION_LABELS: Record<string, string> = {
  approval_approved: "اعتماد فرع",
  approval_rejected: "رفض فرع",
  approval_pending: "تعليق فرع",
  approval_hidden: "إخفاء فرع",
  subscription_activate: "تفعيل اشتراك",
  subscription_deactivate: "إيقاف اشتراك",
  create_staff: "إضافة موظف",
  update_staff: "تعديل موظف",
  deactivate_staff: "تعطيل موظف",
  change_password: "تغيير كلمة المرور",
};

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
        <div className="bg-primary p-8 text-center text-primary-foreground">
          <ShieldCheck className="w-12 h-12 mx-auto mb-4 opacity-90" />
          <h1 className="text-2xl font-black">تسجيل دخول الإدارة</h1>
          <p className="text-sm opacity-80 mt-2">منصة سيت منيو</p>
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
  const [form, setForm] = useState({ name: "", email: "", phone: "", password: "", role: "verifier" as any, isActive: true });

  const resetForm = () => {
    setForm({ name: "", email: "", phone: "", password: "", role: "verifier", isActive: true });
    setEditingId(null);
    setIsFormOpen(false);
  };

  const handleEdit = (s: any) => {
    setForm({ name: s.name, email: s.email, phone: s.phone || "", password: "", role: s.role, isActive: s.isActive });
    setEditingId(s.id);
    setIsFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingId) {
      updateStaff.mutate(
        { staffId: editingId, data: { name: form.name, phone: form.phone || null, role: form.role, isActive: form.isActive, ...(form.password ? { password: form.password } : {}) } },
        {
          onSuccess: () => {
            toast({ title: "تم التعديل بنجاح" });
            queryClient.invalidateQueries({ queryKey: getListAdminStaffQueryKey() });
            resetForm();
          },
        }
      );
    } else {
      createStaff.mutate(
        { data: { name: form.name, email: form.email, phone: form.phone || undefined, role: form.role, password: form.password } },
        {
          onSuccess: () => {
            toast({ title: "تمت الإضافة بنجاح" });
            queryClient.invalidateQueries({ queryKey: getListAdminStaffQueryKey() });
            resetForm();
          },
        }
      );
    }
  };

  const handleDeactivate = (id: number) => {
    if (!window.confirm("هل أنت متأكد من تعطيل هذا الحساب؟")) return;
    deleteStaff.mutate(
      { staffId: id },
      {
        onSuccess: () => {
          toast({ title: "تم تعطيل الحساب" });
          queryClient.invalidateQueries({ queryKey: getListAdminStaffQueryKey() });
        },
      }
    );
  };

  if (isLoading) return <div className="p-8 text-center">جاري التحميل...</div>;

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex justify-between items-center bg-white p-6 rounded-[1.5rem] shadow-sm border-border/60 backdrop-blur">
        <div>
          <h2 className="text-xl font-black flex items-center gap-2"><Lock className="w-5 h-5 text-primary" /> فريق العمل والصلاحيات</h2>
          <p className="text-sm text-muted-foreground mt-1">إدارة حسابات الموظفين وتحديد صلاحياتهم</p>
        </div>
        <button onClick={() => { resetForm(); setIsFormOpen(true); }} className="h-11 px-5 bg-primary text-white rounded-xl font-bold flex items-center gap-2 text-sm hover:opacity-90 transition-opacity">
          <UserPlus className="w-4 h-4" /> إضافة موظف
        </button>
      </div>

      {isFormOpen && (
        <Card className="rounded-[1.5rem] border-primary/20 shadow-md">
          <CardContent className="p-6">
            <h3 className="text-lg font-black mb-4">{editingId ? "تعديل الموظف" : "موظف جديد"}</h3>
            <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold mb-1.5 text-muted-foreground">الاسم</label>
                <input required type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full h-11 px-4 rounded-xl border bg-muted/30 focus:bg-background focus:ring-2 focus:ring-primary focus:border-transparent outline-none text-sm transition-all" />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1.5 text-muted-foreground">البريد الإلكتروني</label>
                <input required disabled={!!editingId} type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full h-11 px-4 rounded-xl border bg-muted/30 focus:bg-background focus:ring-2 focus:ring-primary focus:border-transparent outline-none text-sm disabled:opacity-50 text-left transition-all" dir="ltr" />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1.5 text-muted-foreground">رقم الهاتف (اختياري)</label>
                <input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full h-11 px-4 rounded-xl border bg-muted/30 focus:bg-background focus:ring-2 focus:ring-primary focus:border-transparent outline-none text-sm text-left transition-all" dir="ltr" />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1.5 text-muted-foreground">كلمة المرور {editingId && "(اتركه فارغاً لعدم التغيير)"}</label>
                <input required={!editingId} type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full h-11 px-4 rounded-xl border bg-muted/30 focus:bg-background focus:ring-2 focus:ring-primary focus:border-transparent outline-none text-sm text-left transition-all" dir="ltr" />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1.5 text-muted-foreground">الدور / الصلاحية</label>
                <Select value={form.role} onValueChange={(val) => setForm({ ...form, role: val as any })}>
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
                <button type="submit" disabled={createStaff.isPending || updateStaff.isPending} className="h-11 px-8 rounded-xl bg-primary text-white font-bold text-sm hover:opacity-90 transition-opacity">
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
              <TableHead className="text-right font-black py-4">الدور</TableHead>
              <TableHead className="text-right font-black py-4">الحالة</TableHead>
              <TableHead className="text-left font-black py-4">الإجراءات</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {staffList?.map((s) => (
              <TableRow key={s.id}>
                <TableCell className="font-bold py-4">{s.name}</TableCell>
                <TableCell className="text-muted-foreground text-sm" dir="ltr">{s.email}</TableCell>
                <TableCell><Badge variant="outline" className="bg-primary/5 text-primary border-primary/20">{ROLE_LABELS[s.role] || s.role}</Badge></TableCell>
                <TableCell>
                  {s.isActive ? <Badge className="bg-emerald-100 text-emerald-700 border-0">نشط</Badge> : <Badge className="bg-red-100 text-red-700 border-0">معطل</Badge>}
                </TableCell>
                <TableCell className="text-left">
                  <div className="flex justify-end gap-2">
                    <button onClick={() => handleEdit(s)} className="w-8 h-8 rounded-lg bg-muted/50 flex items-center justify-center hover:bg-primary hover:text-white transition-colors"><Edit className="w-4 h-4" /></button>
                    {s.role !== "super_admin" && s.isActive && (
                      <button onClick={() => handleDeactivate(s.id)} className="w-8 h-8 rounded-lg bg-red-50 text-red-600 flex items-center justify-center hover:bg-red-500 hover:text-white transition-colors"><Trash2 className="w-4 h-4" /></button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

export function ChangePasswordModal({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const changePassword = useChangeAdminPassword();
  const { toast } = useToast();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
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
        onError: async (err: any) => {
          let msg = "حدث خطأ، يرجى المحاولة مجدداً";
          try {
            const data = await err?.response?.json?.();
            if (data?.error) msg = data.error;
          } catch {}
          toast({ variant: "destructive", title: "خطأ", description: msg });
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
              minLength={6}
              value={form.newPassword}
              onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
              className="w-full h-11 px-4 rounded-xl border bg-muted/30 focus:bg-background focus:ring-2 focus:ring-primary focus:border-transparent outline-none text-sm text-left transition-all"
              dir="ltr"
              autoComplete="new-password"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1.5 text-muted-foreground">تأكيد كلمة المرور الجديدة</label>
            <input
              type="password"
              required
              minLength={6}
              value={form.confirmPassword}
              onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
              className="w-full h-11 px-4 rounded-xl border bg-muted/30 focus:bg-background focus:ring-2 focus:ring-primary focus:border-transparent outline-none text-sm text-left transition-all"
              dir="ltr"
              autoComplete="new-password"
            />
          </div>
          <div className="flex gap-3 pt-2">
            <button
              type="submit"
              disabled={changePassword.isPending}
              className="flex-1 h-11 rounded-xl bg-primary text-primary-foreground font-black text-sm hover:opacity-90 disabled:opacity-60 transition-opacity flex items-center justify-center gap-2"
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
  const { data: logs, isLoading } = useGetAdminAuditLog();

  if (isLoading) return <div className="p-8 text-center">جاري التحميل...</div>;

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="bg-white p-6 rounded-[1.5rem] shadow-sm border-border/60 backdrop-blur">
        <h2 className="text-xl font-black flex items-center gap-2"><FileText className="w-5 h-5 text-primary" /> سجل الأنشطة</h2>
        <p className="text-sm text-muted-foreground mt-1">تتبع التغييرات والإجراءات التي تمت عبر الإدارة</p>
      </div>

      <div className="bg-white rounded-[1.5rem] shadow-sm border-border/60 overflow-hidden">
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
            {logs?.map((l) => (
              <TableRow key={l.id}>
                <TableCell className="text-sm text-muted-foreground whitespace-nowrap" dir="ltr">
                  {new Date(l.createdAt).toLocaleString("ar-SA")}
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
                <TableCell colSpan={4} className="text-center py-12 text-muted-foreground">لا يوجد سجلات حتى الآن</TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Owner Accounts Tab
// ─────────────────────────────────────────────────────────────

function OwnerDetailDialog({
  ownerId,
  onClose,
}: {
  ownerId: number;
  onClose: () => void;
}) {
  const { data: owner, isLoading } = useGetAdminOwnerAccount(ownerId);
  const [resetPwMode, setResetPwMode] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmDeleteOwner, setConfirmDeleteOwner] = useState(false);
  const resetPassword = useResetOwnerPassword();
  const deleteOwner = useDeleteAdminOwnerAccount();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const handleResetPassword = () => {
    if (!newPassword) return;
    resetPassword.mutate(
      { ownerId, data: { newPassword } },
      {
        onSuccess: () => {
          toast({ title: "تم تغيير كلمة المرور بنجاح" });
          setResetPwMode(false);
          setNewPassword("");
        },
        onError: (err: any) => {
          toast({
            variant: "destructive",
            title: "خطأ",
            description: err?.message ?? "حدث خطأ ما",
          });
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
        onError: (err: any) => {
          toast({
            variant: "destructive",
            title: "لا يمكن الحذف",
            description: err?.message ?? "حدث خطأ ما",
          });
          setConfirmDeleteOwner(false);
        },
      }
    );
  };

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

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
      dir="rtl"
    >
      <div className="bg-background rounded-[1.5rem] border shadow-2xl max-w-lg w-full max-h-[90dvh] overflow-y-auto animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="sticky top-0 bg-background/95 backdrop-blur border-b px-6 py-4 flex items-center justify-between gap-3 rounded-t-[1.5rem]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
              <Users className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h3 className="font-black text-lg leading-tight">{isLoading ? "..." : owner?.name}</h3>
              <p className="text-xs text-muted-foreground">{isLoading ? "" : owner?.email}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="h-8 w-8 rounded-xl bg-muted hover:bg-muted/80 flex items-center justify-center shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {isLoading ? (
          <div className="p-8 text-center text-muted-foreground">جاري التحميل...</div>
        ) : owner ? (
          <div className="p-6 space-y-6">
            {/* Info grid */}
            <div className="grid grid-cols-2 gap-3 text-sm">
              {[
                { label: "الاسم", value: owner.name },
                { label: "البريد الإلكتروني", value: owner.email },
                { label: "الهاتف", value: owner.phone ?? "—" },
                { label: "رقم السجل التجاري", value: owner.commercialRegNumber ?? "—" },
                { label: "الرقم الضريبي", value: owner.vatNumber ?? "—" },
                {
                  label: "تاريخ التسجيل",
                  value: new Date(owner.createdAt).toLocaleDateString("ar-SA"),
                },
              ].map((item) => (
                <div key={item.label} className="rounded-xl bg-muted/40 p-3">
                  <div className="text-xs text-muted-foreground mb-0.5">{item.label}</div>
                  <div className="font-bold break-all">{item.value}</div>
                </div>
              ))}
            </div>

            {/* Commercial reg file */}
            {owner.commercialRegFileUrl && (
              <a
                href={owner.commercialRegFileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 text-sm text-primary font-bold hover:underline"
              >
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
                      <div
                        key={r.id}
                        className="flex items-center justify-between gap-3 rounded-xl bg-muted/30 border px-4 py-2.5"
                      >
                        <div>
                          <p className="font-bold text-sm">{r.name}</p>
                          <p className="text-xs text-muted-foreground">{r.kind === "cafe" ? "كافيه" : "مطعم"}</p>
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

            {/* Reset password */}
            <div className="border-t pt-4 space-y-3">
              <h4 className="font-black text-sm flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-amber-500" /> إعادة تعيين كلمة المرور
              </h4>
              {resetPwMode ? (
                <div className="space-y-2">
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="كلمة المرور الجديدة (8+ أحرف، رقم أو رمز)"
                    className="w-full h-11 px-4 rounded-xl border bg-muted/50 focus:bg-background focus:ring-2 focus:ring-primary outline-none text-sm"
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
                    <button
                      onClick={() => { setResetPwMode(false); setNewPassword(""); }}
                      className="h-10 px-4 rounded-xl border font-bold text-sm hover:bg-muted transition-colors"
                    >
                      إلغاء
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => setResetPwMode(true)}
                  className="h-10 px-5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-700 font-black text-sm flex items-center gap-2 transition-colors"
                >
                  <KeyRound className="h-4 w-4" /> تغيير كلمة المرور
                </button>
              )}
            </div>

            {/* Delete */}
            <div className="border-t pt-4 space-y-3">
              <h4 className="font-black text-sm flex items-center gap-2 text-red-600">
                <Trash2 className="h-4 w-4" /> حذف الحساب
              </h4>
              {confirmDeleteOwner ? (
                <div className="space-y-3">
                  <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700">
                    سيتم حذف حساب <span className="font-black">"{owner.name}"</span> نهائياً. لا يمكن التراجع عن هذا الإجراء. إذا كان الحساب مرتبطاً بمنشآت، سيتعذر الحذف.
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={handleDelete}
                      disabled={deleteOwner.isPending}
                      className="flex-1 h-10 rounded-xl bg-red-600 hover:bg-red-700 text-white font-black text-sm flex items-center justify-center gap-2 disabled:opacity-50 transition-colors"
                    >
                      <Trash2 className="h-4 w-4" />
                      {deleteOwner.isPending ? "جاري الحذف..." : "تأكيد الحذف"}
                    </button>
                    <button
                      onClick={() => setConfirmDeleteOwner(false)}
                      className="h-10 px-4 rounded-xl border font-bold text-sm hover:bg-muted transition-colors"
                    >
                      إلغاء
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => setConfirmDeleteOwner(true)}
                  className="h-10 px-5 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 font-black text-sm flex items-center gap-2 transition-colors"
                >
                  <Trash2 className="h-4 w-4" /> حذف الحساب
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="p-8 text-center text-muted-foreground">لم يتم العثور على الحساب.</div>
        )}
      </div>
    </div>
  );
}

export function OwnerAccountsTab() {
  const { data: owners = [], isLoading } = useListAdminOwnerAccounts();
  const [selectedOwnerId, setSelectedOwnerId] = useState<number | null>(null);
  const [search, setSearch] = useState("");

  const filtered = owners.filter(
    (o) =>
      o.name.includes(search) ||
      o.email.toLowerCase().includes(search.toLowerCase()) ||
      (o.phone ?? "").includes(search)
  );

  return (
    <div className="space-y-6 animate-in fade-in duration-500" dir="rtl">
      {selectedOwnerId !== null && (
        <OwnerDetailDialog
          ownerId={selectedOwnerId}
          onClose={() => setSelectedOwnerId(null)}
        />
      )}

      {/* Header */}
      <div className="bg-white p-6 rounded-[1.5rem] shadow-sm border-border/60">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h2 className="text-xl font-black flex items-center gap-2">
              <Users className="w-5 h-5 text-primary" /> الحسابات المشتركة
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              جميع حسابات أصحاب المنشآت المسجلة في المنصة
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm font-bold text-muted-foreground bg-muted/60 px-3 py-1.5 rounded-xl">
              {owners.length} حساب
            </span>
          </div>
        </div>

        {/* Search */}
        <div className="mt-4">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث بالاسم أو البريد أو الهاتف..."
            className="w-full h-10 px-4 rounded-xl border bg-muted/50 focus:bg-background focus:ring-2 focus:ring-primary outline-none text-sm"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-[1.5rem] shadow-sm border-border/60 overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center text-muted-foreground">جاري التحميل...</div>
        ) : (
          <Table>
            <TableHeader className="bg-muted/20">
              <TableRow>
                <TableHead className="text-right font-black py-4">#</TableHead>
                <TableHead className="text-right font-black py-4">الاسم</TableHead>
                <TableHead className="text-right font-black py-4">البريد الإلكتروني</TableHead>
                <TableHead className="text-right font-black py-4">الهاتف</TableHead>
                <TableHead className="text-right font-black py-4">المنشآت</TableHead>
                <TableHead className="text-right font-black py-4">تاريخ التسجيل</TableHead>
                <TableHead className="text-right font-black py-4">إجراءات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((owner) => (
                <TableRow key={owner.id} className="hover:bg-muted/10 transition-colors">
                  <TableCell className="text-muted-foreground text-sm font-mono">{owner.id}</TableCell>
                  <TableCell>
                    <span className="font-black text-sm">{owner.name}</span>
                  </TableCell>
                  <TableCell className="text-sm" dir="ltr">
                    {owner.email}
                  </TableCell>
                  <TableCell className="text-sm" dir="ltr">
                    {owner.phone ?? <span className="text-muted-foreground">—</span>}
                  </TableCell>
                  <TableCell>
                    <Badge
                      className={
                        owner.restaurantCount > 0
                          ? "bg-primary/10 text-primary border-none"
                          : "bg-muted text-muted-foreground border-none"
                      }
                    >
                      {owner.restaurantCount} منشأة
                    </Badge>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                    {new Date(owner.createdAt).toLocaleDateString("ar-SA")}
                  </TableCell>
                  <TableCell>
                    <button
                      onClick={() => setSelectedOwnerId(owner.id)}
                      className="h-8 px-4 rounded-xl bg-primary/10 hover:bg-primary hover:text-white text-primary font-black text-xs flex items-center gap-1.5 transition-colors"
                    >
                      <Eye className="h-3.5 w-3.5" /> عرض
                    </button>
                  </TableCell>
                </TableRow>
              ))}
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-12 text-muted-foreground">
                    {search ? "لا توجد نتائج للبحث" : "لا يوجد حسابات مسجلة حتى الآن"}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        )}
      </div>
    </div>
  );
}
