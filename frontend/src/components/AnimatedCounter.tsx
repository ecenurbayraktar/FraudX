import { animate, useInView } from "motion/react";
import { useEffect, useRef } from "react";
import { usePreferences } from "@/state/preferences";

/** Counts to the value once visible, then from the previous value on updates. Assistive tech reads the final value. */
export function AnimatedCounter({ value, format, className }: { value: number; format: (value: number) => string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(0);
  const formatter = useRef(format);
  const visible = useInView(ref, { once: true });
  const { reduced } = usePreferences();

  useEffect(() => {
    formatter.current = format;
  });
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const set = (next: number) => {
      shown.current = next;
      node.textContent = formatter.current(next);
    };
    // Off screen (long pages, print) the number must already be right, so only the visible count starts from zero.
    if (!visible) {
      node.textContent = formatter.current(value);
      return;
    }
    if (reduced) return set(value);
    const controls = animate(shown.current, value, { duration: 1.1, ease: [0.16, 1, 0.3, 1], onUpdate: set });
    // Background tabs slow animation frames down. A wrong number must not stay on screen.
    const settle = setTimeout(() => {
      controls.stop();
      set(value);
    }, 1200);
    return () => {
      clearTimeout(settle);
      controls.stop();
    };
  }, [value, visible, reduced]);

  return (
    <span className={className}>
      <span className="sr-only">{format(value)}</span>
      <span aria-hidden ref={ref}>{format(0)}</span>
    </span>
  );
}
