"use client";

import { useState, type FormEvent } from "react";
import Image from "next/image";
import {
  Building2,
  Check,
  Globe,
  Image as ImageIcon,
  Mail,
  MapPin,
  Palette,
  Phone,
  Search,
  Share2,
  Sparkles,
  Upload,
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
import { safeClientMediaSrc } from "@/lib/security/client-url";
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

  // Store Identity, Address & Contact Details
  const [storeProfile, setStoreProfile] = useState<
    StoreConfig["store_profile"]
  >(() => ({
    ...storeConfig.store_profile,
  }));
  const [syncPolicyAndWhatsapp, setSyncPolicyAndWhatsapp] = useState(true);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [syncedUpdatedAt, setSyncedUpdatedAt] = useState(settings.updated_at);

  if (syncedUpdatedAt !== settings.updated_at) {
    setSyncedUpdatedAt(settings.updated_at);
    setTopBarText(settings.announcement_text ?? "");
    setSocial({ ...settings.store_config.footer_social });
    setLanguages({
      default_lang: settings.store_config.languages.default_lang,
      enabled_languages: [...settings.store_config.languages.enabled_languages],
      show_switcher: settings.store_config.languages.show_switcher,
    });
    setSeo({ ...settings.store_config.seo });
    setStoreProfile({ ...settings.store_config.store_profile });
  }

  async function handleLogoUpload(file: File) {
    setUploadingLogo(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("folder", "branding");
      const res = await fetch("/api/admin/media", {
        method: "POST",
        body: formData,
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Logo upload failed.");
      }
      const uploaded = (await res.json()) as { url: string };
      setStoreProfile((prev) => ({ ...prev, logo_url: uploaded.url }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Logo upload failed.");
    } finally {
      setUploadingLogo(false);
    }
  }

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

  async function handleSaveStoreProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    setError(null);
    try {
      const cleanedEmail = storeProfile.support_email.trim();
      const cleanedPhone = storeProfile.support_phone.trim();
      const patchBody: Record<string, unknown> = {
          store_config: {
          store_profile: {
            logo_url: storeProfile.logo_url.trim(),
            brand_name: storeProfile.brand_name.trim() || "JIV FASHION",
            brand_tagline: storeProfile.brand_tagline.trim(),
            brand_description: storeProfile.brand_description.trim(),
            legal_name: storeProfile.legal_name.trim(),
            gstin: storeProfile.gstin.trim().toUpperCase(),
            hsn_code: storeProfile.hsn_code.trim() || "HSN 5007",
            address_line: storeProfile.address_line.trim(),
            city_state: storeProfile.city_state.trim(),
            pincode: storeProfile.pincode.trim(),
            support_email: cleanedEmail,
            support_phone: cleanedPhone,
            business_hours: storeProfile.business_hours.trim(),
            copyright_text: storeProfile.copyright_text.trim(),
          },
          ...(syncPolicyAndWhatsapp && cleanedPhone
            ? {
                whatsapp: {
                  business_phone: cleanedPhone,
                },
              }
            : {}),
        },
        ...(syncPolicyAndWhatsapp && (cleanedEmail || cleanedPhone)
          ? {
              exchange_policy: {
                ...(cleanedEmail ? { support_email: cleanedEmail } : {}),
                ...(cleanedPhone ? { support_whatsapp: cleanedPhone } : {}),
              },
            }
          : {}),
      };

      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patchBody),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(
          body?.error ?? "Failed to update store address & contact details."
        );
      }
      setFeedback(
        "Store address, email, phone, and business identity published live."
      );
      notifyStorefrontUpdated("store-profile");
      await Promise.all([onRefresh(), refreshConfig()]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save store address and contact details."
      );
    } finally {
      setSaving(false);
    }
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

      {/* Store Address, Email, Phone & Business Identity */}
      <Card className="border-[#E7DED2] bg-white p-5 sm:p-6">
        <form onSubmit={handleSaveStoreProfile} className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7DED2] pb-4">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-10 w-10 items-center justify-center bg-[#461D28] text-[#F8EDDA]">
                <Building2 className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[10px] font-semibold tracking-[0.2em] text-[#874E2B] uppercase">
                  Footer, Invoices, Policy &amp; Schema Details
                </p>
                <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                  Store Address, Email &amp; Business Details
                </h3>
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-10 cursor-pointer items-center justify-center bg-[#461D28] px-5 py-2 text-xs font-bold tracking-[0.14em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B] disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Store Details"}
            </button>
          </div>

          <div className="flex flex-col gap-4 border border-[#E7DED2] bg-[#FCF9F3] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-36 shrink-0 items-center justify-center border border-[#E7DED2] bg-white p-1.5">
                {storeProfile.logo_url?.trim() ? (
                  <Image
                    src={safeClientMediaSrc(
                      storeProfile.logo_url === "/images/jiv-fashion-logo.jpg"
                        ? "/images/jiv-fashion-logo.png"
                        : storeProfile.logo_url,
                      "/images/jiv-fashion-logo.png"
                    )}
                    alt={storeProfile.brand_name || "Jiv Fashion"}
                    width={180}
                    height={67}
                    unoptimized
                    className="h-full w-auto object-contain"
                  />
                ) : (
                  <ImageIcon className="h-6 w-6 text-[#874E2B]/50" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <label
                  htmlFor="sp-logo-url"
                  className="block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
                >
                  Brand Logo URL (Header, Footer, Admin &amp; Invoices)
                </label>
                <input
                  id="sp-logo-url"
                  type="text"
                  maxLength={2048}
                  value={storeProfile.logo_url ?? ""}
                  onChange={(e) =>
                    setStoreProfile((prev) => ({
                      ...prev,
                      logo_url: e.target.value,
                    }))
                  }
                  placeholder="/images/jiv-fashion-logo.png"
                  className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 font-mono text-xs text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>
            </div>
            <label className="inline-flex min-h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 border border-[#874E2B] bg-white px-4 py-2 text-xs font-semibold text-[#461D28] uppercase hover:bg-[#F3EADD]">
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{uploadingLogo ? "Uploading..." : "Upload Logo"}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleLogoUpload(file);
                }}
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label
                htmlFor="sp-brand-name"
                className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
              >
                Store / Brand Name
              </label>
              <input
                id="sp-brand-name"
                type="text"
                required
                maxLength={80}
                value={storeProfile.brand_name}
                onChange={(e) =>
                  setStoreProfile((prev) => ({
                    ...prev,
                    brand_name: e.target.value,
                  }))
                }
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="sp-brand-tagline"
                className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
              >
                Brand Tagline
              </label>
              <input
                id="sp-brand-tagline"
                type="text"
                maxLength={140}
                value={storeProfile.brand_tagline}
                onChange={(e) =>
                  setStoreProfile((prev) => ({
                    ...prev,
                    brand_tagline: e.target.value,
                  }))
                }
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="sp-legal-name"
                className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
              >
                Legal / Company Name (Invoices)
              </label>
              <input
                id="sp-legal-name"
                type="text"
                maxLength={160}
                value={storeProfile.legal_name}
                onChange={(e) =>
                  setStoreProfile((prev) => ({
                    ...prev,
                    legal_name: e.target.value,
                  }))
                }
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="sp-support-email"
                className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
              >
                <Mail className="h-3.5 w-3.5 text-[#874E2B]" aria-hidden="true" />
                Contact / Support Email
              </label>
              <input
                id="sp-support-email"
                type="email"
                maxLength={254}
                value={storeProfile.support_email}
                onChange={(e) =>
                  setStoreProfile((prev) => ({
                    ...prev,
                    support_email: e.target.value,
                  }))
                }
                placeholder="concierge@jivfashion.in"
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="sp-support-phone"
                className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
              >
                <Phone className="h-3.5 w-3.5 text-[#874E2B]" aria-hidden="true" />
                Contact Phone / WhatsApp
              </label>
              <input
                id="sp-support-phone"
                type="text"
                maxLength={40}
                value={storeProfile.support_phone}
                onChange={(e) =>
                  setStoreProfile((prev) => ({
                    ...prev,
                    support_phone: e.target.value,
                  }))
                }
                placeholder="+91 98200 11223"
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 font-mono text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="sp-business-hours"
                className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
              >
                Atelier Support Hours
              </label>
              <input
                id="sp-business-hours"
                type="text"
                maxLength={100}
                value={storeProfile.business_hours}
                onChange={(e) =>
                  setStoreProfile((prev) => ({
                    ...prev,
                    business_hours: e.target.value,
                  }))
                }
                placeholder="10:30 AM – 7:30 PM IST (Mon–Sat)"
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="sp-address-line"
                className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
              >
                <MapPin className="h-3.5 w-3.5 text-[#874E2B]" aria-hidden="true" />
                Atelier / Showroom Address
              </label>
              <input
                id="sp-address-line"
                type="text"
                maxLength={320}
                value={storeProfile.address_line}
                onChange={(e) =>
                  setStoreProfile((prev) => ({
                    ...prev,
                    address_line: e.target.value,
                  }))
                }
                placeholder="Street, Shop/Suite No., Landmark, Area"
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="sp-city-state"
                  className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
                >
                  City &amp; State
                </label>
                <input
                  id="sp-city-state"
                  type="text"
                  maxLength={140}
                  value={storeProfile.city_state}
                  onChange={(e) =>
                    setStoreProfile((prev) => ({
                      ...prev,
                      city_state: e.target.value,
                    }))
                  }
                  placeholder="Surat, Gujarat"
                  className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="sp-pincode"
                  className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
                >
                  PIN Code
                </label>
                <input
                  id="sp-pincode"
                  type="text"
                  maxLength={16}
                  value={storeProfile.pincode}
                  onChange={(e) =>
                    setStoreProfile((prev) => ({
                      ...prev,
                      pincode: e.target.value,
                    }))
                  }
                  placeholder="395002"
                  className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 font-mono text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="sp-gstin"
                className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
              >
                GSTIN (Optional — Shown on Invoices)
              </label>
              <input
                id="sp-gstin"
                type="text"
                maxLength={24}
                value={storeProfile.gstin}
                onChange={(e) =>
                  setStoreProfile((prev) => ({
                    ...prev,
                    gstin: e.target.value.toUpperCase(),
                  }))
                }
                placeholder="24AAACJ1234F1Z5"
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 font-mono text-sm text-[#2D2020] uppercase focus:border-[#461D28] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="sp-hsn"
                className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
              >
                Default HSN Label
              </label>
              <input
                id="sp-hsn"
                type="text"
                maxLength={24}
                value={storeProfile.hsn_code}
                onChange={(e) =>
                  setStoreProfile((prev) => ({
                    ...prev,
                    hsn_code: e.target.value,
                  }))
                }
                placeholder="HSN 5007"
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 font-mono text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="sp-copyright"
                className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
              >
                Footer Legal / Copyright Line
              </label>
              <input
                id="sp-copyright"
                type="text"
                maxLength={240}
                value={storeProfile.copyright_text}
                onChange={(e) =>
                  setStoreProfile((prev) => ({
                    ...prev,
                    copyright_text: e.target.value,
                  }))
                }
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-xs text-[#2D2020] focus:border-[#461D28] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label
                htmlFor="sp-description"
                className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
              >
                Footer Brand Story / About Summary
              </label>
              <textarea
                id="sp-description"
                rows={2}
                maxLength={500}
                value={storeProfile.brand_description}
                onChange={(e) =>
                  setStoreProfile((prev) => ({
                    ...prev,
                    brand_description: e.target.value,
                  }))
                }
                className="w-full border border-[#E7DED2] bg-[#FCF9F3] p-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
              />
            </div>
          </div>

          <AdminToggle
            checked={syncPolicyAndWhatsapp}
            onChange={setSyncPolicyAndWhatsapp}
            label="Sync Email & Phone to Exchange Policy & WhatsApp Desk"
            description="When enabled, saving Contact Email & Phone here also updates Exchange & Returns support info and WhatsApp concierge number automatically."
          />
        </form>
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
