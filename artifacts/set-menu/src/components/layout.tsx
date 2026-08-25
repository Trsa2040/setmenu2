import { Link, useLocation } from "wouter";
import { Heart, UtensilsCrossed, Coffee, LifeBuoy, LayoutDashboard } from "lucide-react";
import { cn } from "@/lib/utils";
import { useFavorites } from "@/hooks/use-favorites";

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
  const favCount = favorites.length;

  const navItems = [
    { href: "/", icon: UtensilsCrossed, label: "مطاعم" },
    { href: "/cafes", icon: Coffee, label: "كفيهات" },
    { href: "/favorites", icon: Heart, label: "المفضلة" },
    { href: "/contact", icon: LifeBuoy, label: "اتصل بنا" },
  ];

  const isActive = (href: string) =>
    href === "/" ? location === "/" : location.startsWith(href);

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[#f8f8f8] text-foreground font-sans" dir="rtl">

      {/* Desktop header */}
      <header className="hidden md:flex sticky top-0 z-50 w-full bg-white border-b border-gray-100 shadow-sm">
        <div className="container flex h-16 items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="w-9 h-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center text-sm font-black shadow-sm group-hover:scale-105 transition-transform">
              SM
            </div>
            <span className="font-black text-xl tracking-tight">سيت منيو</span>
          </Link>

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
                    "text-sm font-bold px-4 py-2 rounded-xl transition-all flex items-center gap-2",
                    active
                      ? "bg-primary/10 text-primary"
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

          <span className="w-28" aria-hidden="true" />
        </div>
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto pb-24 md:pb-8 md:p-8">
        {children}
      </main>

      {/* Mobile bottom nav */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-white border-t border-gray-100 shadow-[0_-4px_20px_rgba(0,0,0,0.07)]">
        <div className="flex items-center justify-around h-[68px] px-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            const isFav = item.href === "/favorites";
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex flex-col items-center justify-center w-full h-full gap-1"
              >
                <div className={cn(
                  "w-11 h-7 flex items-center justify-center rounded-full transition-all relative",
                  active ? "bg-primary/15" : ""
                )}>
                  <Icon
                    className={cn("h-5 w-5 transition-colors", active ? "text-primary" : "text-gray-400")}
                    strokeWidth={active ? 2.5 : 2}
                  />
                  {isFav && favCount > 0 && (
                    <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-primary text-primary-foreground text-[9px] font-black flex items-center justify-center">
                      {favCount > 9 ? "9+" : favCount}
                    </span>
                  )}
                </div>
                <span className={cn("text-[10px] font-bold transition-colors", active ? "text-primary" : "text-gray-400")}>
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
  const isAdmin = location.startsWith("/admin");

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[#f5f5f7] text-foreground font-sans" dir="rtl">

      {/* Top bar */}
      <header className="sticky top-0 z-50 w-full bg-white border-b border-gray-100 shadow-sm">
        <div className="flex h-16 items-center justify-between px-6 md:px-10">

          {/* Brand */}
          <Link href={isAdmin ? "/admin" : "/vendor"} className="flex items-center gap-2.5 group">
            <div className="w-9 h-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center text-sm font-black shadow-sm group-hover:scale-105 transition-transform">
              SM
            </div>
            <div className="flex flex-col leading-tight">
              <span className="font-black text-base tracking-tight">سيت منيو</span>
              <span className="text-[10px] font-semibold text-muted-foreground leading-none">
                {isAdmin ? "لوحة الإدارة الكبرى" : "لوحة تحكم المنشأة"}
              </span>
            </div>
          </Link>

          {/* Actions */}
          <div className="flex items-center gap-3">
            {isAdmin && (
              <Link
                href="/vendor"
                className="hidden md:inline-flex text-xs font-bold text-muted-foreground border border-border bg-background hover:bg-gray-50 items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all"
              >
                <LayoutDashboard className="h-3.5 w-3.5" />
                لوحة المنشأة
              </Link>
            )}
            <Link
              href="/"
              className="text-sm font-bold text-primary border border-primary/30 bg-primary/5 hover:bg-primary/10 inline-flex items-center gap-2 px-4 py-2 rounded-xl transition-all"
            >
              فتح التطبيق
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
