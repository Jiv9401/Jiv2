import { SEASONAL_THEME_MANIFESTS } from "../registry";
import type { SeasonalThemePlugin } from "../types";

export const defaultThemePlugin: SeasonalThemePlugin = {
  ...SEASONAL_THEME_MANIFESTS.default,
  cssVars: {
    "--seasonal-banner-bg": "#461D28",
    "--seasonal-banner-fg": "#FCF9F3",
    "--seasonal-accent": "#F3D3AD",
    "--seasonal-glow": "rgba(243, 211, 173, 0.22)",
  },
};
