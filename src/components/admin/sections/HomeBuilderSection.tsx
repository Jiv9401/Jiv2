"use client";

import { useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  Film,
  FileText,
  Image as ImageIcon,
  Layers,
  Menu as MenuIcon,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import type { AdminDashboardPayload } from "@/lib/admin/analytics";
import type {
  Collection,
  ExchangeReturnPolicy,
  HomeSectionConfig,
  MenuLinkItem,
  PopularCategoryPosterConfig,
  SareeReelConfig,
} from "@/types/database";
import { AdminToggle } from "@/components/admin/AdminToggle";
import {
  notifyStorefrontUpdated,
  useStorefrontConfig,
} from "@/components/storefront/StorefrontConfigProvider";
import { Card } from "@/components/ui/card";
import { safeClientMediaSrc } from "@/lib/security/client-url";
import { cn } from "@/lib/utils";

type HomeBuilderSubTab =
  | "sections"
  | "posters"
  | "banners"
  | "menus"
  | "policies"
  | "reels";

export interface AdminHomeBuilderSectionProps {
  data: AdminDashboardPayload;
  onRefresh: () => Promise<void>;
}

const SUB_TABS: {
  id: HomeBuilderSubTab;
  label: string;
  icon: typeof Layers;
}[] = [
  { id: "sections", label: "Sections", icon: Layers },
  { id: "posters", label: "Category Posters", icon: ImageIcon },
  { id: "banners", label: "Banners", icon: ImageIcon },
  { id: "menus", label: "Menus", icon: MenuIcon },
  { id: "policies", label: "Pages & Policies", icon: FileText },
  { id: "reels", label: "Reels", icon: Film },
];

export function AdminHomeBuilderSection({
  data,
  onRefresh,
}: AdminHomeBuilderSectionProps) {
  const { settings, collections, products } = data;
  const activeProductsCount = products.filter((p) => p.is_active).length;
  const { refreshConfig } = useStorefrontConfig();
  const [subTab, setSubTab] = useState<HomeBuilderSubTab>("sections");

  const [saving, setSaving] = useState(false);
  const [seedingShowcase, setSeedingShowcase] = useState(false);
  const [addingCategory, setAddingCategory] = useState(false);
  const [removingCategoryId, setRemovingCategoryId] = useState<string | null>(null);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategorySubtitle, setNewCategorySubtitle] = useState("");
  const [addPosterToo, setAddPosterToo] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // 1. Sections, Showcase Settings & Popular Category Posters state
  const [homeSections, setHomeSections] = useState<HomeSectionConfig[]>(() =>
    [...settings.store_config.home_sections]
      .sort((a, b) => a.order - b.order)
      .map((s, idx) => ({ ...s, order: idx + 1 }))
  );
  const [showcaseConfig, setShowcaseConfig] = useState(() => ({
    eyebrow:
      settings.store_config.home_showcase?.eyebrow ?? "Loom Archive Selection",
    title:
      settings.store_config.home_showcase?.title ??
      "Signature Handloom Sarees",
    max_items: settings.store_config.home_showcase?.max_items ?? 25,
  }));

  const [categoryPosters, setCategoryPosters] = useState<
    PopularCategoryPosterConfig[]
  >(() =>
    [...(settings.store_config.popular_categories ?? [])]
      .sort((a, b) => a.order - b.order)
      .map((p, idx) => ({ ...p, order: idx + 1 }))
  );

  // 2. Banners & Hero state
  const [announcementEnabled, setAnnouncementEnabled] = useState<boolean>(
    Boolean(settings.announcement_text?.trim())
  );
  const [announcementText, setAnnouncementText] = useState(
    settings.announcement_text ??
      "Complimentary insured pan-India courier on heirloom drapes above ₹15,000"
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
  const [uploadingMedia, setUploadingMedia] = useState<string | null>(null);

  // 3. Menus state
  const [headerMenu, setHeaderMenu] = useState<MenuLinkItem[]>(() =>
    settings.store_config.header_menu.map((item) => ({ ...item }))
  );

  // 4. Policies + Store Contact & Address sync state
  const [policy, setPolicy] = useState<ExchangeReturnPolicy>(() =>
    structuredClone(settings.exchange_policy)
  );
  const [policyAddress, setPolicyAddress] = useState(
    settings.store_config.store_profile?.address_line ?? ""
  );
  const [policyCityState, setPolicyCityState] = useState(
    settings.store_config.store_profile?.city_state ?? ""
  );
  const [policyHours, setPolicyHours] = useState(
    settings.store_config.store_profile?.business_hours ?? ""
  );
  const [freeExchangeActive, setFreeExchangeActive] = useState<boolean>(
    settings.exchange_policy.reverse_pickup_fee_inr === 0 ||
      settings.exchange_policy.free_exchange_note.trim().length > 0
  );
  const [showReturnWindowPublic, setShowReturnWindowPublic] = useState<boolean>(
    settings.exchange_policy.return_window_days > 0
  );
  const [syncedUpdatedAt, setSyncedUpdatedAt] = useState(settings.updated_at);

  if (syncedUpdatedAt !== settings.updated_at) {
    setSyncedUpdatedAt(settings.updated_at);
    setHomeSections(
      [...settings.store_config.home_sections]
        .sort((a, b) => a.order - b.order)
        .map((s, idx) => ({ ...s, order: idx + 1 }))
    );
    setShowcaseConfig({
      eyebrow:
        settings.store_config.home_showcase?.eyebrow ??
        "Loom Archive Selection",
      title:
        settings.store_config.home_showcase?.title ??
        "Signature Handloom Sarees",
      max_items: settings.store_config.home_showcase?.max_items ?? 25,
    });
    setCategoryPosters(
      [...(settings.store_config.popular_categories ?? [])]
        .sort((a, b) => a.order - b.order)
        .map((p, idx) => ({ ...p, order: idx + 1 }))
    );
    setPolicy(structuredClone(settings.exchange_policy));
    setPolicyAddress(settings.store_config.store_profile?.address_line ?? "");
    setPolicyCityState(settings.store_config.store_profile?.city_state ?? "");
    setPolicyHours(settings.store_config.store_profile?.business_hours ?? "");
    setFreeExchangeActive(
      settings.exchange_policy.reverse_pickup_fee_inr === 0 ||
        settings.exchange_policy.free_exchange_note.trim().length > 0
    );
    setShowReturnWindowPublic(settings.exchange_policy.return_window_days > 0);
  }

  // 5. Reels state
  const [reels, setReels] = useState<SareeReelConfig[]>(() =>
    settings.store_config.reels.map((r) => ({ ...r }))
  );

  async function patchSettings(
    payload: Record<string, unknown>,
    successMessage: string
  ) {
    setSaving(true);
    setFeedback(null);
    setError(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Failed to update Home Builder settings.");
      }
      setFeedback(successMessage);
      notifyStorefrontUpdated("home-builder");
      await Promise.all([onRefresh(), refreshConfig()]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save Home Builder changes."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleMediaUpload(
    file: File,
    uploadKey: string,
    onSuccessUrl: (url: string) => void
  ) {
    setUploadingMedia(uploadKey);
    setError(null);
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
        throw new Error(body?.error ?? "Media upload failed.");
      }
      const uploaded = (await res.json()) as { url: string };
      onSuccessUrl(uploaded.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Media upload failed.");
    } finally {
      setUploadingMedia(null);
    }
  }

  function moveSection(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= homeSections.length) return;
    const next = [...homeSections];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setHomeSections(next.map((item, idx) => ({ ...item, order: idx + 1 })));
  }

  function moveMenu(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= headerMenu.length) return;
    const next = [...headerMenu];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setHeaderMenu(next);
  }

  function moveReel(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= reels.length) return;
    const next = [...reels];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setReels(next);
  }

  async function handleSaveSections() {
    await patchSettings(
      {
        store_config: {
          home_sections: homeSections.map((s, idx) => ({
            id: s.id,
            label: s.label,
            enabled: Boolean(s.enabled),
            order: idx + 1,
          })),
          home_showcase: {
            eyebrow: showcaseConfig.eyebrow.trim(),
            title: showcaseConfig.title.trim() || "Signature Handloom Sarees",
            max_items: Math.min(
              50,
              Math.max(1, Math.round(Number(showcaseConfig.max_items) || 25))
            ),
          },
        },
      },
      "Home page section order, visibility, and 25-saree showcase updated live."
    );
  }

  async function handleQuickSeedShowcase() {
    setSeedingShowcase(true);
    setFeedback(null);
    setError(null);
    try {
      const res = await fetch("/api/admin/catalog/seed", { method: "POST" });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Failed to populate heritage sarees.");
      }
      const body = (await res.json()) as {
        collectionsCount: number;
        productsCount: number;
      };
      setFeedback(
        `Populated ${body.collectionsCount} collections & ${body.productsCount} sarees — your Home Showcase is now live!`
      );
      notifyStorefrontUpdated("catalog-seed");
      await Promise.all([onRefresh(), refreshConfig()]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to populate sarees."
      );
    } finally {
      setSeedingShowcase(false);
    }
  }

  async function handleSaveBanners(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    await patchSettings(
      {
        announcement_text: announcementEnabled
          ? announcementText.trim() || null
          : null,
        hero_headline: heroHeadline.trim(),
        hero_subheadline: heroSubheadline.trim(),
        hero_media_url: heroMediaUrl.trim(),
        free_shipping_threshold_inr: Math.max(
          0,
          Number(freeShippingThreshold || 0)
        ),
        fall_pico_fee_inr: Math.max(0, Number(fallPicoFee || 0)),
        blouse_stitching_fee_inr: Math.max(0, Number(blouseStitchingFee || 0)),
      },
      "Announcement bar, hero banner, and tailoring fees published."
    );
  }

  async function handleSaveMenus(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleaned = headerMenu
      .map((item) => ({
        id: item.id,
        label: item.label.trim(),
        href: item.href.trim() || "/",
        enabled: Boolean(item.enabled),
      }))
      .filter((item) => item.label.length > 0);
    await patchSettings(
      {
        store_config: {
          header_menu: cleaned,
        },
      },
      "Navigation menu links saved."
    );
  }

  async function handleSavePolicies(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleanedEmail =
      policy.support_email.trim() ||
      settings.store_config.store_profile?.support_email?.trim() ||
      "concierge@jivfashion.com";
    const cleanedPhone =
      policy.support_whatsapp.trim() ||
      settings.store_config.store_profile?.support_phone?.trim() ||
      "+91 98200 11223";

    const cleanPolicy: ExchangeReturnPolicy = {
      ...policy,
      return_window_days: showReturnWindowPublic
        ? Math.max(1, Number(policy.return_window_days) || 7)
        : 0,
      exchange_window_days: Math.max(0, Number(policy.exchange_window_days) || 0),
      reverse_pickup_fee_inr: Math.max(
        0,
        Number(policy.reverse_pickup_fee_inr) || 0
      ),
      refund_processing_days: Math.max(
        0,
        Number(policy.refund_processing_days) || 0
      ),
      support_email: cleanedEmail,
      support_whatsapp: cleanedPhone,
      last_updated_label:
        policy.last_updated_label.trim() || "December 2026",
      free_exchange_note: freeExchangeActive
        ? policy.free_exchange_note.trim() ||
          "Complimentary one-time insured exchange within India."
        : "Standard reverse pickup tariff applies to exchanges.",
      eligibility_points: policy.eligibility_points
        .map((p) => p.trim().slice(0, 600))
        .filter(Boolean),
      non_returnable_points: policy.non_returnable_points
        .map((p) => p.trim().slice(0, 600))
        .filter(Boolean),
      how_it_works_steps: policy.how_it_works_steps
        .map((step) => ({
          title: step.title.trim().slice(0, 160),
          detail: step.detail.trim().slice(0, 600),
        }))
        .filter((step) => step.title && step.detail),
    };

    await patchSettings(
      {
        exchange_policy: cleanPolicy,
        store_config: {
          store_profile: {
            support_email: cleanedEmail,
            support_phone: cleanedPhone,
            address_line: policyAddress.trim(),
            city_state: policyCityState.trim(),
            business_hours: policyHours.trim(),
          },
          whatsapp: {
            business_phone: cleanedPhone,
          },
        },
      },
      "Pages, Exchange/Return Policy, Address & Timing updated live."
    );
  }

  async function handleSavePosters(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleanedPosters = categoryPosters
      .map((poster, idx) => {
        const rawHref = poster.href.trim() || "/collections";
        const slugMatch = rawHref.match(/^\/collections\/([a-zA-Z0-9_-]+)/);
        const normalizedHref = slugMatch
          ? `/collections/${slugMatch[1].toLowerCase()}`
          : rawHref;

        return {
          id: poster.id.trim() || `cat-poster-${idx + 1}`,
          title: poster.title.trim(),
          subtitle: poster.subtitle.trim(),
          href: normalizedHref,
          imageUrl: poster.imageUrl.trim(),
          frameTint: /^#[0-9A-Fa-f]{6}$/.test(poster.frameTint.trim())
            ? poster.frameTint.trim()
            : "#F3EADD",
          enabled: Boolean(poster.enabled),
          order: idx + 1,
        };
      })
      .filter((poster) => poster.title.length > 0 && poster.imageUrl.length > 0);

    // Ensure every poster linked to /collections/<slug> exists as a real category in Supabase
    // so the link never 404s and Admin can insert sarees into it immediately.
    const knownSlugs = new Set(collections.map((c) => c.slug.toLowerCase()));
    for (const poster of cleanedPosters) {
      const m = poster.href.match(/^\/collections\/([a-z0-9_-]+)$/);
      const targetSlug = m?.[1];
      if (!targetSlug || knownSlugs.has(targetSlug)) continue;
      knownSlugs.add(targetSlug);
      await fetch("/api/admin/collections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: poster.title,
          slug: targetSlug,
          subtitle: poster.subtitle,
          hero_image: poster.imageUrl,
          is_featured: true,
        }),
      }).catch(() => null);
    }

    await patchSettings(
      {
        store_config: {
          popular_categories: cleanedPosters,
        },
      },
      "Popular Category Posters saved and synced with Store Categories."
    );
  }

  async function handleQuickAddCategory(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmedName = newCategoryName.trim();
    if (!trimmedName) return;

    setAddingCategory(true);
    setFeedback(null);
    setError(null);
    try {
      const res = await fetch("/api/admin/collections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          subtitle: newCategorySubtitle.trim(),
          is_featured: true,
        }),
      });
      const body = (await res.json().catch(() => null)) as {
        collection?: Collection;
        error?: string;
      } | null;
      if (!res.ok || !body?.collection) {
        throw new Error(body?.error ?? "Failed to add category.");
      }

      const created = body.collection;
      if (addPosterToo) {
        const nextPosters: PopularCategoryPosterConfig[] = [
          ...categoryPosters,
          {
            id: `cat-poster-${created.slug}`,
            title: created.name,
            subtitle: created.subtitle || "Curated Handloom",
            href: `/collections/${created.slug}`,
            imageUrl:
              created.hero_image ||
              "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=900&q=85",
            frameTint: "#F3EADD",
            enabled: true,
            order: categoryPosters.length + 1,
          },
        ];
        setCategoryPosters(nextPosters);
        await patchSettings(
          {
            store_config: {
              popular_categories: nextPosters,
            },
          },
          `Added category "${created.name}" to Storefront & Home Category Posters.`
        );
      } else {
        setFeedback(
          `Added category "${created.name}" (/collections/${created.slug}). You can now assign sarees to it in Products.`
        );
        notifyStorefrontUpdated("catalog");
        await Promise.all([onRefresh(), refreshConfig()]);
      }

      setNewCategoryName("");
      setNewCategorySubtitle("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add category.");
    } finally {
      setAddingCategory(false);
    }
  }

  async function handleQuickRemoveCategory(col: Collection) {
    const fallbackTarget = collections.find((c) => c.id !== col.id);
    const assignedCount = products.filter(
      (p) => p.collection_id === col.id
    ).length;

    if (
      assignedCount > 0 &&
      !window.confirm(
        `"${col.name}" currently holds ${assignedCount} saree(s). ${
          fallbackTarget
            ? `Remove "${col.name}" and move those sarees into "${fallbackTarget.name}"?`
            : "Create another category before removing this one."
        }`
      )
    ) {
      return;
    }
    if (assignedCount > 0 && !fallbackTarget) {
      setError(
        `Create another category before removing "${col.name}" (${assignedCount} sarees assigned).`
      );
      return;
    }

    setRemovingCategoryId(col.id);
    setFeedback(null);
    setError(null);
    try {
      const qs =
        assignedCount > 0 && fallbackTarget
          ? `?reassignTo=${encodeURIComponent(fallbackTarget.id)}`
          : "";
      const res = await fetch(`/api/admin/collections/${col.id}${qs}`, {
        method: "DELETE",
      });
      const body = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!res.ok) {
        throw new Error(body?.error ?? "Failed to remove category.");
      }

      const targetHref = `/collections/${col.slug.toLowerCase()}`;
      const nextPosters = categoryPosters
        .filter((p) => p.href.trim().toLowerCase() !== targetHref)
        .map((p, idx) => ({ ...p, order: idx + 1 }));
      setCategoryPosters(nextPosters);

      await patchSettings(
        {
          store_config: {
            popular_categories: nextPosters,
          },
        },
        `Removed category "${col.name}" from Sections and Store Catalog.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to remove category."
      );
    } finally {
      setRemovingCategoryId(null);
    }
  }

  function movePoster(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= categoryPosters.length) return;
    const next = [...categoryPosters];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setCategoryPosters(next.map((item, idx) => ({ ...item, order: idx + 1 })));
  }

  async function handleSaveReels(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleanedReels = reels
      .map((reel, idx) => ({
        id: reel.id.trim() || `reel-${idx + 1}`,
        title: reel.title.trim(),
        subtitle: reel.subtitle.trim(),
        collectionSlug: reel.collectionSlug.trim() || "bridal",
        imageUrl: reel.imageUrl.trim(),
        videoUrl: reel.videoUrl?.trim() ? reel.videoUrl.trim() : null,
        durationLabel: reel.durationLabel.trim() || "0:18",
        enabled: Boolean(reel.enabled),
      }))
      .filter((reel) => reel.title.length > 0 && reel.imageUrl.length > 0);

    await patchSettings(
      {
        store_config: {
          reels: cleanedReels,
        },
      },
      "Video & Drape Reels saved to storefront showcase."
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.22em] text-[#874E2B] uppercase">
            Storefront Layout &amp; Content Studio
          </p>
          <h2 className="mt-1 font-serif text-2xl font-medium text-[#2D2020] sm:text-3xl">
            Home Page Builder
          </h2>
        </div>

        <Link
          href="/"
          prefetch={false}
          onClick={() => notifyStorefrontUpdated("preview")}
          className="inline-flex min-h-10 items-center gap-1.5 border border-[#461D28] bg-[#FCF9F3] px-4 py-2 text-xs font-semibold tracking-[0.12em] text-[#461D28] uppercase transition-colors hover:bg-[#461D28] hover:text-[#F8EDDA]"
        >
          <span>Preview Live Home</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {/* Sub-tabs */}
      <div
        role="tablist"
        aria-label="Home Builder sections"
        className="flex flex-wrap gap-2 border-b border-[#E7DED2] pb-3"
      >
        {SUB_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setSubTab(tab.id);
                setFeedback(null);
                setError(null);
              }}
              className={cn(
                "inline-flex min-h-10 cursor-pointer items-center gap-2 border px-4 py-2 text-xs font-semibold tracking-[0.1em] uppercase transition-colors",
                active
                  ? "border-[#461D28] bg-[#461D28] text-[#F8EDDA]"
                  : "border-[#E7DED2] bg-white text-[#2D2020] hover:border-[#874E2B] hover:bg-[#F3EADD]"
              )}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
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

      {/* SUB-TAB 1: SECTIONS ORDER & VISIBILITY */}
      {subTab === "sections" ? (
        <Card className="border-[#E7DED2] bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7DED2] pb-4">
            <div>
              <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                Home Section Order &amp; Visibility
              </h3>
              <p className="mt-1 text-xs text-[#695B53]">
                Toggle sections On/Off and move them Up or Down to control the
                exact vertical sequence on the storefront home page.
              </p>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveSections()}
              className="inline-flex min-h-10 cursor-pointer items-center justify-center bg-[#461D28] px-5 py-2 text-xs font-bold tracking-[0.14em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B] disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Section Layout"}
            </button>
          </div>

          <div className="mt-5 space-y-3">
            {homeSections.map((section, idx) => (
              <div
                key={section.id}
                className="flex flex-col gap-3 border border-[#E7DED2] bg-[#FCF9F3] p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center border border-[#E7DED2] bg-[#F3EADD] font-mono text-xs font-bold text-[#461D28]">
                    {idx + 1}
                  </span>
                    <div>
                      <p className="text-sm font-semibold text-[#2D2020]">
                        {section.label}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-mono text-[11px] text-[#695B53]">
                          section:{section.id}
                        </p>
                        {section.id === "featured_sarees" ? (
                          <span
                            className={cn(
                              "px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em]",
                              activeProductsCount > 0
                                ? "bg-[#F3EADD] text-[#461D28]"
                                : "border border-[#8C4A30]/40 bg-[#F9EEE1] text-[#8C4A30]"
                            )}
                          >
                            {activeProductsCount > 0
                              ? `${activeProductsCount} active sarees available (max ${showcaseConfig.max_items} shown)`
                              : "0 active sarees in Supabase"}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>

                <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                  <div className="w-full sm:w-44">
                    <AdminToggle
                      checked={section.enabled}
                      onChange={(next) =>
                        setHomeSections((prev) =>
                          prev.map((item) =>
                            item.id === section.id
                              ? { ...item, enabled: next }
                              : item
                          )
                        )
                      }
                      label={section.enabled ? "Visible" : "Hidden"}
                    />
                  </div>

                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveSection(idx, -1)}
                    aria-label={`Move ${section.label} up`}
                    className="inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center border border-[#E7DED2] bg-white text-[#2D2020] transition-colors hover:border-[#461D28] hover:text-[#461D28] disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <ArrowUp className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === homeSections.length - 1}
                    onClick={() => moveSection(idx, 1)}
                    aria-label={`Move ${section.label} down`}
                    className="inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center border border-[#E7DED2] bg-white text-[#2D2020] transition-colors hover:border-[#461D28] hover:text-[#461D28] disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <ArrowDown className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* 25-Saree Showcase Configuration */}
          <div className="mt-6 border border-[#E7DED2] bg-[#FCF9F3] p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E7DED2] pb-3">
              <div>
                <h4 className="font-serif text-lg font-medium text-[#2D2020]">
                  Home Sarees Showcase Settings (Up to 25)
                </h4>
                <p className="mt-0.5 text-xs text-[#695B53]">
                  Customize the Home showcase title and how many active sarees appear before linking to Collections.
                </p>
              </div>
              {activeProductsCount === 0 ? (
                <button
                  type="button"
                  disabled={seedingShowcase}
                  onClick={() => void handleQuickSeedShowcase()}
                  className="inline-flex min-h-9 cursor-pointer items-center justify-center border border-[#461D28] bg-[#461D28] px-3.5 py-1.5 text-[11px] font-bold tracking-[0.12em] text-[#F8EDDA] uppercase hover:bg-[#31121B] disabled:opacity-50"
                >
                  {seedingShowcase
                    ? "Populating..."
                    : "Populate Sample Sarees Now"}
                </button>
              ) : null}
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="hb-showcase-eyebrow"
                  className="mb-1 block text-[10px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
                >
                  Section Eyebrow
                </label>
                <input
                  id="hb-showcase-eyebrow"
                  type="text"
                  maxLength={80}
                  value={showcaseConfig.eyebrow}
                  onChange={(e) =>
                    setShowcaseConfig((prev) => ({
                      ...prev,
                      eyebrow: e.target.value,
                    }))
                  }
                  className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="hb-showcase-title"
                  className="mb-1 block text-[10px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
                >
                  Section Heading
                </label>
                <input
                  id="hb-showcase-title"
                  type="text"
                  maxLength={140}
                  value={showcaseConfig.title}
                  onChange={(e) =>
                    setShowcaseConfig((prev) => ({
                      ...prev,
                      title: e.target.value,
                    }))
                  }
                  className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="hb-showcase-limit"
                  className="mb-1 block text-[10px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
                >
                  Max Sarees on Home (1–50)
                </label>
                <input
                  id="hb-showcase-limit"
                  type="number"
                  min={1}
                  max={50}
                  value={showcaseConfig.max_items}
                  onChange={(e) =>
                    setShowcaseConfig((prev) => ({
                      ...prev,
                      max_items: Math.min(
                        50,
                        Math.max(1, Math.round(Number(e.target.value) || 25))
                      ),
                    }))
                  }
                  className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 font-mono text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Categories inside Sections — Quick Add / Remove */}
          <div className="mt-6 border border-[#E7DED2] bg-[#FCF9F3] p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E7DED2] pb-3">
              <div>
                <h4 className="font-serif text-lg font-medium text-[#2D2020]">
                  Categories in Sections ({collections.length})
                </h4>
                <p className="mt-0.5 text-xs text-[#695B53]">
                  Add or remove saree categories shown across Popular Category
                  Posters, Signature Collections Lookbook, and Products.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubTab("posters")}
                className="inline-flex min-h-9 cursor-pointer items-center border border-[#461D28] bg-white px-3 py-1.5 text-[11px] font-bold tracking-[0.12em] text-[#461D28] uppercase hover:bg-[#461D28] hover:text-[#F8EDDA]"
              >
                Customize Category Posters
              </button>
            </div>

            <form
              onSubmit={handleQuickAddCategory}
              className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end"
            >
              <div className="sm:col-span-4">
                <label className="mb-1 block text-[10px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  New Category Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="e.g. Paithani Silk"
                  className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="mb-1 block text-[10px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Tag / Subtitle (Optional)
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={newCategorySubtitle}
                  onChange={(e) => setNewCategorySubtitle(e.target.value)}
                  placeholder="Handwoven Yeola Silk"
                  className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-xs font-medium text-[#2D2020]">
                  <input
                    type="checkbox"
                    checked={addPosterToo}
                    onChange={(e) => setAddPosterToo(e.target.checked)}
                    className="h-4 w-4 accent-[#461D28]"
                  />
                  <span>Show on Home</span>
                </label>
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={addingCategory}
                  className="inline-flex min-h-10 w-full cursor-pointer items-center justify-center gap-1.5 bg-[#461D28] px-3 py-2 text-xs font-bold tracking-[0.12em] text-[#F8EDDA] uppercase hover:bg-[#31121B] disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{addingCategory ? "Adding..." : "Add Category"}</span>
                </button>
              </div>
            </form>

            {collections.length > 0 ? (
              <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {collections.map((col) => {
                  const count = products.filter(
                    (p) => p.collection_id === col.id
                  ).length;
                  return (
                    <div
                      key={col.id}
                      className="flex items-center justify-between gap-2 border border-[#E7DED2] bg-white px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#461D28]">
                          {col.name}
                        </p>
                        <p className="truncate font-mono text-[10px] text-[#695B53]">
                          /collections/{col.slug} · {count} saree
                          {count === 1 ? "" : "s"}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={removingCategoryId === col.id}
                        onClick={() => void handleQuickRemoveCategory(col)}
                        aria-label={`Remove ${col.name}`}
                        className="inline-flex min-h-8 min-w-8 shrink-0 cursor-pointer items-center justify-center border border-[#E7DED2] bg-[#FCF9F3] text-[#8C4A30] hover:border-[#8C4A30] disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>
        </Card>
      ) : null}

      {/* SUB-TAB 2: BANNERS & HERO */}
      {subTab === "banners" ? (
        <Card className="border-[#E7DED2] bg-white p-5 sm:p-6">
          <form onSubmit={handleSaveBanners} className="space-y-5">
            <div className="border-b border-[#E7DED2] pb-4">
              <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                Announcement Bar, Hero Banner &amp; Atelier Fees
              </h3>
              <p className="mt-1 text-xs text-[#695B53]">
                Control the top announcement banner, editorial hero headline,
                background visual, and tailoring charges.
              </p>
            </div>

            <AdminToggle
              checked={announcementEnabled}
              onChange={setAnnouncementEnabled}
              label="Top Announcement Banner"
              description="Show or hide the announcement strip above the storefront header."
            />

            <div>
              <label
                htmlFor="hb-announcement"
                className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
              >
                Announcement Copy
              </label>
              <input
                id="hb-announcement"
                type="text"
                maxLength={300}
                disabled={!announcementEnabled}
                value={announcementText}
                onChange={(e) => setAnnouncementText(e.target.value)}
                placeholder="Complimentary insured pan-India courier above ₹15,000"
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none disabled:opacity-50"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div>
                <label
                  htmlFor="hb-hero-headline"
                  className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
                >
                  Hero Headline
                </label>
                <input
                  id="hb-hero-headline"
                  type="text"
                  required
                  maxLength={200}
                  value={heroHeadline}
                  onChange={(e) => setHeroHeadline(e.target.value)}
                  className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="hb-hero-media"
                  className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
                >
                  Hero Image / Video URL
                </label>
                <div className="flex flex-wrap gap-2">
                  <input
                    id="hb-hero-media"
                    type="text"
                    required
                    maxLength={2048}
                    value={heroMediaUrl}
                    onChange={(e) => setHeroMediaUrl(e.target.value)}
                    className="min-h-10 min-w-0 flex-1 border border-[#E7DED2] bg-[#FCF9F3] px-3 text-xs text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                  />
                  <label className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 border border-[#874E2B] bg-[#F3EADD] px-3 text-[11px] font-semibold text-[#461D28] uppercase hover:bg-[#E7DED2]">
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {uploadingMedia === "hero" ? "Uploading..." : "Upload"}
                    </span>
                    <input
                      type="file"
                      accept="image/*,video/mp4,video/webm"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          void handleMediaUpload(file, "hero", (url) =>
                            setHeroMediaUrl(url)
                          );
                        }
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>

            {safeClientMediaSrc(heroMediaUrl, "") ? (
              <div className="flex items-center gap-4 border border-[#E7DED2] bg-[#FCF9F3] p-3">
                <Image
                  src={safeClientMediaSrc(heroMediaUrl, "")}
                  alt="Hero preview"
                  width={96}
                  height={64}
                  unoptimized
                  className="h-16 w-24 shrink-0 border border-[#E7DED2] object-cover"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#2D2020]">
                    Active Hero Banner Asset
                  </p>
                  <p className="truncate font-mono text-[11px] text-[#695B53]">
                    {heroMediaUrl}
                  </p>
                </div>
              </div>
            ) : null}

            <div>
              <label
                htmlFor="hb-hero-sub"
                className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
              >
                Hero Editorial Subheadline
              </label>
              <textarea
                id="hb-hero-sub"
                rows={2}
                required
                maxLength={400}
                value={heroSubheadline}
                onChange={(e) => setHeroSubheadline(e.target.value)}
                className="w-full border border-[#E7DED2] bg-[#FCF9F3] p-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="hb-free-ship"
                  className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
                >
                  Free Shipping Threshold (₹)
                </label>
                <input
                  id="hb-free-ship"
                  type="number"
                  min={0}
                  value={freeShippingThreshold}
                  onChange={(e) => setFreeShippingThreshold(e.target.value)}
                  className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] tabular-nums focus:border-[#461D28] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="hb-fall-pico"
                  className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
                >
                  Fall &amp; Pico Fee (₹)
                </label>
                <input
                  id="hb-fall-pico"
                  type="number"
                  min={0}
                  value={fallPicoFee}
                  onChange={(e) => setFallPicoFee(e.target.value)}
                  className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] tabular-nums focus:border-[#461D28] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="hb-blouse-fee"
                  className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
                >
                  Blouse Stitching Fee (₹)
                </label>
                <input
                  id="hb-blouse-fee"
                  type="number"
                  min={0}
                  value={blouseStitchingFee}
                  onChange={(e) => setBlouseStitchingFee(e.target.value)}
                  className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] tabular-nums focus:border-[#461D28] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-10 cursor-pointer items-center justify-center bg-[#461D28] px-6 py-2 text-xs font-bold tracking-[0.14em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B] disabled:opacity-50"
              >
                {saving ? "Publishing..." : "Publish Banner & Fees"}
              </button>
            </div>
          </form>
        </Card>
      ) : null}

      {/* SUB-TAB 3: MENUS */}
      {subTab === "menus" ? (
        <Card className="border-[#E7DED2] bg-white p-5 sm:p-6">
          <form onSubmit={handleSaveMenus} className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7DED2] pb-4">
              <div>
                <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                  Header &amp; Footer Navigation Menus
                </h3>
                <p className="mt-1 text-xs text-[#695B53]">
                  Configure storefront menu labels, destination paths, order,
                  and On/Off visibility.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setHeaderMenu((prev) => [
                    ...prev,
                    {
                      id: `nav-${Date.now()}`,
                      label: "New Collection",
                      href: "/collections",
                      enabled: true,
                    },
                  ])
                }
                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 border border-[#874E2B] bg-[#F3EADD] px-3.5 py-2 text-xs font-semibold text-[#461D28] uppercase hover:bg-[#E7DED2]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Menu Item</span>
              </button>
            </div>

            <div className="space-y-3">
              {headerMenu.map((item, idx) => (
                <div
                  key={item.id}
                  className="grid grid-cols-1 gap-3 border border-[#E7DED2] bg-[#FCF9F3] p-4 lg:grid-cols-12 lg:items-center"
                >
                  <div className="lg:col-span-4">
                    <label className="mb-1 block text-[10px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                      Link Label
                    </label>
                    <input
                      type="text"
                      maxLength={60}
                      value={item.label}
                      onChange={(e) =>
                        setHeaderMenu((prev) =>
                          prev.map((m, i) =>
                            i === idx ? { ...m, label: e.target.value } : m
                          )
                        )
                      }
                      className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                    />
                  </div>

                  <div className="lg:col-span-4">
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <label className="block text-[10px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                        Destination Route
                      </label>
                      {collections.length > 0 ? (
                        <select
                          aria-label={`Pick category route for ${item.label}`}
                          value=""
                          onChange={(e) => {
                            const slug = e.target.value;
                            if (!slug) return;
                            const chosen = collections.find(
                              (c) => c.slug === slug
                            );
                            setHeaderMenu((prev) =>
                              prev.map((m, i) =>
                                i === idx
                                  ? {
                                      ...m,
                                      href: `/collections/${slug}`,
                                      label:
                                        m.label === "New Collection" && chosen
                                          ? chosen.name
                                          : m.label,
                                    }
                                  : m
                              )
                            );
                          }}
                          className="border border-[#E7DED2] bg-white px-1.5 py-0.5 text-[10px] font-medium text-[#461D28]"
                        >
                          <option value="">Pick category...</option>
                          {collections.map((c) => (
                            <option key={c.id} value={c.slug}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      ) : null}
                    </div>
                    <input
                      type="text"
                      maxLength={2048}
                      value={item.href}
                      onChange={(e) =>
                        setHeaderMenu((prev) =>
                          prev.map((m, i) =>
                            i === idx ? { ...m, href: e.target.value } : m
                          )
                        )
                      }
                      className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 font-mono text-xs text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 lg:col-span-4 lg:justify-end">
                    <div className="w-36">
                      <AdminToggle
                        checked={item.enabled}
                        onChange={(next) =>
                          setHeaderMenu((prev) =>
                            prev.map((m, i) =>
                              i === idx ? { ...m, enabled: next } : m
                            )
                          )
                        }
                        label={item.enabled ? "Shown" : "Hidden"}
                      />
                    </div>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveMenu(idx, -1)}
                      aria-label={`Move ${item.label} up`}
                      className="inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center border border-[#E7DED2] bg-white text-[#2D2020] hover:border-[#461D28] disabled:opacity-35"
                    >
                      <ArrowUp className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === headerMenu.length - 1}
                      onClick={() => moveMenu(idx, 1)}
                      aria-label={`Move ${item.label} down`}
                      className="inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center border border-[#E7DED2] bg-white text-[#2D2020] hover:border-[#461D28] disabled:opacity-35"
                    >
                      <ArrowDown className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setHeaderMenu((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label={`Remove ${item.label}`}
                      className="inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center border border-[#E7DED2] bg-white text-[#8C4A30] hover:border-[#8C4A30]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-10 cursor-pointer items-center justify-center bg-[#461D28] px-6 py-2 text-xs font-bold tracking-[0.14em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B] disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Menu Navigation"}
              </button>
            </div>
          </form>
        </Card>
      ) : null}

      {/* SUB-TAB 4: PAGES & POLICIES */}
      {subTab === "policies" ? (
        <Card className="border-[#E7DED2] bg-white p-5 sm:p-6">
          <form onSubmit={handleSavePolicies} className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7DED2] pb-4">
              <div>
                <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                  Storefront Policy Pages &amp; Quick Toggles
                </h3>
                <p className="mt-1 text-xs text-[#695B53]">
                  Configure Exchange &amp; Return windows, Silk Mark Buyer
                  Assurance copy, and policy page toggles.
                </p>
              </div>
              <Link
                href="/exchange-and-returns"
                prefetch={false}
                onClick={() => notifyStorefrontUpdated("policy")}
                className="inline-flex min-h-10 items-center gap-1.5 border border-[#461D28] bg-[#FCF9F3] px-3.5 py-2 text-xs font-semibold text-[#461D28] uppercase hover:bg-[#461D28] hover:text-[#F8EDDA]"
              >
                <span>View Policy Page</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <AdminToggle
                checked={showReturnWindowPublic}
                onChange={setShowReturnWindowPublic}
                label="Accept Online Returns"
                description="Allow return requests within the configured return window."
              />
              <AdminToggle
                checked={freeExchangeActive}
                onChange={setFreeExchangeActive}
                label="Complimentary Domestic Exchange"
                description="Highlight free one-time saree shade/weave exchange on home & PDP."
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <div>
                <label className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Return Window (Days)
                </label>
                <input
                  type="number"
                  min={0}
                  disabled={!showReturnWindowPublic}
                  value={policy.return_window_days}
                  onChange={(e) =>
                    setPolicy((prev) => ({
                      ...prev,
                      return_window_days: Number(e.target.value),
                    }))
                  }
                  className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] tabular-nums focus:border-[#461D28] focus:outline-none disabled:opacity-50"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Exchange Window (Days)
                </label>
                <input
                  type="number"
                  min={0}
                  value={policy.exchange_window_days}
                  onChange={(e) =>
                    setPolicy((prev) => ({
                      ...prev,
                      exchange_window_days: Number(e.target.value),
                    }))
                  }
                  className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] tabular-nums focus:border-[#461D28] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Reverse Pickup Fee (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={policy.reverse_pickup_fee_inr}
                  onChange={(e) =>
                    setPolicy((prev) => ({
                      ...prev,
                      reverse_pickup_fee_inr: Number(e.target.value),
                    }))
                  }
                  className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] tabular-nums focus:border-[#461D28] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Refund Processing (Days)
                </label>
                <input
                  type="number"
                  min={0}
                  value={policy.refund_processing_days}
                  onChange={(e) =>
                    setPolicy((prev) => ({
                      ...prev,
                      refund_processing_days: Number(e.target.value),
                    }))
                  }
                  className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] tabular-nums focus:border-[#461D28] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Concierge Support Email
                </label>
                <input
                  type="email"
                  maxLength={254}
                  value={policy.support_email}
                  onChange={(e) =>
                    setPolicy((prev) => ({
                      ...prev,
                      support_email: e.target.value,
                    }))
                  }
                  className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Concierge WhatsApp
                </label>
                <input
                  type="text"
                  maxLength={30}
                  value={policy.support_whatsapp}
                  onChange={(e) =>
                    setPolicy((prev) => ({
                      ...prev,
                      support_whatsapp: e.target.value,
                    }))
                  }
                  className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Last Updated Label
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={policy.last_updated_label}
                  onChange={(e) =>
                    setPolicy((prev) => ({
                      ...prev,
                      last_updated_label: e.target.value,
                    }))
                  }
                  className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                Assurance Strip Exchange Summary Note
              </label>
              <input
                type="text"
                maxLength={400}
                value={policy.free_exchange_note}
                onChange={(e) =>
                  setPolicy((prev) => ({
                    ...prev,
                    free_exchange_note: e.target.value,
                  }))
                }
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 border-t border-[#E7DED2] pt-4 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Showroom / Return Address
                </label>
                <input
                  type="text"
                  maxLength={320}
                  value={policyAddress}
                  onChange={(e) => setPolicyAddress(e.target.value)}
                  className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  City &amp; State
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={policyCityState}
                  onChange={(e) => setPolicyCityState(e.target.value)}
                  className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Atelier Hours / Timing
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={policyHours}
                  onChange={(e) => setPolicyHours(e.target.value)}
                  placeholder="10:30 AM – 7:30 PM IST (Mon–Sat)"
                  className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Eligibility Checklist (1 point per line)
                </label>
                <textarea
                  rows={5}
                  value={policy.eligibility_points.join("\n")}
                  onChange={(e) =>
                    setPolicy((prev) => ({
                      ...prev,
                      eligibility_points: e.target.value.split("\n"),
                    }))
                  }
                  className="w-full border border-[#E7DED2] bg-[#FCF9F3] p-3 text-xs leading-relaxed text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Non-Returnable &amp; Custom Exclusions (1 per line)
                </label>
                <textarea
                  rows={5}
                  value={policy.non_returnable_points.join("\n")}
                  onChange={(e) =>
                    setPolicy((prev) => ({
                      ...prev,
                      non_returnable_points: e.target.value.split("\n"),
                    }))
                  }
                  className="w-full border border-[#E7DED2] bg-[#FCF9F3] p-3 text-xs leading-relaxed text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-3 border-t border-[#E7DED2] pt-4">
              <p className="text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                Return &amp; Exchange 4-Step Process
              </p>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {policy.how_it_works_steps.map((step, idx) => (
                  <div
                    key={`step-${idx}`}
                    className="space-y-2 border border-[#E7DED2] bg-[#FCF9F3] p-3"
                  >
                    <input
                      type="text"
                      maxLength={160}
                      value={step.title}
                      onChange={(e) =>
                        setPolicy((prev) => ({
                          ...prev,
                          how_it_works_steps: prev.how_it_works_steps.map(
                            (s, i) =>
                              i === idx ? { ...s, title: e.target.value } : s
                          ),
                        }))
                      }
                      className="min-h-9 w-full border border-[#E7DED2] bg-white px-2.5 text-xs font-semibold text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                    />
                    <textarea
                      rows={2}
                      maxLength={600}
                      value={step.detail}
                      onChange={(e) =>
                        setPolicy((prev) => ({
                          ...prev,
                          how_it_works_steps: prev.how_it_works_steps.map(
                            (s, i) =>
                              i === idx ? { ...s, detail: e.target.value } : s
                          ),
                        }))
                      }
                      className="w-full border border-[#E7DED2] bg-white p-2 text-xs text-[#695B53] focus:border-[#461D28] focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-10 cursor-pointer items-center justify-center bg-[#461D28] px-6 py-2 text-xs font-bold tracking-[0.14em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B] disabled:opacity-50"
              >
                {saving ? "Publishing..." : "Publish Policy Settings"}
              </button>
            </div>
          </form>
        </Card>
      ) : null}

      {/* SUB-TAB 1B: POPULAR CATEGORY POSTERS */}
      {subTab === "posters" ? (
        <Card className="border-[#E7DED2] bg-white p-5 sm:p-6">
          <form onSubmit={handleSavePosters} className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7DED2] pb-4">
              <div>
                <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                  Popular Category Posters (Home Top Grid)
                </h3>
                <p className="mt-1 text-xs text-[#695B53]">
                  Control each individual portrait category poster displayed at
                  the start of your Home page — toggle visibility On/Off,
                  reorder, or upload custom artwork.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setCategoryPosters((prev) => [
                    ...prev,
                    {
                      id: `cat-poster-${Date.now()}`,
                      title: "New Saree Edit",
                      subtitle: "Curated Handloom",
                      href: collections[0]?.slug
                        ? `/collections/${collections[0].slug}`
                        : "/collections",
                      imageUrl:
                        "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=900&q=85",
                      frameTint: "#F3EADD",
                      enabled: true,
                      order: prev.length + 1,
                    },
                  ])
                }
                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 border border-[#874E2B] bg-[#F3EADD] px-3.5 py-2 text-xs font-semibold text-[#461D28] uppercase hover:bg-[#E7DED2]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Category Poster</span>
              </button>
            </div>

            <div className="space-y-4">
              {categoryPosters.map((poster, idx) => (
                <div
                  key={poster.id}
                  className="border border-[#E7DED2] bg-[#FCF9F3] p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7DED2] pb-3">
                    <div className="flex items-center gap-3">
                      <div className="relative h-14 w-10 shrink-0 overflow-hidden border border-[#E7DED2] bg-white">
                        <Image
                          src={safeClientMediaSrc(
                            poster.imageUrl,
                            "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=900&q=85"
                          )}
                          alt={poster.title}
                          fill
                          sizes="40px"
                          className="object-cover object-top"
                        />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-[#461D28]">
                          Poster {idx + 1}: {poster.title || "Untitled"}
                        </p>
                        <p className="font-mono text-[11px] text-[#695B53]">
                          {poster.href}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => movePoster(idx, -1)}
                        aria-label={`Move ${poster.title} up`}
                        className="inline-flex min-h-9 min-w-9 cursor-pointer items-center justify-center border border-[#E7DED2] bg-white text-[#2D2020] hover:border-[#461D28] disabled:opacity-35"
                      >
                        <ArrowUp className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === categoryPosters.length - 1}
                        onClick={() => movePoster(idx, 1)}
                        aria-label={`Move ${poster.title} down`}
                        className="inline-flex min-h-9 min-w-9 cursor-pointer items-center justify-center border border-[#E7DED2] bg-white text-[#2D2020] hover:border-[#461D28] disabled:opacity-35"
                      >
                        <ArrowDown className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <AdminToggle
                        checked={poster.enabled}
                        onChange={(next) =>
                          setCategoryPosters((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, enabled: next } : item
                            )
                          )
                        }
                        label={poster.enabled ? "Shown" : "Hidden"}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setCategoryPosters((prev) =>
                            prev
                              .filter((_, i) => i !== idx)
                              .map((item, i) => ({ ...item, order: i + 1 }))
                          )
                        }
                        aria-label={`Remove ${poster.title}`}
                        className="inline-flex min-h-9 min-w-9 cursor-pointer items-center justify-center border border-[#E7DED2] bg-white text-[#8C4A30] hover:bg-[#F3EADD]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <label className="mb-1 block text-[10px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                        Category Poster Title
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={80}
                        value={poster.title}
                        onChange={(e) =>
                          setCategoryPosters((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, title: e.target.value } : item
                            )
                          )
                        }
                        className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[10px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                        Subtitle / Craft Tag
                      </label>
                      <input
                        type="text"
                        maxLength={120}
                        value={poster.subtitle}
                        onChange={(e) =>
                          setCategoryPosters((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, subtitle: e.target.value }
                                : item
                            )
                          )
                        }
                        className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                      />
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <label className="block text-[10px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                          Target Link URL
                        </label>
                        {collections.length > 0 ? (
                          <select
                            aria-label={`Link category to ${poster.title}`}
                            value=""
                            onChange={(e) => {
                              const slug = e.target.value;
                              if (!slug) return;
                              const col = collections.find(
                                (c) => c.slug === slug
                              );
                              setCategoryPosters((prev) =>
                                prev.map((item, i) =>
                                  i === idx
                                    ? {
                                        ...item,
                                        href: `/collections/${slug}`,
                                        title:
                                          item.title === "New Saree Edit" && col
                                            ? col.name
                                            : item.title,
                                        subtitle:
                                          item.subtitle === "Curated Handloom" &&
                                          col?.subtitle
                                            ? col.subtitle
                                            : item.subtitle,
                                      }
                                    : item
                                )
                              );
                            }}
                            className="border border-[#E7DED2] bg-white px-1.5 py-0.5 text-[10px] font-medium text-[#461D28]"
                          >
                            <option value="">Select category...</option>
                            {collections.map((col) => (
                              <option key={col.id} value={col.slug}>
                                {col.name}
                              </option>
                            ))}
                          </select>
                        ) : null}
                      </div>
                      <input
                        type="text"
                        required
                        maxLength={240}
                        value={poster.href}
                        onChange={(e) =>
                          setCategoryPosters((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, href: e.target.value } : item
                            )
                          )
                        }
                        placeholder="/collections/banarasi"
                        className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 font-mono text-xs text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[10px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                        Poster Frame Tint
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={poster.frameTint}
                          onChange={(e) =>
                            setCategoryPosters((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, frameTint: e.target.value }
                                  : item
                              )
                            )
                          }
                          aria-label={`Frame color for ${poster.title}`}
                          className="h-10 w-12 shrink-0 cursor-pointer border border-[#E7DED2] bg-white p-1"
                        />
                        <input
                          type="text"
                          maxLength={7}
                          value={poster.frameTint}
                          onChange={(e) =>
                            setCategoryPosters((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, frameTint: e.target.value }
                                  : item
                              )
                            )
                          }
                          className="min-h-10 min-w-0 flex-1 border border-[#E7DED2] bg-white px-2.5 font-mono text-xs text-[#2D2020] uppercase focus:border-[#461D28] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="sm:col-span-2 lg:col-span-4">
                      <label className="mb-1 block text-[10px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                        Poster Artwork Image URL
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          required
                          maxLength={2048}
                          value={poster.imageUrl}
                          onChange={(e) =>
                            setCategoryPosters((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, imageUrl: e.target.value }
                                  : item
                              )
                            )
                          }
                          className="min-h-10 min-w-0 flex-1 border border-[#E7DED2] bg-white px-3 text-xs text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                        />
                        <label className="inline-flex min-h-10 cursor-pointer items-center gap-1 border border-[#874E2B] bg-[#F3EADD] px-3 text-[11px] font-semibold text-[#461D28] uppercase hover:bg-[#E7DED2]">
                          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {uploadingMedia === `poster-img-${idx}`
                              ? "..."
                              : "Upload"}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) {
                                void handleMediaUpload(
                                  file,
                                  `poster-img-${idx}`,
                                  (url) =>
                                    setCategoryPosters((prev) =>
                                      prev.map((item, i) =>
                                        i === idx
                                          ? { ...item, imageUrl: url }
                                          : item
                                      )
                                    )
                                );
                              }
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-10 cursor-pointer items-center justify-center bg-[#461D28] px-6 py-2 text-xs font-bold tracking-[0.14em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B] disabled:opacity-50"
              >
                {saving ? "Publishing Posters..." : "Save Category Posters"}
              </button>
            </div>
          </form>
        </Card>
      ) : null}

      {/* SUB-TAB 5: REELS */}
      {subTab === "reels" ? (
        <Card className="border-[#E7DED2] bg-white p-5 sm:p-6">
          <form onSubmit={handleSaveReels} className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7DED2] pb-4">
              <div>
                <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                  Saree Video &amp; Drape Reels Showcase
                </h3>
                <p className="mt-1 text-xs text-[#695B53]">
                  Curate vertical motion reels displayed in the Sarees in Motion
                  section on your storefront home page.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setReels((prev) => [
                    ...prev,
                    {
                      id: `reel-${Date.now()}`,
                      title: "New Handloom Drape",
                      subtitle: "Varanasi Atelier • Pure Mulberry",
                      collectionSlug: collections[0]?.slug ?? "bridal",
                      imageUrl:
                        "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1000&q=85",
                      videoUrl: null,
                      durationLabel: "0:18",
                      enabled: true,
                    },
                  ])
                }
                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 border border-[#874E2B] bg-[#F3EADD] px-3.5 py-2 text-xs font-semibold text-[#461D28] uppercase hover:bg-[#E7DED2]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Reel</span>
              </button>
            </div>

            <div className="space-y-4">
              {reels.map((reel, idx) => (
                <div
                  key={reel.id}
                  className="border border-[#E7DED2] bg-[#FCF9F3] p-4"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#E7DED2] pb-3">
                    <div className="flex items-center gap-3">
                      {safeClientMediaSrc(reel.imageUrl, "") ? (
                        <Image
                          src={safeClientMediaSrc(reel.imageUrl, "")}
                          alt={reel.title || "Reel poster"}
                          width={44}
                          height={56}
                          unoptimized
                          className="h-14 w-11 shrink-0 border border-[#E7DED2] object-cover"
                        />
                      ) : null}
                      <div>
                        <p className="font-serif text-base font-semibold text-[#2D2020]">
                          {reel.title || `Reel #${idx + 1}`}
                        </p>
                        <p className="font-mono text-[11px] text-[#695B53]">
                          /collections/{reel.collectionSlug} ·{" "}
                          {reel.durationLabel}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="w-36">
                        <AdminToggle
                          checked={reel.enabled}
                          onChange={(next) =>
                            setReels((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, enabled: next } : r
                              )
                            )
                          }
                          label={reel.enabled ? "Active" : "Hidden"}
                        />
                      </div>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveReel(idx, -1)}
                        aria-label={`Move ${reel.title} up`}
                        className="inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center border border-[#E7DED2] bg-white text-[#2D2020] hover:border-[#461D28] disabled:opacity-35"
                      >
                        <ArrowUp className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === reels.length - 1}
                        onClick={() => moveReel(idx, 1)}
                        aria-label={`Move ${reel.title} down`}
                        className="inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center border border-[#E7DED2] bg-white text-[#2D2020] hover:border-[#461D28] disabled:opacity-35"
                      >
                        <ArrowDown className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setReels((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label={`Delete ${reel.title}`}
                        className="inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center border border-[#E7DED2] bg-white text-[#8C4A30] hover:border-[#8C4A30]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-[10px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                        Reel Title
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={120}
                        value={reel.title}
                        onChange={(e) =>
                          setReels((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, title: e.target.value } : r
                            )
                          )
                        }
                        className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[10px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                        Subtitle / Weave Tag
                      </label>
                      <input
                        type="text"
                        maxLength={200}
                        value={reel.subtitle}
                        onChange={(e) =>
                          setReels((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, subtitle: e.target.value } : r
                            )
                          )
                        }
                        className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-[10px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                          Collection
                        </label>
                        <select
                          value={reel.collectionSlug}
                          onChange={(e) =>
                            setReels((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? { ...r, collectionSlug: e.target.value }
                                  : r
                              )
                            )
                          }
                          className="min-h-10 w-full border border-[#E7DED2] bg-white px-2.5 text-xs text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                        >
                          {collections.map((col) => (
                            <option key={col.id} value={col.slug}>
                              {col.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                          Duration
                        </label>
                        <input
                          type="text"
                          maxLength={20}
                          value={reel.durationLabel}
                          onChange={(e) =>
                            setReels((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? { ...r, durationLabel: e.target.value }
                                  : r
                              )
                            )
                          }
                          placeholder="0:18"
                          className="min-h-10 w-full border border-[#E7DED2] bg-white px-2.5 font-mono text-xs text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-[10px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                        Poster Image URL
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          required
                          maxLength={2048}
                          value={reel.imageUrl}
                          onChange={(e) =>
                            setReels((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? { ...r, imageUrl: e.target.value }
                                  : r
                              )
                            )
                          }
                          className="min-h-10 min-w-0 flex-1 border border-[#E7DED2] bg-white px-3 text-xs text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                        />
                        <label className="inline-flex min-h-10 cursor-pointer items-center gap-1 border border-[#874E2B] bg-[#F3EADD] px-3 text-[11px] font-semibold text-[#461D28] uppercase hover:bg-[#E7DED2]">
                          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {uploadingMedia === `reel-img-${idx}`
                              ? "..."
                              : "Upload"}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) {
                                void handleMediaUpload(
                                  file,
                                  `reel-img-${idx}`,
                                  (url) =>
                                    setReels((prev) =>
                                      prev.map((r, i) =>
                                        i === idx ? { ...r, imageUrl: url } : r
                                      )
                                    )
                                );
                              }
                            }}
                          />
                        </label>
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-[10px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                        Video URL (Optional MP4)
                      </label>
                      <input
                        type="text"
                        maxLength={2048}
                        value={reel.videoUrl ?? ""}
                        onChange={(e) =>
                          setReels((prev) =>
                            prev.map((r, i) =>
                              i === idx
                                ? { ...r, videoUrl: e.target.value || null }
                                : r
                            )
                          )
                        }
                        placeholder="https://.../drape.mp4"
                        className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-xs text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-10 cursor-pointer items-center justify-center bg-[#461D28] px-6 py-2 text-xs font-bold tracking-[0.14em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B] disabled:opacity-50"
              >
                {saving ? "Saving Reels..." : "Save Video Reels"}
              </button>
            </div>
          </form>
        </Card>
      ) : null}
    </div>
  );
}

export const HomeBuilderSection = AdminHomeBuilderSection;
