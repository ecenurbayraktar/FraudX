import { motion } from "motion/react";
import { RadioGroup, Slider as SliderPrimitive, Switch as SwitchPrimitive } from "radix-ui";
import { useId, type ComponentProps } from "react";
import { cn } from "@/utils/cn";

interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
  className?: string;
  disabled?: boolean;
}

export function Segmented<T extends string>({ label, value, onChange, options, className, disabled }: SegmentedProps<T>) {
  const id = useId();
  return (
    <RadioGroup.Root
      aria-label={label}
      value={value}
      onValueChange={(next) => onChange(next as T)}
      orientation="horizontal"
      disabled={disabled}
      className={cn("inline-flex max-w-full overflow-x-auto rounded-full border border-line bg-card-2 p-1", className)}
    >
      {options.map((option) => (
        <RadioGroup.Item
          key={option.value}
          value={option.value}
          className={cn(
            "relative h-8 shrink-0 grow rounded-full px-3 text-[13px] font-semibold whitespace-nowrap transition-colors disabled:opacity-60",
            option.value === value ? "text-ink" : "text-ink-2 hover:text-ink",
          )}
        >
          {option.value === value && (
            <motion.span layoutId={id} className="absolute inset-0 rounded-full bg-card shadow-soft ring-1 ring-line" transition={{ type: "spring", stiffness: 420, damping: 36 }} />
          )}
          <span className="relative">{option.label}</span>
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}

export function Switch(props: ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root {...props} className="relative h-7 w-12 shrink-0 rounded-full bg-line-strong transition-colors data-[state=checked]:bg-primary">
      <SwitchPrimitive.Thumb className="block size-5 translate-x-1 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-6" />
    </SwitchPrimitive.Root>
  );
}

export function Slider({ label, ...props }: Omit<ComponentProps<typeof SliderPrimitive.Root>, "value"> & { label: string; value: number[] }) {
  return (
    <SliderPrimitive.Root {...props} className="relative flex h-8 w-full touch-none items-center select-none">
      <SliderPrimitive.Track className="relative h-2 w-full grow rounded-full bg-primary/15">
        <SliderPrimitive.Range className="absolute h-full rounded-full bg-[linear-gradient(90deg,var(--cyan),var(--primary),var(--lavender))]" />
      </SliderPrimitive.Track>
      <SliderPrimitive.Thumb aria-label={label} className="block size-6 rounded-full border-[5px] border-primary bg-white shadow-lift transition-transform hover:scale-110" />
    </SliderPrimitive.Root>
  );
}

export const inputClass =
  "h-11 w-full rounded-[14px] border border-line-strong bg-card px-3.5 text-sm text-ink transition-shadow placeholder:text-ink-3 hover:border-primary/40 focus:border-primary focus:shadow-[0_0_0_4px_color-mix(in_srgb,var(--primary)_16%,transparent)] focus:outline-none disabled:opacity-60";
