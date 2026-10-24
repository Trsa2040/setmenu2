import { useState, type ElementType, type ReactNode } from "react";
import {
  MoreVertical, Eye, Archive, CheckCircle, XCircle, EyeOff, PauseCircle, Send,
  ShieldCheck, Ban, RefreshCw, Receipt, ChevronDown, X, BarChart3,
} from "lucide-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/i18n";

/* ── KPI card ─────────────────────────────────────────────── */
export function AdminKpiCard({
  label, value, hint, icon: Icon, tone, onOpen, testId,
}: {
  label: string;
  value: string;
  hint?: string;
  icon: ElementType;
  tone: string;
  onOpen?: () => void;
  testId?: string;
}) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[13px] font-bold text-muted-foreground leading-snug">{label}</p>
        <span className={cn("w-10 h-10 rounded-xl flex items-center justify-center shrink-0", tone)}>
          <Icon className="h-[18px] w-[18px]" />
        </span>
      </div>
      <p className="mt-4 text-3xl font-black tracking-tight tabular-nums" dir="ltr" style={{ textAlign: "start" }} data-testid={testId ? `${testId}-value` : undefined}>{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </>
  );
  const cls = "rounded-2xl bg-white dark:bg-card border border-border/50 shadow-sm p-5 text-right w-full min-w-0";
  if (!onOpen) return <div className={cls} data-testid={testId}>{body}</div>;
  return (
    <button
      type="button"
      onClick={onOpen}
      data-testid={testId}
      aria-label={`فتح ${label}`}
      className={cn(cls, "transition-all hover:shadow-md hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary")}
    >
      {body}
    </button>
  );
}

/* ── Chart card ───────────────────────────────────────────── */
export function AdminChartCard({
  title, subtitle, icon: Icon, children, className, height = 380,
}: {
  title: string;
  subtitle?: string;
  icon: ElementType;
  children: ReactNode;
  className?: string;
  height?: number;
}) {
  return (
    <section className={cn("rounded-2xl bg-white dark:bg-card border border-border/50 shadow-sm p-5 md:p-6 flex flex-col min-w-0", className)} style={{ minHeight: height }}>
      <header className="flex items-start gap-3 mb-4">
        <span className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <h3 className="font-black text-[15px] leading-tight">{title}</h3>
          {subtitle && <p className="text-xs text-muted-foreground mt-1">{subtitle}</p>}
        </div>
      </header>
      <div className="flex-1 min-h-0">{children}</div>
    </section>
  );
}

/* ── Collapsible analytics section ────────────────────────── */
export function AdminAnalyticsDisclosure({ title, description, children, defaultOpen = false }: { title: string; description?: string; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="rounded-2xl border border-border/60 bg-muted/20">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        data-testid="button-toggle-advanced-analytics"
        className="w-full flex items-center justify-between gap-4 px-5 md:px-6 py-5 text-right"
      >
        <span className="flex items-center gap-3 min-w-0">
          <span className="w-9 h-9 rounded-xl bg-foreground/5 flex items-center justify-center shrink-0"><BarChart3 className="h-4 w-4" /></span>
          <span className="min-w-0">
            <span className="block font-black text-base">{title}</span>
            {description && <span className="block text-xs text-muted-foreground mt-0.5">{description}</span>}
          </span>
        </span>
        <ChevronDown className={cn("h-5 w-5 shrink-0 transition-transform", open && "rotate-180")} />
      </button>
      {open && <div className="px-4 md:px-6 pb-6 space-y-6">{children}</div>}
    </section>
  );
}

/* ── Filter chip ──────────────────────────────────────────── */
export function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 text-primary border border-primary/20 ps-3 pe-1 h-8 text-xs font-bold">
      {label}
      <button type="button" onClick={onRemove} aria-label={`إزالة ${label}`} className="w-6 h-6 rounded-full hover:bg-primary/20 flex items-center justify-center">
        <X className="h-3 w-3" />
      </button>
    </span>
  );
}

