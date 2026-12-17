"use client";

import { useState, type FormEvent } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  Megaphone,
  Rss,
  Share2,
} from "lucide-react";
import type { AdminDashboardPayload } from "@/lib/admin/analytics";
import type { StoreConfig } from "@/types/database";
import { AdminToggle } from "@/components/admin/AdminToggle";
import {
  notifyStorefrontUpdated,
  useStorefrontConfig,
} from "@/components/storefront/StorefrontConfigProvider";
import { Card } from "@/components/ui/card";

export interface AdminMarketingPixelSectionProps {
  data: AdminDashboardPayload;
  onRefresh: () => Promise<void>;
}

export function AdminMarketingPixelSection({
  data,
  onRefresh,
}: AdminMarketingPixelSectionProps) {
  const initialMarketing = data.settings.store_config.marketing;
  const { refreshConfig } = useStorefrontConfig();
  const [marketing, setMarketing] = useState<StoreConfig["marketing"]>(() => ({
    ...initialMarketing,
  }));
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedFeed, setCopiedFeed] = useState(false);

  const feedPath = "/api/feeds/google-shopping";

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);
    setError(null);

    try {
      const payload: StoreConfig["marketing"] = {
        meta_pixel_enabled: marketing.meta_pixel_enabled,
        meta_pixel_id: marketing.meta_pixel_id.trim(),
        meta_capi_enabled: marketing.meta_capi_enabled,
        instagram_shop_enabled: marketing.instagram_shop_enabled,
        google_shopping_enabled: marketing.google_shopping_enabled,
        google_merchant_id: marketing.google_merchant_id.trim(),
      };

      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          store_config: {
            marketing: payload,
          },
        }),
      });

      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(
          body?.error ?? "Failed to save Marketing & Pixel settings."
        );
      }

      setFeedback("Meta Ads, Pixel & Google Shopping configuration saved.");
      notifyStorefrontUpdated("marketing");
      await Promise.all([onRefresh(), refreshConfig()]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save Marketing & Pixel configuration."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleCopyFeedUrl() {
    try {
      const fullUrl =
        typeof window !== "undefined"
          ? `${window.location.origin}${feedPath}`
          : feedPath;
      await navigator.clipboard.writeText(fullUrl);
      setCopiedFeed(true);
      setTimeout(() => setCopiedFeed(false), 2000);
    } catch {
      setCopiedFeed(false);
    }
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.22em] text-[#874E2B] uppercase">
            Growth &amp; Attribution
          </p>
          <h2 className="mt-1 font-serif text-2xl font-medium text-[#2D2020] sm:text-3xl">
            Marketing, Meta Pixel &amp; Google Shopping
          </h2>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex min-h-10 items-center justify-center gap-2 border border-[#31121B] bg-[#461D28] px-5 py-2 text-xs font-bold tracking-[0.14em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B] disabled:opacity-50"
        >
          {saving ? "Saving..." : "Save Marketing Settings"}
        </button>
      </div>

      {feedback ? (
        <div className="border border-[#461D28]/30 bg-[#F3EADD] px-4 py-3 text-xs font-semibold text-[#461D28]">
          {feedback}
        </div>
      ) : null}

      {error ? (
        <div className="border border-[#8C4A30] bg-[#F3EADD] px-4 py-3 text-xs font-semibold text-[#31121B]">
          {error}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Meta Ads (Facebook + Instagram) */}
        <Card className="border-[#E7DED2] bg-white p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3 border-b border-[#E7DED2] pb-4">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center bg-[#461D28] text-[#F8EDDA]">
                <Share2 className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[10px] font-semibold tracking-[0.2em] text-[#874E2B] uppercase">
                  Meta Commerce &amp; Tracking
                </p>
                <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                  Meta Ads (Facebook + Instagram)
                </h3>
              </div>
            </div>
            <span
              className={`border px-2.5 py-1 text-[10px] font-bold tracking-[0.14em] uppercase ${
                marketing.meta_pixel_enabled
                  ? "border-[#461D28] bg-[#F3EADD] text-[#461D28]"
                  : "border-[#E7DED2] bg-[#FCF9F3] text-[#695B53]"
              }`}
            >
              {marketing.meta_pixel_enabled ? "Pixel Active" : "Paused"}
            </span>
          </div>

          <div className="mt-5 space-y-3">
            <AdminToggle
              checked={marketing.meta_pixel_enabled}
              onChange={(next) =>
                setMarketing((prev) => ({ ...prev, meta_pixel_enabled: next }))
              }
              label="Meta Pixel Tracking"
              description="Track ViewContent, AddToCart, InitiateCheckout, and Purchase events for bridal saree campaigns."
            />

            <div>
              <label
                htmlFor="meta-pixel-id"
                className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
              >
                Meta Pixel ID
              </label>
              <input
                id="meta-pixel-id"
                type="text"
                maxLength={40}
                value={marketing.meta_pixel_id}
                onChange={(e) =>
                  setMarketing((prev) => ({
                    ...prev,
                    meta_pixel_id: e.target.value,
                  }))
                }
                placeholder="e.g. 104928374650192"
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 font-mono text-sm text-[#2D2020] placeholder:text-[#695B53]/70 focus:border-[#461D28] focus:outline-none"
              />
            </div>

            <AdminToggle
              checked={marketing.meta_capi_enabled}
              onChange={(next) =>
                setMarketing((prev) => ({ ...prev, meta_capi_enabled: next }))
              }
              label="Meta Conversions API (Server-Side CAPI)"
              description="Send deduplicated server-side purchase events to improve ROAS attribution on iOS & ad blockers."
            />

            <AdminToggle
              checked={marketing.instagram_shop_enabled}
              onChange={(next) =>
                setMarketing((prev) => ({
                  ...prev,
                  instagram_shop_enabled: next,
                }))
              }
              label="Instagram Shop Product Tagging"
              description="Sync active saree catalog SKUs and INR pricing with Instagram Shopping & Reels product tags."
            />
          </div>
        </Card>

        {/* Google Shopping (Free Listings) */}
        <Card className="border-[#E7DED2] bg-white p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3 border-b border-[#E7DED2] pb-4">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center bg-[#F3EADD] text-[#874E2B]">
                <Megaphone className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[10px] font-semibold tracking-[0.2em] text-[#874E2B] uppercase">
                  Google Merchant Center
                </p>
                <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                  Google Shopping (Free Listings)
                </h3>
              </div>
            </div>
            <span
              className={`border px-2.5 py-1 text-[10px] font-bold tracking-[0.14em] uppercase ${
                marketing.google_shopping_enabled
                  ? "border-[#461D28] bg-[#F3EADD] text-[#461D28]"
                  : "border-[#E7DED2] bg-[#FCF9F3] text-[#695B53]"
              }`}
            >
              {marketing.google_shopping_enabled ? "Feed Live" : "Feed Off"}
            </span>
          </div>

          <div className="mt-5 space-y-4">
            <AdminToggle
              checked={marketing.google_shopping_enabled}
              onChange={(next) =>
                setMarketing((prev) => ({
                  ...prev,
                  google_shopping_enabled: next,
                }))
              }
              label="Google Shopping Free Listings & Feed"
              description="Publish active sarees to Google Shopping Search & Merchant Center RSS 2.0 XML feed."
            />

            <div>
              <label
                htmlFor="google-merchant-id"
                className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
              >
                Google Merchant Center ID
              </label>
              <input
                id="google-merchant-id"
                type="text"
                maxLength={60}
                value={marketing.google_merchant_id}
                onChange={(e) =>
                  setMarketing((prev) => ({
                    ...prev,
                    google_merchant_id: e.target.value,
                  }))
                }
                placeholder="e.g. GMC-528491032"
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 font-mono text-sm text-[#2D2020] placeholder:text-[#695B53]/70 focus:border-[#461D28] focus:outline-none"
              />
            </div>

            <div className="border border-[#E7DED2] bg-[#FCF9F3] p-4">
              <div className="flex items-center gap-2 text-[11px] font-bold tracking-[0.14em] text-[#874E2B] uppercase">
                <Rss className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Live Google Merchant XML Feed</span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#695B53]">
                Submit this feed URL inside Google Merchant Center → Products →
                Feeds to sync active sarees, stock availability, and INR prices.
              </p>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <code className="min-h-10 flex-1 border border-[#E7DED2] bg-white px-3 py-2.5 font-mono text-xs text-[#2D2020]">
                  {feedPath}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    void handleCopyFeedUrl();
                  }}
                  className="inline-flex min-h-10 items-center gap-1.5 border border-[#E7DED2] bg-white px-3 py-2 text-xs font-semibold text-[#461D28] transition-colors hover:border-[#461D28] hover:bg-[#F3EADD]"
                >
                  {copiedFeed ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy Link</span>
                    </>
                  )}
                </button>
                <a
                  href={feedPath}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-10 items-center gap-1.5 border border-[#31121B] bg-[#461D28] px-3.5 py-2 text-xs font-bold tracking-[0.12em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B]"
                >
                  <span>Open XML Feed</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>
        </Card>
      </div>
    </form>
  );
}
