import { Loader2, Sparkles } from "lucide-react";
import { useSuggestPackageText, type PackageText } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/lib/i18n";

/** Fills the form only; the owner reviews and saves as usual. */
export function PackageTextSuggest({ value, onSuggest }: { value: PackageText; onSuggest: (next: PackageText) => void }) {
  const { language } = useLanguage();
  const en = language === "en";
  const { toast } = useToast();
  const suggest = useSuggestPackageText();
  const empty = !Object.values(value).some((text) => text.trim());

  return (
    <Button
      type="button"
      variant="outline"
      data-no-translate
      disabled={empty || suggest.isPending}
      className="w-full rounded-xl h-9 text-xs font-bold gap-1.5"
      onClick={() => suggest.mutate({ data: value }, {
        onSuccess: (next) => {
          onSuggest({
            title: next.title || value.title, titleEn: next.titleEn || value.titleEn,
            ingredients: next.ingredients || value.ingredients, ingredientsEn: next.ingredientsEn || value.ingredientsEn,
          });
          toast({ title: en ? "Review the text, then save" : "راجع النص ثم احفظ" });
        },
        onError: () => toast({ variant: "destructive", title: en ? "Suggestion unavailable. Try later." : "تعذر الاقتراح، حاول لاحقاً" }),
      })}
    >
      {suggest.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
      {en ? "Translate & polish with AI" : "ترجمة وتحسين بالذكاء الاصطناعي"}
    </Button>
  );
}
