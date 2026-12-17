import type { SeasonalThemeId, SeasonalThemeManifest, SeasonalThemePlugin } from "./types";

/**
 * Lightweight static manifest for UI & Admin CMS theme selectors.
 * Contains zero animation code or heavy assets.
 */
export const SEASONAL_THEME_MANIFESTS: Record<
  SeasonalThemeId,
  SeasonalThemeManifest
> = {
  default: {
    id: "default",
    name: "Heritage Classic",
    tagline: "Timeless Warm Ivory, Heritage Maroon & Copper",
    badgeText: "",
    bannerCopy: "Complimentary insured pan-India courier on heirloom drapes",
    swatchPreview: ["#FCF9F3", "#461D28", "#874E2B"],
  },
  diwali: {
    id: "diwali",
    name: "Diwali Luminescence",
    tagline: "Warm diya gold accents & gentle floating zari embers",
    badgeText: "DIWALI COUTURE",
    bannerCopy: "Diwali Edit — Handloom Kanjeevaram & Banarasi Tissue Drapes",
    swatchPreview: ["#4A0E1C", "#D4A843", "#FFF4DA"],
  },
  wedding: {
    id: "wedding",
    name: "Royal Wedding Trousseau",
    tagline: "Bridal sindoor tones & antique zari border accents",
    badgeText: "BRIDAL ATELIER",
    bannerCopy: "The Bridal Trousseau — Bespoke Zardozi & Pure Katan Silk",
    swatchPreview: ["#5C0B1E", "#C9A24D", "#F2E8E1"],
  },
  navratri: {
    id: "navratri",
    name: "Navratri Jewel Edit",
    tagline: "Festive bandhani & mirror-work inspired jewel highlights",
    badgeText: "NAVRATRI EDIT",
    bannerCopy: "Nine Nights of Heritage Weaves — Bandhani, Patola & Organza",
    swatchPreview: ["#3D102A", "#D97706", "#C9A24D"],
  },
  "festive-sale": {
    id: "festive-sale",
    name: "Heritage Archive Privilege",
    tagline: "Curated private-sale gold ribbon & archival showcase",
    badgeText: "ARCHIVE PRIVILEGE",
    bannerCopy: "Private Archive Privilege — Up to 20% on Select Handlooms",
    swatchPreview: ["#1A1A1A", "#C9A24D", "#FAF7F2"],
  },
};

/**
 * Dynamic plugin loader: only the active theme chunk is fetched/executed.
 * Inactive seasonal themes add 0 KB to the runtime bundle.
 */
export async function loadSeasonalThemePlugin(
  id: SeasonalThemeId
): Promise<SeasonalThemePlugin> {
  switch (id) {
    case "diwali": {
      const mod = await import("./plugins/diwali");
      return mod.diwaliThemePlugin;
    }
    case "wedding": {
      const mod = await import("./plugins/wedding");
      return mod.weddingThemePlugin;
    }
    case "navratri": {
      const mod = await import("./plugins/navratri");
      return mod.navratriThemePlugin;
    }
    case "festive-sale": {
      const mod = await import("./plugins/festive-sale");
      return mod.festiveSaleThemePlugin;
    }
    case "default":
    default: {
      const mod = await import("./plugins/default");
      return mod.defaultThemePlugin;
    }
  }
}
