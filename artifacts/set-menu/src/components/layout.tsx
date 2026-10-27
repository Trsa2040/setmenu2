import { Link, useLocation } from "wouter";
import { Heart, UtensilsCrossed, Coffee, LifeBuoy, LayoutDashboard, Building2, ChevronDown, Home } from "lucide-react";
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
  const showVisitorPreferences = location === "/";

  const navItems = [
    { href: "/", icon: UtensilsCrossed, label: t("مطاعم") },
    { href: "/cafes", icon: Coffee, label: t("كفيهات") },
    { href: "/favorites", icon: Heart, label: t("المفضلة") },
    { href: "/contact", icon: LifeBuoy, label: t("اتصل بنا") },
  ];

  const isActive = (href: string) =>
    href === "/" ? location === "/" : location.startsWith(href);

  return (
    <div className="relative min-h-[100dvh] flex flex-col bg-[#f8f8f8] text-foreground font-sans" dir={direction}>
      {showVisitorPreferences && (
        <header data-testid="mobile-visitor-header" className="flex min-w-0 items-center justify-between gap-3 bg-white px-3 py-3 lg:hidden">
          <Link href="/" className="flex min-w-0 items-center gap-2 font-black">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-sm text-primary-foreground">SM</span>
            <span className="truncate">{t("سيت منيو")}</span>
          </Link>
          <div className="flex shrink-0 items-center gap-2">
            <LanguageToggle compact className="h-11 min-w-11 px-2" />
            <CurrencySwitcher compact className="[&_summary]:h-11 [&_summary]:min-w-11 [&_summary]:px-2" />
          </div>
        </header>
      )}

      {/* Desktop header */}
      <header className="hidden lg:flex sticky top-0 z-50 w-full bg-white border-b border-gray-100 shadow-sm">
        <div className="container flex min-w-0 h-16 items-center justify-between gap-4 px-4">
          <details className="relative group">
            <summary
              className="list-none appearance-none cursor-pointer flex items-center gap-2.5 rounded-xl [&::-webkit-details-marker]:hidden [&::marker]:hidden"
              aria-label={t("روابط الإدارة")}
            >
              <div className="w-9 h-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center text-sm font-black shadow-sm group-hover:scale-105 transition-transform">
                SM
              </div>
              <span className="font-black text-xl tracking-tight">{t("سيت منيو")}</span>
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

          <nav aria-label="التنقل الرئيسي" className="flex items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              const isFav = item.href === "/favorites";
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "text-sm font-bold px-3 py-2 rounded-xl transition-all flex items-center gap-2 whitespace-nowrap",
                     active
                       ? "text-primary"
                      : "text-muted-foreground hover:text-foreground hover:bg-gray-100"
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                  {isFav && favCount > 0 && (
                    <span className="w-5 h-5 rounded-full bg-primary text-primary-foreground text-[10px] font-black flex items-center justify-center">
                      {favCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          {showVisitorPreferences && <div className="flex items-center gap-2">
            <CurrencySwitcher />
            <LanguageToggle />
          </div>}
        </div>
      </header>

      <main className="flex-1 min-w-0 w-full max-w-7xl mx-auto pb-24 lg:pb-8 md:px-8 md:pt-8">
        {children}
      </main>

      {/* Mobile bottom nav */}
      <nav aria-label={t("التنقل الرئيسي")} className="lg:hidden fixed bottom-0 left-0 right-0 z-50 bg-white border-t border-gray-100 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_rgba(0,0,0,0.07)]">
        <div className="flex items-center justify-around h-[68px] px-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            const isFav = item.href === "/favorites";
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex min-w-0 flex-1 flex-col items-center justify-center h-full gap-1 px-1"
              >
                <div className={cn(
                  "w-11 h-7 flex items-center justify-center rounded-full transition-all relative",
                   ""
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
                <span className={cn("max-w-full text-center text-[10px] min-[390px]:text-[11px] leading-tight break-words transition-colors", active ? "font-black text-primary" : "font-bold text-gray-600")}>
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
