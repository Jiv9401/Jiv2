"use client";

import { Crown } from "lucide-react";
import { SEASONAL_THEME_MANIFESTS } from "../registry";
import type { SeasonalThemePlugin } from "../types";

function WeddingAmbientOverlay({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-30"
    >
      <div
        className={`h-full w-full border-[6px] border-[#C9A24D]/15 ${
          reducedMotion ? "" : "transition-opacity duration-700"
        }`}
      />
    </div>
  );
}

function WeddingHeroOrnament() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C9A24D]/50 bg-[#5C0B1E]/85 px-3 py-1 text-[11px] font-medium tracking-[0.22em] text-[#FAF7F2] uppercase backdrop-blur-sm">
      <Crown className="h-3 w-3 text-[#C9A24D]" />
      Royal Bridal Trousseau
    </span>
  );
}

export const weddingThemePlugin: SeasonalThemePlugin = {
  ...SEASONAL_THEME_MANIFESTS.wedding,
  cssVars: {
    "--seasonal-banner-bg": "#5C0B1E",
    "--seasonal-banner-fg": "#FAF7F2",
    "--seasonal-accent": "#E8C57B",
    "--seasonal-glow": "rgba(180, 32, 64, 0.28)",
    "--seasonal-header-border": "#8F2740",
    "--seasonal-footer-bg": "#3E0816",
    "--seasonal-badge-bg": "#5C0B1E",
    "--seasonal-badge-fg": "#FAF7F2",
  },
  AmbientOverlay: WeddingAmbientOverlay,
  HeroOrnament: WeddingHeroOrnament,
};
