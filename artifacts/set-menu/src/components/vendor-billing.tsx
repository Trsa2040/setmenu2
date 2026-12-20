import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetOwnerBranchBilling,
  getGetOwnerBranchBillingQueryKey,
  useUpdateOwnerBranchBilling,
  useListOwnerInvoices,
  getListOwnerInvoicesQueryKey,
  type OwnerInvoiceItem,
  type ListOwnerInvoicesParams,
} from "@workspace/api-client-react";
import {
  CalendarClock, CalendarRange, Download, Eye, FileText, Loader2, Printer, Receipt,
  RefreshCw, X, ChevronLeft, ChevronRight, ChevronDown, Infinity as InfinityIcon, AlertTriangle, Megaphone,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/logo";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/lib/i18n";
import { vendorDate } from "@/lib/vendor-format";
import { branchName, localized, noTranslate, type LocalizableBranch } from "@/lib/branch-locale";
import { invoiceTotalLines } from "@/components/invoice-discount";
import {
  pick, parseDays, sanitizeDaysInput, normalizeDigits, usd, invoiceStatus, STATUS_META, periodDays, fetchInvoicePdf, OWNER_INVOICE_PAGE_SIZE, type Lang,
} from "@/lib/billing-format";

const FRESH = { staleTime: 30_000, refetchOnWindowFocus: true } as const;

/* ───────────── Days input (Western digits always) ───────────── */
export function DaysInput({
  value, onChange, disabled, testId, className,
}: { value: string; onChange: (v: string) => void; disabled?: boolean; testId?: string; className?: string }) {
  const { language } = useLanguage();
  return (
    <input
      type="text"
      inputMode="numeric"
      dir="ltr"
      lang="en"
      data-no-translate
      autoComplete="off"
      maxLength={3}
      value={value}
      disabled={disabled}
      placeholder="1-365"
      onChange={(e) => onChange(sanitizeDaysInput(e.target.value))}
      aria-label={pick(language, "عدد الأيام (1-365)", "Number of days (1-365)")}
      data-testid={testId}
      className={cn(
        "h-9 w-16 rounded-xl border-2 border-border bg-background px-1 text-center text-xs font-black tabular-nums focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-50",
        className,
      )}
    />
  );
}

/* ───────────── Branch billing preferences ───────────── */
export function BillingPreferencesPanel({ branchId, compact }: { branchId: number; compact?: boolean }) {
  const { language } = useLanguage();
  const lang = language as Lang;
  const { toast } = useToast();
  const qc = useQueryClient();
  const billingQ = useGetOwnerBranchBilling(branchId, {
    query: { queryKey: getGetOwnerBranchBillingQueryKey(branchId), enabled: branchId > 0, ...FRESH },
  });
  const update = useUpdateOwnerBranchBilling();
  const billing = billingQ.data;

  const [mode, setMode] = useState<"monthly_auto" | "custom_days">("monthly_auto");
  const [days, setDays] = useState("");
  const initFor = useRef<number | null>(null);
  useEffect(() => {
    if (billing && initFor.current !== branchId) {
      initFor.current = branchId;
      setMode(billing.mode);
      setDays(billing.customDays ? String(billing.customDays) : "");
    }
  }, [billing, branchId]);

  const parsed = parseDays(days);
  const dirty = !!billing && (mode !== billing.mode || (mode === "custom_days" && parsed !== billing.customDays));
  const canSave = dirty && (mode === "monthly_auto" || parsed !== null) && !update.isPending;

  const save = async () => {
    if (mode === "custom_days" && parsed === null) {
      toast({ variant: "destructive", title: pick(lang, "أدخل عدد أيام بين 1 و 365", "Enter a number of days between 1 and 365") });
      return;
    }
    try {
      const result = await update.mutateAsync({
        branchId,
        data: mode === "custom_days" ? { mode, customDays: parsed } : { mode },
      });
      qc.setQueryData(getGetOwnerBranchBillingQueryKey(branchId), result);
      setMode(result.mode);
      setDays(result.customDays ? String(result.customDays) : "");
      toast({ title: pick(lang, "تم حفظ تفضيلات الفوترة", "Billing preferences saved") });
    } catch {
      toast({ variant: "destructive", title: pick(lang, "تعذر حفظ التفضيلات", "Could not save preferences") });
    }
  };

  if (billingQ.isLoading) {
    return <div className="rounded-2xl border bg-card p-5 space-y-3 animate-pulse" data-testid="billing-prefs-loading">
      <div className="h-4 w-40 rounded bg-muted" /><div className="h-16 rounded-xl bg-muted" /><div className="h-10 rounded-xl bg-muted" />
    </div>;
  }
  if (billingQ.isError || !billing) {
    return <div className="rounded-2xl border border-red-200 bg-red-50/60 p-5 flex items-center justify-between gap-3" data-testid="billing-prefs-error">
      <p className="text-sm font-bold text-red-700">{pick(lang, "تعذر تحميل بيانات الفوترة", "Could not load billing data")}</p>
      <button onClick={() => void billingQ.refetch()} className="h-9 px-3 rounded-xl border bg-background text-xs font-bold flex items-center gap-1.5" data-testid="button-retry-billing">
        <RefreshCw className="h-3.5 w-3.5" /> {pick(lang, "إعادة المحاولة", "Retry")}
      </button>
    </div>;
  }

  const session = billing.activeSession;
  const kind = billing.currentPricingKind;
  const isFree = kind === "free" || kind === "legacy";
  const options = [
    { value: "monthly_auto" as const, icon: InfinityIcon, title: pick(lang, "تلقائي شهري", "Monthly automatic"),
      desc: pick(lang, "يبقى الاشتراك فعالاً حتى توقفه، وتصدر فاتورة في أول كل شهر بالأيام الفعلية فقط.", "Runs until you stop it. Invoiced on the 1st of each month for actual days used.") },
    { value: "custom_days" as const, icon: CalendarRange, title: pick(lang, "عدد أيام محدد", "Chosen number of days"),
      desc: pick(lang, "يتوقف الاشتراك تلقائياً بعد عدد الأيام الذي تحدده (1-365).", "Stops automatically after the days you choose (1-365).") },
  ];

  return (
    <section className={cn("rounded-[1.5rem] border bg-card overflow-hidden", compact && "rounded-2xl")} data-testid={`billing-prefs-${branchId}`}>
      <div className="grid sm:grid-cols-3 border-b bg-[linear-gradient(120deg,hsl(var(--primary)/0.08),transparent)]">
        <Stat label={pick(lang, "أيام الاستخدام المحتسبة هذا الشهر", "Billable days this month")} value={<span dir="ltr" data-no-translate>{billing.currentMonthBillableDays}</span>} />
        <Stat label={pick(lang, "الرسوم المتراكمة هذا الشهر", "Charges this month to date")} value={<span dir="ltr" data-no-translate>{billing.currentMonthAmounts?.map(total => usd(total.amount, total.currency)).join(" + ") || usd(0, billing.currentMonthCurrency)}</span>} />
        <Stat label={pick(lang, "الفاتورة القادمة", "Next invoice")} value={billing.nextInvoiceOn ? <span dir="ltr" data-no-translate>{vendorDate(billing.nextInvoiceOn)}</span> : pick(lang, "لا توجد", "None scheduled")} />
      </div>
      <div className="p-5 space-y-4">
        {billing.scheduledStartsOn && <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm" data-testid="scheduled-subscription">
          <b>{pick(lang, "النشر والاشتراك مجدولان", "Publication and subscription scheduled")}</b>
          {" · "}<bdi dir="ltr" data-no-translate>{vendorDate(billing.scheduledStartsOn)}</bdi>
          <p className="mt-1 text-xs">{pick(lang, "لن تظهر المنشأة للزوار ولن تُحتسب رسوم قبل هذا الموعد بتوقيت الرياض.", "The venue stays hidden and no charges accrue before this date in Asia/Riyadh.")}</p>
        </div>}
        {kind && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-800 leading-relaxed" data-testid="text-active-session">
            <span className="font-black">{kind === "legacy" ? pick(lang, "اشتراك سابق دون رسوم جديدة", "Legacy subscription — no new charges")
              : isFree ? pick(lang, "اشتراك مجاني", "Free subscription") : pick(lang, "اشتراك عادي", "Standard subscription")}</span>
            {!isFree && session && <>{" · "}<bdi dir="ltr" data-no-translate>{usd(session.dailyRate ?? session.dailyRateUsd, session.currency)}</bdi> {pick(lang, "لكل يوم استخدام", "per day of use")}</>}
            {session && <>{" · "}{pick(lang, "منذ ", "since ")}<bdi dir="ltr" data-no-translate>{vendorDate(session.startsOn)}</bdi></>}
            {" · "}{billing.currentEndsOn ? <>{pick(lang, "حتى ", "until ")}<bdi dir="ltr" data-no-translate>{vendorDate(billing.currentEndsOn)}</bdi></>
              : pick(lang, "حتى الإيقاف", "Until stopped")}
            <p className="mt-1 text-emerald-700/80">{pick(lang, "التفضيلات أدناه للتفعيل القادم ولا تغيّر اشتراكك الحالي.", "The preferences below apply to the next activation and do not change your current subscription.")}</p>
          </div>
        )}
        <div className="grid sm:grid-cols-2 gap-3" role="radiogroup">
          {options.map((o) => (
            <button key={o.value} type="button" role="radio" aria-checked={mode === o.value} onClick={() => setMode(o.value)}
              data-testid={`radio-billing-${o.value}`}
              className={cn("text-start rounded-2xl border-2 p-4 transition-all",
                mode === o.value ? "border-primary bg-primary/5 shadow-[0_8px_24px_-16px_hsl(var(--primary))]" : "border-border hover:border-primary/40")}>
              <div className="flex items-center gap-2 font-black text-sm">
                <o.icon className={cn("h-4 w-4", mode === o.value ? "text-primary" : "text-muted-foreground")} /> {o.title}
              </div>
              <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">{o.desc}</p>
              {o.value === "custom_days" && mode === "custom_days" && (
                <div className="mt-3 flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                  <DaysInput value={days} onChange={setDays} testId="input-billing-custom-days" />
                  <span className="text-xs text-muted-foreground">{pick(lang, "يوم", "days")}</span>
                  {days && parsed === null && <span className="text-[11px] text-red-600 font-bold">1-365</span>}
                </div>
              )}
            </button>
          ))}
        </div>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <p className="text-[11px] text-muted-foreground max-w-md leading-relaxed">
            {pick(lang, "سعر التفعيل العادي القادم: ", "Next standard activation: ")}<bdi dir="ltr" data-no-translate>{usd(billing.dailyRate, billing.currency)}</bdi>{" "}
            {billing.taxInclusive && pick(lang, "شامل الضريبة. ", "Tax included. ")}
            {pick(lang, "لكل يوم استخدام. لا تصدر فاتورة عند التفعيل؛ تُصدر في أول الشهر التالي.", "per day of use. No invoice is issued at activation; usage is invoiced on the 1st of the following month.")}
          </p>
          <button onClick={() => void save()} disabled={!canSave} data-testid="button-save-billing-prefs"
            className="h-10 px-4 rounded-xl bg-primary text-primary-foreground text-xs font-black disabled:opacity-40 flex items-center gap-1.5">
            {update.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {pick(lang, "حفظ للتفعيل القادم", "Save for next activation")}
          </button>
        </div>
      </div>
    </section>
  );
}

function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <div className="px-5 py-4 border-b sm:border-b-0 sm:border-e last:border-0">
      <p className="text-[11px] font-bold text-muted-foreground">{label}</p>
      <p className="font-black text-lg mt-0.5 tabular-nums">{value}</p>
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

/* ───────────── Invoices center ───────────── */
/**
 * Pass `branchId` only from a branch management page: the server filters to that branch
 * and groups invoices under dedicated Subscription and Advertising icon cards.
 * The main dashboard omits `branchId` and passes an explicit `type` for each panel.
 */
export function InvoicesCenter({ branches: allBranches, branchId, type }: { branches: (LocalizableBranch & { id: number })[]; branchId?: number; type?: OwnerInvoiceItem["type"] }) {
  const { language } = useLanguage();
  const lang = language as Lang;
  const branches = branchId ? allBranches.filter((b) => b.id === branchId) : allBranches;
  const [prefsBranch, setPrefsBranch] = useState<number>(branchId ?? branches[0]?.id ?? 0);
  const adsOnly = type === "ad";
  const groupedBranchMode = branchId !== undefined && type === undefined;

  return (
    <div className="space-y-5" data-testid={adsOnly ? "ad-invoices-center" : "invoices-center"}>
      {!adsOnly && branches.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-black text-sm flex items-center gap-1.5"><CalendarClock className="h-4 w-4 text-primary" />{pick(lang, "تفضيلات الفوترة للفرع", "Branch billing preferences")}</h3>
            {branches.length > 1 && (
              <select value={prefsBranch} onChange={(e) => setPrefsBranch(Number(e.target.value))} data-testid="select-billing-branch"
                className="h-8 rounded-lg border bg-background px-2 text-xs font-bold max-w-[50%]">
                {branches.map((b) => <option key={b.id} value={b.id}>{branchName(b, language)}</option>)}
              </select>
            )}
          </div>
          {prefsBranch > 0 && <BillingPreferencesPanel key={prefsBranch} branchId={prefsBranch} compact />}
        </div>
      )}

      {groupedBranchMode ? (
        <BranchInvoiceCategories branchId={branchId} />
      ) : (
        <InvoiceListSection branchId={branchId} type={type} showHeading />
      )}
    </div>
  );
}

