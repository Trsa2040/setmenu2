import { useLanguage } from "@/lib/i18n";
import { pick } from "@/lib/billing-format";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Building2, ExternalLink, FileSignature, Pencil, Plus, Printer, Save, Trash2, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { adminDate, adminDateTime } from "@/lib/admin-format";
import { AgreementDateField } from "@/components/agreement-date-field";
import { AdPricingSettingsCard } from "@/components/ad-pricing-settings";
import { isMatch } from "date-fns";
import {
  getGetAdminCompanySettingsQueryKey,
  getGetAdminOverviewQueryKey,
  getListAdminOwnerAccountsQueryKey,
  getListAdminAgreementsQueryKey,
  type Agreement,
  type AgreementStatus,
  type CreateAdminAgreementRequest,
  type UpdateAdminAgreementRequest,
  useCreateAdminAgreement,
  useDeleteAdminAgreement,
  useGetAdminCompanySettings,
  useListAdminAgreements,
  useUpdateAdminAgreement,
  useUpdateAdminCompanySettings,
} from "@workspace/api-client-react";

type RestaurantOption = { id: number; name: string };

type CompanyForm = {
  companyName: string;
  legalName: string;
  commercialRegNumber: string;
  vatNumber: string;
  generalEmail: string;
  technicalEmail: string;
  billingEmail: string;
  phone: string;
  whatsapp: string;
  website: string;
  address: string;
  city: string;
  googleMapsUrl: string;
  latitude: string;
  longitude: string;
  registrationAgreementVersion: string;
  registrationAgreementText: string;
};

type AgreementForm = {
  restaurantId: string;
  agreementNumber: string;
  agreementType: string;
  status: AgreementStatus;
  partyName: string;
  partyCommercialRegNumber: string;
  partyVatNumber: string;
  representativeName: string;
  representativeTitle: string;
  representativeEmail: string;
  representativePhone: string;
  startDate: string;
  endDate: string;
  subscriptionPlan: string;
  amountSar: string;
  billingTerms: string;
  renewalTerms: string;
  cancellationTerms: string;
  obligations: string;
  notes: string;
  documentUrl: string;
  signedAt: string;
  signedByName: string;
  signedByTitle: string;
};

const emptyCompanyForm: CompanyForm = {
  companyName: "", legalName: "", commercialRegNumber: "", vatNumber: "",
  generalEmail: "", technicalEmail: "", billingEmail: "", phone: "", whatsapp: "",
  website: "", address: "", city: "", googleMapsUrl: "", latitude: "", longitude: "",
  registrationAgreementVersion: "", registrationAgreementText: "",
};

const emptyAgreementForm = (): AgreementForm => ({
  restaurantId: "",
  agreementNumber: "",
  agreementType: "اشتراك منصة",
  status: "draft",
  partyName: "",
  partyCommercialRegNumber: "",
  partyVatNumber: "",
  representativeName: "",
  representativeTitle: "",
  representativeEmail: "",
  representativePhone: "",
  startDate: new Date().toISOString().slice(0, 10),
  endDate: "",
  subscriptionPlan: "",
  amountSar: "",
  billingTerms: "",
  renewalTerms: "",
  cancellationTerms: "",
  obligations: "",
  notes: "",
  documentUrl: "",
  signedAt: "",
  signedByName: "",
  signedByTitle: "",
});

const statusLabels: Record<AgreementStatus, string> = {
  draft: "مسودة",
  pending_signature: "بانتظار التوقيع",
  active: "سارية",
  expired: "منتهية",
  cancelled: "ملغاة",
};

function statusLabel(agreement: Pick<Agreement, "agreementType" | "status">): string {
  if (agreement.agreementType === "registration_acceptance") {
    if (agreement.status === "pending_signature") return "بانتظار موافقة الإدارة";
    if (agreement.status === "active") return "تمت الموافقة";
    if (agreement.status === "cancelled") return "مرفوض";
  }
  return statusLabels[agreement.status];
}

function statusOptionLabel(status: AgreementStatus, isRegistration: boolean): string {
  if (isRegistration) {
    if (status === "pending_signature") return "بانتظار موافقة الإدارة";
    if (status === "active") return "موافقة";
    if (status === "cancelled") return "رفض";
  }
  return statusLabels[status];
}

const statusClasses: Record<AgreementStatus, string> = {
  draft: "bg-slate-100 text-slate-700",
  pending_signature: "bg-amber-100 text-amber-800",
  active: "bg-emerald-100 text-emerald-800",
  expired: "bg-orange-100 text-orange-800",
  cancelled: "bg-red-100 text-red-800",
};

function nullable(value: string): string | null {
  return value.trim() || null;
}

function apiErrorMessage(error: unknown): string {
  return error instanceof Error && error.message ? error.message : "تعذّر حفظ البيانات، حاول مرة أخرى.";
}

