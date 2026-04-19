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
      <header className="hidden md:flex sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container flex h-16 items-center justify-between">
          <Link href={isManagement ? "/management" : "/"} className="flex items-center gap-2 text-primary font-bold text-xl">
            <span className="w-8 h-8 rounded-lg bg-primary text-primary-foreground flex items-center justify-center text-sm">SM</span>
            {isManagement ? "موقع إدارة سيت منيو" : "سيت منيو"}
          </Link>
          <nav className="flex items-center gap-6">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "text-sm font-medium transition-colors hover:text-primary",
                  location === item.href ? "text-primary" : "text-muted-foreground"
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          {isManagement ? (
            <Link href="/" className="text-sm text-muted-foreground hover:text-primary inline-flex items-center gap-2">
              <ArrowRight className="h-4 w-4" /> فتح التطبيق
            </Link>
          ) : (
            <span className="w-24" aria-hidden="true" />
          )}
        </div>
      </header>

      <header className="md:hidden flex sticky top-0 z-50 w-full h-14 items-center justify-between border-b bg-background/95 backdrop-blur px-4">
        <Link href={isManagement ? "/management" : "/"} className="flex items-center gap-2 text-primary font-bold text-lg">
          {isManagement ? "إدارة سيت منيو" : "سيت منيو"}
        </Link>
        {isManagement ? (
          <Link href="/" className="text-xs text-muted-foreground hover:text-primary">التطبيق</Link>
        ) : (
          <span className="w-12" aria-hidden="true" />
        )}
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto p-4 md:p-8">
        {children}
      </main>

      <div className="md:hidden fixed bottom-0 left-0 right-0 z-50 border-t bg-background flex items-center justify-around h-16 px-2 pb-safe">
        {navItems.map((item) => {
          const isActive = location === item.href || (item.href !== "/" && location.startsWith(item.href));
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center justify-center w-full h-full space-y-1",
                isActive ? "text-primary" : "text-muted-foreground hover:text-foreground"
              )}
            >
              <item.icon className="h-5 w-5" strokeWidth={isActive ? 2.5 : 2} />
              <span className="text-[10px] font-medium">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
