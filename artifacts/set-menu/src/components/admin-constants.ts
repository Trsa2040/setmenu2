/** Non-component exports live here so admin-extensions.tsx stays Fast-Refresh compatible. */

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
  failed_password_change: "محاولة تغيير كلمة المرور فاشلة",
  failed_login: "محاولة دخول فاشلة",
  update_owner_account: "تعديل حساب مالك",
  suspend_owner_account: "تعليق حساب مالك",
  activate_owner_account: "تفعيل حساب مالك",
  reset_owner_password: "إعادة تعيين كلمة مرور مالك",
  delete_owner_account: "حذف حساب مالك",
};
