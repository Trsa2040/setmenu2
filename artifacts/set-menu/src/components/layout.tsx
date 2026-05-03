import { Link, useLocation } from "wouter";
import { Store, Heart, ShieldCheck, Search, ArrowRight, Home } from "lucide-react";
import { cn } from "@/lib/utils";

interface LayoutProps {
  children: React.ReactNode;
}

export function Layout({ children }: LayoutProps) {
  const [location] = useLocation();
  const isManagement = location.startsWith("/management");

  const appNavItems = [
    { href: "/", icon: Search, label: "اكتشف" },
    { href: "/favorites", icon: Heart, label: "المفضلة" },
  ];

  const managementNavItems = [
    { href: "/management", icon: Home, label: "الرئيسية" },
    { href: "/management/owner", icon: Store, label: "صاحب المطعم" },
    { href: "/management/admin", icon: ShieldCheck, label: "الإدارة الكبرى" },
  ];

  const navItems = isManagement ? managementNavItems : appNavItems;

  return (
    <div className="min-h-[100dvh] flex flex-col bg-background text-foreground pb-20 md:pb-0 font-sans" dir="rtl">
      {/* Desktop header */}
      <header className="hidden md:flex sticky top-0 z-50 w-full border-b border-border/60 bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75 shadow-sm">
        <div className="container flex h-16 items-center justify-between">
          <Link href={isManagement ? "/management" : "/"} className="flex items-center gap-2.5 group">
            <span className="w-9 h-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center text-sm font-black shadow-sm shadow-primary/25 group-hover:scale-105 transition-transform">
              SM
            </span>
            <span className="font-black text-xl tracking-tight">
              {isManagement ? "إدارة سيت منيو" : "سيت منيو"}
            </span>
          </Link>

          <nav className="flex items-center gap-1">
            {navItems.map((item) => {
              const isActive = location === item.href || (item.href !== "/" && item.href !== "/management" && location.startsWith(item.href));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "text-sm font-bold px-4 py-2 rounded-xl transition-all",
                    isActive
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {isManagement ? (
            <Link href="/" className="text-sm font-bold text-muted-foreground hover:text-primary inline-flex items-center gap-2 px-4 py-2 rounded-xl hover:bg-muted/60 transition-all">
              <ArrowRight className="h-4 w-4" /> فتح التطبيق
            </Link>
          ) : (
            <span className="w-28" aria-hidden="true" />
          )}
        </div>
      </header>

      {/* Mobile header */}
      <header className="md:hidden flex sticky top-0 z-50 w-full h-14 items-center justify-between border-b border-border/60 bg-background/90 backdrop-blur px-4 shadow-sm">
        <Link href={isManagement ? "/management" : "/"} className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-lg bg-primary text-primary-foreground flex items-center justify-center text-xs font-black shadow-sm">SM</span>
          <span className="font-black text-base">{isManagement ? "إدارة سيت منيو" : "سيت منيو"}</span>
        </Link>
        {isManagement ? (
          <Link href="/" className="text-xs font-bold text-muted-foreground hover:text-primary transition-colors">التطبيق</Link>
        ) : (
          <span className="w-10" aria-hidden="true" />
        )}
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto p-4 md:p-8">
        {children}
      </main>

      {/* Mobile bottom nav */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-50 border-t border-border/60 bg-background/95 backdrop-blur flex items-center justify-around h-16 px-2 pb-safe shadow-[0_-4px_20px_rgba(0,0,0,0.06)]">
        {navItems.map((item) => {
          const isActive = location === item.href || (item.href !== "/" && item.href !== "/management" && location.startsWith(item.href));
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center justify-center w-full h-full gap-1 transition-colors",
                isActive ? "text-primary" : "text-muted-foreground hover:text-foreground"
              )}
            >
              <div className={cn("p-1.5 rounded-xl transition-all", isActive ? "bg-primary/10" : "")}>
                <item.icon className="h-5 w-5" strokeWidth={isActive ? 2.5 : 2} />
              </div>
              <span className="text-[10px] font-bold">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
