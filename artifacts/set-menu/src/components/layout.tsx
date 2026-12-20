import { Link, useLocation } from "wouter";
import { Heart, UtensilsCrossed, Coffee, LifeBuoy, LayoutDashboard, Building2, ChevronDown, Home, MapPin } from "lucide-react";
import { cn } from "@/lib/utils";
import { useFavorites } from "@/hooks/use-favorites";
import { LanguageToggle, useLanguage } from "@/lib/i18n";
import { CurrencySwitcher } from "@/lib/currency";
import { Logo } from "@/components/logo";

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
  const { language, direction, t } = useLanguage();
  const favCount = favorites.length;
  const showVisitorPreferences = location === "/" || location === "/cafes";
  const showMapButton = ["/", "/cafes", "/favorites"].includes(location);

  const navItems = [
    { href: "/", icon: UtensilsCrossed, label: t("مطاعم") },
    { href: "/cafes", icon: Coffee, label: t("كفيهات") },
    { href: "/favorites", icon: Heart, label: t("المفضلة") },
    { href: "/contact", icon: LifeBuoy, label: t("اتصل بنا") },
  ];

  const mobileNavItems = [
    { href: "/", icon: UtensilsCrossed, label: t("مطاعم"), isCenterMap: false },
    { href: "/map", icon: MapPin, label: direction === "rtl" ? "الخريطة" : "Map", isCenterMap: true },
    { href: "/cafes", icon: Coffee, label: t("كفيهات"), isCenterMap: false },
  ];

  const isActive = (href: string) =>
    href === "/" ? location === "/" : location.startsWith(href);

  return (
    <div data-testid="visitor-layout" className="relative min-h-[100dvh] flex flex-col bg-[#f8f8f8] text-foreground font-sans" dir={direction}>
      {/* Desktop header */}
      <header className="hidden md:flex sticky top-0 z-50 w-full bg-white border-b border-[#3B2414]/10 shadow-sm">
        <div
          style={{ direction: "rtl" }}
          className="w-full grid h-16 grid-cols-[1fr_auto_1fr] items-center px-4 lg:px-6"
        >
          <details className="relative group justify-self-start">
            <summary
              className="list-none appearance-none cursor-pointer flex items-center gap-3.5 rounded-xl focus:outline-none [&::-webkit-details-marker]:hidden [&::marker]:hidden"
              aria-label={t("روابط الإدارة")}
            >
              <Logo variant="header" />
              <span
                className="flex items-center justify-center w-7 h-7 rounded-full text-[#3B2414] bg-[#3B2414]/5 group-hover:bg-[#F59E2D]/15 transition-all duration-200 group-open:rotate-180 shrink-0"
                aria-hidden="true"
              >
                <ChevronDown className="h-4 w-4" />
              </span>
            </summary>
            <div style={{ direction }} className="absolute right-0 top-full z-[90] mt-2 w-56 rounded-2xl border border-gray-100 bg-white p-2 shadow-xl">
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

          <nav aria-label="التنقل الرئيسي" style={{ direction }} className="flex items-center gap-1 justify-self-center">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              const isFav = item.href === "/favorites";
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "relative text-sm font-bold px-4 py-2 rounded-xl transition-all flex items-center gap-2 whitespace-nowrap",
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

          <div className="flex items-center justify-end gap-2 justify-self-end">
            {showVisitorPreferences && <>
              <CurrencySwitcher />
              <LanguageToggle />
            </>}
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto pb-24 md:pb-8 md:p-8">
        {children}
      </main>
      {showMapButton && <Link href="/map" data-testid="link-visitor-map"
        className="hidden md:flex fixed bottom-6 right-4 z-30 h-11 min-w-[104px] items-center justify-center gap-2 rounded-full border border-primary/35 bg-white px-4 text-sm font-bold text-primary shadow-lg shadow-black/10 hover:bg-primary/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
        <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />{direction === "rtl" ? "الخريطة" : "Map"}
      </Link>}

      {/* Mobile bottom nav */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-white border-t border-gray-100 shadow-[0_-4px_20px_rgba(0,0,0,0.07)]">
        <div data-testid="visitor-mobile-bottom-nav" className="grid grid-cols-3 items-center h-[64px] px-2">
          {mobileNavItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                data-testid={item.isCenterMap ? "link-visitor-map-mobile" : undefined}
                className="flex flex-col items-center justify-center w-full h-full gap-1"
              >
                <div className={cn(
                  "flex items-center justify-center rounded-full transition-all relative",
                  item.isCenterMap
                    ? cn(
                        "w-11 h-8",
                        active
                          ? "bg-primary text-primary-foreground shadow-md shadow-primary/25"
                          : "bg-primary/10 text-primary",
                      )
                    : "w-11 h-7",
                )}>
                  <Icon
                    className={cn(
                      "h-5 w-5 transition-colors",
                      item.isCenterMap
                        ? (active ? "text-primary-foreground" : "text-primary")
                        : (active ? "text-primary" : "text-gray-600"),
                    )}
                    strokeWidth={active ? 2.5 : 2}
                  />
                </div>
                <span className={cn(
                  "text-[10px] min-[390px]:text-[11px] transition-colors",
                  active || item.isCenterMap ? "font-black text-primary" : "font-bold text-gray-600",
                )}>
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>
      </div>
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

      {/* Top bar — keep brand logo pinned on the right in both Arabic and English */}
      <header className="sticky top-0 z-50 w-full bg-white border-b border-[#3B2414]/10 shadow-sm">
        <div
          style={{ direction: "rtl" }}
          className="flex min-h-16 py-2 items-center justify-between px-4 sm:px-6 md:px-10"
        >

          {/* Brand */}
          <Link href={isAdmin ? "/admin" : "/vendor"} className="flex items-center gap-2.5 group shrink-0">
            <Logo
              variant="header"
              subtitle={isAdmin ? t("لوحة الإدارة الكبرى") : t("لوحة تحكم المنشأة")}
            />
          </Link>

          {/* Actions */}
          <div style={{ direction }} className="flex items-center gap-3">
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
