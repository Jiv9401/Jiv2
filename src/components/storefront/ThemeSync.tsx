"use client";

import { useEffect, useRef } from "react";
import { useStorefrontConfig } from "@/components/storefront/StorefrontConfigProvider";
import { useSeasonalTheme } from "@/themes/ThemeEngineProvider";
import type { SeasonalThemeId } from "@/themes/types";

/**
 * Applies the initial SSR `themeId` before client config loads, without ever
 * reverting live theme updates fetched by StorefrontConfigProvider.
 */
export function ThemeSync({ themeId }: { themeId: SeasonalThemeId }) {
  const { activeThemeId, setSeasonalTheme } = useSeasonalTheme();
  const { config } = useStorefrontConfig();
  const lastAppliedPropRef = useRef<SeasonalThemeId | null>(null);

  useEffect(() => {
    if (!themeId) return;
    // Once StorefrontConfigProvider has fetched fresh /api/storefront/config, let it own the active theme.
    if (config.loaded) return;
    if (lastAppliedPropRef.current === themeId) return;
    lastAppliedPropRef.current = themeId;

    if (themeId !== activeThemeId) {
      void setSeasonalTheme(themeId);
    }
  }, [themeId, config.loaded, activeThemeId, setSeasonalTheme]);

  return null;
}
