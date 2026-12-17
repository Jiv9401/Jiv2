"use client";

import { motion, useReducedMotion } from "framer-motion";
import { RefreshCw, Scissors, ShieldCheck, Sparkles, Video } from "lucide-react";

const TICKER_HIGHLIGHTS = [
  {
    label: "Handwoven Banarasi & Kanjeevaram",
    Icon: Sparkles,
  },
  {
    label: "Complimentary Fall & Pico Finishing",
    Icon: Scissors,
  },
  {
    label: "Video Shopping Concierge",
    Icon: Video,
  },
  {
    label: "Direct From Master Looms",
    Icon: ShieldCheck,
  },
  {
    label: "7-Day Easy Returns & 14-Day Exchange",
    Icon: RefreshCw,
  },
] as const;

function TickerItems({ keyPrefix }: { keyPrefix: string }) {
  return (
    <div className="flex shrink-0 items-center">
      {TICKER_HIGHLIGHTS.map(({ label, Icon }) => (
        <div
          key={`${keyPrefix}-${label}`}
          className="flex shrink-0 items-center gap-2.5 px-5 sm:px-7"
        >
          <Icon
            className="h-3.5 w-3.5 shrink-0 text-[#F3D3AD]"
            aria-hidden="true"
          />
          <span className="whitespace-nowrap text-[11px] font-bold tracking-[0.18em] text-[#FCF9F3] uppercase sm:text-xs">
            {label}
          </span>
          <span
            aria-hidden="true"
            className="ml-3 text-[10px] text-[#DDB985]/80"
          >
            ◆
          </span>
        </div>
      ))}
    </div>
  );
}

export function AnimatedTickerStrip() {
  const shouldReduceMotion = useReducedMotion();

  return (
    <section
      aria-label="JIV FASHION Atelier Highlights"
      className="relative w-full overflow-hidden border-y border-[#5B323D] bg-gradient-to-r from-[#31121B] via-[#461D28] to-[#31121B] py-3 text-[#F6E9DD]"
    >
      {shouldReduceMotion ? (
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-6 gap-y-2 px-6">
          {TICKER_HIGHLIGHTS.map(({ label, Icon }) => (
            <div key={label} className="flex items-center gap-2">
              <Icon
                className="h-3.5 w-3.5 shrink-0 text-[#F3D3AD]"
                aria-hidden="true"
              />
              <span className="text-[11px] font-bold tracking-[0.16em] text-[#FCF9F3] uppercase">
                {label}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div className="relative flex w-full overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 z-10 w-10 bg-gradient-to-r from-[#31121B] to-transparent sm:w-16"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 z-10 w-10 bg-gradient-to-l from-[#31121B] to-transparent sm:w-16"
          />

          <motion.div
            className="flex w-max items-center will-change-transform"
            animate={{ x: ["0%", "-50%"] }}
            transition={{
              duration: 30,
              ease: "linear",
              repeat: Infinity,
            }}
          >
            <TickerItems keyPrefix="a" />
            <TickerItems keyPrefix="b" />
          </motion.div>
        </div>
      )}
    </section>
  );
}
