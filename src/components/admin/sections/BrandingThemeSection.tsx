"use client";

import { useState, type FormEvent } from "react";
import {
  Check,
  Globe,
  Palette,
  Search,
  Share2,
  Sparkles,
} from "lucide-react";
import type { AdminDashboardPayload } from "@/lib/admin/analytics";
import { SEASONAL_THEME_MANIFESTS } from "@/themes/registry";
import type { SeasonalThemeId } from "@/themes/types";
import type { StoreConfig } from "@/types/database";
import { AdminToggle } from "@/components/admin/AdminToggle";
import {
  notifyStorefrontUpdated,
  useStorefrontConfig,
} from "@/components/storefront/StorefrontConfigProvider";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export interface AdminBrandingThemeSectionProps {
  data: AdminDashboardPayload;
  onRefresh: () => Promise<void>;
}

const AVAILABLE_LANGUAGES: { code: string; label: string }[] = [
  { code: "en", label: "English" },
  { code: "hi", label: "Hindi (हिन्दी)" },
  { code: "mr", label: "Marathi (मराठी)" },
  { code: "ta", label: "Tamil (தமிழ்)" },
];

export function AdminBrandingThemeSection({
  data,
  onRefresh,
}: AdminBrandingThemeSectionProps) {
  const { settings } = data;
  const { refreshConfig } = useStorefrontConfig();
  const storeConfig = settings.store_config;

  const [activatingThemeId, setActivatingThemeId] =
    useState<SeasonalThemeId | null>(null);
  const [lastFestiveTheme, setLastFestiveTheme] = useState<SeasonalThemeId>(
    settings.active_theme_id === "default" ? "diwali" : settings.active_theme_id
  );

  // Top bar & Footer social
  const [topBarText, setTopBarText] = useState(
    settings.announcement_text ?? ""
  );
  const [social, setSocial] = useState<StoreConfig["footer_social"]>(() => ({
    ...storeConfig.footer_social,
  }));

  // Store Languages
  const [languages, setLanguages] = useState<StoreConfig["languages"]>(() => ({
    default_lang: storeConfig.languages.default_lang,
    enabled_languages: [...storeConfig.languages.enabled_languages],
    show_switcher: storeConfig.languages.show_switcher,
  }));

  // Home Page Google / SEO
  const [seo, setSeo] = useState<StoreConfig["seo"]>(() => ({
    ...storeConfig.seo,
  }));

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const seasonalEnabled = settings.active_theme_id !== "default";
  const manifests = Object.values(SEASONAL_THEME_MANIFESTS);

  async function handleSelectTheme(themeId: SeasonalThemeId) {
    setActivatingThemeId(themeId);
    setFeedback(null);
    setError(null);
    if (themeId !== "default") {
      setLastFestiveTheme(themeId);
    }
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active_theme_id: themeId }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Failed to update seasonal theme.");
      }
      setFeedback(
        `${SEASONAL_THEME_MANIFESTS[themeId].name} theme activated on storefront.`
      );
      notifyStorefrontUpdated("theme");
      await Promise.all([onRefresh(), refreshConfig()]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to switch seasonal theme."
      );
    } finally {
      setActivatingThemeId(null);
    }
  }

  async function handleToggleSeasonal(next: boolean) {
    const targetTheme: SeasonalThemeId = next ? lastFestiveTheme : "default";
    await handleSelectTheme(targetTheme);
  }

  function toggleLanguageCode(code: string) {
    setLanguages((prev) => {
      const exists = prev.enabled_languages.includes(code);
      const nextList = exists
        ? prev.enabled_languages.filter((c) => c !== code)
        : [...prev.enabled_languages, code];
      const safeList = nextList.length > 0 ? nextList : ["en"];
      const nextDefault = safeList.includes(prev.default_lang)
        ? prev.default_lang
        : safeList[0];
      return {
        ...prev,
        enabled_languages: safeList,
        default_lang: nextDefault,
      };
    });
  }

  async function handleSaveBrandingAndSeo(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    setError(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          announcement_text: topBarText.trim() || null,
          store_config: {
            footer_social: {
              instagram: social.instagram.trim(),
              facebook: social.facebook.trim(),
              youtube: social.youtube.trim(),
              whatsapp: social.whatsapp.trim(),
            },
            languages: {
              default_lang: languages.default_lang,
              enabled_languages: languages.enabled_languages,
              show_switcher: languages.show_switcher,
            },
            seo: {
              meta_title: seo.meta_title.trim(),
              meta_description: seo.meta_description.trim(),
              og_image_url: seo.og_image_url.trim(),
              robots_index: seo.robots_index,
            },
          },
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(
          body?.error ?? "Failed to save branding, languages, and SEO settings."
        );
      }
      setFeedback("Branding, social links, languages, and SEO metadata saved.");
      notifyStorefrontUpdated("branding");
      await Promise.all([onRefresh(), refreshConfig()]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save branding and SEO changes."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] font-semibold tracking-[0.22em] text-[#874E2B] uppercase">
          Visual Identity, Localization &amp; Search Presence
        </p>
        <h2 className="mt-1 font-serif text-2xl font-medium text-[#2D2020] sm:text-3xl">
          Branding, Seasonal Theme &amp; Google SEO
        </h2>
      </div>

      {feedback ? (
        <div className="border border-[#461D28]/30 bg-[#F3EADD] px-4 py-3 text-xs font-semibold text-[#461D28]">
          {feedback}
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="border border-[#8C4A30] bg-[#F3EADD] px-4 py-3 text-xs font-semibold text-[#31121B]"
        >
          {error}
        </div>
      ) : null}

      {/* Seasonal Theme Engine */}
      <Card className="border-[#E7DED2] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7DED2] pb-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center bg-[#461D28] text-[#F8EDDA]">
              <Palette className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[10px] font-semibold tracking-[0.2em] text-[#874E2B] uppercase">
                Dynamic Storefront Theme Registry
              </p>
              <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                Seasonal Theme Engine
              </h3>
            </div>
          </div>

          <span className="border border-[#E7DED2] bg-[#F3EADD] px-3 py-1 text-xs font-bold tracking-[0.12em] text-[#461D28] uppercase">
            Active:{" "}
            {SEASONAL_THEME_MANIFESTS[settings.active_theme_id]?.name ??
              settings.active_theme_id}
          </span>
        </div>

        <div className="mt-4">
          <AdminToggle
            checked={seasonalEnabled}
            disabled={activatingThemeId !== null}
            onChange={(next) => void handleToggleSeasonal(next)}
            label="Seasonal Festival Theme Overlay"
            description="Turn On to activate seasonal festival accents across the storefront, or Off to return to Heritage Classic."
          />
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {manifests.map((manifest) => {
            const isActive = settings.active_theme_id === manifest.id;
            const isBusy = activatingThemeId === manifest.id;

            return (
              <div
                key={manifest.id}
                className={cn(
                  "flex flex-col justify-between border p-4 transition-colors",
                  isActive
                    ? "border-[#461D28] bg-[#FCF9F3]"
                    : "border-[#E7DED2] bg-white"
                )}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="border border-[#E7DED2] bg-[#F3EADD] px-2.5 py-0.5 text-[10px] font-bold tracking-[0.14em] text-[#874E2B] uppercase">
                      {manifest.badgeText}
                    </span>
                    {isActive ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold tracking-[0.14em] text-[#461D28] uppercase">
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Live
                      </span>
                    ) : null}
                  </div>

                  <h4 className="mt-3 font-serif text-lg font-semibold text-[#2D2020]">
                    {manifest.name}
                  </h4>
                  <p className="mt-1 text-xs leading-relaxed text-[#695B53]">
                    {manifest.tagline}
                  </p>
                  <p className="mt-2 border-l-2 border-[#874E2B] pl-2.5 text-[11px] text-[#2D2020]">
                    {manifest.bannerCopy}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isActive || isBusy}
                  onClick={() => void handleSelectTheme(manifest.id)}
                  className={cn(
                    "mt-4 inline-flex min-h-10 w-full cursor-pointer items-center justify-center gap-1.5 border px-4 py-2 text-xs font-bold tracking-[0.14em] uppercase transition-colors",
                    isActive
                      ? "border-[#461D28] bg-[#461D28] text-[#F8EDDA] opacity-90 cursor-default"
                      : "border-[#461D28] bg-[#FCF9F3] text-[#461D28] hover:bg-[#461D28] hover:text-[#F8EDDA]"
                  )}
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {isBusy
                      ? "Activating..."
                      : isActive
                        ? "Active Theme"
                        : "Activate Theme"}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Top Bar, Footer Social, Store Languages & Google SEO */}
      <form onSubmit={handleSaveBrandingAndSeo} className="space-y-6">
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          {/* Top Bar & Footer Social Links */}
          <Card className="border-[#E7DED2] bg-white p-5 sm:p-6">
            <div className="flex items-center gap-3 border-b border-[#E7DED2] pb-4">
              <span className="inline-flex h-10 w-10 items-center justify-center bg-[#F3EADD] text-[#461D28]">
                <Share2 className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                  Top Bar &amp; Footer Social Links
                </h3>
                <p className="text-xs text-[#695B53]">
                  Manage announcement banner text and social profiles.
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="bt-topbar"
                  className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
                >
                  Top Bar Announcement Text
                </label>
                <input
                  id="bt-topbar"
                  type="text"
                  maxLength={300}
                  value={topBarText}
                  onChange={(e) => setTopBarText(e.target.value)}
                  placeholder="Complimentary insured pan-India courier on heirloom drapes"
                  className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                    Instagram URL
                  </label>
                  <input
                    type="url"
                    maxLength={2048}
                    value={social.instagram}
                    onChange={(e) =>
                      setSocial((prev) => ({
                        ...prev,
                        instagram: e.target.value,
                      }))
                    }
                    className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-xs text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                    Facebook URL
                  </label>
                  <input
                    type="url"
                    maxLength={2048}
                    value={social.facebook}
                    onChange={(e) =>
                      setSocial((prev) => ({
                        ...prev,
                        facebook: e.target.value,
                      }))
                    }
                    className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-xs text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                    YouTube URL
                  </label>
                  <input
                    type="url"
                    maxLength={2048}
                    value={social.youtube}
                    onChange={(e) =>
                      setSocial((prev) => ({
                        ...prev,
                        youtube: e.target.value,
                      }))
                    }
                    className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-xs text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                    WhatsApp Concierge URL
                  </label>
                  <input
                    type="url"
                    maxLength={2048}
                    value={social.whatsapp}
                    onChange={(e) =>
                      setSocial((prev) => ({
                        ...prev,
                        whatsapp: e.target.value,
                      }))
                    }
                    className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-xs text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </Card>

          {/* Store Languages */}
          <Card className="border-[#E7DED2] bg-white p-5 sm:p-6">
            <div className="flex items-center gap-3 border-b border-[#E7DED2] pb-4">
              <span className="inline-flex h-10 w-10 items-center justify-center bg-[#F3EADD] text-[#461D28]">
                <Globe className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                  Store Languages
                </h3>
                <p className="text-xs text-[#695B53]">
                  Select regional storefronts and default language preference.
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-4">
              <AdminToggle
                checked={languages.show_switcher}
                onChange={(next) =>
                  setLanguages((prev) => ({ ...prev, show_switcher: next }))
                }
                label="Show Language Switcher on Storefront"
                description="Display language selector in the storefront footer for shoppers."
              />

              <div>
                <label
                  htmlFor="bt-default-lang"
                  className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
                >
                  Default Store Language
                </label>
                <select
                  id="bt-default-lang"
                  value={languages.default_lang}
                  onChange={(e) =>
                    setLanguages((prev) => ({
                      ...prev,
                      default_lang: e.target.value,
                    }))
                  }
                  className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                >
                  {AVAILABLE_LANGUAGES.filter((l) =>
                    languages.enabled_languages.includes(l.code)
                  ).map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {AVAILABLE_LANGUAGES.map((lang) => (
                  <AdminToggle
                    key={lang.code}
                    checked={languages.enabled_languages.includes(lang.code)}
                    onChange={() => toggleLanguageCode(lang.code)}
                    label={lang.label}
                  />
                ))}
              </div>
            </div>
          </Card>
        </div>

        {/* Home Page Google / SEO Editor */}
        <Card className="border-[#E7DED2] bg-white p-5 sm:p-6">
          <div className="flex items-center gap-3 border-b border-[#E7DED2] pb-4">
            <span className="inline-flex h-10 w-10 items-center justify-center bg-[#461D28] text-[#F8EDDA]">
              <Search className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                Home Page Google &amp; SEO Editor
              </h3>
              <p className="text-xs text-[#695B53]">
                Control search engine title, snippet description, social preview
                image, and indexing directive.
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <div>
                <label
                  htmlFor="seo-title"
                  className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
                >
                  Meta Title ({seo.meta_title.length}/70)
                </label>
                <input
                  id="seo-title"
                  type="text"
                  required
                  maxLength={160}
                  value={seo.meta_title}
                  onChange={(e) =>
                    setSeo((prev) => ({ ...prev, meta_title: e.target.value }))
                  }
                  className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="seo-desc"
                  className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
                >
                  Meta Description ({seo.meta_description.length}/160)
                </label>
                <textarea
                  id="seo-desc"
                  rows={3}
                  required
                  maxLength={320}
                  value={seo.meta_description}
                  onChange={(e) =>
                    setSeo((prev) => ({
                      ...prev,
                      meta_description: e.target.value,
                    }))
                  }
                  className="w-full border border-[#E7DED2] bg-[#FCF9F3] p-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="seo-og"
                  className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
                >
                  Social Share (OG) Image URL
                </label>
                <input
                  id="seo-og"
                  type="text"
                  maxLength={2048}
                  value={seo.og_image_url}
                  onChange={(e) =>
                    setSeo((prev) => ({
                      ...prev,
                      og_image_url: e.target.value,
                    }))
                  }
                  className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-xs text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>

              <AdminToggle
                checked={seo.robots_index}
                onChange={(next) =>
                  setSeo((prev) => ({ ...prev, robots_index: next }))
                }
                label="Allow Search Engine Indexing (robots: index, follow)"
                description="Turn Off only during private atelier maintenance to hide the store from Google search."
              />
            </div>

            {/* Live Search Preview Card */}
            <div className="lg:col-span-5">
              <div className="border border-[#E7DED2] bg-[#FCF9F3] p-4">
                <p className="text-[10px] font-semibold tracking-[0.16em] text-[#874E2B] uppercase">
                  Google Search Snippet Preview
                </p>
                <div className="mt-3 space-y-1.5 border border-[#E7DED2] bg-white p-4">
                  <p className="truncate font-mono text-[11px] text-[#695B53]">
                    https://jivfashion.in
                  </p>
                  <p className="line-clamp-2 font-serif text-base font-semibold text-[#461D28]">
                    {seo.meta_title || "JIV FASHION — Luxury Sarees"}
                  </p>
                  <p className="line-clamp-3 text-xs leading-relaxed text-[#695B53]">
                    {seo.meta_description ||
                      "Heirloom Banarasi & Kanjeevaram silk sarees."}
                  </p>
                  <p className="pt-1 font-mono text-[10px] text-[#874E2B]">
                    Indexing:{" "}
                    {seo.robots_index ? "index, follow" : "noindex, nofollow"}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5 flex justify-end border-t border-[#E7DED2] pt-4">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-10 cursor-pointer items-center justify-center bg-[#461D28] px-6 py-2 text-xs font-bold tracking-[0.14em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B] disabled:opacity-50"
            >
              {saving ? "Saving Settings..." : "Save Branding & SEO"}
            </button>
          </div>
        </Card>
      </form>
    </div>
  );
}

export const BrandingThemeSection = AdminBrandingThemeSection;
