import { useState } from "react";
import { Link } from "wouter";
import { Loader2, Sparkles } from "lucide-react";
import { useRecommendVenues } from "@workspace/api-client-react";
import { useLanguage } from "@/lib/i18n";

type Props = { kind: "restaurant" | "cafe"; cityId?: number; countryId?: number };

export function VenueAssistant(props: Props) {
  const { language } = useLanguage();
  const en = language === "en";
  const [open, setOpen] = useState(false);

  return (
    <section className="rounded-2xl border border-gray-100 bg-white p-3" data-testid="venue-assistant" data-no-translate dir={en ? "ltr" : "rtl"}>
      <button type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)} className="flex w-full items-center gap-2 text-sm font-bold text-primary">
        <Sparkles className="h-4 w-4" />
        {en ? "Help me choose" : "ساعدني أختار"}
      </button>
      {open && <AssistantPanel {...props} />}
    </section>
  );
}

function AssistantPanel({ kind, cityId, countryId }: Props) {
  const { language } = useLanguage();
  const en = language === "en";
  const [query, setQuery] = useState("");
  const recommend = useRecommendVenues();

  return (
    <div className="mt-3 space-y-3">
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!query.trim() || recommend.isPending) return;
          recommend.mutate({ data: { query: query.trim(), kind, language: en ? "en" : "ar", cityId, countryId } });
        }}
      >
        <input
          value={query}
          maxLength={300}
          onChange={(event) => setQuery(event.target.value)}
          aria-label={en ? "What are you looking for?" : "ماذا تبحث عنه؟"}
          placeholder={en ? "e.g. a light family breakfast" : "مثال: فطور خفيف للعائلة"}
          className="h-10 min-w-0 flex-1 rounded-full bg-gray-100 px-4 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
        />
        <button type="submit" disabled={!query.trim() || recommend.isPending} className="flex h-10 items-center rounded-full bg-primary px-4 text-sm font-bold text-primary-foreground disabled:opacity-50">
          {recommend.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-label={en ? "Searching" : "جاري البحث"} /> : en ? "Suggest" : "اقترح"}
        </button>
      </form>
      <div aria-live="polite" className="space-y-2">
        {recommend.isError && <p className="text-sm text-destructive">{en ? "Could not get suggestions. Try again later." : "تعذر جلب الاقتراحات، حاول لاحقاً."}</p>}
        {recommend.data && !recommend.isPending && (
          <>
            <p className="text-sm">{recommend.data.message}</p>
            {recommend.data.picks.map((pick) => (
              <Link key={pick.id} href={`/restaurant/${pick.id}`} className="block rounded-xl border p-3 hover:border-primary">
                <span className="block text-sm font-bold"><bdi>{pick.name}</bdi></span>
                <span className="block text-xs text-muted-foreground">{pick.reason}</span>
              </Link>
            ))}
            <p className="text-[11px] text-muted-foreground">{en ? "AI suggestions. Check details on the venue page." : "اقتراحات بالذكاء الاصطناعي، تأكد من التفاصيل في صفحة المنشأة."}</p>
          </>
        )}
      </div>
    </div>
  );
}
