import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle, Printer } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import {
  ARCHIVE_ACTION_LABELS, ARCHIVE_OPERATIONS_KEY, acknowledgeArchiveOperations, formatOperationDate,
  printArchiveOperations, useArchiveOperations, type ArchiveOperation,
} from "@/lib/archive-operations";

/** Printable register of every archive, deletion and restore operation. */
export function ArchiveOperationsRegister() {
  const { data, isLoading, isError, refetch } = useArchiveOperations(true);
  const [actionType, setActionType] = useState("all");
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const acknowledge = useMutation({
    mutationFn: acknowledgeArchiveOperations,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ARCHIVE_OPERATIONS_KEY }),
    onError: (err: Error) => toast({ variant: "destructive", title: err.message }),
  });

  const operations = data?.operations ?? [];
  const shown = actionType === "all" ? operations : operations.filter((op) => op.actionType === actionType);
  const print = (rows: ArchiveOperation[], title: string) => {
    if (!printArchiveOperations(rows, title)) {
      toast({ variant: "destructive", title: "اسمح بالنوافذ المنبثقة لإتمام الطباعة" });
    }
  };

  if (isLoading) return <div className="p-8 text-center text-muted-foreground">جاري التحميل...</div>;
  if (isError || !data) {
    return (
      <div className="p-8 text-center text-red-600">
        تعذّر تحميل سجل العمليات.{" "}
        <button type="button" className="underline font-bold" onClick={() => void refetch()}>إعادة المحاولة</button>
      </div>
    );
  }

  return (
    <div className="p-4 space-y-3" data-testid="archive-operations">
      <div className="flex items-center gap-2 flex-wrap">
        <select aria-label="نوع العملية" value={actionType} onChange={(e) => setActionType(e.target.value)}
          className="h-9 rounded-xl border bg-background px-3 text-xs font-bold">
          <option value="all">كل العمليات</option>
          {Array.from(new Set(operations.map((op) => op.actionType))).map((type) => (
            <option key={type} value={type}>{ARCHIVE_ACTION_LABELS[type] ?? type}</option>
          ))}
        </select>
        <button type="button" disabled={shown.length === 0} onClick={() => print(shown, "سجل الأرشيف والمحذوفات")}
          className="h-9 px-3 rounded-xl bg-primary text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50">
          <Printer className="h-3.5 w-3.5" /> طباعة السجل
        </button>
        {data.unseenCount > 0 && operations.length > 0 && (
          <button type="button" disabled={acknowledge.isPending} onClick={() => acknowledge.mutate(operations[0].id)}
            className="h-9 px-3 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50">
            <CheckCircle className="h-3.5 w-3.5" /> تم الاطلاع
          </button>
        )}
        {data.total > operations.length && (
          <span className="text-xs text-amber-700 font-bold">يظهر أحدث {operations.length} من أصل {data.total} عملية</span>
        )}
      </div>
      {shown.length === 0 && <p className="py-10 text-center text-muted-foreground">لا توجد عمليات</p>}
      {shown.map((op) => (
        <div key={op.id} className={`rounded-xl border p-3 ${op.unseen ? "border-amber-300 bg-amber-50/60" : "border-border/60"}`}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="font-black text-sm">
                {ARCHIVE_ACTION_LABELS[op.actionType] ?? op.actionType}
                {op.unseen && <Badge className="mr-2 bg-amber-500 text-white border-none">جديد</Badge>}
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                {op.targetName ?? "—"}{op.targetId ? ` (#${op.targetId})` : ""} · {op.actorName} · {formatOperationDate(op.createdAt)}
              </p>
              {op.details && <p className="text-xs mt-2 whitespace-pre-wrap">{op.details}</p>}
            </div>
            <button type="button" onClick={() => print([op], "تفاصيل عملية أرشفة وحذف")}
              className="h-8 px-3 shrink-0 rounded-xl border text-xs font-bold flex items-center gap-1.5 hover:bg-muted">
              <Printer className="h-3.5 w-3.5" /> طباعة
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
