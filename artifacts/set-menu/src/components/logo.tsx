import { cn } from "@/lib/utils";
import horizontalLogo from "@/assets/set-menu-logo-horizontal.png";

interface LogoProps {
  variant?: "full" | "header" | "invoice";
  subtitle?: string;
  className?: string;
}

export function Logo({ variant = "full", subtitle, className }: LogoProps) {
  if (variant === "header") {
    return (
      <div
        data-testid="brand-logo"
        className={cn("flex flex-col items-center justify-center text-center select-none leading-none", className)}
      >
        <img
          src={horizontalLogo}
          alt="سيت منيو - Set Menu"
          width={604}
          height={162}
          draggable={false}
          className={cn(
            "w-auto object-contain select-none mix-blend-multiply",
            subtitle ? "h-10 sm:h-11" : "h-12 sm:h-[54px]",
          )}
        />
        {subtitle && (
          <span className="text-[10px] font-bold text-[#3B2414]/80 mt-0.5 leading-tight">
            {subtitle}
          </span>
        )}
      </div>
    );
  }

  if (variant === "invoice") {
    return (
      <div
        data-testid="invoice-brand-logo"
        data-no-translate
        className={cn("flex items-center justify-start select-none [print-color-adjust:exact] [-webkit-print-color-adjust:exact]", className)}
      >
        <img
          src={`${import.meta.env.BASE_URL}set-menu-logo.png`}
          alt="سيت منيو - Set Menu"
          width={1000}
          height={268}
          draggable={false}
          className="h-14 sm:h-16 w-auto object-contain select-none mix-blend-multiply"
        />
      </div>
    );
  }

  return (
    <div
      data-testid="brand-logo"
      data-no-translate
      className={cn("flex flex-col items-center justify-center text-center select-none py-4", className)}
    >
      <span className="text-5xl font-black text-[#F59E2D] tracking-normal leading-tight font-sans">
        سيت منيو
      </span>
      <span className="text-[2.5rem] font-extrabold text-[#3B2414] tracking-tight leading-none mt-0.5 mb-2.5 font-sans" dir="ltr">
        Set Menu
      </span>
      <p className="text-[15px] font-semibold text-[#3B2414] leading-snug">
        باقاتك وقائمتك.. في مكان واحد
      </p>
      <p className="text-xs font-medium text-[#3B2414]/90 tracking-normal mt-0.5" dir="ltr">
        Your Packages &amp; Menu, All in One Place
      </p>
    </div>
  );
}
