import * as React from "react";
import { cn } from "@/lib/utils";

export function Switch({ checked, onChange, className, ...props }: {
  checked: boolean;
  onChange: (v: boolean) => void;
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onChange">) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn(
        "inline-flex h-6 w-10 flex-shrink-0 items-center rounded-full p-[3px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        checked ? "bg-accent-strong" : "bg-foreground/20",
        className
      )}
      {...props}
    >
      <span className={cn("h-[18px] w-[18px] rounded-full bg-white shadow-sm transition-transform", checked && "translate-x-4")} />
    </button>
  );
}