function agreementToForm(agreement: Agreement): AgreementForm {
  return {
    restaurantId: agreement.restaurantId ? String(agreement.restaurantId) : "",
    agreementNumber: agreement.agreementNumber,
    agreementType: agreement.agreementType,
    status: agreement.status,
    partyName: agreement.partyName,
    partyCommercialRegNumber: agreement.partyCommercialRegNumber ?? "",
    partyVatNumber: agreement.partyVatNumber ?? "",
    representativeName: agreement.representativeName ?? "",
    representativeTitle: agreement.representativeTitle ?? "",
    representativeEmail: agreement.representativeEmail ?? "",
    representativePhone: agreement.representativePhone ?? "",
    startDate: agreement.startDate.slice(0, 10),
    endDate: agreement.endDate?.slice(0, 10) ?? "",
    subscriptionPlan: agreement.subscriptionPlan ?? "",
    amountSar: agreement.amountSar === null || agreement.amountSar === undefined ? "" : String(agreement.amountSar),
    billingTerms: agreement.billingTerms ?? "",
    renewalTerms: agreement.renewalTerms ?? "",
    cancellationTerms: agreement.cancellationTerms ?? "",
    obligations: agreement.obligations ?? "",
    notes: agreement.notes ?? "",
    documentUrl: agreement.documentUrl ?? "",
    signedAt: agreement.signedAt?.slice(0, 16) ?? "",
    signedByName: agreement.signedByName ?? "",
    signedByTitle: agreement.signedByTitle ?? "",
  };
}

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function printAgreement(agreement: Agreement): void {
  const printWindow = window.open("", "_blank", "width=900,height=1000");
  if (!printWindow) return;
  printWindow.opener = null;

  const isRegistration = agreement.agreementType === "registration_acceptance";
  const registrationHiddenLabels = new Set(["الرقم الضريبي للطرف", "اسم الممثل", "صفة الممثل", "تاريخ النهاية"]);
  const rows = [
    ["رقم الاتفاقية", agreement.agreementNumber],
    ["نوع السجل", isRegistration ? "موافقة شروط التسجيل" : agreement.agreementType],
    ["الحالة", statusLabel(agreement)],
    ["المنشأة", agreement.restaurantName],
    ["المالك", agreement.ownerName],
    ["الطرف الآخر", agreement.partyName],
    ["السجل التجاري للطرف", agreement.partyCommercialRegNumber],
    ["الرقم الضريبي للطرف", agreement.partyVatNumber],
    ["اسم الممثل", agreement.representativeName],
    ["صفة الممثل", agreement.representativeTitle],
    [isRegistration ? "بريد الشركة" : "بريد الممثل", agreement.representativeEmail],
    [isRegistration ? "رقم التواصل" : "هاتف الممثل", agreement.representativePhone],
    ["تاريخ البداية", agreement.startDate],
    ["تاريخ النهاية", agreement.endDate],
    ["الخطة / الباقة", agreement.subscriptionPlan],
    [`المبلغ (${agreement.currency ?? "USD"})`, agreement.amountSar],
    ["تاريخ التوقيع", agreement.signedAt ? adminDateTime(agreement.signedAt) : null],
    ["اسم الموقّع", agreement.signedByName],
    ["صفة الموقّع", agreement.signedByTitle],
    ["تاريخ قبول التسجيل", agreement.acceptedAt ? adminDateTime(agreement.acceptedAt) : null],
    ["إصدار الشروط المقبول", agreement.acceptedTermsVersion],
  ].filter(([label, value]) => value !== null && value !== undefined && value !== "" && !(isRegistration && registrationHiddenLabels.has(String(label))));

  const sections = [
    ...(isRegistration ? [] : [
      ["شروط الفوترة", agreement.billingTerms],
      ["شروط التجديد", agreement.renewalTerms],
      ["شروط الإلغاء", agreement.cancellationTerms],
      ["الالتزامات", agreement.obligations],
      ["ملاحظات", agreement.notes],
    ]),
    ["نص شروط التسجيل المقبول", agreement.acceptedTermsText],
  ].filter(([, value]) => value);

  const logoUrl = `${window.location.origin}${import.meta.env.BASE_URL}set-menu-logo.png`;
  printWindow.document.write(`<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8">
  <title>${escapeHtml(agreement.agreementNumber)}</title>
  <style>
    @page { size: A4; margin: 16mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { font-family: 'Tajawal', Tahoma, Arial, sans-serif; color: #2b2118; margin: 0; line-height: 1.75; background: #fff; }
    header { display: flex; justify-content: space-between; align-items: center; gap: 16px; border-bottom: 2.5px solid #F59E2D; padding-bottom: 16px; margin-bottom: 24px; }
    .brand img { height: 58px; width: auto; display: block; object-fit: contain; }
    .doc-meta { text-align: left; }
    h1 { font-size: 22px; color: #3B2414; margin: 0 0 4px; font-weight: 900; }
    .number { color: #F59E2D; font-weight: 800; font-size: 13px; direction: ltr; display: inline-block; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 22px; }
    th, td { border: 1px solid #eadfce; padding: 9px 12px; text-align: right; vertical-align: top; }
    th { width: 32%; background: #fffaf2; color: #3B2414; font-weight: 700; }
    section { page-break-inside: avoid; margin: 18px 0; }
    h2 { font-size: 15px; color: #3B2414; border-right: 3px solid #F59E2D; padding-right: 8px; margin: 0 0 8px; }
    p { white-space: pre-wrap; margin: 0; }
    footer { margin-top: 32px; border-top: 1px solid #eadfce; padding-top: 12px; color: #6b5d4f; font-size: 11px; display: flex; justify-content: space-between; align-items: center; }
    @media print { button { display: none; } }
  </style>
</head>
<body>
  <header>
    <div class="brand">
      <img src="${logoUrl}" alt="سيت منيو - Set Menu" />
    </div>
    <div class="doc-meta">
      <h1>${isRegistration ? "موافقة شروط التسجيل" : "اتفاقية رسمية"}</h1>
      <div class="number">${escapeHtml(agreement.agreementNumber)}</div>
    </div>
  </header>
  <table><tbody>${rows.map(([label, value]) => `<tr><th>${escapeHtml(label)}</th><td>${escapeHtml(value)}</td></tr>`).join("")}</tbody></table>
  ${sections.map(([title, value]) => `<section><h2>${escapeHtml(title)}</h2><p>${escapeHtml(value)}</p></section>`).join("")}
  ${agreement.documentUrl ? `<section><h2>مرجع المستند</h2><p>${escapeHtml(agreement.documentUrl)}</p></section>` : ""}
  <footer>
    <span>سيت منيو — Set Menu · باقاتك وقائمتك.. في مكان واحد</span>
    <span>تاريخ الطباعة: ${escapeHtml(adminDateTime(new Date()))}</span>
  </footer>
  <script>window.addEventListener("load", () => { setTimeout(() => window.print(), 200); });</script>
</body>
</html>`);
  printWindow.document.close();
}