function BranchInvoiceCategories({ branchId }: { branchId: number }) {
  const { language } = useLanguage();
  const lang = language as Lang;
  const [openType, setOpenType] = useState<OwnerInvoiceItem["type"] | null>(null);

  const subParams: ListOwnerInvoicesParams = { type: "subscription", limit: OWNER_INVOICE_PAGE_SIZE, offset: 0, branchId };
  const adParams: ListOwnerInvoicesParams = { type: "ad", limit: OWNER_INVOICE_PAGE_SIZE, offset: 0, branchId };
  const subQ = useListOwnerInvoices(subParams, { query: { queryKey: getListOwnerInvoicesQueryKey(subParams), ...FRESH } });
  const adQ = useListOwnerInvoices(adParams, { query: { queryKey: getListOwnerInvoicesQueryKey(adParams), ...FRESH } });

  const subRows = subQ.data ?? [];
  const adRows = adQ.data ?? [];
  const subPending = subRows.filter((inv) => invoiceStatus(inv) === "pending").length;
  const adPending = adRows.filter((inv) => invoiceStatus(inv) === "pending").length;

  const formatCount = (rows: OwnerInvoiceItem[], loading: boolean) =>
    loading ? "…" : rows.length === OWNER_INVOICE_PAGE_SIZE ? `${rows.length}+` : String(rows.length);

  const cards = [
    {
      type: "subscription" as const,
      icon: Receipt,
      title: pick(lang, "فواتير الاشتراكات", "Subscription invoices"),
      subtitle: pick(lang, "الفواتير المرتبطة باشتراك الفرع", "Invoices linked to branch subscriptions"),
      count: formatCount(subRows, subQ.isLoading),
      pending: subPending,
    },
    {
      type: "ad" as const,
      icon: Megaphone,
      title: pick(lang, "فواتير الإعلانات", "Advertising invoices"),
      subtitle: pick(lang, "الفواتير المرتبطة بإعلانات الفرع", "Invoices linked to branch advertising"),
      count: formatCount(adRows, adQ.isLoading),
      pending: adPending,
    },
  ];

  const activeCard = cards.find((c) => c.type === openType);

  return (
    <div className="space-y-3" data-testid="branch-invoices-categories">
      <h3 className="font-black text-sm flex items-center gap-1.5">
        <Receipt className="h-4 w-4 text-primary" />
        {pick(lang, "الفواتير", "Invoices")}
      </h3>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {cards.map((card) => {
          const Icon = card.icon;
          const isOpen = openType === card.type;
          return (
            <button
              key={card.type}
              type="button"
              data-testid={`button-branch-invoices-${card.type}`}
              aria-expanded={isOpen}
              onClick={() => setOpenType(isOpen ? null : card.type)}
              className={cn(
                "w-full rounded-2xl border bg-card p-4 text-start transition-all flex items-center justify-between gap-3 hover:border-primary/40 hover:shadow-sm",
                isOpen ? "border-primary ring-2 ring-primary/15 shadow-sm" : "border-border",
              )}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className={cn(
                  "h-11 w-11 rounded-xl flex items-center justify-center shrink-0 transition-colors",
                  isOpen ? "bg-primary text-primary-foreground" : "bg-primary/10 text-primary",
                )}>
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="font-black text-sm text-foreground truncate">{card.title}</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5 truncate">{card.subtitle}</p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div className="flex flex-col items-end gap-1">
                  <span
                    data-testid={`count-branch-invoices-${card.type}`}
                    className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-muted px-2 text-xs font-black tabular-nums text-foreground"
                    dir="ltr"
                    data-no-translate
                  >
                    {card.count}
                  </span>
                  {card.pending > 0 && (
                    <span className="inline-flex items-center rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-black text-amber-800 whitespace-nowrap">
                      {pick(lang, `${card.pending} بانتظار السداد`, `${card.pending} unpaid`)}
                    </span>
                  )}
                </div>
                <ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform", isOpen && "rotate-180 text-primary")} />
              </div>
            </button>
          );
        })}
      </div>

      {openType && activeCard && (
        <div
          data-testid={`branch-invoices-panel-${openType}`}
          className="rounded-2xl border bg-card p-4 space-y-3 animate-in fade-in slide-in-from-top-1 duration-200"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b">
            <h4 className="font-black text-sm flex items-center gap-2">
              <activeCard.icon className="h-4 w-4 text-primary" />
              {activeCard.title}
            </h4>
            <button
              type="button"
              data-testid="button-close-branch-invoices"
              onClick={() => setOpenType(null)}
              aria-label={pick(lang, "إغلاق", "Close")}
              className="h-7 w-7 rounded-lg hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <InvoiceListSection key={openType} branchId={branchId} type={openType} showHeading={false} />
        </div>
      )}
    </div>
  );
}

