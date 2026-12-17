"use client";

import { useEffect } from "react";
import { useSeasonalTheme } from "@/themes/ThemeEngineProvider";
import type { SeasonalThemeId } from "@/themes/types";

let lastSyncedAdminThemeId: SeasonalThemeId | null = null;

/**
 * Syncs the Admin-configured `settings.active_theme_id` from server data into
 * the client ThemeEngineProvider without resetting on client-side navigation.
 */
export function ThemeSync({ themeId }: { themeId: SeasonalThemeId }) {
  const { activeThemeId, setSeasonalTheme } = useSeasonalTheme();

  useEffect(() => {
    if (!themeId) return;
    if (lastSyncedAdminThemeId === themeId) return;
    lastSyncedAdminThemeId = themeId;

    if (themeId !== activeThemeId) {
      void setSeasonalTheme(themeId);
    }
  }, [themeId, activeThemeId, setSeasonalTheme]);

  return null;
}
