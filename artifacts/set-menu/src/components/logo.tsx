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
      className={cn("flex flex-col items-center justify-center text-center select-none py-3", className)}
    >
      <img
        src={`${import.meta.env.BASE_URL}set-menu-logo.png`}
        alt="سيت منيو - Set Menu"
        width={1000}
        height={268}
        draggable={false}
        className="h-[72px] sm:h-[82px] w-auto max-w-full object-contain select-none mix-blend-multiply"
      />
      {subtitle && (
        <span className="text-xs font-bold text-[#3B2414]/80 mt-1.5 leading-tight">
          {subtitle}
        </span>
      )}
    </div>
  );
}
