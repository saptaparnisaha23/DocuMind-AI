import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center whitespace-nowrap rounded-xl text-sm sm:text-base font-semibold transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/40 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98]",
  {
    variants: {
      variant: {
        default:
          "bg-[#09090B] hover:bg-[#27272A] dark:bg-white dark:hover:bg-[#E4E4E7] text-white dark:text-black font-semibold shadow-xs border-0",
        destructive:
          "bg-[#DC2626] hover:bg-[#B91C1C] dark:bg-[#F87171] dark:hover:bg-[#EF4444] text-white dark:text-[#000000] border-0",
        outline:
          "border border-[#E2E8F0] dark:border-[#262626] bg-transparent text-[#09090B] dark:text-white hover:bg-[#F4F4F5] dark:hover:bg-[#141414]",
        secondary:
          "bg-[#F4F4F5] dark:bg-[#141414] text-[#09090B] dark:text-white hover:bg-[#E4E4E7] dark:hover:bg-[#262626] border border-[#E2E8F0] dark:border-[#262626]",
        ghost:
          "bg-transparent text-[#52525B] dark:text-[#A1A1AA] hover:text-[#09090B] dark:hover:text-white hover:bg-[#F4F4F5] dark:hover:bg-[#141414]",
        link: "text-[#09090B] dark:text-white underline-offset-4 hover:underline",
        ai: "bg-[#09090B] hover:bg-[#27272A] dark:bg-white dark:hover:bg-[#E4E4E7] text-white dark:text-black font-semibold shadow-xs border-0",
      },
      size: {
        default: "h-9 px-4 py-2 text-sm sm:text-base",
        sm: "h-8 rounded-lg px-3 text-xs sm:text-sm",
        lg: "h-10 rounded-xl px-6 text-base",
        icon: "h-8 w-8 p-0 rounded-lg",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)



export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => {
    return (
      <button
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
