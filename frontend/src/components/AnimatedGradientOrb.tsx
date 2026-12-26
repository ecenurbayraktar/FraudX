import { useId } from "react";
import { cn } from "@/utils/cn";

/** Decorative glass sphere with an orbiting ribbon. The ring is split so it passes behind and in front. */
export function AnimatedGradientOrb({ className }: { className?: string }) {
  const id = useId();
  const ribbon = (half: "back" | "front") =>
    Array.from({ length: 9 }, (_, i) => (
      <path
        key={i}
        d={half === "back" ? `M ${22 - i * 1.6} 150 A ${128 + i * 1.6} ${40 + i * 1.5} 0 0 1 ${278 + i * 1.6} 150` : `M ${22 - i * 1.6} 150 A ${128 + i * 1.6} ${40 + i * 1.5} 0 0 0 ${278 + i * 1.6} 150`}
        fill="none"
        stroke={`url(#${id}-ribbon)`}
        strokeWidth={2.4}
        strokeOpacity={(half === "back" ? 0.42 : 0.9) - i * 0.055}
      />
    ));
  return (
    <div aria-hidden className={cn("pointer-events-none relative aspect-square", className)}>
      <div className="anim-breathe absolute inset-[12%] rounded-full bg-[radial-gradient(circle,#a78bfa,transparent_68%)] blur-2xl" />
      <div className="anim-float absolute inset-0">
        <svg viewBox="0 0 300 300" className="size-full overflow-visible">
          <defs>
            <radialGradient id={`${id}-body`} cx="0.36" cy="0.28" r="0.82">
              <stop offset="0" stopColor="#ffffff" />
              <stop offset="0.2" stopColor="#cfe9ff" />
              <stop offset="0.46" stopColor="#8f9cfb" />
              <stop offset="0.74" stopColor="#8b6cf0" />
              <stop offset="1" stopColor="#5a4fd0" />
            </radialGradient>
            <radialGradient id={`${id}-warm`} cx="0.76" cy="0.74" r="0.5">
              <stop offset="0" stopColor="#ffb0c4" stopOpacity="0.95" />
              <stop offset="1" stopColor="#f16b86" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={`${id}-cool`} cx="0.2" cy="0.7" r="0.45">
              <stop offset="0" stopColor="#67d9e8" stopOpacity="0.95" />
              <stop offset="1" stopColor="#67d9e8" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${id}-ribbon`}>
              <stop offset="0" stopColor="#67d9e8" />
              <stop offset="0.35" stopColor="#ffffff" />
              <stop offset="0.65" stopColor="#c4b5fd" />
              <stop offset="1" stopColor="#f16b86" />
            </linearGradient>
            <filter id={`${id}-soft`} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="7" /></filter>
            <clipPath id={`${id}-clip`}><circle cx="150" cy="150" r="88" /></clipPath>
          </defs>
          <g transform="rotate(-20 150 150)">{ribbon("back")}</g>
          <circle cx="150" cy="150" r="88" fill={`url(#${id}-body)`} />
          <g clipPath={`url(#${id}-clip)`}>
            <g className="anim-drift" style={{ transformOrigin: "150px 150px" }}>
              <circle cx="150" cy="150" r="88" fill={`url(#${id}-warm)`} />
              <circle cx="150" cy="150" r="88" fill={`url(#${id}-cool)`} />
            </g>
            <ellipse cx="150" cy="232" rx="66" ry="17" fill="#ffffff" opacity="0.35" filter={`url(#${id}-soft)`} />
          </g>
          <circle cx="150" cy="150" r="86.5" fill="none" stroke="#fff" strokeOpacity="0.45" strokeWidth="2" />
          <ellipse cx="116" cy="101" rx="27" ry="13" transform="rotate(-38 116 101)" fill="#fff" opacity="0.8" filter={`url(#${id}-soft)`} />
          <g transform="rotate(-20 150 150)">{ribbon("front")}</g>
          <circle cx="262" cy="70" r="13" fill={`url(#${id}-body)`} />
          <circle cx="42" cy="226" r="7" fill={`url(#${id}-body)`} opacity="0.85" />
        </svg>
      </div>
    </div>
  );
}
