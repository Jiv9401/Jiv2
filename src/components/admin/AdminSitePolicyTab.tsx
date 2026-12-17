"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Check,
  ExternalLink,
  Image as ImageIcon,
  Palette,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import type { AdminDashboardPayload } from "@/lib/admin/analytics";
import { SEASONAL_THEME_MANIFESTS } from "@/themes/registry";
import type { SeasonalThemeId } from "@/themes/types";
import type { ExchangeReturnPolicy } from "@/types/database";
import { Card } from "@/components/ui/card";

export interface AdminSitePolicyTabProps {
  data: AdminDashboardPayload;
  onRefresh: () => Promise<void>;
}

export function AdminSitePolicyTab({
  data,
  onRefresh,
}: AdminSitePolicyTabProps) {
  const { settings } = data;

  // Theme Switcher
  const [activatingThemeId, setActivatingThemeId] =
    useState<SeasonalThemeId | null>(null);
  const [themeFeedback, setThemeFeedback] = useState<string | null>(null);
  const [themeError, setThemeError] = useState<string | null>(null);

  // Hero & Fees State
  const [announcementText, setAnnouncementText] = useState(
    settings.announcement_text ?? ""
  );
  const [heroHeadline, setHeroHeadline] = useState(settings.hero_headline);
  const [heroSubheadline, setHeroSubheadline] = useState(
    settings.hero_subheadline
  );
  const [heroMediaUrl, setHeroMediaUrl] = useState(settings.hero_media_url);
  const [freeShippingThreshold, setFreeShippingThreshold] = useState(
    String(settings.free_shipping_threshold_inr)
  );
  const [fallPicoFee, setFallPicoFee] = useState(
    String(settings.fall_pico_fee_inr)
  );
  const [blouseStitchingFee, setBlouseStitchingFee] = useState(
    String(settings.blouse_stitching_fee_inr)
  );
  const [savingHero, setSavingHero] = useState(false);
  const [uploadingHeroMedia, setUploadingHeroMedia] = useState(false);
  const [heroFeedback, setHeroFeedback] = useState<string | null>(null);
  const [heroError, setHeroError] = useState<string | null>(null);

  // Exchange & Return Policy State
  const [policy, setPolicy] = useState<ExchangeReturnPolicy>(() =>
    structuredClone(settings.exchange_policy)
  );
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [policyFeedback, setPolicyFeedback] = useState<string | null>(null);
  const [policyError, setPolicyError] = useState<string | null>(null);

  async function handleActivateTheme(themeId: SeasonalThemeId) {
    setActivatingThemeId(themeId);
    setThemeFeedback(null);
    setThemeError(null);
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
        throw new Error(body?.error ?? "Failed to activate seasonal theme");
      }
      setThemeFeedback(
        `${SEASONAL_THEME_MANIFESTS[themeId].name} is now live on the storefront.`
      );
      await onRefresh();
    } catch (err) {
      setThemeError(
        err instanceof Error ? err.message : "Failed to switch theme"
      );
    } finally {
      setActivatingThemeId(null);
    }
  }

  async function handleHeroMediaUpload(file: File) {
    setUploadingHeroMedia(true);
    setHeroError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("folder", "drapes");
      const res = await fetch("/api/admin/media", {
        method: "POST",
        body: formData,
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Media upload failed");
      }
      const uploaded = (await res.json()) as { url: string };
      setHeroMediaUrl(uploaded.url);
    } catch (err) {
      setHeroError(
        err instanceof Error ? err.message : "Unable to upload hero media"
      );
    } finally {
      setUploadingHeroMedia(false);
    }
  }

  async function handleSaveHeroAndFees(e: React.FormEvent) {
    e.preventDefault();
    setSavingHero(true);
    setHeroFeedback(null);
    setHeroError(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          announcement_text: announcementText.trim() || null,
          hero_headline: heroHeadline.trim(),
          hero_subheadline: heroSubheadline.trim(),
          hero_media_url: heroMediaUrl.trim(),
          free_shipping_threshold_inr: Number(freeShippingThreshold || 0),
          fall_pico_fee_inr: Number(fallPicoFee || 0),
          blouse_stitching_fee_inr: Number(blouseStitchingFee || 0),
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Failed to save storefront settings");
      }
      setHeroFeedback("Storefront hero, announcement & tailoring fees saved.");
      await onRefresh();
    } catch (err) {
      setHeroError(
        err instanceof Error ? err.message : "Failed to save settings"
      );
    } finally {
      setSavingHero(false);
    }
  }

  async function handleSavePolicy(e: React.FormEvent) {
    e.preventDefault();
    setSavingPolicy(true);
    setPolicyFeedback(null);
    setPolicyError(null);
    try {
      const cleanPolicy: ExchangeReturnPolicy = {
        ...policy,
        return_window_days: Number(policy.return_window_days) || 0,
        exchange_window_days: Number(policy.exchange_window_days) || 0,
        reverse_pickup_fee_inr: Number(policy.reverse_pickup_fee_inr) || 0,
        refund_processing_days: Number(policy.refund_processing_days) || 0,
        eligibility_points: policy.eligibility_points
          .map((p) => p.trim())
          .filter(Boolean),
        non_returnable_points: policy.non_returnable_points
          .map((p) => p.trim())
          .filter(Boolean),
        how_it_works_steps: policy.how_it_works_steps
          .map((step) => ({
            title: step.title.trim(),
            detail: step.detail.trim(),
          }))
          .filter((step) => step.title || step.detail),
      };

      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ exchange_policy: cleanPolicy }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Failed to update exchange policy");
      }
      setPolicyFeedback(
        "Exchange & Return Policy published to /exchange-and-returns."
      );
      await onRefresh();
    } catch (err) {
      setPolicyError(
        err instanceof Error ? err.message : "Policy update failed"
      );
    } finally {
      setSavingPolicy(false);
    }
  }

  const themeManifests = Object.values(SEASONAL_THEME_MANIFESTS);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] font-semibold tracking-[0.22em] text-[#874E2B] uppercase">
          Atelier CMS &amp; Storefront Controls
        </p>
        <h2 className="mt-1 font-serif text-2xl font-medium text-[#2D2020] sm:text-3xl">
          Seasonal Theme Engine, Hero &amp; Return Policy CMS
        </h2>
      </div>

      {/* Admin-Only Seasonal Theme Switcher */}
      <Card className="border-[#E7DED2] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7DED2] pb-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center bg-[#461D28] text-[#F8EDDA]">
              <Palette className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[10px] font-semibold tracking-[0.2em] text-[#874E2B] uppercase">
                Admin-Only Dynamic Theme Registry
              </p>
              <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                Seasonal Theme Switcher
              </h3>
            </div>
          </div>
          <span className="border border-[#E7DED2] bg-[#F3EADD] px-3 py-1 text-xs font-bold tracking-[0.12em] text-[#461D28] uppercase">
            Active:{" "}
            {SEASONAL_THEME_MANIFESTS[settings.active_theme_id]?.name ??
              settings.active_theme_id}
          </span>
        </div>

        {themeFeedback ? (
          <div className="mt-4 border border-[#461D28]/30 bg-[#F3EADD] px-4 py-3 text-xs font-semibold text-[#461D28]">
            {themeFeedback}
          </div>
        ) : null}
        {themeError ? (
          <div className="mt-4 border border-[#8C4A30] bg-[#F3EADD] px-4 py-3 text-xs font-semibold text-[#31121B]">
            {themeError}
          </div>
        ) : null}

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
          {themeManifests.map((theme) => {
            const isActive = settings.active_theme_id === theme.id;
            const isSaving = activatingThemeId === theme.id;

            return (
              <div
                key={theme.id}
                className={`flex flex-col justify-between border p-4 transition-colors ${
                  isActive
                    ? "border-[#461D28] bg-[#FCF9F3] ring-1 ring-[#461D28]"
                    : "border-[#E7DED2] bg-white hover:border-[#874E2B]"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="border border-[#E7DED2] bg-[#F3EADD] px-2 py-0.5 text-[10px] font-bold tracking-[0.12em] text-[#461D28] uppercase">
                      {theme.badgeText}
                    </span>
                    <div className="flex items-center gap-1">
                      {theme.swatchPreview.map((hex, i) => (
                        <span
                          key={`${theme.id}-swatch-${i}`}
                          title={hex}
                          className="h-4 w-4 border border-[#2D2020]/20"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>

                  <h4 className="mt-3 font-serif text-lg font-semibold text-[#2D2020]">
                    {theme.name}
                  </h4>
                  <p className="mt-1 text-xs leading-relaxed text-[#695B53]">
                    {theme.tagline}
                  </p>
                  <p className="mt-2 border-t border-[#E7DED2] pt-2 text-[11px] text-[#874E2B]">
                    {theme.bannerCopy}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isActive || isSaving}
                  onClick={() => {
                    void handleActivateTheme(theme.id);
                  }}
                  className={`mt-4 inline-flex min-h-10 w-full items-center justify-center gap-1.5 px-3 py-2 text-[11px] font-bold tracking-[0.14em] uppercase transition-colors ${
                    isActive
                      ? "cursor-default bg-[#461D28] text-[#F8EDDA]"
                      : "border border-[#461D28] bg-[#FCF9F3] text-[#461D28] hover:bg-[#461D28] hover:text-[#F8EDDA] disabled:opacity-50"
                  }`}
                >
                  {isActive ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Active Theme</span>
                    </>
                  ) : (
                    <span>
                      {isSaving ? "Activating..." : "Activate Theme"}
                    </span>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Hero & Fees Editor */}
      <Card className="border-[#E7DED2] bg-white p-5 sm:p-6">
        <div className="flex items-center gap-3 border-b border-[#E7DED2] pb-4">
          <span className="inline-flex h-10 w-10 items-center justify-center bg-[#F3EADD] text-[#874E2B]">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[10px] font-semibold tracking-[0.2em] text-[#874E2B] uppercase">
              Homepage Editorial &amp; Atelier Tailoring
            </p>
            <h3 className="font-serif text-xl font-medium text-[#2D2020]">
              Hero Copy, Announcement &amp; Service Fees
            </h3>
          </div>
        </div>

        {heroFeedback ? (
          <div className="mt-4 border border-[#461D28]/30 bg-[#F3EADD] px-4 py-3 text-xs font-semibold text-[#461D28]">
            {heroFeedback}
          </div>
        ) : null}
        {heroError ? (
          <div className="mt-4 border border-[#8C4A30] bg-[#F3EADD] px-4 py-3 text-xs font-semibold text-[#31121B]">
            {heroError}
          </div>
        ) : null}

        <form onSubmit={handleSaveHeroAndFees} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="lg:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                Top Announcement Bar Text
              </label>
              <input
                type="text"
                maxLength={300}
                value={announcementText}
                onChange={(e) => setAnnouncementText(e.target.value)}
                placeholder="Complimentary insured pan-India courier..."
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                Hero Headline
              </label>
              <input
                type="text"
                required
                maxLength={200}
                value={heroHeadline}
                onChange={(e) => setHeroHeadline(e.target.value)}
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                Hero Media URL
              </label>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  required
                  maxLength={2048}
                  value={heroMediaUrl}
                  onChange={(e) => setHeroMediaUrl(e.target.value)}
                  className="min-h-10 min-w-[200px] flex-1 border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
                <label className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 border border-[#874E2B] bg-[#F3EADD] px-3 text-xs font-bold tracking-[0.12em] text-[#461D28] uppercase hover:bg-[#E7DED2]">
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{uploadingHeroMedia ? "Uploading..." : "Upload"}</span>
                  <input
                    type="file"
                    accept="image/*,video/*"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleHeroMediaUpload(file);
                    }}
                  />
                </label>
              </div>
            </div>

            <div className="lg:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                Hero Subheadline
              </label>
              <textarea
                rows={2}
                required
                maxLength={400}
                value={heroSubheadline}
                onChange={(e) => setHeroSubheadline(e.target.value)}
                className="w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 py-2 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:col-span-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Free Shipping Threshold (INR)
                </label>
                <input
                  type="number"
                  min={0}
                  value={freeShippingThreshold}
                  onChange={(e) => setFreeShippingThreshold(e.target.value)}
                  className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Fall &amp; Pico Fee (INR)
                </label>
                <input
                  type="number"
                  min={0}
                  value={fallPicoFee}
                  onChange={(e) => setFallPicoFee(e.target.value)}
                  className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Blouse Stitching Fee (INR)
                </label>
                <input
                  type="number"
                  min={0}
                  value={blouseStitchingFee}
                  onChange={(e) => setBlouseStitchingFee(e.target.value)}
                  className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {heroMediaUrl ? (
            <div className="flex items-center gap-3 border border-[#E7DED2] bg-[#FCF9F3] p-3">
              <ImageIcon className="h-4 w-4 text-[#874E2B]" aria-hidden="true" />
              <span className="truncate text-xs text-[#695B53]">
                Active Hero Asset: {heroMediaUrl}
              </span>
            </div>
          ) : null}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingHero}
              className="min-h-10 border border-[#31121B] bg-[#461D28] px-5 py-2 text-xs font-bold tracking-[0.14em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#682D3D] disabled:opacity-50"
            >
              {savingHero ? "Saving..." : "Save Storefront & Fees"}
            </button>
          </div>
        </form>
      </Card>

      {/* Full Exchange & Return Policy CMS Editor */}
      <Card className="border-[#E7DED2] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7DED2] pb-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center bg-[#461D28] text-[#F8EDDA]">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[10px] font-semibold tracking-[0.2em] text-[#874E2B] uppercase">
                Client Assurance CMS
              </p>
              <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                Exchange &amp; Return Policy Editor
              </h3>
            </div>
          </div>

          <Link
            href="/exchange-and-returns"
            className="inline-flex min-h-10 items-center gap-1.5 border border-[#E7DED2] bg-[#FCF9F3] px-4 py-2 text-xs font-semibold tracking-[0.14em] text-[#461D28] uppercase hover:border-[#461D28]"
          >
            <span>Preview Live Policy</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {policyFeedback ? (
          <div className="mt-4 border border-[#461D28]/30 bg-[#F3EADD] px-4 py-3 text-xs font-semibold text-[#461D28]">
            {policyFeedback}
          </div>
        ) : null}
        {policyError ? (
          <div className="mt-4 border border-[#8C4A30] bg-[#F3EADD] px-4 py-3 text-xs font-semibold text-[#31121B]">
            {policyError}
          </div>
        ) : null}

        <form onSubmit={handleSavePolicy} className="mt-5 space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                Return Window (Days)
              </label>
              <input
                type="number"
                min={0}
                value={policy.return_window_days}
                onChange={(e) =>
                  setPolicy((p) => ({
                    ...p,
                    return_window_days: Number(e.target.value),
                  }))
                }
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm focus:border-[#461D28] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                Exchange Window (Days)
              </label>
              <input
                type="number"
                min={0}
                value={policy.exchange_window_days}
                onChange={(e) =>
                  setPolicy((p) => ({
                    ...p,
                    exchange_window_days: Number(e.target.value),
                  }))
                }
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm focus:border-[#461D28] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                Reverse Pickup Fee (INR)
              </label>
              <input
                type="number"
                min={0}
                value={policy.reverse_pickup_fee_inr}
                onChange={(e) =>
                  setPolicy((p) => ({
                    ...p,
                    reverse_pickup_fee_inr: Number(e.target.value),
                  }))
                }
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm focus:border-[#461D28] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                Refund Processing (Days)
              </label>
              <input
                type="number"
                min={1}
                value={policy.refund_processing_days}
                onChange={(e) =>
                  setPolicy((p) => ({
                    ...p,
                    refund_processing_days: Number(e.target.value),
                  }))
                }
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm focus:border-[#461D28] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                Free Exchange Note
              </label>
              <input
                type="text"
                maxLength={400}
                value={policy.free_exchange_note}
                onChange={(e) =>
                  setPolicy((p) => ({
                    ...p,
                    free_exchange_note: e.target.value,
                  }))
                }
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm focus:border-[#461D28] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                Support Email
              </label>
              <input
                type="email"
                maxLength={254}
                value={policy.support_email}
                onChange={(e) =>
                  setPolicy((p) => ({ ...p, support_email: e.target.value }))
                }
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm focus:border-[#461D28] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                Support WhatsApp
              </label>
              <input
                type="text"
                maxLength={30}
                value={policy.support_whatsapp}
                onChange={(e) =>
                  setPolicy((p) => ({
                    ...p,
                    support_whatsapp: e.target.value,
                  }))
                }
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm focus:border-[#461D28] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                Last Updated Label
              </label>
              <input
                type="text"
                maxLength={60}
                value={policy.last_updated_label}
                onChange={(e) =>
                  setPolicy((p) => ({
                    ...p,
                    last_updated_label: e.target.value,
                  }))
                }
                placeholder="December 2026"
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm focus:border-[#461D28] focus:outline-none"
              />
            </div>
          </div>

          {/* Eligibility Points */}
          <div className="space-y-3 border-t border-[#E7DED2] pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold tracking-[0.16em] text-[#461D28] uppercase">
                Eligibility Checklist Points ({policy.eligibility_points.length})
              </h4>
              <button
                type="button"
                onClick={() =>
                  setPolicy((p) => ({
                    ...p,
                    eligibility_points: [...p.eligibility_points, ""],
                  }))
                }
                className="inline-flex min-h-10 items-center gap-1.5 border border-[#E7DED2] bg-[#FCF9F3] px-3 text-xs font-semibold text-[#461D28] hover:border-[#461D28]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Eligibility Point</span>
              </button>
            </div>

            <div className="space-y-2">
              {policy.eligibility_points.map((point, index) => (
                <div key={`elig-${index}`} className="flex gap-2">
                  <input
                    type="text"
                    maxLength={600}
                    value={point}
                    onChange={(e) =>
                      setPolicy((p) => ({
                        ...p,
                        eligibility_points: p.eligibility_points.map((item, i) =>
                          i === index ? e.target.value : item
                        ),
                      }))
                    }
                    className="min-h-10 flex-1 border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={`Remove eligibility point ${index + 1}`}
                    onClick={() =>
                      setPolicy((p) => ({
                        ...p,
                        eligibility_points: p.eligibility_points.filter(
                          (_, i) => i !== index
                        ),
                      }))
                    }
                    className="inline-flex min-h-10 min-w-10 items-center justify-center border border-[#E7DED2] bg-white text-[#8C4A30] hover:border-[#8C4A30] hover:bg-[#F3EADD]"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Non-Returnable Points */}
          <div className="space-y-3 border-t border-[#E7DED2] pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold tracking-[0.16em] text-[#8C4A30] uppercase">
                Non-Returnable &amp; Custom Exclusions (
                {policy.non_returnable_points.length})
              </h4>
              <button
                type="button"
                onClick={() =>
                  setPolicy((p) => ({
                    ...p,
                    non_returnable_points: [...p.non_returnable_points, ""],
                  }))
                }
                className="inline-flex min-h-10 items-center gap-1.5 border border-[#E7DED2] bg-[#FCF9F3] px-3 text-xs font-semibold text-[#461D28] hover:border-[#461D28]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Exclusion Point</span>
              </button>
            </div>

            <div className="space-y-2">
              {policy.non_returnable_points.map((point, index) => (
                <div key={`nonret-${index}`} className="flex gap-2">
                  <input
                    type="text"
                    maxLength={600}
                    value={point}
                    onChange={(e) =>
                      setPolicy((p) => ({
                        ...p,
                        non_returnable_points: p.non_returnable_points.map(
                          (item, i) => (i === index ? e.target.value : item)
                        ),
                      }))
                    }
                    className="min-h-10 flex-1 border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={`Remove exclusion point ${index + 1}`}
                    onClick={() =>
                      setPolicy((p) => ({
                        ...p,
                        non_returnable_points: p.non_returnable_points.filter(
                          (_, i) => i !== index
                        ),
                      }))
                    }
                    className="inline-flex min-h-10 min-w-10 items-center justify-center border border-[#E7DED2] bg-white text-[#8C4A30] hover:border-[#8C4A30] hover:bg-[#F3EADD]"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* How It Works Steps */}
          <div className="space-y-3 border-t border-[#E7DED2] pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold tracking-[0.16em] text-[#461D28] uppercase">
                How It Works Steps ({policy.how_it_works_steps.length})
              </h4>
              <button
                type="button"
                onClick={() =>
                  setPolicy((p) => ({
                    ...p,
                    how_it_works_steps: [
                      ...p.how_it_works_steps,
                      { title: "", detail: "" },
                    ],
                  }))
                }
                className="inline-flex min-h-10 items-center gap-1.5 border border-[#E7DED2] bg-[#FCF9F3] px-3 text-xs font-semibold text-[#461D28] hover:border-[#461D28]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Step</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {policy.how_it_works_steps.map((step, index) => (
                <div
                  key={`step-${index}`}
                  className="space-y-2 border border-[#E7DED2] bg-[#FCF9F3] p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold tracking-[0.16em] text-[#874E2B] uppercase">
                      Step {index + 1}
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove step ${index + 1}`}
                      onClick={() =>
                        setPolicy((p) => ({
                          ...p,
                          how_it_works_steps: p.how_it_works_steps.filter(
                            (_, i) => i !== index
                          ),
                        }))
                      }
                      className="inline-flex min-h-10 min-w-10 items-center justify-center border border-[#E7DED2] bg-white text-[#8C4A30] hover:border-[#8C4A30]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                  <input
                    type="text"
                    maxLength={160}
                    placeholder="Step title"
                    value={step.title}
                    onChange={(e) =>
                      setPolicy((p) => ({
                        ...p,
                        how_it_works_steps: p.how_it_works_steps.map((s, i) =>
                          i === index ? { ...s, title: e.target.value } : s
                        ),
                      }))
                    }
                    className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-sm font-medium text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                  />
                  <textarea
                    rows={2}
                    maxLength={600}
                    placeholder="Step detail"
                    value={step.detail}
                    onChange={(e) =>
                      setPolicy((p) => ({
                        ...p,
                        how_it_works_steps: p.how_it_works_steps.map((s, i) =>
                          i === index ? { ...s, detail: e.target.value } : s
                        ),
                      }))
                    }
                    className="w-full border border-[#E7DED2] bg-white px-3 py-2 text-xs text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end border-t border-[#E7DED2] pt-4">
            <button
              type="submit"
              disabled={savingPolicy}
              className="min-h-10 border border-[#31121B] bg-[#461D28] px-6 py-2 text-xs font-bold tracking-[0.14em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#682D3D] disabled:opacity-50"
            >
              {savingPolicy
                ? "Publishing..."
                : "Save Exchange & Return Policy"}
            </button>
          </div>
        </form>
      </Card>
    </div>
  );
}
