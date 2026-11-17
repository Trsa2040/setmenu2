import { useState } from "react";
import { getGetOwnerRegistrationAgreementQueryKey, useGetOwnerRegistrationAgreement } from "@workspace/api-client-react";
import { FileText, Loader2, Printer } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/i18n";

export function VendorRegistrationAgreement({ open, onOpenChange }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { language } = useLanguage();
  const en = language === "en";
  const [printError, setPrintError] = useState(false);
  const agreement = useGetOwnerRegistrationAgreement({
    query: { queryKey: getGetOwnerRegistrationAgreementQueryKey(), enabled: open, staleTime: 0, refetchOnWindowFocus: true },
  });

  const printAgreement = () => {
    if (!agreement.data || agreement.isError || agreement.isFetching) return;
    setPrintError(false);
    const printWindow = window.open("", "_blank", "width=850,height=900");
    if (!printWindow) { setPrintError(true); return; }
    printWindow.opener = null;
    const doc = printWindow.document;
    doc.open();
    doc.write('<!doctype html><html><head><meta charset="utf-8"><style>@page{size:A4;margin:18mm}body{font-family:Arial,sans-serif;color:#111;line-height:1.9;max-width:800px;margin:24px auto;padding:0 16px}h1{font-size:22px}p{font-size:12px;color:#555}article{white-space:pre-wrap;overflow-wrap:anywhere;font-size:14px}@media print{body{margin:0;padding:0;max-width:none}}</style></head><body><h1></h1><p></p><article dir="auto"></article></body></html>');
    doc.close();
    doc.documentElement.lang = en ? "en" : "ar";
    doc.documentElement.dir = en ? "ltr" : "rtl";
    doc.title = en ? "Registration agreement" : "اتفاقية التسجيل";
    doc.querySelector("h1")!.textContent = en ? "Registration agreement — Set Menu" : "اتفاقية التسجيل — سيت منيو";
    doc.querySelector("p")!.textContent = `${en ? "Version" : "الإصدار"}: ${agreement.data.version}`;
    doc.querySelector("article")!.textContent = agreement.data.text;
    void doc.fonts.ready.then(() => {
      if (printWindow.closed) return;
      printWindow.focus();
      printWindow.print();
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden rounded-2xl" dir={en ? "ltr" : "rtl"} data-testid="dialog-registration-agreement">
        <DialogHeader className="shrink-0 text-start">
          <DialogTitle className="flex items-center gap-2 pe-6">
            <FileText className="h-5 w-5 text-primary shrink-0" />
            {en ? "Registration agreement" : "اتفاقية التسجيل"}
          </DialogTitle>
          <DialogDescription>
            {en ? "Current published terms, shown in their original language. Viewing does not change your acceptance." : "الشروط المنشورة حاليًا بلغتها الأصلية. الاطلاع عليها لا يغيّر قبولك المسجّل."}
          </DialogDescription>
        </DialogHeader>
        <div className="overflow-y-auto min-h-0 space-y-4">
          {agreement.isPending && <div role="status" className="flex items-center justify-center gap-2 p-8 text-sm"><Loader2 className="h-5 w-5 animate-spin" />{en ? "Loading agreement…" : "جاري تحميل الاتفاقية..."}</div>}
          {agreement.isError ? (
            <div role="alert" className="rounded-xl border border-destructive/30 p-4 space-y-3">
              <p className="text-sm text-destructive">{en ? "Could not load the agreement. Please try again." : "تعذر تحميل الاتفاقية. يرجى المحاولة مجددًا."}</p>
              <Button type="button" variant="outline" onClick={() => void agreement.refetch()} disabled={agreement.isFetching}>{en ? "Retry" : "إعادة المحاولة"}</Button>
            </div>
          ) : agreement.data && (
            <>
              <p className="text-xs text-muted-foreground">{en ? "Version" : "الإصدار"}: <b dir="ltr" data-no-translate>{agreement.data.version}</b></p>
              <div dir="auto" data-no-translate className="whitespace-pre-wrap break-words [overflow-wrap:anywhere] rounded-xl border bg-muted/30 p-4 text-sm leading-8" data-testid="text-registration-agreement">
                {agreement.data.text}
              </div>
            </>
          )}
        </div>
        {printError && <p role="alert" className="text-sm text-destructive">{en ? "Allow pop-ups to open the printable agreement, then try again." : "اسمح بالنوافذ المنبثقة لفتح نسخة الطباعة، ثم حاول مجددًا."}</p>}
        <div className="shrink-0 flex flex-wrap justify-end gap-2 pt-2">
          <Button type="button" onClick={printAgreement} disabled={!agreement.data || agreement.isError || agreement.isFetching} className="gap-2" data-testid="button-print-agreement">
            <Printer className="h-4 w-4" />{en ? "Print agreement" : "طباعة الاتفاقية"}
          </Button>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>{en ? "Close" : "إغلاق"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
