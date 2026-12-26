import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/utils/cn";

const button = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap transition-all duration-200 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary:
          "bg-[linear-gradient(110deg,#4f61e6,#6b5fe8_55%,#8257e0)] bg-[length:160%_100%] text-white shadow-[0_10px_24px_-10px_rgb(91_110_240/0.7)] hover:bg-[position:100%_0] hover:-translate-y-px",
        dark: "bg-ink text-bg hover:opacity-90",
        outline: "border border-line-strong bg-card text-ink hover:border-primary/50 hover:bg-card-2",
        ghost: "text-ink-2 hover:bg-card-2 hover:text-ink",
      },
      size: { md: "h-11 px-5 text-sm", sm: "h-9 px-3.5 text-[13px]", icon: "size-11" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

type Props = ComponentProps<"button"> & VariantProps<typeof button> & { asChild?: boolean };

export function Button({ className, variant, size, asChild, ...props }: Props) {
  const Tag = asChild ? Slot.Root : "button";
  return <Tag className={cn(button({ variant, size }), className)} {...(asChild ? {} : { type: "button" as const })} {...props} />;
}
