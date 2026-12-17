import { SEASONAL_THEME_MANIFESTS } from "../registry";
import type { SeasonalThemePlugin } from "../types";

export const defaultThemePlugin: SeasonalThemePlugin = {
  ...SEASONAL_THEME_MANIFESTS.default,
  cssVars: {
    "--seasonal-banner-bg": "#461D28",
    "--seasonal-banner-fg": "#FCF9F3",
    "--seasonal-accent": "#F3D3AD",
    "--seasonal-glow": "rgba(243, 211, 173, 0.22)",
    "--seasonal-header-border": "#E7DED2",
    "--seasonal-footer-bg": "#371820",
    "--seasonal-badge-bg": "#F3EADD",
    "--seasonal-badge-fg": "#461D28",
  },
};
