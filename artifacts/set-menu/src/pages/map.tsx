import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "./map.css";
import { getListRestaurantsQueryKey, listRestaurants, useListCities, type RestaurantCard } from "@workspace/api-client-react";
import { Coffee, Crosshair, LocateFixed, MapPin, Minus, Plus, RefreshCw, Sparkles, Star, UtensilsCrossed, WifiOff, X } from "lucide-react";
import { useLanguage } from "@/lib/i18n";
import { trackEvent } from "@/lib/analytics";
import { useCurrency } from "@/lib/currency-context";
import { formatCurrencyPrice } from "@/lib/price-currency";
import { normalizeDigits } from "@/lib/billing-format";
import { packageText, visitorText } from "@/lib/visitor-packages";
import { useActivePromotions } from "@/hooks/use-active-promotions";
import {
  activePackage, cuisineKey, filterVenues, mapPromotedIds, mappableVenues, sortByDistance, venueBounds,
  type KindFilter, type LatLng, type MappedVenue,
} from "@/lib/map-filters";

const PAGE = 500;
const SA_VIEW: [number, number] = [23.9, 45.1];

async function fetchAllRestaurants(signal: AbortSignal): Promise<RestaurantCard[]> {
  const all: RestaurantCard[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const page = await listRestaurants({ limit: PAGE, offset }, { signal });
    all.push(...page);
    if (page.length < PAGE) break;
  }
  return [...new Map(all.map(venue => [venue.id, venue])).values()];
}

const ICON_FORK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M7 2v9M4 2v5a3 3 0 0 0 6 0V2M7 11v11M17 2c-2 2-3 5-3 8h3v12"/></svg>';
const ICON_CUP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4 8h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V8zM16 10h2a2 2 0 0 1 0 4h-2"/></svg>';

