import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-none text-xs font-bold tracking-[0.16em] uppercase transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
  {
    variants: {
      variant: {
        primary:
          "jiv-shimmer-btn border border-[#31121B] bg-[#461D28] text-[#FFF8ED] font-bold hover:bg-[#682D3D] shadow-md shadow-[#31121B]/20",
        gold: "jiv-shimmer-btn border border-[#F3D3AD]/70 bg-[#F8EDDA] text-[#31121B] font-bold hover:bg-white hover:text-[#461D28] shadow-md shadow-[#31121B]/25",
        ivory:
          "jiv-shimmer-btn border border-[#F3D3AD]/70 bg-[#F8EDDA] text-[#31121B] font-bold hover:bg-white hover:text-[#461D28] shadow-md shadow-[#31121B]/25",
        outline:
          "border border-[#AA8D83] bg-transparent text-[#461D28] font-semibold hover:border-[#461D28] hover:bg-[#F1E4DB]",
        ghost:
          "text-[#2D2020] font-semibold hover:bg-[#F3EADD]",
      },
      size: {
        sm: "h-9 px-4 text-[11px]",
        md: "h-11 px-6 text-xs",
        lg: "h-12 px-8 text-xs",
        xl: "h-14 px-8 text-sm tracking-[0.16em]",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
);
Button.displayName = "Button";
