"use client";

import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { useStorefrontConfig } from "@/components/storefront/StorefrontConfigProvider";
import { HeroReveal } from "@/components/storefront/HeroReveal";
import { AnimatedTickerStrip } from "@/components/storefront/AnimatedTickerStrip";
import { PopularCategoryPosters } from "@/components/storefront/PopularCategoryPosters";
import { HomeSareesShowcase } from "@/components/storefront/HomeSareesShowcase";
import { HorizontalLookbook } from "@/components/storefront/HorizontalLookbook";
import { SareeVideoShowcase } from "@/components/storefront/SareeVideoShowcase";
import { CraftAtelierExperience } from "@/components/storefront/CraftAtelierExperience";
import {
  AnimatedMetricFigure,
  HeritageLoomOrnament,
  SilkThreadDivider,
} from "@/components/storefront/MotionAccents";
import type { Collection, Product, SiteSettings } from "@/types/database";

function HomeAssuranceStrip({
  returnWindowDays,
}: {
  returnWindowDays: number;
}) {
  return (
    <section
      aria-label="JIV FASHION Store Assurance and Exchange Policy"
      className="relative overflow-hidden border-t border-[#E7DED2] bg-[#F3EADD] py-12 text-[#2D2020] sm:py-16"
    >
      <HeritageLoomOrnament
        size={92}
        className="absolute -right-5 top-4 text-[#874E2B]/15 sm:right-8"
      />
      <div className="relative mx-auto max-w-7xl space-y-8 px-6 sm:px-10 lg:px-12">
        {/* Animated Atelier Proof Figures */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
          <AnimatedMetricFigure
            value={100}
            suffix="%"
            label="Silk Mark Certified"
            sublabel="Pure Mulberry & Zari"
          />
          <AnimatedMetricFigure
            value={280}
            suffix="+"
            label="Artisan Loom Hours"
            sublabel="Per Heritage Weave"
          />
          <AnimatedMetricFigure
            value={returnWindowDays || 7}
            suffix="-Day"
            label="Insured Returns"
            sublabel="Seamless Pickup"
          />
          <AnimatedMetricFigure
            value={4.9}
            suffix="★"
            label="Patron Rating"
            sublabel="Verified Buyers"
          />
        </div>

        <SilkThreadDivider />

        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-[0.2em] text-[#874E2B] uppercase">
            <ShieldCheck
              className="h-3.5 w-3.5 text-[#8C4A30]"
              aria-hidden="true"
            />
            Atelier Buyer Protection
          </span>
          <Link
            href="/exchange-and-returns"
            className="group inline-flex items-center gap-2 border border-[#461D28] bg-[#461D28] px-5 py-3 text-[11px] font-bold tracking-[0.18em] text-[#F8EDDA] uppercase transition-colors hover:border-[#682D3D] hover:bg-[#682D3D] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#461D28] focus-visible:ring-offset-2"
          >
            <span>Exchange &amp; Return Policy</span>
            <ArrowRight
              className="h-3.5 w-3.5 text-[#F3D3AD] transition-transform duration-300 group-hover:translate-x-1"
              aria-hidden="true"
            />
          </Link>
        </div>
      </div>
    </section>
  );
}

export interface HomeSectionsRendererProps {
  initialSettings: SiteSettings;
  collections: Collection[];
  products: Product[];
}

export function HomeSectionsRenderer({
  initialSettings,
  collections,
  products,
}: HomeSectionsRendererProps) {
  const { config } = useStorefrontConfig();

  const homeSections =
    config.loaded && config.home_sections?.length
      ? config.home_sections
      : initialSettings.store_config?.home_sections ?? [];

  const activeCollections =
    config.loaded && config.collections.length > 0
      ? config.collections
      : collections;

  const activeCollectionSlugs = new Set(
    activeCollections.map((col) => col.slug.trim().toLowerCase())
  );

  const rawPosters =
    config.loaded && config.popular_categories?.length
      ? config.popular_categories
      : initialSettings.store_config?.popular_categories ?? [];

  const posters = (() => {
    if (activeCollectionSlugs.size === 0) return rawPosters;
    const configuredSlugs = new Set<string>();
    const filtered = rawPosters.filter((poster) => {
      const m = poster.href
        .trim()
        .toLowerCase()
        .match(/^\/collections\/([^/?#]+)/);
      if (!m?.[1]) return true;
      configuredSlugs.add(m[1]);
      return activeCollectionSlugs.has(m[1]);
    });
    for (const col of activeCollections) {
      const slug = col.slug.trim().toLowerCase();
      if (!configuredSlugs.has(slug)) {
        filtered.push({
          id: `cat-${slug}`,
          title: col.name,
          subtitle: col.subtitle || "Curated Handloom Edit",
          frameTint: "#F3EADD",
          href: `/collections/${slug}`,
          imageUrl:
            col.hero_image ||
            "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1000&q=85",
          enabled: true,
          order: col.display_order ?? filtered.length + 1,
        });
      }
    }
    return filtered;
  })();

  const rawReels =
    config.loaded && config.reels?.length
      ? config.reels
      : initialSettings.store_config?.reels ?? [];

  const reels =
    activeCollectionSlugs.size === 0
      ? rawReels
      : rawReels.filter((reel) => {
          const slug = reel.collectionSlug?.trim().toLowerCase();
          return !slug || activeCollectionSlugs.has(slug);
        });

  const effectiveSettings: SiteSettings = config.loaded
    ? {
        ...initialSettings,
        active_theme_id: config.active_theme_id,
        announcement_text: config.announcement_text,
        hero_headline: config.hero_headline,
        hero_subheadline: config.hero_subheadline,
        hero_media_url: config.hero_media_url,
        free_shipping_threshold_inr: config.free_shipping_threshold_inr,
        fall_pico_fee_inr: config.fall_pico_fee_inr,
        blouse_stitching_fee_inr: config.blouse_stitching_fee_inr,
      }
    : initialSettings;

  const returnWindowDays = config.loaded
    ? config.exchange_policy.return_window_days
    : initialSettings.exchange_policy.return_window_days;

  const showcaseConfig =
    config.loaded && config.home_showcase
      ? config.home_showcase
      : initialSettings.store_config?.home_showcase;

  const orderedEnabledSections = [...homeSections]
    .filter((section) => section.enabled)
    .sort((a, b) => a.order - b.order);

  return (
    <>
      {orderedEnabledSections.map((section) => {
        switch (section.id) {
          case "hero":
            return (
              <HeroReveal
                key={section.id}
                settings={effectiveSettings}
                collectionsHref="/collections"
                bridalHref={
                  activeCollections[0]
                    ? `/collections/${activeCollections[0].slug}`
                    : "/collections"
                }
              />
            );
          case "ticker":
            return <AnimatedTickerStrip key={section.id} />;
          case "popular_categories":
            return (
              <PopularCategoryPosters key={section.id} posters={posters} />
            );
          case "featured_sarees":
            return (
              <HomeSareesShowcase
                key={section.id}
                products={products}
                eyebrow={showcaseConfig?.eyebrow}
                title={showcaseConfig?.title}
                maxItems={showcaseConfig?.max_items}
              />
            );
          case "lookbook":
            return (
              <HorizontalLookbook key={section.id} collections={collections} />
            );
          case "video_reels":
            return <SareeVideoShowcase key={section.id} reels={reels} />;
          case "craft_atelier":
            return (
              <CraftAtelierExperience
                key={section.id}
                showCraftTimeline={true}
                showOccasionCuration={false}
              />
            );
          case "occasion_curation":
            return (
              <CraftAtelierExperience
                key={section.id}
                showCraftTimeline={false}
                showOccasionCuration={true}
              />
            );
          case "assurance":
            return (
              <HomeAssuranceStrip
                key={section.id}
                returnWindowDays={returnWindowDays}
              />
            );
          default:
            return null;
        }
      })}
    </>
  );
}
