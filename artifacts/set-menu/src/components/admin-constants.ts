/**
 * Non-component exports live here so admin-extensions.tsx stays Fast-Refresh compatible.
 * Rule: anything that is not a React component (constants, plain functions, types)
 * must be defined here and imported by admin-extensions.tsx.
 */

/** Rules that must all pass for a password to be accepted by the server. */
export function checkPasswordStrength(pw: string): { ok: boolean; hasLength: boolean; hasDigit: boolean; hasSpecialCharacter: boolean } {
  const hasLength = pw.length >= 8;
  const hasDigit = /\d/.test(pw);
  const hasSpecialCharacter = /[!@#$%^&*()_+=\-[\]{};':"\\|,.<>/?`~]/.test(pw);
  return { ok: hasLength && hasDigit && hasSpecialCharacter, hasLength, hasDigit, hasSpecialCharacter };
}

/** Extract a user-facing error message from an unknown mutation error (async, reads JSON body). */
export async function apiErrorMsg(err: unknown, fallback = "حدث خطأ، يرجى المحاولة مجدداً"): Promise<string> {
  try {
    const e = err as { response?: { json?: () => Promise<{ error?: string }> } };
    const data = await e?.response?.json?.();
    if (data?.error) return data.error;
    if (err instanceof Error && err.message) return err.message;
  } catch {}
  return fallback;
}

/** Synchronous variant — no JSON await needed. */
export function syncApiErrorMsg(err: unknown, fallback = "حدث خطأ ما"): string {
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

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
  change_password_failed: "محاولة تغيير كلمة المرور فاشلة",
  failed_password_change: "محاولة تغيير كلمة المرور فاشلة",
  failed_login: "محاولة دخول فاشلة",
  update_owner_account: "تعديل حساب مالك",
  suspend_owner_account: "تعليق حساب مالك",
  activate_owner_account: "تفعيل حساب مالك",
  reset_owner_password: "إعادة تعيين كلمة مرور مالك",
  delete_owner_account: "حذف حساب مالك",
  owner_delete_branch: "حذف فرع من المالك",
  owner_self_delete: "إغلاق حساب من المالك",
  owner_delete_ad: "حذف إعلان من المالك",
  acknowledge_archive_operations: "الاطلاع على عمليات الحذف",
  delete_restaurant: "حذف فرع (مؤقت)",
  restore_restaurant: "استعادة فرع",
  permanent_delete_restaurant: "حذف فرع نهائي",
  create_ad: "إنشاء إعلان",
  update_ad_status: "تعديل حالة إعلان",
  delete_ad: "حذف إعلان",
  create_ad_invoice: "إصدار فاتورة إعلان",
  ad_invoice_paid: "سداد فاتورة إعلان",
  ad_invoice_cancelled: "إلغاء فاتورة إعلان",
  delete_ad_invoice: "حذف فاتورة إعلان",
  create_subscription_invoice: "إصدار فاتورة اشتراك",
  subscription_invoice_paid: "سداد فاتورة اشتراك",
  subscription_invoice_cancelled: "إلغاء فاتورة اشتراك",
  delete_subscription_invoice: "حذف فاتورة اشتراك",
  brute_force_blocked: "حجب هجوم قوة عمياء",
  send_message: "إرسال رسالة لفرع",
  owner_subscription_extend_request: "طلب تجديد اشتراك (مالك)",
  owner_subscription_stop: "إيقاف اشتراك (مالك)",
  owner_message_to_admin: "رسالة واردة من مالك",
  create_city: "إضافة مدينة",
  create_branch: "إنشاء فرع جديد",
  create_restaurant: "تسجيل منشأة جديدة",
  update_restaurant_profile: "تحديث ملف المطعم",
  owner_password_change: "تغيير كلمة مرور المالك",
  owner_request_approval: "طلب اعتماد الفرع",
  owner_create_ad: "طلب إعلان جديد",
  owner_profile_update: "تحديث الملف الشخصي للمالك",
  update_city: "تحديث مدينة",
  delete_city: "حذف مدينة",
};
