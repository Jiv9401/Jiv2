import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  RefreshCw,
  ShieldCheck,
  Truck,
} from "lucide-react";
import {
  getPublicCollections,
  getPublicProducts,
  getPublicSiteSettings,
} from "@/lib/data/public-catalog";
import { formatINR } from "@/lib/utils";
import { ScrollProgressBar } from "@/components/storefront/ScrollProgressBar";
import { SeasonalBanner } from "@/components/storefront/SeasonalBanner";
import { StorefrontHeader } from "@/components/storefront/StorefrontHeader";
import { HeroReveal } from "@/components/storefront/HeroReveal";
import { AnimatedTickerStrip } from "@/components/storefront/AnimatedTickerStrip";
import { PopularCategoryPosters } from "@/components/storefront/PopularCategoryPosters";
import { HomeSareesShowcase } from "@/components/storefront/HomeSareesShowcase";
import { CraftAtelierExperience } from "@/components/storefront/CraftAtelierExperience";
import { HorizontalLookbook } from "@/components/storefront/HorizontalLookbook";
import {
  AnimatedMetricFigure,
  HeritageLoomOrnament,
  SilkThreadDivider,
} from "@/components/storefront/MotionAccents";
import { ThemeSync } from "@/components/storefront/ThemeSync";
import { StorefrontFooter } from "@/components/storefront/StorefrontFooter";
import { JsonLd } from "@/components/seo/JsonLd";
import {
  buildOrganizationJsonLd,
  buildWebSiteJsonLd,
  DEFAULT_SEO_KEYWORDS,
} from "@/lib/seo/metadata";
import type { SiteSettings } from "@/types/database";

