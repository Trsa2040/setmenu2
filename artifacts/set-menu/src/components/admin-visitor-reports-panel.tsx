import { useState } from "react";
import {
  useListAdminVisitorReports,
  useUpdateAdminVisitorReport,
  type VisitorReportStatus,
  type VisitorReportType,
} from "@workspace/api-client-react";
import { AlertTriangle, CheckCircle, Clock, ExternalLink, MessageSquare, Phone, RefreshCw, Store, XCircle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const REPORT_TYPE_META: Record<VisitorReportType, { label: string; badge: string }> = {
  complaint: { label: "شكوى أو استفسار", badge: "bg-red-100 text-red-700" },
  content_violation: { label: "بلاغ مخالفة", badge: "bg-amber-100 text-amber-800" },
  suggestion: { label: "اقتراح", badge: "bg-sky-100 text-sky-700" },
};

const REPORT_STATUS_META: Record<VisitorReportStatus, { label: string; badge: string }> = {
  pending: { label: "جديدة", badge: "bg-amber-100 text-amber-800" },
  in_review: { label: "قيد المراجعة", badge: "bg-blue-100 text-blue-700" },
  resolved: { label: "تم الحل", badge: "bg-emerald-100 text-emerald-700" },
  rejected: { label: "مرفوضة", badge: "bg-zinc-100 text-zinc-700" },
};

function formatDate(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10);
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const min = String(date.getMinutes()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

export function AdminVisitorReportsPanel({ onUpdated }: { onUpdated?: () => void }) {
  const { toast } = useToast();
  const [statusFilter, setStatusFilter] = useState<"all" | VisitorReportStatus>("all");
  const [typeFilter, setTypeFilter] = useState<"all" | VisitorReportType>("all");

  const { data: reports = [], isLoading, isError, refetch } = useListAdminVisitorReports(
    statusFilter === "all" ? { limit: 100 } : { status: statusFilter, limit: 100 },
  );
  const updateReport = useUpdateAdminVisitorReport();

  const visibleReports = typeFilter === "all"
    ? reports
    : reports.filter((r) => r.reportType === typeFilter);

  const handleStatusChange = async (reportId: number, status: VisitorReportStatus) => {
    try {
      await updateReport.mutateAsync({ reportId, data: { status } });
      await refetch();
      onUpdated?.();
      toast({ title: `تم تحديث حالة الشكوى إلى "${REPORT_STATUS_META[status].label}"` });
    } catch {
      toast({ title: "تعذّر تحديث حالة الشكوى", variant: "destructive" });
    }
  };

  return (
    <div id="admin-reports-panel" tabIndex={-1} className="space-y-4 outline-none" data-testid="panel-visitor-reports">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-foreground flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-red-600" />
            الشكاوى والبلاغات
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            متابعة شكاوى وبلاغات واقتراحات الزوار وتحديث حالتها
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refetch()}
          className="h-9 px-3 rounded-xl border border-border bg-white text-xs font-bold flex items-center gap-1.5 hover:bg-muted/40 transition-colors"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          تحديث
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(["all", "pending", "in_review", "resolved", "rejected"] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={cn(
              "h-8 px-3 rounded-xl text-xs font-bold border transition-colors",
              statusFilter === st
                ? "bg-primary text-white border-primary"
                : "bg-white text-muted-foreground border-border hover:text-foreground",
            )}
          >
            {st === "all" ? "جميع الحالات" : REPORT_STATUS_META[st].label}
          </button>
        ))}

        <div className="h-5 w-px bg-border mx-1 hidden sm:block" />

        {(["all", "complaint", "content_violation", "suggestion"] as const).map((tp) => (
          <button
            key={tp}
            type="button"
            onClick={() => setTypeFilter(tp)}
            className={cn(
              "h-8 px-3 rounded-xl text-xs font-bold border transition-colors",
              typeFilter === tp
                ? "bg-foreground text-background border-foreground"
                : "bg-white text-muted-foreground border-border hover:text-foreground",
            )}
          >
            {tp === "all" ? "كل الأنواع" : REPORT_TYPE_META[tp].label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <Card className="rounded-2xl border-border/50">
          <CardContent className="p-8 text-center text-sm text-muted-foreground">
            جارٍ تحميل الشكاوى والبلاغات...
          </CardContent>
        </Card>
      ) : isError ? (
        <Card className="rounded-2xl border-red-200 bg-red-50/60">
          <CardContent className="p-6 text-center text-sm text-red-700 font-bold">
            تعذّر تحميل الشكاوى والبلاغات. يرجى إعادة المحاولة.
          </CardContent>
        </Card>
      ) : visibleReports.length === 0 ? (
        <Card className="rounded-2xl border-border/50">
          <CardContent className="p-10 text-center space-y-2">
            <MessageSquare className="h-8 w-8 text-muted-foreground/50 mx-auto" />
            <p className="text-sm font-bold text-foreground">لا توجد شكاوى أو بلاغات مطابقة للتصفية الحالية</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {visibleReports.map((report) => {
            const typeMeta = REPORT_TYPE_META[report.reportType] ?? REPORT_TYPE_META.complaint;
            const statusMeta = REPORT_STATUS_META[report.status] ?? REPORT_STATUS_META.pending;
            return (
              <Card key={report.id} className="rounded-2xl border-border/60 shadow-sm bg-white">
                <CardContent className="p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={cn("px-2.5 py-0.5 rounded-full text-[11px] font-black", typeMeta.badge)}>
                          {typeMeta.label}
                        </span>
                        <span className={cn("px-2.5 py-0.5 rounded-full text-[11px] font-black", statusMeta.badge)}>
                          {statusMeta.label}
                        </span>
                        <span className="text-[11px] text-muted-foreground font-mono" dir="ltr">
                          #{report.id}
                        </span>
                        <span className="text-[11px] text-muted-foreground flex items-center gap-1" dir="ltr">
                          <Clock className="h-3 w-3" />
                          {formatDate(report.createdAt)}
                        </span>
                      </div>
                      <h3 className="text-sm font-black text-foreground">{report.subject}</h3>
                      <p className="text-xs text-muted-foreground leading-relaxed whitespace-pre-wrap">{report.details}</p>
                    </div>
                    {report.imageUrl && (
                      <a
                        href={report.imageUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="shrink-0 flex items-center gap-1 text-xs font-bold text-primary hover:underline bg-primary/5 px-2.5 py-1.5 rounded-xl"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        المرفق
                      </a>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border/50">
                    <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1.5 font-mono" dir="ltr">
                        <Phone className="h-3.5 w-3.5 text-muted-foreground" />
                        {report.phone}
                      </span>
                      {report.restaurantName && (
                        <span className="flex items-center gap-1.5 font-bold text-foreground">
                          <Store className="h-3.5 w-3.5 text-amber-600" />
                          {report.restaurantName}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {report.status !== "in_review" && (
                        <button
                          type="button"
                          disabled={updateReport.isPending}
                          onClick={() => void handleStatusChange(report.id, "in_review")}
                          className="h-7 px-2.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11px] font-black transition-colors disabled:opacity-50"
                        >
                          قيد المراجعة
                        </button>
                      )}
                      {report.status !== "resolved" && (
                        <button
                          type="button"
                          disabled={updateReport.isPending}
                          onClick={() => void handleStatusChange(report.id, "resolved")}
                          className="h-7 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black flex items-center gap-1 transition-colors disabled:opacity-50"
                        >
                          <CheckCircle className="h-3 w-3" />
                          تم الحل
                        </button>
                      )}
                      {report.status !== "rejected" && (
                        <button
                          type="button"
                          disabled={updateReport.isPending}
                          onClick={() => void handleStatusChange(report.id, "rejected")}
                          className="h-7 px-2.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-[11px] font-black flex items-center gap-1 transition-colors disabled:opacity-50"
                        >
                          <XCircle className="h-3 w-3" />
                          رفض
                        </button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
