"use client";

import { motion } from "framer-motion";
import { Sparkles } from "lucide-react";
import { SEASONAL_THEME_MANIFESTS } from "../registry";
import type { SeasonalThemePlugin } from "../types";

const EMBER_POSITIONS = [
  { left: "12%", top: "24%", delay: 0, duration: 6.5, size: 6 },
  { left: "28%", top: "68%", delay: 1.2, duration: 7.4, size: 5 },
  { left: "46%", top: "18%", delay: 0.7, duration: 8.2, size: 7 },
  { left: "68%", top: "54%", delay: 1.8, duration: 6.8, size: 5 },
  { left: "84%", top: "30%", delay: 0.4, duration: 7.6, size: 6 },
];

function DiwaliAmbientOverlay({ reducedMotion }: { reducedMotion: boolean }) {
  if (reducedMotion) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-30 overflow-hidden"
    >
      {EMBER_POSITIONS.map((ember, idx) => (
        <motion.span
          key={idx}
          className="absolute rounded-full bg-amber-300/70 shadow-[0_0_12px_rgba(212,168,67,0.75)]"
          style={{
            left: ember.left,
            top: ember.top,
            width: ember.size,
            height: ember.size,
            willChange: "transform, opacity",
          }}
          animate={{
            y: [0, -28, 0],
            opacity: [0.25, 0.85, 0.25],
            scale: [0.9, 1.2, 0.9],
          }}
          transition={{
            duration: ember.duration,
            delay: ember.delay,
            repeat: Infinity,
            ease: "easeInOut",
          }}
        />
      ))}
    </div>
  );
}

function DiwaliHeroOrnament() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D4A843]/40 bg-[#4A0E1C]/80 px-3 py-1 text-[11px] font-medium tracking-[0.22em] text-[#F8E7B9] uppercase backdrop-blur-sm">
      <Sparkles className="h-3 w-3 text-[#D4A843]" />
      Diwali Luminescence
    </span>
  );
}

export const diwaliThemePlugin: SeasonalThemePlugin = {
  ...SEASONAL_THEME_MANIFESTS.diwali,
  cssVars: {
    "--seasonal-banner-bg": "#3A0A16",
    "--seasonal-banner-fg": "#FFF8EB",
    "--seasonal-accent": "#D4A843",
    "--seasonal-glow": "rgba(212, 168, 67, 0.30)",
    "--seasonal-header-border": "#C9A24D",
    "--seasonal-footer-bg": "#2B0812",
    "--seasonal-badge-bg": "#3A0A16",
    "--seasonal-badge-fg": "#F8E7B9",
  },
  AmbientOverlay: DiwaliAmbientOverlay,
  HeroOrnament: DiwaliHeroOrnament,
};
