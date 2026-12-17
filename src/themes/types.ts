import type { ComponentType } from "react";

export type SeasonalThemeId =
  | "default"
  | "diwali"
  | "wedding"
  | "navratri"
  | "festive-sale";

export interface SeasonalThemeManifest {
  id: SeasonalThemeId;
  name: string;
  tagline: string;
  badgeText: string;
  bannerCopy: string;
  swatchPreview: [string, string, string];
}

export interface SeasonalThemePlugin extends SeasonalThemeManifest {
  cssVars: Record<string, string>;
  /**
   * Optional lightweight ambient overlay (GPU-only CSS/SVG, zero heavy canvas loops).
   * Only loaded dynamically when this theme is active.
   */
  AmbientOverlay?: ComponentType<{ reducedMotion: boolean }>;
  /**
   * Optional subtle hero accent badge/ornament rendered in the hero section.
   */
  HeroOrnament?: ComponentType;
}
