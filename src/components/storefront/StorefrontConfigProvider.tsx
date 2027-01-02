"use client";

import {
  createContext,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { DEFAULT_STORE_CONFIG } from "@/data/seed";
import { useSeasonalTheme } from "@/themes/ThemeEngineProvider";
import type { SeasonalThemeId } from "@/themes/types";
import type {
  ExchangeReturnPolicy,
  HomeSectionConfig,
  MenuLinkItem,
  PopularCategoryPosterConfig,
  SareeReelConfig,
  StoreConfig,
} from "@/types/database";

export interface StorefrontCollectionSummary {
  id: string;
  slug: string;
  name: string;
  subtitle: string | null;
  hero_image: string | null;
  display_order: number;
}

export interface LiveStorefrontConfig {
  loaded: boolean;
  collections: StorefrontCollectionSummary[];
  active_theme_id: SeasonalThemeId;
  announcement_text: string | null;
  hero_headline: string;
  hero_subheadline: string;
  hero_media_url: string;
  whatsapp: {
    order_on_whatsapp_enabled: boolean;
    business_phone: string;
  };
  marketing: {
    meta_pixel_enabled: boolean;
    meta_pixel_id: string;
    google_shopping_enabled: boolean;
  };
  payments: StoreConfig["payments"];
  home_sections: HomeSectionConfig[];
  popular_categories: PopularCategoryPosterConfig[];
  reels: SareeReelConfig[];
  header_menu: MenuLinkItem[];
  footer_social: StoreConfig["footer_social"];
  store_profile: StoreConfig["store_profile"];
  home_showcase: StoreConfig["home_showcase"];
  languages: StoreConfig["languages"];
  exchange_policy: ExchangeReturnPolicy;
  free_shipping_threshold_inr: number;
  fall_pico_fee_inr: number;
  blouse_stitching_fee_inr: number;
  updated_at?: string;
}

const DEFAULT_LIVE_CONFIG: LiveStorefrontConfig = {
  loaded: false,
  collections: [],
  active_theme_id: "default",
  announcement_text: null,
  hero_headline: "Woven in Gold. Draped in Heritage.",
  hero_subheadline:
    "Heirloom Banarasi, Kanjeevaram & Bridal Couture crafted by fifth-generation master karigars.",
  hero_media_url:
    "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1800&q=85",
  whatsapp: {
    order_on_whatsapp_enabled: DEFAULT_STORE_CONFIG.whatsapp.order_on_whatsapp_enabled,
    business_phone: DEFAULT_STORE_CONFIG.whatsapp.business_phone,
  },
  marketing: {
    meta_pixel_enabled: DEFAULT_STORE_CONFIG.marketing.meta_pixel_enabled,
    meta_pixel_id: DEFAULT_STORE_CONFIG.marketing.meta_pixel_id,
    google_shopping_enabled: DEFAULT_STORE_CONFIG.marketing.google_shopping_enabled,
  },
  payments: DEFAULT_STORE_CONFIG.payments,
  home_sections: DEFAULT_STORE_CONFIG.home_sections,
  popular_categories: DEFAULT_STORE_CONFIG.popular_categories,
  reels: DEFAULT_STORE_CONFIG.reels,
  header_menu: DEFAULT_STORE_CONFIG.header_menu,
  footer_social: DEFAULT_STORE_CONFIG.footer_social,
  store_profile: DEFAULT_STORE_CONFIG.store_profile,
  home_showcase: DEFAULT_STORE_CONFIG.home_showcase,
  languages: DEFAULT_STORE_CONFIG.languages,
  exchange_policy: {
    return_window_days: 7,
    exchange_window_days: 14,
    reverse_pickup_fee_inr: 350,
    refund_processing_days: 5,
    eligibility_points: [],
    non_returnable_points: [],
    how_it_works_steps: [],
    last_updated_label: "December 2026",
    free_exchange_note:
      "Complimentary one-time insured exchange on uncustomized, unworn sarees within India.",
    support_email: "concierge@jivfashion.com",
    support_whatsapp: "+91 98200 11223",
  },
  free_shipping_threshold_inr: 15000,
  fall_pico_fee_inr: 750,
  blouse_stitching_fee_inr: 2800,
};

interface StorefrontConfigContextValue {
  config: LiveStorefrontConfig;
  activeLocale: string;
  setActiveLocale: (lang: string) => void;
  refreshConfig: () => Promise<void>;
}

const StorefrontConfigContext =
  createContext<StorefrontConfigContextValue | null>(null);

const LOCALE_STORAGE_KEY = "jiv_storefront_locale";
const STOREFRONT_SYNC_CHANNEL = "jiv_storefront_sync";
const localeListeners = new Set<() => void>();

/**
 * Broadcasts Admin settings or catalog mutations across open browser tabs so
 * storefront previews refresh live without waiting for cache expiration.
 */
export function notifyStorefrontUpdated(reason = "settings") {
  if (typeof window === "undefined") return;
  try {
    if ("BroadcastChannel" in window) {
      const ch = new BroadcastChannel(STOREFRONT_SYNC_CHANNEL);
      ch.postMessage({ type: reason, at: Date.now() });
      ch.close();
    }
    window.localStorage.setItem(
      STOREFRONT_SYNC_CHANNEL,
      JSON.stringify({ type: reason, at: Date.now() })
    );
  } catch {
    // Ignore storage/broadcast errors in restricted contexts
  }
}

function subscribeLocale(listener: () => void) {
  localeListeners.add(listener);
  return () => {
    localeListeners.delete(listener);
  };
}

function getLocaleSnapshot(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(LOCALE_STORAGE_KEY);
  } catch {
    return null;
  }
}

