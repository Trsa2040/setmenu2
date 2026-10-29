import * as React from "react"

import { cn } from "@/lib/utils"
import { numericInputValue } from "@/lib/locale-format"

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, onChange, value, ...props }, ref) => {
    const numeric = type === "number";
    const western = numeric || type === "tel" || props.inputMode === "numeric" || props.inputMode === "decimal";
    return (
      <input
        {...props}
        type={numeric ? "text" : type}
        inputMode={numeric ? "decimal" : props.inputMode}
        lang={western ? "en" : props.lang}
        dir={western ? "ltr" : props.dir}
        value={western && typeof value === "string" ? numericInputValue(value) : value}
        onChange={(event) => {
          if (western) event.target.value = numericInputValue(event.target.value);
          if (numeric) {
            const raw = event.target.value;
            const n = Number(raw);
            const invalid = raw !== "" && (!Number.isFinite(n) ||
              (props.min !== undefined && n < Number(props.min)) ||
              (props.max !== undefined && n > Number(props.max)));
            event.target.setCustomValidity(invalid ? "Please enter a valid number within the allowed range." : "");
          }
          onChange?.(event);
        }}
        className={cn(
          "flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-base shadow-sm transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
          className
        )}
        ref={ref}
      />
    )
  }
)
Input.displayName = "Input"

export { Input }
