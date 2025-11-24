import { cn } from "@/lib/utils";
import * as React from "react";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        "h-9 w-full rounded-md border border-neutral-300 bg-white px-3 text-sm shadow-sm",
        "focus:outline-none focus:ring-2 focus:ring-black/30",
        className
      )}
      {...props}
    />
  )
);
Input.displayName = "Input";
