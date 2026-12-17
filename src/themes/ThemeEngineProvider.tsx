"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { loadSeasonalThemePlugin, SEASONAL_THEME_MANIFESTS } from "./registry";
import type { SeasonalThemeId, SeasonalThemePlugin } from "./types";
import { defaultThemePlugin } from "./plugins/default";

interface ThemeEngineContextValue {
  activeThemeId: SeasonalThemeId;
  activePlugin: SeasonalThemePlugin;
  isSwitching: boolean;
  setSeasonalTheme: (id: SeasonalThemeId) => Promise<void>;
  manifests: typeof SEASONAL_THEME_MANIFESTS;
}

const ThemeEngineContext = createContext<ThemeEngineContextValue | null>(null);

interface ThemeEngineProviderProps {
  initialThemeId?: SeasonalThemeId;
  children: ReactNode;
}

export function ThemeEngineProvider({
  initialThemeId = "default",
  children,
}: ThemeEngineProviderProps) {
  const [activeThemeId, setActiveThemeId] =
    useState<SeasonalThemeId>(initialThemeId);
  const [activePlugin, setActivePlugin] =
    useState<SeasonalThemePlugin>(defaultThemePlugin);
  const [isSwitching, setIsSwitching] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const applyThemeCssVars = useCallback((plugin: SeasonalThemePlugin) => {
    const root = document.documentElement;
    for (const [key, value] of Object.entries(plugin.cssVars)) {
      root.style.setProperty(key, value);
    }
    root.dataset.seasonalTheme = plugin.id;
  }, []);

  const setSeasonalTheme = useCallback(
    async (id: SeasonalThemeId) => {
      setIsSwitching(true);
      try {
        const plugin = await loadSeasonalThemePlugin(id);
        setActiveThemeId(id);
        setActivePlugin(plugin);
        applyThemeCssVars(plugin);
      } finally {
        setIsSwitching(false);
      }
    },
    [applyThemeCssVars]
  );

  const prevInitialThemeIdRef = useRef(initialThemeId);

  useEffect(() => {
    const hasInitialThemeChanged =
      prevInitialThemeIdRef.current !== initialThemeId;
    prevInitialThemeIdRef.current = initialThemeId;

    if (initialThemeId === "default" && !hasInitialThemeChanged) {
      applyThemeCssVars(defaultThemePlugin);
      return;
    }

    let cancelled = false;
    void loadSeasonalThemePlugin(initialThemeId).then((plugin) => {
      if (cancelled) return;
      setActiveThemeId(initialThemeId);
      setActivePlugin(plugin);
      applyThemeCssVars(plugin);
    });

    return () => {
      cancelled = true;
    };
  }, [initialThemeId, applyThemeCssVars]);

  const value = useMemo<ThemeEngineContextValue>(
    () => ({
      activeThemeId,
      activePlugin,
      isSwitching,
      setSeasonalTheme,
      manifests: SEASONAL_THEME_MANIFESTS,
    }),
    [activeThemeId, activePlugin, isSwitching, setSeasonalTheme]
  );

  const AmbientOverlay = activePlugin.AmbientOverlay;

  return (
    <ThemeEngineContext.Provider value={value}>
      {AmbientOverlay ? <AmbientOverlay reducedMotion={reducedMotion} /> : null}
      {children}
    </ThemeEngineContext.Provider>
  );
}

export function useSeasonalTheme() {
  const ctx = useContext(ThemeEngineContext);
  if (!ctx) {
    throw new Error(
      "useSeasonalTheme must be used inside ThemeEngineProvider"
    );
  }
  return ctx;
}