function InputField({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  required,
  dir,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
  required?: boolean;
  dir?: "rtl" | "ltr";
}) {
  return (
    <label className="space-y-1.5 block">
      <span className="text-xs font-bold text-muted-foreground">{label}{required && <span className="text-destructive mr-1">*</span>}</span>
      <input
        type={type === "number" ? "text" : type}
        inputMode={type === "number" ? "decimal" : undefined}
        lang={type === "number" ? "en" : undefined}
        value={value}
        required={required}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        dir={dir}
        className="h-10 w-full rounded-xl border bg-background px-3 text-sm outline-none transition focus:ring-2 focus:ring-primary"
      />
    </label>
  );
}

function TextAreaField({ label, value, onChange, placeholder }: Omit<React.ComponentProps<typeof InputField>, "type" | "required" | "dir">) {
  return (
    <label className="space-y-1.5 block">
      <span className="text-xs font-bold text-muted-foreground">{label}</span>
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        rows={3}
        className="w-full resize-y rounded-xl border bg-background p-3 text-sm outline-none transition focus:ring-2 focus:ring-primary"
      />
    </label>
  );
}

export function CompanySettingsAndAgreementsTab({
  defaultCurrency = "SAR",
  restaurants,
  selectedAgreementId = null,
  onSelectedAgreementHandled,
}: {
  defaultCurrency?: string;
  restaurants: RestaurantOption[];
  /** When set, the matching agreement's edit dialog opens automatically (e.g. from the owners pending-approval list). */
  selectedAgreementId?: number | null;
  onSelectedAgreementHandled?: () => void;
}) {
  const queryClient = useQueryClient();
  const { language } = useLanguage();
  const { toast } = useToast();
  const [companyForm, setCompanyForm] = useState<CompanyForm>(emptyCompanyForm);
  const [statusFilter, setStatusFilter] = useState<AgreementStatus | "all">("all");
  const [agreementKindFilter, setAgreementKindFilter] = useState<"all" | "commercial" | "registration">("all");
  const [search, setSearch] = useState("");
  const [showAgreementForm, setShowAgreementForm] = useState(false);
  const [editingAgreement, setEditingAgreement] = useState<Agreement | null>(null);
  const [agreementForm, setAgreementForm] = useState<AgreementForm>(emptyAgreementForm);

  useEffect(() => {
    if (!showAgreementForm) return;
    // Prevent horizontal RTL page overflow and background scrolling from moving
    // the visual viewport away from the portaled dialog on mobile.
    const previousBodyOverflow = document.body.style.overflow;
    const previousRootOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousRootOverflow;
    };
  }, [showAgreementForm]);

  const companyQuery = useGetAdminCompanySettings();
  const companyMutation = useUpdateAdminCompanySettings();
  const agreementParams = useMemo(() => ({
    ...(statusFilter !== "all" ? { status: statusFilter } : {}),
    ...(search.trim() ? { search: search.trim() } : {}),
  }), [search, statusFilter]);
  const agreementsQuery = useListAdminAgreements(agreementParams);
  const visibleAgreements = useMemo(
    () => (agreementsQuery.data ?? []).filter((agreement) => {
      const isRegistration = agreement.agreementType === "registration_acceptance";
      if (agreementKindFilter === "registration") return isRegistration;
      if (agreementKindFilter === "commercial") return !isRegistration;
      return true;
    }),
    [agreementKindFilter, agreementsQuery.data],
  );
  const createAgreement = useCreateAdminAgreement();
  const updateAgreement = useUpdateAdminAgreement();
  const deleteAgreement = useDeleteAdminAgreement();

  useEffect(() => {
    if (!companyQuery.data) return;
    const settings = companyQuery.data;
    setCompanyForm({
      companyName: settings.companyName ?? "",
      legalName: settings.legalName ?? "",
      commercialRegNumber: settings.commercialRegNumber ?? "",
      vatNumber: settings.vatNumber ?? "",
      generalEmail: settings.generalEmail ?? "",
      technicalEmail: settings.technicalEmail ?? "",
      billingEmail: settings.billingEmail ?? "",
      phone: settings.phone ?? "",
      whatsapp: settings.whatsapp ?? "",
      website: settings.website ?? "",
      address: settings.address ?? "",
      city: settings.city ?? "",
      googleMapsUrl: settings.googleMapsUrl ?? "",
      latitude: settings.latitude ?? "",
      longitude: settings.longitude ?? "",
      registrationAgreementVersion: settings.registrationAgreementVersion ?? "",
      registrationAgreementText: settings.registrationAgreementText ?? "",
    });
  }, [companyQuery.data]);

  const invalidateCompany = () => queryClient.invalidateQueries({ queryKey: getGetAdminCompanySettingsQueryKey() });
  const invalidateAgreements = () => Promise.all([
    queryClient.invalidateQueries({ queryKey: getListAdminAgreementsQueryKey() }),
    queryClient.invalidateQueries({ queryKey: getGetAdminOverviewQueryKey() }),
    queryClient.invalidateQueries({ queryKey: getListAdminOwnerAccountsQueryKey() }),
    queryClient.invalidateQueries({ queryKey: ["/api/admin/owner-accounts"] }),
  ]);
  const updateCompany = (field: keyof CompanyForm, value: string) => setCompanyForm((current) => ({ ...current, [field]: value }));
  const updateAgreementForm = (field: keyof AgreementForm, value: string) => setAgreementForm((current) => ({ ...current, [field]: value }));

  const saveCompany = () => {
    if (!companyForm.companyName.trim()) {
      toast({ variant: "destructive", title: "اسم الشركة مطلوب" });
      return;
    }
    companyMutation.mutate({
      data: {
        companyName: companyForm.companyName.trim(),
        legalName: nullable(companyForm.legalName),
        commercialRegNumber: nullable(companyForm.commercialRegNumber),
        vatNumber: nullable(companyForm.vatNumber),
        generalEmail: nullable(companyForm.generalEmail),
        technicalEmail: nullable(companyForm.technicalEmail),
        billingEmail: nullable(companyForm.billingEmail),
        phone: nullable(companyForm.phone),
        whatsapp: nullable(companyForm.whatsapp),
        website: nullable(companyForm.website),
        address: nullable(companyForm.address),
        city: nullable(companyForm.city),
        googleMapsUrl: nullable(companyForm.googleMapsUrl),
        latitude: nullable(companyForm.latitude),
        longitude: nullable(companyForm.longitude),
        registrationAgreementVersion: companyForm.registrationAgreementVersion.trim(),
        registrationAgreementText: companyForm.registrationAgreementText.trim(),
      },
    }, {
      onSuccess: () => { void invalidateCompany(); toast({ title: "تم حفظ بيانات الشركة" }); },
      onError: (error: unknown) => toast({ variant: "destructive", title: apiErrorMessage(error) }),
    });
  };

  const openCreateAgreement = () => {
    setEditingAgreement(null);
    setAgreementForm(emptyAgreementForm());
    setShowAgreementForm(true);
  };

  const openEditAgreement = (agreement: Agreement) => {
    setEditingAgreement(agreement);
    setAgreementForm(agreementToForm(agreement));
    setShowAgreementForm(true);
  };

  const onSelectedHandledRef = useRef(onSelectedAgreementHandled);
  onSelectedHandledRef.current = onSelectedAgreementHandled;
  const filtersResetForId = useRef<number | null>(null);
  useEffect(() => {
    if (selectedAgreementId === null) return;
    if (agreementsQuery.isLoading || agreementsQuery.isFetching) return;
    if (agreementsQuery.isError) {
      toast({ variant: "destructive", title: "تعذّر تحميل طلب التسجيل", description: "أعد المحاولة من قائمة الاتفاقيات." });
      onSelectedHandledRef.current?.();
      return;
    }
    const match = (agreementsQuery.data ?? []).find((agreement) => agreement.id === selectedAgreementId);
    if (match) {
      filtersResetForId.current = null;
      setEditingAgreement(match);
      setAgreementForm(agreementToForm(match));
      setShowAgreementForm(true);
      onSelectedHandledRef.current?.();
      return;
    }
    const filtersActive = statusFilter !== "all" || search.trim() !== "";
    if (filtersActive && filtersResetForId.current !== selectedAgreementId) {
      filtersResetForId.current = selectedAgreementId;
      setStatusFilter("all");
      setSearch("");
      setAgreementKindFilter("registration");
      return;
    }
    filtersResetForId.current = null;
    toast({ variant: "destructive", title: "لم يتم العثور على اتفاقية التسجيل المطلوبة" });
    onSelectedHandledRef.current?.();
  }, [selectedAgreementId, agreementsQuery.data, agreementsQuery.isLoading, agreementsQuery.isFetching, agreementsQuery.isError, statusFilter, search, toast]);

  const isEditingRegistration = editingAgreement?.agreementType === "registration_acceptance";

  const saveAgreement = () => {
    const restaurantId = Number(agreementForm.restaurantId);
    const isRegistrationAcceptance = editingAgreement?.agreementType === "registration_acceptance";
    if (!isRegistrationAcceptance && agreementForm.agreementType.trim() === "registration_acceptance") {
      toast({ variant: "destructive", title: "لا يمكن استخدام نوع موافقة التسجيل في الاتفاقيات اليدوية" });
      return;
    }
    if (!isRegistrationAcceptance && (!Number.isInteger(restaurantId) || restaurantId <= 0)) {
      toast({ variant: "destructive", title: "اختر منشأة مرتبطة بالاتفاقية" });
      return;
    }
    if (!agreementForm.agreementNumber.trim() || !agreementForm.partyName.trim() || !agreementForm.startDate) {
      toast({ variant: "destructive", title: "رقم الاتفاقية والطرف الآخر وتاريخ البداية حقول مطلوبة" });
      return;
    }
    if (!isMatch(agreementForm.startDate, "yyyy-MM-dd") ||
        (agreementForm.signedAt && !isMatch(agreementForm.signedAt, "yyyy-MM-dd'T'HH:mm"))) {
      toast({ variant: "destructive", title: pick(language, "أدخل تاريخًا ميلاديًا صحيحًا بصيغة YYYY-MM-DD ووقتًا بنظام 24 ساعة HH:mm", "Enter a valid date as YYYY-MM-DD and a 24-hour time as HH:mm") });
      return;
    }
    const amountSar = agreementForm.amountSar === "" ? null : Number(agreementForm.amountSar);
    if (amountSar !== null && (!Number.isInteger(amountSar) || amountSar < 0)) {
      toast({ variant: "destructive", title: "مبلغ الاتفاقية يجب أن يكون رقمًا صحيحًا موجبًا" });
      return;
    }
    if (!isRegistrationAcceptance && agreementForm.endDate && agreementForm.endDate < agreementForm.startDate) {
      toast({ variant: "destructive", title: "تاريخ النهاية لا يمكن أن يسبق تاريخ البداية" });
      return;
    }
    const fullPayload = {
      ...(Number.isInteger(restaurantId) && restaurantId > 0 ? { restaurantId } : {}),
      agreementNumber: agreementForm.agreementNumber.trim(),
      agreementType: agreementForm.agreementType.trim() || "اشتراك منصة",
      status: agreementForm.status,
      partyName: agreementForm.partyName.trim(),
      partyCommercialRegNumber: nullable(agreementForm.partyCommercialRegNumber),
      partyVatNumber: nullable(agreementForm.partyVatNumber),
      representativeName: nullable(agreementForm.representativeName),
      representativeTitle: nullable(agreementForm.representativeTitle),
      representativeEmail: nullable(agreementForm.representativeEmail),
      representativePhone: nullable(agreementForm.representativePhone),
      startDate: agreementForm.startDate,
      endDate: nullable(agreementForm.endDate),
      subscriptionPlan: nullable(agreementForm.subscriptionPlan),
      amountSar,
      billingTerms: nullable(agreementForm.billingTerms),
      renewalTerms: nullable(agreementForm.renewalTerms),
      cancellationTerms: nullable(agreementForm.cancellationTerms),
      obligations: nullable(agreementForm.obligations),
      notes: nullable(agreementForm.notes),
      documentUrl: nullable(agreementForm.documentUrl),
      signedAt: nullable(agreementForm.signedAt) ? new Date(agreementForm.signedAt).toISOString() : null,
      signedByName: nullable(agreementForm.signedByName),
      signedByTitle: nullable(agreementForm.signedByTitle),
    };
    // Registration acceptances: never send removed fields (keeps historical values intact) and never change the type.
    const payload = isRegistrationAcceptance
      ? (() => {
          const {
            agreementType: _type, partyVatNumber: _vat, representativeName: _repName, representativeTitle: _repTitle,
            endDate: _end, billingTerms: _billing, renewalTerms: _renewal, cancellationTerms: _cancel,
            obligations: _obligations, notes: _notes, ...rest
          } = fullPayload;
          return rest;
        })()
      : fullPayload;

    const onSuccess = () => {
      setShowAgreementForm(false);
      setEditingAgreement(null);
      void invalidateAgreements();
      toast({ title: editingAgreement ? "تم تحديث الاتفاقية" : "تمت إضافة الاتفاقية" });
    };
    const onError = (error: unknown) => toast({ variant: "destructive", title: apiErrorMessage(error) });
    if (editingAgreement) {
      updateAgreement.mutate({ agreementId: editingAgreement.id, data: payload satisfies UpdateAdminAgreementRequest }, { onSuccess, onError });
    } else {
      createAgreement.mutate({ data: fullPayload satisfies CreateAdminAgreementRequest }, { onSuccess, onError });
    }
  };

  const isSavingAgreement = createAgreement.isPending || updateAgreement.isPending;

  const removeAgreement = (agreement: Agreement) => {
    const isLinkedRegistrationAcceptance =
      agreement.agreementType === "registration_acceptance" && agreement.ownerAccountId !== null;
    if (isLinkedRegistrationAcceptance) {
      toast({ variant: "destructive", title: "لا يمكن حذف موافقة تسجيل مرتبطة بحساب مالك لأنها إثبات تاريخي" });
      return;
    }
    const recordLabel = agreement.agreementType === "registration_acceptance" ? "موافقة التسجيل غير المكتملة" : "الاتفاقية";
    const confirmed = window.confirm(`هل تريد حذف ${recordLabel} «${agreement.agreementNumber}» نهائيًا؟ لا يمكن التراجع عن هذا الإجراء.`);
    if (!confirmed) return;

    deleteAgreement.mutate({ agreementId: agreement.id }, {
      onSuccess: () => {
        void invalidateAgreements();
        toast({ title: "تم حذف الاتفاقية" });
      },
      onError: (error: unknown) => toast({ variant: "destructive", title: apiErrorMessage(error) }),
    });
  };

  return (
    <div className="space-y-8" dir="rtl">
      <AdPricingSettingsCard en={language === "en"} />
      <section className="rounded-[1.5rem] border bg-card p-5 shadow-sm md:p-6">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-primary/10 p-2.5 text-primary"><Building2 className="h-5 w-5" /></div>
            <div>
              <h2 className="text-lg font-black">بيانات الشركة</h2>
              <p className="text-sm text-muted-foreground">بيانات الاتصال والبيانات النظامية لمنصة سيت منيو.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={saveCompany}
            disabled={companyMutation.isPending || companyQuery.isLoading}
            className="h-10 rounded-xl bg-primary px-5 text-sm font-black text-primary-foreground transition hover:opacity-90 disabled:opacity-60"
          >
            <span className="inline-flex items-center gap-2"><Save className="h-4 w-4" />{companyMutation.isPending ? "جارٍ الحفظ..." : "حفظ البيانات"}</span>
          </button>
        </div>
        {companyQuery.isError ? (
          <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            تعذّر تحميل بيانات الشركة. <button type="button" onClick={() => void companyQuery.refetch()} className="font-black underline">إعادة المحاولة</button>
          </div>
        ) : (
          <div className="space-y-6">
            <div>
              <h3 className="mb-3 text-sm font-black">البيانات النظامية</h3>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
                <InputField label="اسم الشركة" value={companyForm.companyName} onChange={(value) => updateCompany("companyName", value)} required />
                <InputField label="الاسم القانوني" value={companyForm.legalName} onChange={(value) => updateCompany("legalName", value)} />
                <InputField label="السجل التجاري" value={companyForm.commercialRegNumber} onChange={(value) => updateCompany("commercialRegNumber", value)} dir="ltr" />
                <InputField label="الرقم الضريبي" value={companyForm.vatNumber} onChange={(value) => updateCompany("vatNumber", value)} dir="ltr" />
              </div>
            </div>
            <div>
              <h3 className="mb-3 text-sm font-black">قنوات التواصل</h3>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                <InputField label="البريد العام" value={companyForm.generalEmail} onChange={(value) => updateCompany("generalEmail", value)} type="email" dir="ltr" />
                <InputField label="البريد التقني" value={companyForm.technicalEmail} onChange={(value) => updateCompany("technicalEmail", value)} type="email" dir="ltr" />
                <InputField label="بريد الفواتير" value={companyForm.billingEmail} onChange={(value) => updateCompany("billingEmail", value)} type="email" dir="ltr" />
                <InputField label="رقم الهاتف" value={companyForm.phone} onChange={(value) => updateCompany("phone", value)} type="tel" dir="ltr" />
                <InputField label="واتساب" value={companyForm.whatsapp} onChange={(value) => updateCompany("whatsapp", value)} type="tel" dir="ltr" />
                <InputField label="الموقع الإلكتروني" value={companyForm.website} onChange={(value) => updateCompany("website", value)} type="url" placeholder="https://" dir="ltr" />
              </div>
            </div>
            <div>
              <h3 className="mb-3 text-sm font-black">الموقع والعنوان</h3>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
                <InputField label="العنوان" value={companyForm.address} onChange={(value) => updateCompany("address", value)} />
                <InputField label="المدينة" value={companyForm.city} onChange={(value) => updateCompany("city", value)} />
                <InputField label="رابط خرائط Google" value={companyForm.googleMapsUrl} onChange={(value) => updateCompany("googleMapsUrl", value)} type="url" placeholder="https://" dir="ltr" />
                <div className="grid grid-cols-2 gap-2">
                  <InputField label="خط العرض" value={companyForm.latitude} onChange={(value) => updateCompany("latitude", value)} dir="ltr" />
                  <InputField label="خط الطول" value={companyForm.longitude} onChange={(value) => updateCompany("longitude", value)} dir="ltr" />
                </div>
              </div>
            </div>
            <div className="rounded-2xl border border-violet-200 bg-violet-50/40 p-4">
              <div className="mb-3">
                <h3 className="text-sm font-black">اتفاقية التسجيل</h3>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">تظهر هذه الاتفاقية لكل مالك جديد، ويُحفظ نصها وإصدارها مع موافقته عند إنشاء الحساب.</p>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <InputField label="رقم الإصدار" value={companyForm.registrationAgreementVersion} onChange={(value) => updateCompany("registrationAgreementVersion", value)} required dir="ltr" placeholder="1.0" />
                <div className="md:col-span-2">
                  <TextAreaField label="نص اتفاقية التسجيل" value={companyForm.registrationAgreementText} onChange={(value) => updateCompany("registrationAgreementText", value)} placeholder="أدخل الشروط التي يجب أن يوافق عليها المالك عند التسجيل..." />
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      <section className="rounded-[1.5rem] border bg-card p-5 shadow-sm md:p-6">
        <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-violet-500/10 p-2.5 text-violet-700"><FileSignature className="h-5 w-5" /></div>
            <div>
              <h2 className="text-lg font-black">الاتفاقيات</h2>
              <p className="text-sm text-muted-foreground">سجل العقود المرتبطة بالمنشآت، مع الشروط والتوقيعات ومراجع المستندات.</p>
            </div>
          </div>
          <button type="button" onClick={openCreateAgreement} className="h-10 rounded-xl bg-primary px-5 text-sm font-black text-primary-foreground transition hover:opacity-90">
            <span className="inline-flex items-center gap-2"><Plus className="h-4 w-4" />إضافة اتفاقية</span>
          </button>
        </div>
        <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_190px_210px]">
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ابحث برقم الاتفاقية أو اسم الطرف..." className="h-10 rounded-xl border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-primary" />
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as AgreementStatus | "all")} className="h-10 rounded-xl border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-primary">
            <option value="all">كل الحالات</option>
            {(Object.keys(statusLabels) as AgreementStatus[]).map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}
          </select>
          <select value={agreementKindFilter} onChange={(event) => setAgreementKindFilter(event.target.value as typeof agreementKindFilter)} className="h-10 rounded-xl border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-primary">
            <option value="all">كل أنواع السجلات</option>
            <option value="commercial">اتفاقيات المنشآت</option>
            <option value="registration">موافقات التسجيل</option>
          </select>
        </div>
        {agreementsQuery.isLoading ? (
          <p className="py-8 text-center text-sm text-muted-foreground">جارٍ تحميل الاتفاقيات...</p>
        ) : agreementsQuery.isError ? (
          <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-center text-sm text-destructive">
            تعذّر تحميل الاتفاقيات. <button type="button" onClick={() => void agreementsQuery.refetch()} className="font-black underline">إعادة المحاولة</button>
          </div>
        ) : visibleAgreements.length === 0 ? (
          <div className="rounded-2xl border border-dashed p-10 text-center">
            <FileSignature className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
            <p className="font-bold">لا توجد اتفاقيات مطابقة</p>
            <p className="mt-1 text-sm text-muted-foreground">أضف أول اتفاقية لتوثيق العلاقة مع منشأة أو مالك.</p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border">
            <div className="overflow-x-auto">
              <table className="min-w-[800px] w-full text-right text-sm">
                <thead className="bg-muted/50 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-bold">رقم الاتفاقية</th>
                    <th className="px-4 py-3 font-bold">المنشأة / الطرف</th>
                    <th className="px-4 py-3 font-bold">النوع</th>
                    <th className="px-4 py-3 font-bold">المدة</th>
                    <th className="px-4 py-3 font-bold">الموافقة</th>
                    <th className="px-4 py-3 font-bold">الحالة</th>
                    <th className="px-4 py-3 font-bold">مستند</th>
                    <th className="px-4 py-3 font-bold"><span className="sr-only">إجراءات</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {visibleAgreements.map((agreement) => {
                    const isRegistration = agreement.agreementType === "registration_acceptance";
                    const canDelete = !isRegistration || agreement.ownerAccountId === null;
                    return (
                    <tr key={agreement.id} className="hover:bg-muted/30">
                      <td className="px-4 py-3 font-black">{agreement.agreementNumber}</td>
                      <td className="px-4 py-3">
                        <p className="font-bold">{agreement.restaurantName || agreement.ownerName || agreement.partyName}</p>
                        <p className={`text-xs ${isRegistration && !agreement.ownerAccountId ? "font-bold text-amber-700" : "text-muted-foreground"}`}>
                          {isRegistration
                            ? agreement.ownerAccountId ? "موافقة تسجيل مرتبطة بحساب مالك" : "تسجيل غير مكتمل — لا يوجد حساب مالك مرتبط"
                            : agreement.partyName}
                        </p>
                      </td>
                      <td className="px-4 py-3">{isRegistration ? "موافقة شروط التسجيل" : agreement.agreementType}</td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">{agreement.startDate} {agreement.endDate ? `— ${agreement.endDate}` : "— مفتوحة"}</td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">{agreement.acceptedAt ? <span>الإصدار {agreement.acceptedTermsVersion ?? "—"}<br />{adminDate(agreement.acceptedAt, undefined, language)}</span> : "—"}</td>
                      <td className="px-4 py-3"><span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-black ${statusClasses[agreement.status]}`}>{statusLabel(agreement)}</span></td>
                      <td className="px-4 py-3">
                        {agreement.documentUrl ? <a href={agreement.documentUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline"><ExternalLink className="h-3.5 w-3.5" />فتح</a> : <span className="text-xs text-muted-foreground">—</span>}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <button type="button" onClick={() => printAgreement(agreement)} className="inline-flex h-8 items-center gap-1 rounded-lg border px-3 text-xs font-bold hover:bg-muted"><Printer className="h-3.5 w-3.5" />طباعة</button>
                          <button type="button" onClick={() => openEditAgreement(agreement)} className="inline-flex h-8 items-center gap-1 rounded-lg border px-3 text-xs font-bold hover:bg-muted"><Pencil className="h-3.5 w-3.5" />تعديل</button>
                          {canDelete && (
                            <button type="button" onClick={() => removeAgreement(agreement)} disabled={deleteAgreement.isPending} className="inline-flex h-8 items-center gap-1 rounded-lg border border-destructive/30 px-3 text-xs font-bold text-destructive hover:bg-destructive/5 disabled:opacity-50"><Trash2 className="h-3.5 w-3.5" />حذف</button>
                          )}
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {showAgreementForm && createPortal(
        <div dir="rtl" className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm md:items-center md:p-5">
          <div role="dialog" aria-modal="true" aria-labelledby="agreement-editor-title" className="flex max-h-[95dvh] w-full min-w-0 max-w-4xl flex-col overflow-hidden rounded-t-[2rem] bg-background shadow-2xl md:rounded-[2rem]">
            <div className="flex shrink-0 items-center gap-3 border-b px-5 py-4">
              <FileSignature className="h-5 w-5 text-primary" />
              <h3 id="agreement-editor-title" className="min-w-0 flex-1 text-base font-black">{editingAgreement ? "تعديل الاتفاقية" : "إضافة اتفاقية"}</h3>
              <button type="button" onClick={() => setShowAgreementForm(false)} className="grid h-9 w-9 place-items-center rounded-full bg-muted hover:bg-muted/80"><X className="h-4 w-4" /></button>
            </div>
            <div className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto p-5">
              <div className="space-y-7">
                {editingAgreement?.acceptedAt && (
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
                    <h4 className="font-black text-sm text-emerald-900">توثيق قبول اتفاقية التسجيل</h4>
                    <p className="mt-1 text-xs leading-5 text-emerald-800">تمت الموافقة على الإصدار {editingAgreement.acceptedTermsVersion ?? "—"} في {adminDateTime(editingAgreement.acceptedAt)}.</p>
                    <div className="mt-3 grid grid-cols-1 gap-2 text-xs text-emerald-900 md:grid-cols-2">
                      <span>عنوان IP: {editingAgreement.acceptedIp ?? "—"}</span>
                      <span className="truncate">المتصفح: {editingAgreement.acceptedUserAgent ?? "—"}</span>
                    </div>
                    {editingAgreement.acceptedTermsText && (
                      <details className="mt-3 rounded-xl bg-background/70 p-3 text-sm">
                        <summary className="cursor-pointer font-bold">عرض النسخة المقبولة من النص</summary>
                        <p className="mt-3 whitespace-pre-wrap leading-7">{editingAgreement.acceptedTermsText}</p>
                      </details>
                    )}
                  </div>
                )}
                <div>
                  <h4 className="mb-3 text-sm font-black">التعريف والارتباط</h4>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {editingAgreement?.agreementType === "registration_acceptance" ? (
                      <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm">
                        <p className="text-xs font-bold text-muted-foreground">الحساب المرتبط</p>
                        <p className="mt-1 font-black">{editingAgreement.ownerName || editingAgreement.partyName}</p>
                        <p className="mt-1 text-xs text-muted-foreground">اتفاقية قبول التسجيل — لا تتطلب منشأة مرتبطة</p>
                      </div>
                    ) : (
                      <label className="space-y-1.5 block">
                        <span className="text-xs font-bold text-muted-foreground">المنشأة المرتبطة<span className="text-destructive mr-1">*</span></span>
                        <select value={agreementForm.restaurantId} required onChange={(event) => updateAgreementForm("restaurantId", event.target.value)} className="h-10 w-full rounded-xl border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-primary">
                          <option value="">اختر منشأة</option>
                          {restaurants.map((restaurant) => <option key={restaurant.id} value={restaurant.id}>{restaurant.name}</option>)}
                        </select>
                      </label>
                    )}
                    <InputField label="رقم الاتفاقية" value={agreementForm.agreementNumber} onChange={(value) => updateAgreementForm("agreementNumber", value)} required />
                    {isEditingRegistration ? (
                      <div className="space-y-1.5">
                        <span className="text-xs font-bold text-muted-foreground">نوع الاتفاقية</span>
                        <div className="flex h-10 items-center rounded-xl border bg-muted/40 px-3 text-sm font-bold">موافقة شروط التسجيل</div>
                      </div>
                    ) : (
                      <InputField label="نوع الاتفاقية" value={agreementForm.agreementType} onChange={(value) => updateAgreementForm("agreementType", value)} required />
                    )}
                    <label className="space-y-1.5 block">
                      <span className="text-xs font-bold text-muted-foreground">الحالة</span>
                      <select value={agreementForm.status} onChange={(event) => updateAgreementForm("status", event.target.value)} className="h-10 w-full rounded-xl border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-primary">
                        {(Object.keys(statusLabels) as AgreementStatus[]).map((status) => (
                          <option key={status} value={status}>
                            {statusOptionLabel(status, editingAgreement?.agreementType === "registration_acceptance")}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>
                <div>
                  <h4 className="mb-3 text-sm font-black">الطرف الآخر والممثل</h4>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                    <InputField label="اسم الطرف الآخر" value={agreementForm.partyName} onChange={(value) => updateAgreementForm("partyName", value)} required />
                    <InputField label="السجل التجاري للطرف" value={agreementForm.partyCommercialRegNumber} onChange={(value) => updateAgreementForm("partyCommercialRegNumber", value)} dir="ltr" />
                    {!isEditingRegistration && (
                      <>
                        <InputField label="الرقم الضريبي للطرف" value={agreementForm.partyVatNumber} onChange={(value) => updateAgreementForm("partyVatNumber", value)} dir="ltr" />
                        <InputField label="اسم الممثل" value={agreementForm.representativeName} onChange={(value) => updateAgreementForm("representativeName", value)} />
                        <InputField label="صفة الممثل" value={agreementForm.representativeTitle} onChange={(value) => updateAgreementForm("representativeTitle", value)} />
                      </>
                    )}
                    <InputField label={isEditingRegistration ? "بريد الشركة" : "بريد الممثل"} value={agreementForm.representativeEmail} onChange={(value) => updateAgreementForm("representativeEmail", value)} type="email" dir="ltr" />
                    <InputField label={isEditingRegistration ? "رقم التواصل" : "هاتف الممثل"} value={agreementForm.representativePhone} onChange={(value) => updateAgreementForm("representativePhone", value)} type="tel" dir="ltr" />
                  </div>
                </div>
                <div>
                  <h4 className="mb-3 text-sm font-black">المدة والقيمة</h4>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
                    <AgreementDateField value={agreementForm.startDate} onChange={(value) => updateAgreementForm("startDate", value)} />
                    {!isEditingRegistration && <InputField label="تاريخ النهاية" value={agreementForm.endDate} onChange={(value) => updateAgreementForm("endDate", value)} type="date" dir="ltr" />}
                    <InputField label="الخطة / الباقة" value={agreementForm.subscriptionPlan} onChange={(value) => updateAgreementForm("subscriptionPlan", value)} />
                    <InputField label={pick(language, `المبلغ (${editingAgreement?.currency ?? defaultCurrency})`, `Amount (${editingAgreement?.currency ?? defaultCurrency})`)} value={agreementForm.amountSar} onChange={(value) => updateAgreementForm("amountSar", value)} type="number" dir="ltr" />
                  </div>
                </div>
                {!isEditingRegistration && (
                <div>
                  <h4 className="mb-3 text-sm font-black">الشروط والملاحظات</h4>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <TextAreaField label="شروط الفوترة" value={agreementForm.billingTerms} onChange={(value) => updateAgreementForm("billingTerms", value)} />
                    <TextAreaField label="شروط التجديد" value={agreementForm.renewalTerms} onChange={(value) => updateAgreementForm("renewalTerms", value)} />
                    <TextAreaField label="شروط الإلغاء" value={agreementForm.cancellationTerms} onChange={(value) => updateAgreementForm("cancellationTerms", value)} />
                    <TextAreaField label="الالتزامات" value={agreementForm.obligations} onChange={(value) => updateAgreementForm("obligations", value)} />
                    <TextAreaField label="ملاحظات داخلية" value={agreementForm.notes} onChange={(value) => updateAgreementForm("notes", value)} />
                  </div>
                </div>
                )}
                <div>
                  <h4 className="mb-3 text-sm font-black">التوقيع والمستند</h4>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
                    <InputField label="رابط المستند" value={agreementForm.documentUrl} onChange={(value) => updateAgreementForm("documentUrl", value)} type="url" placeholder="https://" dir="ltr" />
                    <div className="min-w-0 lg:col-span-2">
                      <AgreementDateField value={agreementForm.signedAt} onChange={(value) => updateAgreementForm("signedAt", value)} withTime />
                    </div>
                    <InputField label="اسم الموقّع" value={agreementForm.signedByName} onChange={(value) => updateAgreementForm("signedByName", value)} />
                    <InputField label="صفة الموقّع" value={agreementForm.signedByTitle} onChange={(value) => updateAgreementForm("signedByTitle", value)} />
                  </div>
                </div>
              </div>
            </div>
            <div className="flex gap-3 border-t p-4">
              <button type="button" onClick={saveAgreement} disabled={isSavingAgreement} className="h-10 flex-1 rounded-xl bg-primary text-sm font-black text-primary-foreground hover:opacity-90 disabled:opacity-60">
                {isSavingAgreement ? "جارٍ الحفظ..." : "حفظ الاتفاقية"}
              </button>
              <button type="button" onClick={() => setShowAgreementForm(false)} className="h-10 rounded-xl border px-5 text-sm font-bold hover:bg-muted">إلغاء</button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}