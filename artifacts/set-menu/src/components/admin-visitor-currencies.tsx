import { useEffect } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { Form } from "@/components/ui/form";
import { useLanguage } from "@/lib/i18n";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import {
  type VisitorCurrencySettings,
  useGetVisitorCurrencySettings, useUpdateVisitorCurrencySettings,
  getGetVisitorCurrencySettingsQueryKey, getGetVisitorCurrencyOptionsQueryKey,
} from "@workspace/api-client-react";

export function AdminVisitorCurrencies() {
  const { language } = useLanguage();
  const en = language === "en";
  const { toast } = useToast();
  const client = useQueryClient();
  const query = useGetVisitorCurrencySettings();
  const save = useUpdateVisitorCurrencySettings();
  const form = useForm<VisitorCurrencySettings>({ defaultValues: { selectorVisible: true, currencies: [] } });
  const { fields, append } = useFieldArray({ control: form.control, name: "currencies" });
  useEffect(() => { if (query.data) form.reset(query.data); }, [query.data, form]);
  const label = (ar: string, english: string) => en ? english : ar;
  const inputClass = "w-full min-w-0 rounded-lg border bg-background px-2 py-2 text-sm";
  if (query.isLoading) return <p>{label("جارٍ تحميل إعدادات العملات…", "Loading currency settings…")}</p>;
  if (query.isError) return <div role="alert">
    {label("تعذّر تحميل إعدادات العملات", "Unable to load currency settings")}
    <button type="button" data-testid="button-retry-currency-settings" onClick={() => void query.refetch()} className="mx-2 underline">{label("إعادة المحاولة", "Try again")}</button>
  </div>;
  return (
    <section className="rounded-2xl border p-4 space-y-3" dir={en ? "ltr" : "rtl"} data-testid="admin-visitor-currencies">
      <h3 className="font-black">{label("عملات واجهة الزوار", "Visitor currencies")}</h3>
      <p className="text-xs text-muted-foreground">{label(
        "عند إخفاء أيقونة العملة تُعرض الأسعار بـ SAR. هذه الإعدادات مستقلة عن ظهور الدول ولا تغيّر الأسعار أو الفواتير المحفوظة.",
        "Hiding the currency selector displays prices in SAR. These settings are independent of country visibility and do not change stored prices or invoices.",
      )}</p>
      <Form {...form}>
        <form className="space-y-3" onSubmit={form.handleSubmit(data => {
          if (new Set(data.currencies.map(c => c.code)).size !== data.currencies.length) {
            toast({ variant: "destructive", title: label("رموز العملات يجب ألا تتكرر", "Currency codes must be unique") }); return;
          }
          save.mutate({ data }, {
            onSuccess: saved => {
              client.setQueryData(getGetVisitorCurrencySettingsQueryKey(), saved);
              form.reset(saved);
              void client.invalidateQueries({ queryKey: getGetVisitorCurrencyOptionsQueryKey() });
              toast({ title: label("تم حفظ إعدادات العملات", "Currency settings saved") });
            },
            onError: () => toast({ variant: "destructive", title: label("تعذّر الحفظ، يرجى إعادة المحاولة", "Save failed. Please try again.") }),
          });
        })}>
          <fieldset disabled={save.isPending} className="space-y-3 disabled:opacity-60">
            <label className="flex items-center gap-2 font-bold text-sm">
              <input type="checkbox" data-testid="toggle-visitor-currency-selector" {...form.register("selectorVisible")} />
              {label("إظهار أيقونة العملة للزوار", "Show visitor currency selector")}
            </label>
            <div className="space-y-2">
              {fields.map((field, index) => (
                <div key={field.id} className="grid grid-cols-2 lg:grid-cols-5 gap-2 rounded-xl border p-3" data-testid={`currency-setting-${field.code || index}`}>
                  <label className="text-xs space-y-1">{label("رمز العملة", "Currency code")}
                    <input className={inputClass} dir="ltr" aria-label={label("رمز العملة", "Currency code")} data-testid={`input-currency-code-${index}`}
                      readOnly={!!query.data?.currencies.some(c => c.code === field.code)}
                      {...form.register(`currencies.${index}.code`, { required: true, pattern: /^[A-Z]{3}$/, setValueAs: v => String(v).trim().toUpperCase() })} maxLength={3} required pattern="[A-Z]{3}" />
                  </label>
                  <label className="text-xs space-y-1">{label("الاسم بالعربية", "Arabic name")}
                    <input className={inputClass} dir="rtl" data-testid={`input-currency-name-ar-${index}`} {...form.register(`currencies.${index}.nameAr`, { required: true })} required maxLength={100} />
                  </label>
                  <label className="text-xs space-y-1">{label("الاسم بالإنجليزية", "English name")}
                    <input className={inputClass} dir="ltr" data-testid={`input-currency-name-en-${index}`} {...form.register(`currencies.${index}.nameEn`, { required: true })} required maxLength={100} />
                  </label>
                  <label className="text-xs space-y-1">{label("سعر احتياطي لكل 1 USD", "Fallback rate per 1 USD")}
                    <input className={inputClass} dir="ltr" lang="en" type="number" min="0.000000001" max="1000000000" step="any" required data-testid={`input-currency-rate-${index}`}
                      {...form.register(`currencies.${index}.rateFromUsd`, { valueAsNumber: true, required: true, min: 0.000000001 })} />
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" data-testid={`toggle-currency-enabled-${index}`} {...form.register(`currencies.${index}.enabled`)} />
                    {label("إظهار في القائمة", "Show in selector")}
                  </label>
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">{label("يُستخدم السعر الاحتياطي عند تعذّر جلب سعر التحويل المباشر. احتفظ بـ SAR حتى عند إخفائها من القائمة.", "Fallback rates are used when live exchange rates are unavailable. Keep SAR even if hidden from the selector.")}</p>
            {Object.keys(form.formState.errors).length > 0 && <p role="alert" className="text-sm text-destructive">{label("تحقق من الحقول: رمز من 3 أحرف إنجليزية كبيرة، اسمان، وسعر موجب.", "Check fields: a 3-letter uppercase code, both names and a positive rate are required.")}</p>}
            <div className="flex gap-2">
              <button type="button" data-testid="button-add-visitor-currency" className="rounded-xl border px-4 py-2 text-sm font-bold"
                onClick={() => append({ code: "", nameAr: "", nameEn: "", rateFromUsd: 1, enabled: true })}>{label("إضافة عملة", "Add currency")}</button>
              <button type="submit" data-testid="button-save-visitor-currencies" className="rounded-xl bg-primary text-primary-foreground px-4 py-2 text-sm font-bold">
                {save.isPending ? label("جارٍ الحفظ…", "Saving…") : label("حفظ إعدادات العملات", "Save currency settings")}
              </button>
            </div>
          </fieldset>
        </form>
      </Form>
    </section>
  );
}
