import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors",
  {
    variants: {
      variant: {
        default: "bg-teal-50 text-teal-700 ring-1 ring-inset ring-teal-600/20",
        success: "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20",
        warning: "bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20",
        danger: "bg-red-50 text-red-700 ring-1 ring-inset ring-red-600/20",
        secondary: "bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-500/20",
        purple: "bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-600/20",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
