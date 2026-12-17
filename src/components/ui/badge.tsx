import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 px-3 py-1 text-[10px] font-bold tracking-[0.18em] uppercase transition-colors",
  {
    variants: {
      variant: {
        heritage:
          "border border-[#F3D3AD]/45 bg-[#461D28] text-[#FFF8ED] font-bold shadow-xs",
        gold: "border border-[#DDB985] bg-[#F8EDDA] text-[#31121B] font-bold shadow-xs",
        subtle:
          "border border-[#E7DED2] bg-[#F3EADD] text-[#461D28] font-bold",
      },
    },
    defaultVariants: {
      variant: "heritage",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant, className }))} {...props} />
  );
}
