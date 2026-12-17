"use client";

import { Tag } from "lucide-react";
import { SEASONAL_THEME_MANIFESTS } from "../registry";
import type { SeasonalThemePlugin } from "../types";

function FestiveSaleHeroOrnament() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C9A24D]/55 bg-[#1A1A1A]/90 px-3 py-1 text-[11px] font-medium tracking-[0.22em] text-[#DFC37D] uppercase backdrop-blur-sm">
      <Tag className="h-3 w-3 text-[#C9A24D]" />
      Archive Privilege
    </span>
  );
}

export const festiveSaleThemePlugin: SeasonalThemePlugin = {
  ...SEASONAL_THEME_MANIFESTS["festive-sale"],
  cssVars: {
    "--seasonal-banner-bg": "#1A1A1A",
    "--seasonal-banner-fg": "#F8EDDA",
    "--seasonal-accent": "#DFC37D",
    "--seasonal-glow": "rgba(201, 162, 77, 0.28)",
    "--seasonal-header-border": "#874E2B",
    "--seasonal-footer-bg": "#1F1317",
    "--seasonal-badge-bg": "#1A1A1A",
    "--seasonal-badge-fg": "#DFC37D",
  },
  HeroOrnament: FestiveSaleHeroOrnament,
};