function HomeAssuranceStrip({ settings }: { settings: SiteSettings }) {
  const { return_window_days, exchange_window_days, free_exchange_note } =
    settings.exchange_policy;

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
            value={return_window_days || 7}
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

        <div className="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
          <div className="grid flex-1 grid-cols-1 gap-6 sm:grid-cols-3">
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center border border-[#E7DED2] bg-[#FCF9F3] text-[#8C4A30]">
                <Award className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-serif text-lg font-bold text-[#461D28]">
                  Silk Mark Certified
                </h2>
                <p className="mt-0.5 text-xs leading-relaxed text-[#695B53]">
                  <strong className="font-semibold text-[#2D2020]">
                    Loom-authenticated
                  </strong>{" "}
                  pure mulberry, katan &amp; korvai handwoven weaves.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center border border-[#E7DED2] bg-[#FCF9F3] text-[#8C4A30]">
                <Truck className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-serif text-lg font-bold text-[#461D28]">
                  Insured Global &amp; Pan-India Dispatch
                </h2>
                <p className="mt-0.5 text-xs leading-relaxed text-[#695B53]">
                  Complimentary pan-India insured courier above{" "}
                  <strong className="font-semibold text-[#461D28]">
                    {formatINR(settings.free_shipping_threshold_inr)}
                  </strong>
                  .
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center border border-[#E7DED2] bg-[#FCF9F3] text-[#8C4A30]">
                <RefreshCw className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-serif text-lg font-bold text-[#461D28]">
                  {return_window_days}-Day Return &amp; {exchange_window_days}
                  -Day Exchange
                </h2>
                <p className="mt-0.5 text-xs leading-relaxed text-[#695B53]">
                  {free_exchange_note}
                </p>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-start gap-2.5 border-t border-[#E7DED2] pt-6 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-[0.2em] text-[#874E2B] uppercase">
              <ShieldCheck className="h-3.5 w-3.5 text-[#8C4A30]" aria-hidden="true" />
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
      </div>
    </section>
  );
}

export async function generateMetadata(): Promise<Metadata> {
  const [settings, products] = await Promise.all([
    getPublicSiteSettings(),
    getPublicProducts(),
  ]);
  const seo = settings.store_config?.seo;
  const title =
    seo?.meta_title ||
    "JIV FASHION — Luxury Handloom & Heritage Indian Sarees";
  const description =
    seo?.meta_description ||
    "Modern Indian heritage handloom sarees crafted in Varanasi, Kanchipuram, and Paithan. Silk Mark certified Banarasi, Kanjeevaram, Organza, and Bridal drapes.";
  const fallbackImage =
    products.find((p) => p.variants[0]?.primary_image)?.variants[0]
      ?.primary_image || undefined;
  const ogImage = seo?.og_image_url?.trim() || fallbackImage;

  return {
    title: {
      absolute: title,
    },
    description,
    keywords: DEFAULT_SEO_KEYWORDS,
    alternates: {
      canonical: "/",
    },
    robots:
      seo?.robots_index === false
        ? { index: false, follow: false }
        : { index: true, follow: true },
    openGraph: {
      type: "website",
      locale: "en_IN",
      url: "/",
      siteName: "JIV FASHION",
      title,
      description,
      ...(ogImage ? { images: [{ url: ogImage, alt: title }] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      ...(ogImage ? { images: [ogImage] } : {}),
    },
  };
}

export default async function HomePage() {
  const [settings, collections, products] = await Promise.all([
    getPublicSiteSettings(),
    getPublicCollections(),
    getPublicProducts(),
  ]);

  const homeSections = settings.store_config?.home_sections ?? [];
  const showCraftTimeline = Boolean(
    homeSections.find((section) => section.id === "craft_atelier")?.enabled
  );
  const showOccasionCuration = Boolean(
    homeSections.find((section) => section.id === "occasion_curation")?.enabled
  );

  // Build ordered render list:
  // - Exclude video_reels and standalone occasion_curation (handled cleanly inside CraftAtelierExperience)
  // - Always mount CraftAtelierExperience right before "assurance" (returns null when both Craft & Occasion are OFF)
  // - Always place "assurance" (Silk Mark Certified & Other Details) LAST above footer
  const baseSections = homeSections.filter(
    (section) =>
      section.id !== "video_reels" &&
      section.id !== "occasion_curation" &&
      (section.enabled || section.id === "craft_atelier")
  );

  if (!baseSections.some((section) => section.id === "craft_atelier")) {
    baseSections.push({
      id: "craft_atelier",
      label: "Loom-to-Drape Craft",
      enabled: true,
      order: 7,
    });
  }

  const orderedSections = [...baseSections].sort((a, b) => {
    if (a.id === "assurance" && b.id !== "assurance") return 1;
    if (b.id === "assurance" && a.id !== "assurance") return -1;
    return a.order - b.order;
  });

  return (
    <div className="flex min-h-screen flex-col bg-[#FCF9F3] text-[#2D2020]">
      <JsonLd
        data={[buildOrganizationJsonLd(settings), buildWebSiteJsonLd()]}
      />
      <ScrollProgressBar />
      <ThemeSync themeId={settings.active_theme_id} />
      <SeasonalBanner announcementText={settings.announcement_text} />
      <StorefrontHeader />
      <main className="flex-1">
        {orderedSections.map((section) => {
          switch (section.id) {
            case "hero":
              return (
                <HeroReveal
                  key={section.id}
                  settings={settings}
                  collectionsHref="/collections"
                  bridalHref="/collections/bridal"
                />
              );
            case "ticker":
              return <AnimatedTickerStrip key={section.id} />;
            case "popular_categories":
              return (
                <PopularCategoryPosters
                  key={section.id}
                  posters={settings.store_config?.popular_categories ?? []}
                />
              );
            case "featured_sarees":
              return <HomeSareesShowcase key={section.id} products={products} />;
            case "craft_atelier":
              return (
                <CraftAtelierExperience
                  key={section.id}
                  showCraftTimeline={showCraftTimeline}
                  showOccasionCuration={showOccasionCuration}
                />
              );
            case "lookbook":
              return (
                <HorizontalLookbook
                  key={section.id}
                  collections={collections}
                />
              );
            case "assurance":
              return <HomeAssuranceStrip key={section.id} settings={settings} />;
            default:
              return null;
          }
        })}
      </main>
      <StorefrontFooter />
    </div>
  );
}
