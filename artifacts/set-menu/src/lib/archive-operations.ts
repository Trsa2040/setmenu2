import { useQuery } from "@tanstack/react-query";

export interface ArchiveOperation {
  id: number;
  actionType: string;
  actorName: string;
  unseen: boolean;
  targetId: number | null;
  targetName: string | null;
  details: string | null;
  createdAt: string;
}

export interface ArchiveOperationsResponse {
  total: number;
  unseenCount: number;
  operations: ArchiveOperation[];
}

export const ARCHIVE_OPERATIONS_KEY = ["admin-archive-operations"] as const;
const url = `${import.meta.env.BASE_URL}api/admin/archive-operations`;

export function useArchiveOperations(enabled: boolean) {
  return useQuery<ArchiveOperationsResponse>({
    queryKey: ARCHIVE_OPERATIONS_KEY,
    queryFn: async () => {
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) throw new Error("تعذّر تحميل سجل العمليات");
      return res.json() as Promise<ArchiveOperationsResponse>;
    },
    enabled,
    refetchInterval: 60_000,
  });
}

export async function acknowledgeArchiveOperations(upToId: number): Promise<void> {
  const res = await fetch(`${url}/acknowledge`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ upToId }),
  });
  if (!res.ok) throw new Error("تعذّر تسجيل الاطلاع");
}

export const ARCHIVE_ACTION_LABELS: Record<string, string> = {
  owner_delete_branch: "حذف فرع من المالك",
  owner_self_delete: "إغلاق حساب وحذف منشآت من المالك",
  owner_delete_ad: "حذف إعلان من المالك",
  delete_restaurant: "حذف منشأة من الإدارة",
  restore_restaurant: "استعادة منشأة",
  permanent_delete_restaurant: "حذف منشأة نهائياً",
  archive_ad: "أرشفة إعلان",
  restore_ad: "استعادة إعلان",
  permanent_delete_ad: "حذف إعلان نهائياً",
  archive_ad_invoice: "أرشفة فاتورة إعلان",
  restore_ad_invoice: "استعادة فاتورة إعلان",
  permanent_delete_ad_invoice: "حذف فاتورة إعلان نهائياً",
  archive_subscription_invoice: "أرشفة فاتورة اشتراك",
  restore_subscription_invoice: "استعادة فاتورة اشتراك",
  permanent_delete_subscription_invoice: "حذف فاتورة اشتراك نهائياً",
  delete_owner_account: "حذف حساب مالك",
  admin_delete_package: "حذف باقة",
  delete_message: "حذف رسالة",
  delete_city: "حذف مدينة",
  delete_country: "حذف دولة",
  agreement_delete: "حذف اتفاقية",
};

export function formatOperationDate(value: string): string {
  return new Date(value).toLocaleString("ar-SA-u-ca-gregory-nu-latn", {
    timeZone: "Asia/Riyadh", year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);

/** Returns false when the browser blocked the print window. */
export function printArchiveOperations(operations: ArchiveOperation[], title: string): boolean {
  const win = window.open("", "_blank", "width=900,height=900");
  if (!win) return false;
  win.opener = null;
  const sections = operations.map((op) => `<section>
    <h2>${escapeHtml(ARCHIVE_ACTION_LABELS[op.actionType] ?? op.actionType)}</h2>
    <p>رقم العملية: ${op.id} · التاريخ: ${escapeHtml(formatOperationDate(op.createdAt))}</p>
    <p>المنفّذ: ${escapeHtml(op.actorName)} · العنصر: ${escapeHtml(op.targetName ?? "—")}${op.targetId ? ` (#${op.targetId})` : ""}</p>
    <pre>${escapeHtml(op.details ?? "—")}</pre>
  </section>`).join("");
  win.document.write(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
    <style>body{font-family:Tahoma,Arial,sans-serif;margin:32px;color:#111}h1{font-size:20px}h2{font-size:15px;margin:0 0 6px}
    section{border:1px solid #ccc;border-radius:8px;padding:12px;margin-bottom:12px;break-inside:avoid}
    p{margin:2px 0;font-size:12px}pre{font:12px/1.7 Tahoma,Arial,sans-serif;white-space:pre-wrap;margin:8px 0 0}</style></head>
    <body><h1>سيت منيو — ${escapeHtml(title)}</h1><p>تاريخ الطباعة: ${escapeHtml(formatOperationDate(new Date().toISOString()))}</p>${sections}</body></html>`);
  win.document.close();
  win.focus();
  win.print();
  return true;
}