function getLocaleServerSnapshot(): string | null {
  return null;
}

function PathObserver({ onChange }: { onChange: (path: string) => void }) {
  const pathname = usePathname();
  useEffect(() => {
    onChange(pathname ?? "/");
  }, [pathname, onChange]);
  return null;
}

export function StorefrontConfigProvider({
  children,
}: {
  children: ReactNode;
}) {
  const router = useRouter();
  const { activeThemeId, setSeasonalTheme } = useSeasonalTheme();
  const [config, setConfig] =
    useState<LiveStorefrontConfig>(DEFAULT_LIVE_CONFIG);
  const localeOverride = useSyncExternalStore(
    subscribeLocale,
    getLocaleSnapshot,
    getLocaleServerSnapshot
  );
  const activeThemeRef = useRef(activeThemeId);
  const lastUpdatedAtRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    activeThemeRef.current = activeThemeId;
  }, [activeThemeId]);

  const setActiveLocale = useCallback((lang: string) => {
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, lang);
    } catch {
      // Ignore storage errors
    }
    localeListeners.forEach((listener) => listener());
  }, []);

  const refreshConfig = useCallback(async () => {
    try {
      const res = await fetch("/api/storefront/config", {
        method: "GET",
        cache: "no-store",
      });
      if (!res.ok) return;
      const body = (await res.json()) as Partial<LiveStorefrontConfig>;
      setConfig((prev) => ({
        ...prev,
        ...body,
        loaded: true,
        collections: Array.isArray(body.collections)
          ? body.collections
          : prev.collections,
        whatsapp: body.whatsapp ?? prev.whatsapp,
        marketing: body.marketing ?? prev.marketing,
        payments: body.payments ?? prev.payments,
        home_sections: body.home_sections ?? prev.home_sections,
        popular_categories: body.popular_categories ?? prev.popular_categories,
        reels: body.reels ?? prev.reels,
        header_menu: body.header_menu ?? prev.header_menu,
        footer_social: body.footer_social ?? prev.footer_social,
        store_profile: body.store_profile ?? prev.store_profile,
        home_showcase: body.home_showcase ?? prev.home_showcase,
        languages: body.languages ?? prev.languages,
        exchange_policy: body.exchange_policy ?? prev.exchange_policy,
      }));

      if (
        body.active_theme_id &&
        body.active_theme_id !== activeThemeRef.current
      ) {
        void setSeasonalTheme(body.active_theme_id);
      }

      if (
        body.updated_at &&
        lastUpdatedAtRef.current &&
        body.updated_at !== lastUpdatedAtRef.current &&
        typeof window !== "undefined" &&
        !window.location.pathname.startsWith("/admin")
      ) {
        router.refresh();
      }
      if (body.updated_at) {
        lastUpdatedAtRef.current = body.updated_at;
      }
    } catch {
      // Keep current config if network fails
    }
  }, [router, setSeasonalTheme]);

  const handleRouteChange = useCallback(
    (path: string) => {
      if (path.startsWith("/admin")) return;
      void refreshConfig();
    },
    [refreshConfig]
  );

  useEffect(() => {
    const onVisibilityOrFocus = () => {
      if (document.visibilityState === "hidden") return;
      if (window.location.pathname.startsWith("/admin")) return;
      void refreshConfig();
    };
    const onStorageSync = (e: StorageEvent) => {
      if (e.key === STOREFRONT_SYNC_CHANNEL) {
        void refreshConfig();
      }
    };
    let bc: BroadcastChannel | null = null;
    if (typeof window !== "undefined" && "BroadcastChannel" in window) {
      try {
        bc = new BroadcastChannel(STOREFRONT_SYNC_CHANNEL);
        bc.onmessage = () => {
          void refreshConfig();
        };
      } catch {
        bc = null;
      }
    }

    window.addEventListener("focus", onVisibilityOrFocus);
    window.addEventListener("storage", onStorageSync);
    document.addEventListener("visibilitychange", onVisibilityOrFocus);
    return () => {
      window.removeEventListener("focus", onVisibilityOrFocus);
      window.removeEventListener("storage", onStorageSync);
      document.removeEventListener("visibilitychange", onVisibilityOrFocus);
      bc?.close();
    };
  }, [refreshConfig]);

  const activeLocale = useMemo(() => {
    const enabled = config.languages?.enabled_languages ?? ["en"];
    if (localeOverride && enabled.includes(localeOverride)) {
      return localeOverride;
    }
    return config.languages?.default_lang || "en";
  }, [config.languages, localeOverride]);

  const value = useMemo<StorefrontConfigContextValue>(
    () => ({
      config,
      activeLocale,
      setActiveLocale,
      refreshConfig,
    }),
    [config, activeLocale, setActiveLocale, refreshConfig]
  );

  return (
    <StorefrontConfigContext.Provider value={value}>
      <Suspense fallback={null}>
        <PathObserver onChange={handleRouteChange} />
      </Suspense>
      {children}
    </StorefrontConfigContext.Provider>
  );
}

export function useStorefrontConfig() {
  return (
    useContext(StorefrontConfigContext) ?? {
      config: DEFAULT_LIVE_CONFIG,
      activeLocale: "en",
      setActiveLocale: () => {},
      refreshConfig: async () => {},
    }
  );
}