function safeAvatarUrl(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!/^(\/|https?:\/\/)[^"'<>`\s]+$/.test(trimmed)) return null;
  return trimmed.replace(/&/g, "&amp;");
}

function pinIcon(kind: string, promo: boolean, selected: boolean, badge: string, avatarUrl?: string | null) {
  const cafe = kind === "cafe";
  const cls = ["sm-pin", cafe ? "sm-pin--cafe" : "sm-pin--restaurant", promo ? "sm-pin--promo" : "", selected ? "sm-pin--selected" : ""].join(" ");
  const safeImg = safeAvatarUrl(avatarUrl);
  const inner = safeImg
    ? `<img class="sm-pin__avatar" src="${safeImg}" alt="" loading="lazy" />`
    : `<div class="sm-pin__fallback">${cafe ? ICON_CUP : ICON_FORK}</div>`;
  const html = `<div class="${cls}"><div class="sm-pin__ring">${inner}</div><div class="sm-pin__tip"></div>${promo ? `<span class="sm-pin__badge">${badge}</span>` : ""}</div>`;
  return L.divIcon({
    html,
    className: "",
    iconSize: promo ? [54, 62] : [44, 52],
    iconAnchor: promo ? [27, 56] : [22, 46],
  });
}

type GeoState = { status: "idle" | "loading" | "ok" | "denied" | "unavailable"; pos?: LatLng };

function useOnline() {
  const [on, setOn] = useState(() => typeof navigator === "undefined" ? true : navigator.onLine);
  useEffect(() => {
    const up = () => setOn(true), down = () => setOn(false);
    window.addEventListener("online", up); window.addEventListener("offline", down);
    return () => { window.removeEventListener("online", up); window.removeEventListener("offline", down); };
  }, []);
  return on;
}

export default function MapPage() {
  const { language } = useLanguage();
  const en = language === "en";
  const tr = (ar: string, e: string) => (en ? e : ar);
  const { countries } = useCurrency();
  const online = useOnline();

  const citiesQ = useListCities();
  const venuesQ = useQuery({
    queryKey: [...getListRestaurantsQueryKey({ limit: PAGE }), "map-all-pages"],
    queryFn: ({ signal }) => fetchAllRestaurants(signal),
    staleTime: 10_000,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
  });
  const promos = useActivePromotions();

  const [cityId, setCityId] = useState<number | null>(null);
  const [kind, setKind] = useState<KindFilter>("all");
  const [cuisine, setCuisine] = useState<string | null>(null);
  const [nearest, setNearest] = useState(false);
  const [geo, setGeo] = useState<GeoState>({ status: "idle" });
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const all = useMemo(() => venuesQ.data ?? [], [venuesQ.data]);
  const mapped = useMemo(() => mappableVenues(all), [all]);
  const promoted = useMemo(() => mapPromotedIds(promos.data, promos.today), [promos.data, promos.today]);
  const mapPromoByVenue = useMemo(() => {
    const m = new Map<number, (typeof promos.data)[number]>();
    for (const p of promos.data) {
      if (p.placement === "map" && !m.has(p.restaurantId)) m.set(p.restaurantId, p);
    }
    return m;
  }, [promos.data]);
  const cuisines = useMemo(() => {
    const s = new Map<string, string>();
    for (const v of mapped) { const k = cuisineKey(v); if (k) s.set(k, visitorText(v.cuisineType, v.cuisineTypeEn, language)); }
    return [...s.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [mapped, language]);
  const filtered = useMemo(() => filterVenues(mapped, { cityId, kind, cuisine }), [mapped, cityId, kind, cuisine]);
  const list = useMemo(() => nearest && geo.pos ? sortByDistance(filtered, geo.pos) : filtered.map((v) => ({ ...v, distanceKm: undefined as number | undefined })), [filtered, nearest, geo.pos]);
  const unmappedInScope = useMemo(() => filterVenues(all, { cityId, kind, cuisine }).length - filtered.length, [all, cityId, kind, cuisine, filtered.length]);
  const selected = useMemo(() => list.find((v) => v.id === selectedId) ?? null, [list, selectedId]);

  // ---- Leaflet ----
  const hostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const userRef = useRef<L.CircleMarker | null>(null);

  useEffect(() => {
    if (!hostRef.current || mapRef.current) return;
    const map = L.map(hostRef.current, { zoomControl: false, center: SA_VIEW, zoom: 5, attributionControl: true });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
    }).addTo(map);
    map.attributionControl.setPrefix(false);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(hostRef.current);
    return () => { ro.disconnect(); map.remove(); mapRef.current = null; };
  }, []);

  const fitTo = useCallback((items: MappedVenue[]) => {
    const map = mapRef.current, b = venueBounds(items);
    if (!map || !b) return;
    if (b.south === b.north && b.west === b.east) map.flyTo([b.south, b.west], 15, { duration: 0.8 });
    else map.flyToBounds([[b.south, b.west], [b.north, b.east]], { padding: [48, 48], maxZoom: 15, duration: 0.8 });
  }, []);

  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    layer.clearLayers();
    for (const v of list) {
      const promo = promoted.has(v.id);
      const avatar = v.logoUrl || v.coverImageUrl || activePackage(v)?.imageUrl || null;
      const m = L.marker([v.position.lat, v.position.lng], {
        icon: pinIcon(v.kind, promo, v.id === selectedId, en ? "Ad" : "إعلان", avatar),
        keyboard: true,
        title: visitorText(v.name, v.nameEn, language),
        zIndexOffset: v.id === selectedId ? 1000 : promo ? 200 : 0,
        riseOnHover: true,
      });
      m.on("click", () => {
        setSelectedId(v.id);
        trackEvent("map_venue_selected", { venue_id: v.id, venue_kind: v.kind || "restaurant", promoted: promo, source: "pin" });
      });
      m.addTo(layer);
      const el = m.getElement();
      if (el) {
        el.setAttribute("role", "button");
        el.setAttribute("aria-label", `${visitorText(v.name, v.nameEn, language)} - ${v.kind === "cafe" ? tr("مقهى", "Cafe") : tr("مطعم", "Restaurant")}`);
        el.setAttribute("data-testid", `pin-venue-${v.id}`);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, promoted, selectedId, language]);

  // Fit to the actual venues whenever the city/filters change.
  const fitKey = `${cityId}|${kind}|${cuisine}|${filtered.length}`;
  const lastFit = useRef("");
  useEffect(() => {
    if (!filtered.length || lastFit.current === fitKey) return;
    lastFit.current = fitKey;
    fitTo(filtered);
  }, [fitKey, filtered, fitTo]);

  useEffect(() => { if (selected) mapRef.current?.panTo([selected.position.lat, selected.position.lng], { animate: true }); }, [selected]);
  useEffect(() => { if (selectedId != null && !list.some((v) => v.id === selectedId)) setSelectedId(null); }, [list, selectedId]);

  const locate = () => {
    if (!("geolocation" in navigator)) { setGeo({ status: "unavailable" }); return; }
    setGeo((g) => ({ ...g, status: "loading" }));
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const pos = { lat: p.coords.latitude, lng: p.coords.longitude };
        setGeo({ status: "ok", pos });
        setNearest(true);
        const map = mapRef.current;
        if (map) {
          userRef.current?.remove();
          userRef.current = L.circleMarker([pos.lat, pos.lng], { radius: 8, color: "#fbf8f3", weight: 3, fillColor: "#2b1d14", fillOpacity: 1 }).addTo(map);
          map.flyTo([pos.lat, pos.lng], 13, { duration: 0.8 });
        }
      },
      (err) => setGeo({ status: err.code === err.PERMISSION_DENIED ? "denied" : "unavailable" }),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 },
    );
  };

  const recenter = () => {
    if (geo.pos && (nearest || cityId == null)) { mapRef.current?.flyTo([geo.pos.lat, geo.pos.lng], 13, { duration: 0.8 }); return; }
    if (filtered.length) fitTo(filtered);
    else mapRef.current?.flyTo(SA_VIEW, 5, { duration: 0.8 });
  };

  const cities = citiesQ.data ?? [];
  const cityName = (id: number | null) => { const c = cities.find((x) => x.id === id); return c ? (en ? c.nameEn || c.nameAr : c.nameAr) : ""; };

  const sarPrice = (amount: number, source?: string) => {
    const src = source || "USD";
    if (src === "SAR") return formatCurrencyPrice(amount, 1, "SAR", language);
    const sar = countries.find((c) => c.currencyCode === "SAR")?.rateFromUsd;
    const from = src === "USD" ? 1 : countries.find((c) => c.currencyCode === src)?.rateFromUsd;
    if (!sar || !from) return null;
    return formatCurrencyPrice(amount, sar / from, "SAR", language);
  };

  const loading = venuesQ.isLoading;
  const error = venuesQ.isError;
  const chip = "rounded-full border px-3.5 py-2 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";
  const on = "border-[hsl(22_30%_12%)] bg-[hsl(22_30%_12%)] text-[hsl(40_33%_98%)]";
  const off = "border-border bg-card text-foreground hover:border-primary";

  return (
    <div className="sm-map mx-auto w-full max-w-7xl px-3 pb-8 pt-4 md:px-6" dir={en ? "ltr" : "rtl"} data-testid="page-map">
      <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-primary">{tr("الخريطة", "Map")}</p>
          <h1 className="text-2xl font-extrabold leading-tight md:text-3xl">{tr("اعرف وين تاكل قبل ما تطلع", "See where to eat before you head out")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{tr("المواقع الحقيقية للمطاعم والمقاهي مع باقة فعلية لكل مكان.", "Real venue locations, each with an actual package.")}</p>
        </div>
        <p className="text-sm font-bold tabular-nums text-muted-foreground" data-testid="text-map-count" aria-live="polite">
          {loading ? tr("جارٍ التحميل...", "Loading...") : `${list.length} ${tr("موقع على الخريطة", "on the map")}`}
        </p>
      </header>

      <div className="mb-3 flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="map-city">{tr("المدينة", "City")}</label>
          <select id="map-city" data-testid="select-city" value={cityId ?? ""} onChange={(e) => { setCityId(e.target.value ? Number(e.target.value) : null); setNearest(false); }}
            className="h-10 rounded-full border border-border bg-card px-4 text-sm font-bold">
            <option value="">{tr("كل المدن", "All cities")}</option>
            {cities.filter((c) => c.isActive).map((c) => <option key={c.id} value={c.id}>{en ? c.nameEn || c.nameAr : c.nameAr}</option>)}
          </select>
          <label className="sr-only" htmlFor="map-cuisine">{tr("القسم أو المطبخ", "Section or cuisine")}</label>
          <select id="map-cuisine" data-testid="select-cuisine" value={cuisine ?? ""} onChange={(e) => setCuisine(e.target.value || null)}
            className="h-10 max-w-[12rem] rounded-full border border-border bg-card px-4 text-sm font-bold">
            <option value="">{tr("كل الأقسام", "All sections")}</option>
            {cuisines.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
          <div role="group" aria-label={tr("النوع", "Type")} className="flex gap-1.5">
            {(["all", "restaurant", "cafe"] as const).map((k) => (
              <button key={k} type="button" data-testid={`button-kind-${k}`} aria-pressed={kind === k} onClick={() => setKind(k)} className={`${chip} ${kind === k ? on : off} inline-flex items-center gap-1.5`}>
                {k === "restaurant" && <UtensilsCrossed className="h-3.5 w-3.5" />}{k === "cafe" && <Coffee className="h-3.5 w-3.5" />}
                {k === "all" ? tr("الكل", "All") : k === "restaurant" ? tr("مطاعم", "Restaurants") : tr("مقاهي", "Cafes")}
              </button>
            ))}
          </div>
          <button type="button" data-testid="button-nearest" aria-pressed={nearest}
            onClick={() => { if (geo.pos) setNearest((n) => !n); else locate(); }}
            className={`${chip} ${nearest ? on : off} inline-flex items-center gap-1.5`}>
            <LocateFixed className="h-3.5 w-3.5" />{geo.status === "loading" ? tr("جارٍ تحديد موقعك...", "Locating...") : tr("الأقرب لي", "Nearest")}
          </button>
        </div>
        {(geo.status === "denied" || geo.status === "unavailable") && (
          <div role="status" className="flex items-start justify-between gap-3 rounded-xl border border-primary/30 bg-primary/10 px-4 py-3 text-sm" data-testid="status-geo">
            <span>{geo.status === "denied"
              ? tr("لم يُسمح بالوصول إلى موقعك. فعّل الإذن من إعدادات المتصفح، أو اختر مدينة لتصفح الخريطة.", "Location access was denied. Enable it in browser settings, or pick a city to browse.")
              : tr("تعذر تحديد موقعك الآن. اختر مدينة بدلًا من ذلك.", "Your location is unavailable right now. Pick a city instead.")}</span>
            <button type="button" aria-label={tr("إغلاق", "Dismiss")} onClick={() => setGeo({ status: "idle" })}><X className="h-4 w-4" /></button>
          </div>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-[1fr_340px]">
        <div className="relative isolate h-[62dvh] min-h-[380px] overflow-hidden rounded-2xl border border-border shadow-[0_10px_30px_-18px_hsl(22_30%_12%/.45)] md:h-[70dvh]">
          <div ref={hostRef} className="absolute inset-0" dir="ltr" aria-label={tr("خريطة المطاعم والمقاهي", "Map of restaurants and cafes")} role="region" />

          <div className="absolute end-3 top-3 z-[500] flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-md">
            <button type="button" data-testid="button-zoom-in" aria-label={tr("تكبير", "Zoom in")} onClick={() => mapRef.current?.zoomIn(1, { animate: true })} className="grid h-10 w-10 place-items-center hover:bg-muted"><Plus className="h-4 w-4" /></button>
            <button type="button" data-testid="button-zoom-out" aria-label={tr("تصغير", "Zoom out")} onClick={() => mapRef.current?.zoomOut(1, { animate: true })} className="grid h-10 w-10 place-items-center border-t border-border hover:bg-muted"><Minus className="h-4 w-4" /></button>
            <button type="button" data-testid="button-recenter" aria-label={geo.pos ? tr("إعادة التوسيط على موقعي", "Recenter on me") : tr("إعادة التوسيط على المدينة", "Recenter on city")} onClick={recenter} className="grid h-10 w-10 place-items-center border-t border-border hover:bg-muted"><Crosshair className="h-4 w-4" /></button>
          </div>

          <div className="pointer-events-none absolute bottom-7 start-3 z-[500] flex gap-3 rounded-full bg-card/90 px-3 py-1.5 text-xs font-bold shadow">
            <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-[hsl(28_92%_52%)]" />{tr("مطعم", "Restaurant")}</span>
            <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-[hsl(24_20%_27%)]" />{tr("مقهى", "Cafe")}</span>
          </div>

          {(loading || error || !online || (!loading && !error && list.length === 0)) && (
            <div className="absolute inset-0 z-[450] grid place-items-center bg-[hsl(40_33%_98%/.78)] p-6 text-center backdrop-blur-[2px]">
              {loading ? (
                <div className="w-56 space-y-2" aria-busy="true"><div className="h-3 animate-pulse rounded bg-muted" /><div className="h-3 w-2/3 animate-pulse rounded bg-muted" /></div>
              ) : !online ? (
                <div role="alert" data-testid="status-offline" className="max-w-xs"><WifiOff className="mx-auto mb-2 h-6 w-6 text-primary" />
                  <p className="font-extrabold">{tr("أنت غير متصل", "You are offline")}</p>
                  <p className="text-sm text-muted-foreground">{tr("ستعود الخريطة تلقائيًا عند عودة الاتصال.", "The map will reload when you reconnect.")}</p></div>
              ) : error ? (
                <div role="alert" data-testid="status-error" className="max-w-xs">
                  <p className="font-extrabold">{tr("تعذر تحميل المواقع", "Could not load venues")}</p>
                  <button type="button" data-testid="button-retry" onClick={() => void venuesQ.refetch()} className="mt-3 inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground"><RefreshCw className="h-4 w-4" />{tr("إعادة المحاولة", "Retry")}</button>
                </div>
              ) : (
                <div data-testid="status-empty" className="max-w-sm"><MapPin className="mx-auto mb-2 h-6 w-6 text-primary" />
                  <p className="font-extrabold">{cityId != null ? tr(`لا توجد مواقع محددة في ${cityName(cityId)} بعد`, `No mapped venues in ${cityName(cityId)} yet`) : tr("لا توجد مواقع تطابق اختيارك", "No mapped venues match your filters")}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{unmappedInScope > 0
                    ? tr(`${unmappedInScope} مكان لم يُضف موقعه الدقيق بعد، لذلك لا نعرضه على الخريطة. تجدها في القوائم.`, `${unmappedInScope} venue(s) have no exact location yet, so we do not place them. Find them in the listings.`)
                    : tr("جرّب مدينة أو قسمًا آخر.", "Try another city or section.")}</p></div>
              )}
            </div>
          )}

          {selected && (() => {
            const pkg = activePackage(selected);
            const price = pkg ? sarPrice(Number(pkg.price), pkg.currencyCode) : null;
            const name = visitorText(selected.name, selected.nameEn, language);
            const specialty = visitorText(selected.cuisineType, selected.cuisineTypeEn, language);
            const city = en ? selected.cityNameEn || selected.cityNameAr : selected.cityNameAr;
            const mapAd = mapPromoByVenue.get(selected.id);
            const isPromoted = promoted.has(selected.id);
            const adHeadline = mapAd ? visitorText(mapAd.title ?? "", mapAd.titleEn ?? "", language) : "";
            const bannerUrl = (isPromoted && mapAd?.imageUrl) || selected.coverImageUrl || pkg?.imageUrl || null;
            return (
              <article
                key={selected.id}
                className="sm-sheet-enter fixed inset-x-3 bottom-[calc(64px+env(safe-area-inset-bottom)+10px)] z-[600] max-h-[calc(100dvh-9rem)] overflow-y-auto rounded-2xl border border-border/80 bg-card shadow-[0_20px_48px_-16px_hsl(22_30%_12%/.38)] md:absolute md:inset-x-auto md:bottom-14 md:start-3 md:w-[340px]"
                data-testid={`card-selected-${selected.id}`}
                aria-live="polite"
              >
                {/* Banner header */}
                <div className="relative h-36 w-full overflow-hidden rounded-t-2xl bg-gradient-to-br from-primary/15 via-amber-50 to-muted">
                  {bannerUrl ? (
                    <img src={bannerUrl} alt={name} className="h-full w-full object-cover" />
                  ) : (
                    <div className="grid h-full w-full place-items-center text-primary/40">
                      {selected.kind === "cafe" ? <Coffee className="h-10 w-10" /> : <UtensilsCrossed className="h-10 w-10" />}
                    </div>
                  )}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/45 to-transparent" />

                  {/* Subtle status / offer badge */}
                  <div className="absolute start-3 top-3 flex items-center gap-1.5">
                    {isPromoted ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-[11px] font-extrabold text-primary-foreground shadow-sm">
                        <Sparkles className="h-3 w-3" />
                        {tr("عرض مميز", "Featured ad")}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-background/90 px-2.5 py-1 text-[11px] font-bold text-foreground shadow-sm backdrop-blur-sm">
                        {selected.kind === "cafe" ? tr("مقهى", "Cafe") : tr("مطعم", "Restaurant")}
                      </span>
                    )}
                  </div>

                  {/* Sleek close button */}
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    aria-label={tr("إغلاق", "Close")}
                    data-testid="button-close-card"
                    className="absolute end-3 top-3 grid h-8 w-8 place-items-center rounded-full bg-background/90 text-foreground shadow-sm backdrop-blur-sm transition-colors hover:bg-background"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Card body */}
                <div className="space-y-3 p-4">
                  <div className="flex items-start gap-3">
                    {selected.logoUrl ? (
                      <img src={selected.logoUrl} alt="" className="h-11 w-11 shrink-0 rounded-full border-2 border-background bg-background object-cover shadow-sm" />
                    ) : (
                      <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
                        {selected.kind === "cafe" ? <Coffee className="h-5 w-5" /> : <UtensilsCrossed className="h-5 w-5" />}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <h2 className="truncate text-base font-black leading-snug text-foreground" data-testid="text-venue-name">{name}</h2>
                      <p className="mt-0.5 truncate text-xs font-medium text-muted-foreground">
                        {[specialty, city].filter(Boolean).join(" · ")}
                        {selected.distanceKm != null && (
                          <span className="tabular-nums"> · {normalizeDigits(selected.distanceKm.toFixed(1))} {tr("كم", "km")}</span>
                        )}
                      </p>
                    </div>
                    {selected.ratingCount > 0 && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-extrabold text-amber-800 tabular-nums">
                        <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                        {normalizeDigits(Number(selected.rating).toFixed(1))}
                      </span>
                    )}
                  </div>

                  {isPromoted && adHeadline && (
                    <div className="rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 text-xs font-bold leading-relaxed text-foreground">
                      {adHeadline}
                    </div>
                  )}

                  {pkg ? (
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-muted/40 px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium text-muted-foreground">{tr("باقة متاحة", "Available package")}</p>
                        <p className="truncate text-sm font-bold text-foreground">{packageText(pkg, language).title}</p>
                      </div>
                      <p className="shrink-0 text-sm font-black tabular-nums text-primary" dir="ltr" data-testid="text-package-price">
                        {price ?? tr("غير متاح", "N/A")}
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">{tr("لا توجد باقة نشطة حاليًا", "No active package right now")}</p>
                  )}

                  <Link
                    href={`/restaurant/${selected.id}`}
                    data-testid="link-venue-details"
                    className="flex h-11 w-full items-center justify-center rounded-xl bg-primary text-sm font-black text-primary-foreground shadow-sm transition-opacity hover:opacity-95"
                  >
                    {tr("عرض المنشأة", "View venue")}
                  </Link>
                </div>
              </article>
            );
          })()}
        </div>

        <aside aria-label={tr("قائمة المواقع", "Venue list")} className="max-h-[70dvh] overflow-y-auto rounded-2xl border border-border bg-card">
          {loading ? Array.from({ length: 5 }).map((_, i) => <div key={i} className="m-3 h-14 animate-pulse rounded-xl bg-muted" />)
            : list.length === 0 ? <p className="p-5 text-sm text-muted-foreground">{tr("لا شيء لعرضه هنا.", "Nothing to show here.")}</p>
            : <ul>{list.map((v) => {
              const pkg = activePackage(v);
              const price = pkg ? sarPrice(Number(pkg.price), pkg.currencyCode) : null;
              return (
                <li key={v.id}>
                  <button type="button" onClick={() => {
                    setSelectedId(v.id);
                    trackEvent("map_venue_selected", { venue_id: v.id, venue_kind: v.kind || "restaurant", promoted: promoted.has(v.id), source: "list" });
                  }} data-testid={`button-venue-${v.id}`} aria-current={v.id === selectedId}
                    className={`flex w-full items-center gap-3 border-b border-border px-4 py-3 text-start hover:bg-muted/60 ${v.id === selectedId ? "bg-primary/10" : ""}`}>
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${v.kind === "cafe" ? "bg-[hsl(24_20%_27%)]" : "bg-[hsl(28_92%_52%)]"}`} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-extrabold">{visitorText(v.name, v.nameEn, language)}</span>
                      <span className="block truncate text-xs text-muted-foreground">{en ? v.cityNameEn || v.cityNameAr : v.cityNameAr}{v.distanceKm != null ? ` · ${normalizeDigits(v.distanceKm.toFixed(1))} ${tr("كم", "km")}` : ""}</span>
                    </span>
                    {price && <span className="shrink-0 text-xs font-extrabold tabular-nums" dir="ltr">{price}</span>}
                  </button>
                </li>
              );
            })}</ul>}
        </aside>
      </div>
    </div>
  );
}