/* ── Venue row actions (three-dot menu) ───────────────────── */
export type VenueRowActionsProps = {
  venueName: string;
  approvalStatus: string;
  isApproved: boolean;
  canArchive: boolean;
  canManageApproval: boolean;
  canManageSubscription: boolean;
  onOpenDetails: () => void;
  onOpenInvoices?: () => void;
  onArchive: () => void;
  onApprove: () => void;
  onReject: () => void;
  onSetStatus: (status: "approved" | "hidden" | "pending") => void;
  onActivate: () => void;
  onEnd: () => void;
  onExtend: (months: number) => void;
};

export function VenueRowActions(p: VenueRowActionsProps) {
  const { language, t } = useLanguage();
  return (
    <div onClick={(e) => e.stopPropagation()}>
      <DropdownMenu dir="rtl">
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`${t("إجراءات")} ${p.venueName}`}
            data-testid="button-row-actions"
            className="h-9 w-9 rounded-xl border border-border/70 bg-white dark:bg-card flex items-center justify-center hover:bg-muted transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <MoreVertical className="h-4 w-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60 rounded-xl p-1.5">
          <DropdownMenuLabel className="text-xs text-muted-foreground truncate" data-no-translate>{p.venueName}</DropdownMenuLabel>
          <DropdownMenuItem onSelect={p.onOpenDetails}><Eye /> الملف الكامل</DropdownMenuItem>
          {p.onOpenInvoices && <DropdownMenuItem onSelect={p.onOpenInvoices}><Receipt /> فواتير الاشتراك</DropdownMenuItem>}

          {p.canManageApproval && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="text-[11px] text-muted-foreground">الاعتماد والظهور</DropdownMenuLabel>
              {p.approvalStatus === "pending" && (
                <DropdownMenuItem onSelect={p.onApprove} className="text-emerald-700 focus:text-emerald-800"><CheckCircle /> قبول واعتماد</DropdownMenuItem>
              )}
              {p.approvalStatus !== "approved" && p.approvalStatus !== "pending" && (
                <DropdownMenuItem onSelect={() => p.onSetStatus("approved")}><Send /> نشر</DropdownMenuItem>
              )}
              {p.approvalStatus !== "hidden" && (
                <DropdownMenuItem onSelect={() => p.onSetStatus("hidden")}><EyeOff /> إخفاء</DropdownMenuItem>
              )}
              {p.approvalStatus !== "pending" && (
                <DropdownMenuItem onSelect={() => p.onSetStatus("pending")}><PauseCircle /> تعليق</DropdownMenuItem>
              )}
              {p.approvalStatus !== "rejected" && (
                <DropdownMenuItem onSelect={p.onReject} className="text-red-600 focus:text-red-700"><XCircle /> رفض مع ذكر السبب</DropdownMenuItem>
              )}
            </>
          )}

          {p.canManageSubscription && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="text-[11px] text-muted-foreground">الاشتراك (مجاني)</DropdownMenuLabel>
              <DropdownMenuItem
                disabled={!p.isApproved}
                onSelect={() => { if (window.confirm(language === "en" ? `Activate the free subscription for "${p.venueName}" until the end of this month?` : `تفعيل اشتراك "${p.venueName}" حتى نهاية الشهر الحالي؟`)) p.onActivate(); }}
              >
                <ShieldCheck /> تفعيل حتى نهاية الشهر
              </DropdownMenuItem>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger disabled={!p.isApproved}><RefreshCw /> تمديد الاشتراك</DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="rounded-xl">
                  {[1, 2, 3, 6, 12, 24].map((m) => (
                    <DropdownMenuItem key={m} onSelect={() => p.onExtend(m)}>{m} {language === "en" ? (m === 1 ? "month" : "months") : "شهر"}</DropdownMenuItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              <DropdownMenuItem
                onSelect={() => { if (window.confirm(language === "en" ? `End the subscription for "${p.venueName}" now?` : `إنهاء اشتراك "${p.venueName}" الآن؟`)) p.onEnd(); }}
                className="text-red-600 focus:text-red-700"
              >
                <Ban /> إنهاء الاشتراك
              </DropdownMenuItem>
              {!p.isApproved && <p className="px-2 py-1 text-[10px] text-amber-700">التفعيل والتمديد متاحان بعد النشر فقط</p>}
            </>
          )}

          {p.canArchive && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={p.onArchive} className="text-red-600 focus:text-red-700"><Archive /> أرشفة المنشأة</DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
