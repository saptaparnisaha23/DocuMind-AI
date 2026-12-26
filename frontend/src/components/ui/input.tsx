import * as React from "react"
import { cn } from "@/lib/utils"

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-9 w-full rounded-xl border border-[#CBD5E1] dark:border-[#13294B] bg-[#F1F5F9] dark:bg-[#030712] px-3.5 py-2 text-sm sm:text-base text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-sm placeholder:text-[#64748B] dark:placeholder:text-[#64748B] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#1E3A8A]/40 dark:focus-visible:ring-[#1E40AF]/50 focus-visible:border-[#1E3A8A] dark:focus-visible:border-[#1E40AF] disabled:cursor-not-allowed disabled:opacity-50 transition-colors",
          className
        )}

        ref={ref}
        {...props}
      />
    )
  }
)
Input.displayName = "Input"

export { Input }