function InvoiceListSection({ branchId, type, showHeading }: { branchId?: number; type?: OwnerInvoiceItem["type"]; showHeading: boolean }) {
  const { language } = useLanguage();
  const lang = language as Lang;
  const [offset, setOffset] = useState(0);
  const [previewKey, setPreviewKey] = useState<string | null>(null);
  const params: ListOwnerInvoicesParams = { type, limit: OWNER_INVOICE_PAGE_SIZE, offset, branchId };
  const q = useListOwnerInvoices(params, { query: { queryKey: getListOwnerInvoicesQueryKey(params), ...FRESH } });
  const rows = q.data ?? [];
  const preview = rows.find((invoice) => `${invoice.type}-${invoice.id}` === previewKey);
  const hasNext = rows.length === OWNER_INVOICE_PAGE_SIZE;
  const adsOnly = type === "ad";

  return (
    <div className="space-y-2">
      {showHeading && (
        <h3 className="font-black text-sm flex items-center gap-1.5">
          <Receipt className="h-4 w-4 text-primary" />
          {adsOnly ? pick(lang, "فواتير الإعلانات", "Advertising invoices") : pick(lang, "الفواتير", "Invoices")}
        </h3>
      )}
      {q.isLoading ? (
        <div className="space-y-2" data-testid="invoices-loading">
          {[0, 1, 2].map((i) => <div key={i} className="h-24 rounded-2xl bg-muted animate-pulse" />)}
        </div>
      ) : q.isError ? (
        <div className="rounded-2xl border border-red-200 bg-red-50/60 p-6 text-center space-y-3" data-testid="invoices-error">
          <AlertTriangle className="h-8 w-8 text-red-400 mx-auto" />
          <p className="text-sm font-bold text-red-700">{pick(lang, "تعذر تحميل الفواتير", "Could not load invoices")}</p>
          <button onClick={() => void q.refetch()} className="h-9 px-4 rounded-xl border bg-background text-xs font-bold inline-flex items-center gap-1.5" data-testid="button-retry-invoices">
            <RefreshCw className="h-3.5 w-3.5" /> {pick(lang, "إعادة المحاولة", "Retry")}
          </button>
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed p-8 text-center space-y-2" data-testid="invoices-empty">
          <FileText className="h-9 w-9 text-muted-foreground/40 mx-auto" />
          <p className="font-bold text-muted-foreground">{offset > 0
            ? pick(lang, "لا مزيد من الفواتير", "No more invoices")
            : adsOnly ? pick(lang, "لا توجد فواتير إعلانات بعد", "No advertising invoices yet") : pick(lang, "لا توجد فواتير اشتراكات بعد", "No subscription invoices yet")}</p>
          {offset === 0 && !adsOnly && (
            <p className="text-xs text-muted-foreground/70 max-w-xs mx-auto leading-relaxed">
              {pick(lang, "تظهر هنا فواتير الاشتراك العادي عن أيام الاستخدام الفعلي في أول الشهر التالي.", "Standard invoices for actual days of use appear here on the 1st of the following month.")}
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {rows.map((inv) => <InvoiceRow key={`${inv.type}-${inv.id}`} inv={inv} onPreview={() => setPreviewKey(`${inv.type}-${inv.id}`)} />)}
        </div>
      )}
      {(offset > 0 || hasNext) && (
        <div className="flex items-center justify-between pt-2" data-testid="invoices-pagination">
          <button disabled={offset === 0 || q.isFetching} onClick={() => setOffset(Math.max(0, offset - OWNER_INVOICE_PAGE_SIZE))} className="h-9 px-3 rounded-xl border text-xs font-bold disabled:opacity-40 flex items-center gap-1" data-testid="button-invoices-prev">
            <ChevronRight className="h-3.5 w-3.5 rtl:rotate-0 ltr:rotate-180" /> {pick(lang, "السابق", "Previous")}
          </button>
          {rows.length > 0 && <span className="text-[11px] text-muted-foreground" dir="ltr" data-no-translate>{offset + 1}–{offset + rows.length}</span>}
          <button disabled={!hasNext || q.isFetching} onClick={() => setOffset(offset + OWNER_INVOICE_PAGE_SIZE)} className="h-9 px-3 rounded-xl border text-xs font-bold disabled:opacity-40 flex items-center gap-1" data-testid="button-invoices-next">
            {pick(lang, "التالي", "Next")} <ChevronLeft className="h-3.5 w-3.5 rtl:rotate-0 ltr:rotate-180" />
          </button>
        </div>
      )}
      {preview && <InvoicePreviewDialog inv={preview} onClose={() => setPreviewKey(null)} />}
    </div>
  );
}

function invoiceVenue(inv: OwnerInvoiceItem, lang: Lang) {
  return normalizeDigits(localized(inv.restaurantName, inv.restaurantNameEn, lang));
}

function invoiceAdCopy(original: string | null | undefined, english: string | null | undefined, lang: Lang) {
  const local = normalizeDigits(original?.trim() ?? "");
  const fallback = lang === "en" && /\p{Script=Arabic}/u.test(local) ? "" : local;
  return normalizeDigits(localized(fallback, english, lang));
}

function InvoiceRow({ inv, onPreview }: { inv: OwnerInvoiceItem; onPreview: () => void }) {
  const { language } = useLanguage();
  const lang = language as Lang;
  const st = invoiceStatus(inv);
  const days = inv.usageDays ?? periodDays(inv.periodStart, inv.periodEnd);
  const adTitle = inv.type === "ad" ? invoiceAdCopy(inv.adTitle, inv.adTitleEn, lang) : "";
  return (
    <div className={cn("rounded-2xl border bg-card p-4 space-y-2", st === "overdue" && "border-red-200")} data-testid={`card-invoice-${inv.type}-${inv.id}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className={cn("text-[10px] font-black px-2 py-0.5 rounded-full", inv.type === "subscription" ? "bg-primary/10 text-primary" : "bg-rose-100 text-rose-700")}>
              {inv.type === "subscription" ? pick(lang, "اشتراك", "Subscription") : pick(lang, "إعلان", "Ad")}
            </span>
            {inv.invoiceNumber && <span className="text-[11px] font-mono text-muted-foreground" dir="ltr" data-no-translate>{inv.invoiceNumber}</span>}
          </div>
          <p className="font-bold text-sm truncate"><bdi {...noTranslate}>{invoiceVenue(inv, lang)}</bdi></p>
          {adTitle && <p className="text-xs text-muted-foreground break-words"><bdi {...noTranslate}>{adTitle}</bdi></p>}
          {inv.periodStart && inv.periodEnd && (
            <p className="text-[11px] text-muted-foreground">
              {pick(lang, "الفترة ", "Period ")}<span dir="ltr" data-no-translate>{vendorDate(inv.periodStart)} – {vendorDate(inv.periodEnd)}</span>
              {days != null && <> · <span dir="ltr" data-no-translate>{days}</span> {pick(lang, "يوم", "days")}</>}
            </p>
          )}
        </div>
        <div className="text-end shrink-0">
          <p className="font-black text-lg tabular-nums" dir="ltr" data-no-translate>{usd(inv.amount, inv.currency)}</p>
          <span className={cn("text-[10px] font-bold px-2 py-0.5 rounded-full border inline-block mt-0.5", STATUS_META[st].cls)} data-testid={`status-invoice-${inv.id}`}>
            {STATUS_META[st][lang]}
          </span>
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 pt-2 border-t text-[11px] text-muted-foreground flex-wrap">
        <span>
          {pick(lang, "الإصدار ", "Issued ")}<span dir="ltr" data-no-translate>{vendorDate(inv.issueDate ?? inv.createdAt)}</span>
          {" · "}{pick(lang, "الاستحقاق ", "Due ")}<span dir="ltr" data-no-translate>{vendorDate(inv.dueDate)}</span>
          {inv.paidAt && <> {" · "}{pick(lang, "دفعت ", "Paid ")}<span dir="ltr" data-no-translate>{vendorDate(inv.paidAt)}</span></>}
        </span>
        <button onClick={onPreview} className="h-8 px-3 rounded-lg bg-muted hover:bg-muted/70 font-bold flex items-center gap-1 text-foreground" data-testid={`button-preview-invoice-${inv.id}`}>
          <Eye className="h-3.5 w-3.5" /> {pick(lang, "عرض", "View")}
        </button>
      </div>
    </div>
  );
}

function InvoicePreviewDialog({ inv, onClose }: { inv: OwnerInvoiceItem; onClose: () => void }) {
  const { language } = useLanguage();
  const lang = language as Lang;
  const { toast } = useToast();
  const [url, setUrl] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const [view, setView] = useState<"document" | "pdf">("document");
  const frameRef = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.stopPropagation(); onClose(); }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  useEffect(() => {
    let alive = true;
    let objectUrl: string | null = null;
    setState("loading");
    fetchInvoicePdf(inv.type, inv.id, lang)
      .then((blob) => {
        if (!alive) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
        setState("ready");
      })
      .catch(() => alive && setState("error"));
    return () => { alive = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [inv.type, inv.id, inv.amount, inv.discount, lang, attempt]);

  const fileName = `${inv.invoiceNumber || `invoice-${inv.type}-${inv.id}`}.pdf`;
  const download = () => {
    if (!url) return;
    const a = document.createElement("a");
    a.href = url; a.download = fileName; document.body.appendChild(a); a.click(); a.remove();
  };
  const print = () => {
    try {
      const frame = frameRef.current?.contentWindow;
      if (!frame) throw new Error("Invoice PDF frame is not ready");
      frame.focus();
      frame.print();
    }
    catch { if (url) window.open(url, "_blank", "noopener"); else toast({ variant: "destructive", title: pick(lang, "تعذرت الطباعة", "Could not print") }); }
  };

  const st = invoiceStatus(inv);
  const days = inv.usageDays ?? periodDays(inv.periodStart, inv.periodEnd);
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={pick(lang, "معاينة الفاتورة", "Invoice preview")} className="fixed inset-0 z-[100] flex items-end md:items-center justify-center bg-black/60 backdrop-blur-sm p-0 md:p-4" dir={lang === "en" ? "ltr" : "rtl"}>
      <div className="w-full max-w-3xl bg-background rounded-t-[2rem] md:rounded-[1.5rem] shadow-2xl flex flex-col max-h-[94dvh] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b sm:px-5">
          <div className="min-w-0">
            <p className="font-black text-sm">{pick(lang, "فاتورة", "Invoice")} <bdi dir="ltr" data-no-translate className="font-mono whitespace-nowrap">{inv.invoiceNumber ?? `#${inv.id}`}</bdi></p>
            <p className="text-[11px] text-muted-foreground">
              <span dir="ltr" data-no-translate>{usd(inv.amount, inv.currency)}</span> · {STATUS_META[st][lang]}
              {days != null && (inv.dailyRate ?? inv.dailyRateUsd) != null && <> · <span dir="ltr" data-no-translate>{days} × {usd(inv.dailyRate ?? inv.dailyRateUsd, inv.currency)}</span></>}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button onClick={print} disabled={state !== "ready"} className="h-9 px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 disabled:opacity-40" data-testid="button-print-invoice">
              <Printer className="h-3.5 w-3.5" /> {pick(lang, "طباعة", "Print")}
            </button>
            <button onClick={download} disabled={state !== "ready"} className="h-9 px-3 rounded-xl bg-primary text-primary-foreground text-xs font-bold flex items-center gap-1.5 disabled:opacity-40" data-testid="button-download-invoice">
              <Download className="h-3.5 w-3.5" /> PDF
            </button>
            <button type="button" onClick={onClose} aria-label={pick(lang, "إغلاق المعاينة", "Close preview")} className="w-9 h-9 rounded-full bg-muted flex items-center justify-center" data-testid="button-close-invoice"><X className="h-4 w-4" /></button>
          </div>
        </div>
        <div className="flex gap-1 px-5 pt-3" role="tablist">
          {(["document", "pdf"] as const).map((v) => (
            <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)} data-testid={`tab-invoice-${v}`}
              className={cn("h-8 px-3 rounded-lg text-xs font-black", view === v ? "bg-foreground text-background" : "bg-muted text-muted-foreground")}>
              {v === "document" ? pick(lang, "المستند", "Document") : "PDF"}
            </button>
          ))}
        </div>
        <div className="flex-1 overflow-y-auto bg-muted/40">
          {view === "document" && <ClassicInvoiceSheet inv={inv} />}
          <div className={cn("min-h-[60dvh]", view === "document" && "fixed top-0 -left-[300vw] w-[800px] opacity-0 pointer-events-none")} aria-hidden={view === "document" || undefined}>
          {state === "loading" && <div className="h-[60dvh] flex items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>}
          {state === "error" && (
            <div className="h-[60dvh] flex flex-col items-center justify-center gap-3 text-center p-6">
              <AlertTriangle className="h-8 w-8 text-red-400" />
              <p className="text-sm font-bold">{pick(lang, "تعذر تحميل ملف الفاتورة", "Could not load the invoice file")}</p>
              <button onClick={() => setAttempt((n) => n + 1)} className="h-9 px-4 rounded-xl border text-xs font-bold flex items-center gap-1.5" data-testid="button-retry-pdf">
                <RefreshCw className="h-3.5 w-3.5" /> {pick(lang, "إعادة المحاولة", "Retry")}
              </button>
            </div>
          )}
          {state === "ready" && url && <iframe ref={frameRef} src={url} title={pick(lang, "ملف الفاتورة", "Invoice PDF")} className="w-full h-[70dvh] border-0" />}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/* ───────────── Classic invoice document (subscription + ad) ───────────── */
function ClassicInvoiceSheet({ inv }: { inv: OwnerInvoiceItem }) {
  const { language } = useLanguage();
  const lang = language as Lang;
  const st = invoiceStatus(inv);
  const days = inv.usageDays ?? periodDays(inv.periodStart, inv.periodEnd);
  const isSub = inv.type === "subscription";
  const adTitle = isSub ? "" : invoiceAdCopy(inv.adTitle, inv.adTitleEn, lang);
  const adDescription = isSub ? "" : invoiceAdCopy(inv.adDescription, inv.adDescriptionEn, lang);
  const note = lang === "en" ? inv.notesEn : inv.notesAr;
  const qty = isSub && days != null ? days : 1;
  const subtotal = inv.discount?.subtotal ?? inv.amount;
  const unit = isSub && (inv.dailyRate ?? inv.dailyRateUsd) != null ? (inv.dailyRate ?? inv.dailyRateUsd)! : subtotal;
  const Row = ({ k, v }: { k: string; v: React.ReactNode }) => (
    <div className="flex justify-between gap-4 py-1"><span className="text-[#6b5d4f]">{k}</span><span className="font-bold text-end" dir="ltr" data-no-translate>{v}</span></div>
  );
  return (
    <div className="p-4 md:p-8">
      <article data-testid={`invoice-document-${inv.type}-${inv.id}`}
        className="mx-auto max-w-[720px] bg-[#fffdf8] text-[#2b2118] border border-[#d9cbb5] shadow-[0_20px_50px_-30px_rgba(60,40,20,0.5)] px-6 md:px-12 py-10 font-serif">
        <div dir="rtl" className="flex justify-start items-center pb-4 mb-4 border-b-2 border-[#F59E2D]">
          <Logo variant="invoice" />
        </div>
        <header className="flex flex-wrap items-start justify-between gap-4 border-b-4 border-double border-[#3B2414] pb-5">
          <div>
            <h2 className="text-2xl font-black tracking-tight text-[#3B2414]">{pick(lang, "فاتورة", "INVOICE")}</h2>
            <p className="text-xs mt-0.5 text-[#6b5d4f]">{isSub ? pick(lang, "فاتورة اشتراك", "Subscription invoice") : pick(lang, "فاتورة إعلان", "Advertising invoice")}</p>
          </div>
          <div className="text-end text-xs space-y-0.5 min-w-[11rem]">
            <Row k={pick(lang, "رقم الفاتورة", "Invoice no.")} v={inv.invoiceNumber ?? `#${inv.id}`} />
            <Row k={pick(lang, "تاريخ الإصدار", "Issue date")} v={vendorDate(inv.issueDate ?? inv.createdAt)} />
            <Row k={pick(lang, "تاريخ الاستحقاق", "Due date")} v={vendorDate(inv.dueDate)} />
          </div>
        </header>
        <section className="grid sm:grid-cols-2 gap-6 py-6 text-sm">
          <div>
            <p className="text-[10px] font-black tracking-widest uppercase text-[#8a7a66] mb-1">{pick(lang, "فاتورة إلى", "Bill to")}</p>
            <p className="font-bold text-base"><bdi {...noTranslate}>{invoiceVenue(inv, lang)}</bdi></p>
          </div>
          {inv.periodStart && inv.periodEnd && (
            <div className="sm:text-end">
              <p className="text-[10px] font-black tracking-widest uppercase text-[#8a7a66] mb-1">{pick(lang, "فترة الخدمة", "Service period")}</p>
              <p className="font-bold" dir="ltr" data-no-translate>{vendorDate(inv.periodStart)} – {vendorDate(inv.periodEnd)}</p>
            </div>
          )}
        </section>
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="border-y border-[#2b2118] text-[11px] uppercase tracking-wider">
              <th className="text-start py-2 font-black">{pick(lang, "البيان", "Description")}</th>
              <th className="text-center py-2 font-black px-1 sm:w-16">{isSub ? pick(lang, "الأيام", "Days") : pick(lang, "الكمية", "Qty")}</th>
              <th className="text-end py-2 font-black ps-1 sm:w-24">{pick(lang, "السعر", "Rate")}</th>
              <th className="text-end py-2 font-black ps-1 sm:w-24">{pick(lang, "المبلغ", "Amount")}</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-dashed border-[#d9cbb5]">
              <td className="py-3 pe-2 break-words">
                {isSub ? pick(lang, "اشتراك منصة القائمة", "Platform subscription") : (
                  <>
                    {pick(lang, "إعلان", "Advertisement")}
                    {adTitle && <>: <bdi {...noTranslate}>{adTitle}</bdi></>}
                    {adDescription && <p className="mt-1 whitespace-pre-line text-xs text-[#6b5d4f]"><bdi {...noTranslate}>{adDescription}</bdi></p>}
                  </>
                )}
              </td>
              <td className="py-3 text-center tabular-nums" dir="ltr">{qty}</td>
              <td className="py-3 text-end tabular-nums" dir="ltr">{usd(unit, inv.currency)}</td>
              <td className="py-3 text-end tabular-nums font-bold" dir="ltr">{usd(subtotal, inv.currency)}</td>
            </tr>
          </tbody>
        </table>
        <div className="flex justify-end mt-4">
          <div className="w-full sm:w-64 text-sm">
            {invoiceTotalLines(inv.amount, inv.discount, lang, inv.currency).map(({ label, value }, i, lines) => (
              <div key={label} className={cn("flex justify-between gap-3 py-1", i === lines.length - 1 && "border-t-2 border-[#2b2118] pt-2 text-base font-black")}>
                <span>{label}</span><span dir="ltr" className="tabular-nums" data-no-translate>{value}</span>
              </div>
            ))}
          </div>
        </div>
        {inv.taxInclusive && <p className="mt-4 text-sm">{pick(lang, "الإجمالي شامل الضريبة.", "Total includes tax.")}</p>}
        <footer className="mt-10 pt-4 border-t border-[#d9cbb5] flex items-center justify-between gap-3 text-xs text-[#6b5d4f]">
          <span>{pick(lang, "الحالة", "Status")}: <span className="font-black text-[#2b2118]">{STATUS_META[st][lang]}</span>
            {inv.paidAt && <> · {pick(lang, "دفعت في ", "Paid on ")}<span dir="ltr" data-no-translate>{vendorDate(inv.paidAt)}</span></>}</span>
          <span>{pick(lang, "لتنزيل النسخة الرسمية استخدم زر PDF.", "Use the PDF button for the official copy.")}</span>
        </footer>
        {note && <p className="mt-3 whitespace-pre-line break-words text-xs text-[#6b5d4f]"><bdi {...noTranslate}>{normalizeDigits(note)}</bdi></p>}
      </article>
    </div>
  );
}
