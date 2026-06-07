import { Link, useLocation } from "wouter";
import { Store, Heart, ShieldCheck, Home, UtensilsCrossed, Coffee, User } from "lucide-react";
import { cn } from "@/lib/utils";

interface LayoutProps {
  children: React.ReactNode;
}

export function Layout({ children }: LayoutProps) {
  const [location] = useLocation();
  const isManagement = location.startsWith("/management");

  const appNavItems = [
    { href: "/", icon: UtensilsCrossed, label: "مطاعم" },
    { href: "/cafes", icon: Coffee, label: "كفيهات" },
    { href: "/favorites", icon: Heart, label: "المفضلة" },
    { href: "/management", icon: User, label: "الإدارة" },
  ];

  const managementNavItems = [
    { href: "/management", icon: Home, label: "الرئيسية" },
    { href: "/management/owner", icon: Store, label: "مطعمي" },
    { href: "/management/admin", icon: ShieldCheck, label: "الإدارة" },
  ];

  const navItems = isManagement ? managementNavItems : appNavItems;

  const isActive = (href: string) =>
    href === "/"
      ? location === "/"
      : href === "/management"
      ? location === "/management"
      : location.startsWith(href);

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[#f8f8f8] text-foreground font-sans" dir="rtl">

      {/* Desktop header */}
      <header className="hidden md:flex sticky top-0 z-50 w-full bg-white border-b border-gray-100 shadow-sm">
        <div className="container flex h-16 items-center justify-between">
          <Link href={isManagement ? "/management" : "/"} className="flex items-center gap-2.5 group">
            <div className="w-9 h-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center text-sm font-black shadow-sm group-hover:scale-105 transition-transform">
              SM
            </div>
            <span className="font-black text-xl tracking-tight">
              {isManagement ? "إدارة سيت منيو" : "سيت منيو"}
            </span>
          </Link>

          <nav className="flex items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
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
                </Link>
              );
            })}
          </nav>

          {isManagement ? (
            <Link href="/" className="text-sm font-bold text-primary border border-primary/30 bg-primary/5 hover:bg-primary/10 inline-flex items-center gap-2 px-4 py-2 rounded-xl transition-all">
              فتح التطبيق
            </Link>
          ) : (
            <span className="w-28" aria-hidden="true" />
          )}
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
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex flex-col items-center justify-center w-full h-full gap-1"
              >
                <div className={cn(
                  "w-11 h-7 flex items-center justify-center rounded-full transition-all",
                  active ? "bg-primary/15" : ""
                )}>
                  <Icon
                    className={cn("h-5 w-5 transition-colors", active ? "text-primary" : "text-gray-400")}
                    strokeWidth={active ? 2.5 : 2}
                  />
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
