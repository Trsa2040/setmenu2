import { Link, useLocation } from "wouter";
import { Heart, UtensilsCrossed, Coffee, LifeBuoy, LayoutDashboard, Building2, ChevronDown, Home, MapPin } from "lucide-react";
import { cn } from "@/lib/utils";
import { useFavorites } from "@/hooks/use-favorites";
import { LanguageToggle, useLanguage } from "@/lib/i18n";
import { CurrencySwitcher } from "@/lib/currency";

interface LayoutProps {
  children: React.ReactNode;
}

/* ─────────────────────────────────────────────
   Visitor Layout — mobile-first, bottom nav
   Routes: /, /cafes, /restaurant/:id, /favorites
───────────────────────────────────────────── */
export function VisitorLayout({ children }: LayoutProps) {
  const [location] = useLocation();
  const { favorites } = useFavorites();
  const { direction, t } = useLanguage();
  const favCount = favorites.length;
  const showVisitorPreferences = ["/", "/cafes", "/favorites", "/contact", "/map"].includes(location);

  const navItems = [
    { href: "/", icon: UtensilsCrossed, label: t("مطاعم") },
    { href: "/cafes", icon: Coffee, label: t("كفيهات") },
    { href: "/favorites", icon: Heart, label: t("المفضلة") },
    { href: "/contact", icon: LifeBuoy, label: t("اتصل بنا") },
  ];

  const isActive = (href: string) =>
    href === "/" ? location === "/" : location.startsWith(href);

  return (
    <div data-testid="visitor-layout" data-visitor-shell className="relative min-h-[100dvh] flex flex-col bg-[#f8f8f8] text-foreground font-sans" dir={direction}>
      {/* One shared header; venue details retain the existing desktop-only shell. */}
      <header data-testid="visitor-header" className={cn("sticky top-0 z-50 w-full bg-white border-b border-gray-100 shadow-sm", showVisitorPreferences ? "flex" : "hidden md:flex")}>
        <div data-testid="visitor-header-inner" className="w-full max-w-7xl mx-auto grid h-16 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 px-4 lg:gap-6 lg:px-6">
          <details data-testid="visitor-brand" className="relative group shrink-0">
            <summary
              className="list-none appearance-none cursor-pointer flex items-center gap-2.5 rounded-xl [&::-webkit-details-marker]:hidden [&::marker]:hidden"
              aria-label={t("روابط الإدارة")}
            >
              <div className="w-9 h-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center text-sm font-black shadow-sm group-hover:scale-105 transition-transform">
                SM
              </div>
              <span className="font-black text-lg lg:text-xl tracking-tight whitespace-nowrap md:hidden lg:inline">{t("سيت منيو")}</span>
              <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform group-open:rotate-180" />
            </summary>
            <div className="absolute start-0 top-full z-[90] mt-2 w-56 rounded-2xl border border-gray-100 bg-white p-2 shadow-xl">
              <Link
                href="/"
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-bold text-foreground hover:bg-gray-50"
              >
                <Home className="h-4 w-4 text-muted-foreground" />
                {t("الصفحة الرئيسية")}
              </Link>
              <Link
                href="/admin"
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-bold text-foreground hover:bg-gray-50"
              >
                <LayoutDashboard className="h-4 w-4 text-muted-foreground" />
                {t("الإدارة الكبرى")}
              </Link>
              <Link
                href="/vendor"
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-bold text-foreground hover:bg-gray-50"
              >
                <Building2 className="h-4 w-4 text-muted-foreground" />
                {t("إدارة المنشأة")}
              </Link>
            </div>
          </details>

          <nav aria-label={t("التنقل الرئيسي")} data-testid="visitor-desktop-nav" className="hidden md:grid grid-cols-4 items-center gap-1 justify-self-center">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              const isFav = item.href === "/favorites";
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative h-10 min-w-[5rem] lg:min-w-[7rem] whitespace-nowrap border border-transparent text-sm font-bold px-2 lg:px-4 py-2 rounded-xl transition-colors flex items-center justify-center gap-2",
                     active
                       ? "text-primary"
                      : "text-muted-foreground hover:text-foreground hover:bg-gray-100"
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                  {isFav && favCount > 0 && (
                    <span dir="ltr" className="absolute -top-1 -end-1 min-w-5 h-5 px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-black tabular-nums flex items-center justify-center">
                      {favCount > 99 ? "99+" : favCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          <div data-testid="visitor-header-controls" className="col-start-3 flex w-28 shrink-0 items-center justify-end gap-1 lg:gap-2">
            {showVisitorPreferences && <>
              <CurrencySwitcher compact className="w-14 shrink-0" />
              <LanguageToggle compact className="w-12 shrink-0" />
            </>}
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto pb-24 md:pb-8 md:p-8">
        {children}
      </main>
      {showVisitorPreferences && location !== "/map" && <Link href="/map" data-testid="link-visitor-map"
        className="fixed bottom-24 start-4 z-30 flex h-11 items-center gap-2 rounded-full border border-primary/25 bg-white px-4 text-sm font-bold text-primary shadow-md hover:bg-primary/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary md:bottom-6">
        <MapPin className="h-4 w-4" aria-hidden="true" />{direction === "rtl" ? "الخريطة" : "Map"}
      </Link>}

      {/* Mobile bottom nav */}
      <nav data-testid="visitor-mobile-nav" aria-label={t("التنقل الرئيسي")} className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-white border-t border-gray-100 shadow-[0_-4px_20px_rgba(0,0,0,0.07)]">
        <div className="flex items-center justify-around h-[68px] px-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            const isFav = item.href === "/favorites";
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                data-testid={`mobile-tab-${item.href === "/" ? "restaurants" : item.href.slice(1)}`}
                className="flex flex-col items-center justify-center w-full min-w-0 h-full gap-1 rounded-xl border-0 bg-transparent shadow-none outline-none [-webkit-tap-highlight-color:transparent] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/70"
              >
                <div className={cn(
                  "w-11 h-7 flex items-center justify-center rounded-full transition-colors relative",
                  active && "bg-primary/10"
                )}>
                  <Icon
                    className={cn("h-5 w-5 transition-colors", active ? "text-primary" : "text-gray-600")}
                    strokeWidth={active ? 2.5 : 2}
                  />
                  {isFav && favCount > 0 && (
                    <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-primary text-primary-foreground text-[9px] font-black flex items-center justify-center">
                      {favCount > 9 ? "9+" : favCount}
                    </span>
                  )}
                </div>
                <span className={cn("text-[10px] min-[390px]:text-[11px] font-bold transition-colors", active ? "text-primary" : "text-gray-600")}>
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

/* ─────────────────────────────────────────────
   Dashboard Layout — desktop-optimized, no bottom nav
   Routes: /vendor/*, /admin
───────────────────────────────────────────── */
export function DashboardLayout({ children }: LayoutProps) {
  const [location] = useLocation();
  const { direction, t } = useLanguage();
  const isAdmin = location.startsWith("/admin");

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[#f5f5f7] text-foreground font-sans" dir={direction}>

      {/* Top bar */}
      <header className="sticky top-0 z-50 w-full bg-white border-b border-gray-100 shadow-sm">
        <div className="flex h-16 items-center justify-between px-6 md:px-10">

          {/* Brand */}
          <Link href={isAdmin ? "/admin" : "/vendor"} className="flex items-center gap-2.5 group">
            <div className="w-9 h-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center text-sm font-black shadow-sm group-hover:scale-105 transition-transform">
              SM
            </div>
            <div className="flex flex-col leading-tight">
              <span className="font-black text-base tracking-tight">{t("سيت منيو")}</span>
              <span className="text-[10px] font-semibold text-muted-foreground leading-none">
                {isAdmin ? t("لوحة الإدارة الكبرى") : t("لوحة تحكم المنشأة")}
              </span>
            </div>
          </Link>

          {/* Actions */}
          <div className="flex items-center gap-3">
            <LanguageToggle />
            {isAdmin && (
              <Link
                href="/vendor"
                className="hidden md:inline-flex text-xs font-bold text-muted-foreground border border-border bg-background hover:bg-gray-50 items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all"
              >
                <LayoutDashboard className="h-3.5 w-3.5" />
                {t("لوحة المنشأة")}
              </Link>
            )}
            <Link
              href="/"
              className="text-sm font-bold text-primary border border-primary/30 bg-primary/5 hover:bg-primary/10 inline-flex items-center gap-2 px-4 py-2 rounded-xl transition-all"
            >
              {t("فتح التطبيق")}
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full">
        {children}
      </main>
    </div>
  );
}

/** @deprecated Use VisitorLayout or DashboardLayout directly */
export function Layout({ children }: LayoutProps) {
  return <VisitorLayout>{children}</VisitorLayout>;
}
