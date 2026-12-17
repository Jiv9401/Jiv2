"use client";

import { useEffect } from "react";
import { useSeasonalTheme } from "@/themes/ThemeEngineProvider";
import type { SeasonalThemeId } from "@/themes/types";

/**
 * Syncs the server-rendered `settings.active_theme_id` into ThemeEngineProvider
 * without suppressing subsequent Admin theme updates via module-level state.
 */
export function ThemeSync({ themeId }: { themeId: SeasonalThemeId }) {
  const { activeThemeId, setSeasonalTheme } = useSeasonalTheme();

  useEffect(() => {
    if (!themeId || themeId === activeThemeId) return;
    void setSeasonalTheme(themeId);
  }, [themeId, activeThemeId, setSeasonalTheme]);

  return null;
}
