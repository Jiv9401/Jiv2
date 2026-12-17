"use client";

import { Gem } from "lucide-react";
import { SEASONAL_THEME_MANIFESTS } from "../registry";
import type { SeasonalThemePlugin } from "../types";

function NavratriAmbientOverlay() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-30 h-0.5 bg-gradient-to-r from-[#4A0E1C] via-[#D97706] to-[#C9A24D]"
    />
  );
}

function NavratriHeroOrnament() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-[#3D102A]/85 px-3 py-1 text-[11px] font-medium tracking-[0.22em] text-[#FAF7F2] uppercase backdrop-blur-sm">
      <Gem className="h-3 w-3 text-amber-300" />
      Navratri Jewel Edit
    </span>
  );
}

export const navratriThemePlugin: SeasonalThemePlugin = {
  ...SEASONAL_THEME_MANIFESTS.navratri,
  cssVars: {
    "--seasonal-banner-bg": "#3D102A",
    "--seasonal-banner-fg": "#FAF7F2",
    "--seasonal-accent": "#F59E0B",
    "--seasonal-glow": "rgba(217, 119, 6, 0.26)",
    "--seasonal-header-border": "#B45309",
    "--seasonal-footer-bg": "#2B0B1E",
    "--seasonal-badge-bg": "#3D102A",
    "--seasonal-badge-fg": "#FDE68A",
  },
  AmbientOverlay: NavratriAmbientOverlay,
  HeroOrnament: NavratriHeroOrnament,
};
