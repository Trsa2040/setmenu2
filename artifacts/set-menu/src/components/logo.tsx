import { cn } from "@/lib/utils";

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
        style={{ fontFamily: "'Tajawal', sans-serif" }}
        className={cn("flex flex-col items-center justify-center text-center select-none leading-tight", className)}
      >
        <div
          className="flex items-baseline justify-center gap-2"
          dir="rtl"
          style={{ direction: "rtl" }}
          data-no-translate
        >
          <span className="text-[22px] sm:text-[26px] font-black text-[#F59E2D] tracking-normal leading-none">
            سيت منيو
          </span>
          <span className="text-[17px] sm:text-[20px] font-black text-[#3B2414] tracking-tight leading-none" dir="ltr" style={{ direction: "ltr" }}>
            Set Menu
          </span>
        </div>
        {subtitle ? (
          <span className="text-[12px] sm:text-[13px] font-semibold text-[#3B2414]/85 mt-1 leading-tight">
            {subtitle}
          </span>
        ) : (
          <>
            <span
              dir="rtl"
              style={{ direction: "rtl" }}
              className="text-[12px] sm:text-[13px] font-semibold text-[#3B2414]/85 mt-1 leading-tight"
              data-no-translate
            >
              باقاتك وقائمتك.. في مكان واحد
            </span>
            <span
              dir="ltr"
              style={{ direction: "ltr" }}
              data-no-translate
              className="hidden md:block text-[9.5px] font-medium text-[#3B2414]/70 mt-0.5 tracking-normal leading-tight"
            >
              Your Packages &amp; Menu, All in One Place
            </span>
          </>
        )}
      </div>
    );
  }

  if (variant === "invoice") {
    return (
      <div
        data-testid="invoice-brand-logo"
        data-no-translate
        className={cn("flex flex-col items-start justify-center select-none font-sans leading-tight [print-color-adjust:exact] [-webkit-print-color-adjust:exact]", className)}
      >
        <span className="text-3xl font-black text-[#F59E2D] leading-tight">
          سيت منيو
        </span>
        <span className="text-2xl font-extrabold text-[#3B2414] tracking-tight leading-none mt-0.5 mb-1.5" dir="ltr">
          Set Menu
        </span>
        <span className="text-xs font-semibold text-[#3B2414] leading-snug">
          باقاتك وقائمتك.. في مكان واحد
        </span>
        <span className="text-[10px] font-medium text-[#3B2414]/85 mt-0.5 leading-snug" dir="ltr">
          Your Packages &amp; Menu, All in One Place
        </span>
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
