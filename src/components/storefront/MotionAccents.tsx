"use client";

import * as React from "react";
import { motion, useInView, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

/**
 * Floating heritage loom medallion / geometric diamond filigree ornament.
 * Uses GPU-only transforms and honors prefers-reduced-motion.
 */
export function HeritageLoomOrnament({
  className,
  size = 56,
}: {
  className?: string;
  size?: number;
}) {
  const prefersReducedMotion = Boolean(useReducedMotion());

  return (
    <motion.svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={cn("pointer-events-none select-none", className)}
      initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.9 }}
      whileInView={{ opacity: 1, scale: 1 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.6 }}
    >
      {/* Slowly rotating outer heritage rhombus frame */}
      <motion.g
        style={{ transformOrigin: "32px 32px" }}
        animate={prefersReducedMotion ? undefined : { rotate: 360 }}
        transition={{
          duration: 36,
          repeat: Infinity,
          ease: "linear",
        }}
      >
        <rect
          x="16"
          y="16"
          width="32"
          height="32"
          rx="2"
          transform="rotate(45 32 32)"
          stroke="currentColor"
          strokeWidth="1"
          strokeDasharray="3 3"
          opacity="0.55"
        />
      </motion.g>

      {/* Inner handloom lotus/diamond core */}
      <motion.path
        d="M32 11 L43 32 L32 53 L21 32 Z"
        stroke="currentColor"
        strokeWidth="1.25"
        initial={prefersReducedMotion ? { pathLength: 1 } : { pathLength: 0 }}
        whileInView={{ pathLength: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 1.1, ease: "easeInOut" }}
      />
      <motion.path
        d="M11 32 L32 21 L53 32 L32 43 Z"
        stroke="currentColor"
        strokeWidth="1.25"
        initial={prefersReducedMotion ? { pathLength: 1 } : { pathLength: 0 }}
        whileInView={{ pathLength: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 1.1, delay: 0.15, ease: "easeInOut" }}
      />
      <circle cx="32" cy="32" r="3.5" fill="currentColor" opacity="0.85" />
    </motion.svg>
  );
}

/**
 * Animated silk-thread hairline divider with kinetic diamond node.
 */
export function SilkThreadDivider({ className }: { className?: string }) {
  const prefersReducedMotion = Boolean(useReducedMotion());

  return (
    <div
      aria-hidden="true"
      className={cn(
        "relative mx-auto flex w-full max-w-md items-center justify-center gap-3 py-1",
        className
      )}
    >
      <motion.span
        initial={prefersReducedMotion ? { scaleX: 1 } : { scaleX: 0 }}
        whileInView={{ scaleX: 1 }}
        viewport={{ once: true, amount: 0.3 }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        className="h-px flex-1 origin-right bg-gradient-to-l from-[#874E2B]/65 to-transparent"
      />
      <motion.span
        animate={prefersReducedMotion ? undefined : { rotate: [45, 225, 45] }}
        transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
        className="h-2.5 w-2.5 rotate-45 border border-[#874E2B] bg-[#F3D3AD]/70"
      />
      <motion.span
        initial={prefersReducedMotion ? { scaleX: 1 } : { scaleX: 0 }}
        whileInView={{ scaleX: 1 }}
        viewport={{ once: true, amount: 0.3 }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        className="h-px flex-1 origin-left bg-gradient-to-r from-[#874E2B]/65 to-transparent"
      />
    </div>
  );
}

/**
 * Count-up numeric & notion figure triggered smoothly when visible.
 */
export function AnimatedMetricFigure({
  value,
  suffix = "",
  label,
  sublabel,
  className,
}: {
  value: number;
  suffix?: string;
  label: string;
  sublabel?: string;
  className?: string;
}) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const ref = React.useRef<HTMLDivElement | null>(null);
  const inView = useInView(ref, { once: true, amount: 0.35 });
  const [displayValue, setDisplayValue] = React.useState(
    prefersReducedMotion ? value : 0
  );

  React.useEffect(() => {
    if (!inView || prefersReducedMotion) return;

    const durationMs = 900;
    const startTime = performance.now();
    let frameId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Number.isInteger(value)
        ? Math.round(eased * value)
        : Math.round(eased * value * 10) / 10;
      setDisplayValue(next);
      if (progress < 1) {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, [inView, value, prefersReducedMotion]);

  return (
    <motion.div
      ref={ref}
      initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.25 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        "border border-[#E7DED2] bg-white/85 px-4 py-3.5 text-center shadow-[0_12px_28px_-22px_rgba(70,29,40,0.3)]",
        className
      )}
    >
      <p className="font-serif text-2xl font-bold tracking-tight text-[#461D28] tabular-nums sm:text-3xl">
        {prefersReducedMotion ? value : displayValue}
        {suffix}
      </p>
      <p className="mt-1 text-[10px] font-bold tracking-[0.18em] text-[#874E2B] uppercase">
        {label}
      </p>
      {sublabel ? (
        <p className="mt-0.5 text-[11px] text-[#695B53]">{sublabel}</p>
      ) : null}
    </motion.div>
  );
}
