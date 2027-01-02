"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Compass, Layers, Sparkles } from "lucide-react";
import { useStorefrontConfig } from "@/components/storefront/StorefrontConfigProvider";
import { safeClientMediaSrc } from "@/lib/security/client-url";

interface CraftStage {
  id: string;
  step: string;
  title: string;
  subtitle: string;
  description: string;
  image: string;
  metrics: { label: string; value: string }[];
}

interface OccasionCard {
  id: string;
  tag: string;
  title: string;
  description: string;
  href: string;
  image: string;
  ctaLabel: string;
}

const CRAFT_STAGES: CraftStage[] = [
  {
    id: "mulberry-yarn",
    step: "01",
    title: "Pure Mulberry Yarn",
    subtitle: "Two-Ply Degummed Filaments",
    description:
      "Every JIV saree begins with high-twist A-grade mulberry silk skeins—sorted by luster and tensile uniformity so pleats hold crisp architectural memory.",
    image:
      "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1200&q=85",
    metrics: [
      { label: "Silk Grade", value: "100% Mulberry" },
      { label: "Yarn Twist", value: "20/22 Denier" },
      { label: "Origin", value: "Karnataka & Varanasi" },
    ],
  },
  {
    id: "hand-dyed-vat",
    step: "02",
    title: "Hand-Dyed Vat",
    subtitle: "Small-Batch Mineral & Botanical Baths",
    description:
      "Master dyers immerse silk hanks in copper vats using rich sindoor wine, temple kumkum, and antique ivory tones—sun-cured for deep, luminous saturation.",
    image:
      "https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=1200&q=85",
    metrics: [
      { label: "Dye Method", value: "Copper Vat Immersion" },
      { label: "Curing Window", value: "72-Hour Shade Set" },
      { label: "Safety", value: "Azo-Free Pigments" },
    ],
  },
  {
    id: "kadhua-korvai",
    step: "03",
    title: "Kadhua & Korvai Weaving",
    subtitle: "Three-Shuttle & Pit-Loom Interlocking",
    description:
      "Fifth-generation karigars interlock each zari motif individually on wooden pit-looms—leaving zero loose threads on the reverse and heirloom strength at every border.",
    image:
      "https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=1200&q=85",
    metrics: [
      { label: "Loom Time", value: "180–280 Hours" },
      { label: "Zari Core", value: "2G Silver-Dipped" },
      { label: "Reverse Face", value: "Snag-Free Kadhua" },
    ],
  },
  {
    id: "atelier-finishing",
    step: "04",
    title: "Custom Atelier Finishing",
    subtitle: "Hand-Rolled Pico, Fall & Muslin Wrap",
    description:
      "Before dispatch, each drape undergoes Silk Mark verification, invisible cotton fall-pico stitching, and protective wrapping in cedar-scented unbleached muslin.",
    image:
      "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1200&q=85",
    metrics: [
      { label: "Finishing", value: "Invisible Fall & Pico" },
      { label: "Blouse Piece", value: "0.9m–0.95m Included" },
      { label: "Archive Care", value: "Muslin Keepsake Wrap" },
    ],
  },
];

const CURATED_OCCASIONS: OccasionCard[] = [
  {
    id: "occ-bridal",
    tag: "The Mandap Edit",
    title: "Bridal & Pheras",
    description:
      "Heirloom Kadhua Katan Banarasis and sindoor-wine weaves finished with 2G antique zari for ceremonial pheras.",
    href: "/collections/bridal",
    image:
      "https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=1200&q=85",
    ctaLabel: "Shop Bridal Edit",
  },
  {
    id: "occ-festive",
    tag: "Heritage Guild",
    title: "Festive & Temple",
    description:
      "Three-shuttle korvai Kanjeevarams and jewel-toned meenakari silks designed for sacred celebrations and family milestones.",
    href: "/collections/kanjeevaram",
    image:
      "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1200&q=85",
    ctaLabel: "Shop Temple Silks",
  },
  {
    id: "occ-soiree",
    tag: "Evening Couture",
    title: "Reception Soirée",
    description:
      "Liquid Chanderi tissue and hand-scalloped mulberry organza crafted to catch candlelight across cocktail receptions.",
    href: "/collections/party-wear",
    image:
      "https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=1200&q=85",
    ctaLabel: "Shop Soirée Edit",
  },
];

export function CraftAtelierExperience({
  showCraftTimeline = false,
  showOccasionCuration = false,
}: {
  showCraftTimeline?: boolean;
  showOccasionCuration?: boolean;
}) {
  const shouldReduceMotion = useReducedMotion();
  const [activeStageIdx, setActiveStageIdx] = useState(0);
  const [autoCycle, setAutoCycle] = useState(true);
  const [liveSectionFlags, setLiveSectionFlags] = useState<{
    craft: boolean;
    occasion: boolean;
  } | null>(null);

  useEffect(() => {
    let active = true;
    void fetch("/api/storefront/config", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          cfg: {
            home_sections?: Array<{ id: string; enabled: boolean }>;
          } | null
        ) => {
          if (!active || !Array.isArray(cfg?.home_sections)) return;
          const craftSec = cfg.home_sections.find(
            (s) => s.id === "craft_atelier"
          );
          const occasionSec = cfg.home_sections.find(
            (s) => s.id === "occasion_curation"
          );
          setLiveSectionFlags({
            craft: craftSec ? Boolean(craftSec.enabled) : showCraftTimeline,
            occasion: occasionSec
              ? Boolean(occasionSec.enabled)
              : showOccasionCuration,
          });
        }
      )
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [showCraftTimeline, showOccasionCuration]);

  const isCraftVisible = liveSectionFlags
    ? liveSectionFlags.craft
    : showCraftTimeline;
  const isOccasionVisible = liveSectionFlags
    ? liveSectionFlags.occasion
    : showOccasionCuration;

  const activeStage = CRAFT_STAGES[activeStageIdx] ?? CRAFT_STAGES[0];

  useEffect(() => {
    if (!autoCycle || shouldReduceMotion) return;

    const timer = window.setInterval(() => {
      setActiveStageIdx((prev) => (prev + 1) % CRAFT_STAGES.length);
    }, 6000);

    return () => window.clearInterval(timer);
  }, [autoCycle, shouldReduceMotion]);

  const handleSelectStage = (idx: number) => {
    setActiveStageIdx(idx);
    setAutoCycle(false);
  };

  const { config } = useStorefrontConfig();
  const occasionCards = (() => {
    const activeCols = config.loaded ? config.collections : [];
    const activeSlugs = new Set(
      activeCols.map((c) => c.slug.trim().toLowerCase())
    );
    if (activeSlugs.size === 0) return CURATED_OCCASIONS;

    const matched = CURATED_OCCASIONS.filter((occ) => {
      const m = occ.href.trim().toLowerCase().match(/^\/collections\/([^/?#]+)/);
      return !m?.[1] || activeSlugs.has(m[1]);
    });
    const coveredSlugs = new Set(
      matched
        .map(
          (occ) =>
            occ.href.trim().toLowerCase().match(/^\/collections\/([^/?#]+)/)?.[1]
        )
        .filter((s): s is string => Boolean(s))
    );
    const additions: OccasionCard[] = activeCols
      .filter((col) => !coveredSlugs.has(col.slug.trim().toLowerCase()))
      .map((col, idx) => ({
        id: `occasion-${col.slug}`,
        tag: idx === 0 ? "Signature Edit" : "Atelier Weave",
        title: col.name,
        description:
          col.subtitle ||
          `Curated ${col.name} handloom sarees crafted for milestone occasions.`,
        href: `/collections/${col.slug}`,
        image: safeClientMediaSrc(
          col.hero_image,
          "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1000&q=85"
        ),
        ctaLabel: `Explore ${col.name}`,
      }));

    const combined = [...matched, ...additions];
    return combined.length > 0 ? combined.slice(0, 3) : CURATED_OCCASIONS;
  })();

  if (!isCraftVisible && !isOccasionVisible) {
    return null;
  }

  return (
    <section
      aria-labelledby={isCraftVisible ? "craft-atelier-heading" : undefined}
      className="border-b border-[#E7DED2] bg-[#F3EADD] py-10 text-[#2D2020] sm:py-16 lg:py-20"
    >
      <div className="mx-auto max-w-7xl space-y-12 px-6 sm:space-y-16 sm:px-10 lg:px-12">
        {/* Part 1: Interactive 4-Stage Loom-to-Drape Craft Timeline (Shown only when turned ON in Admin) */}
        {isCraftVisible ? (
          <div>
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.12 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="mb-6 flex flex-col gap-4 border-b border-[#E7DED2] pb-6 sm:mb-10 sm:gap-5 sm:pb-8 md:flex-row md:items-end md:justify-between"
          >
            <div className="max-w-2xl space-y-3">
              <span className="inline-flex items-center gap-2 border border-[#E7DED2] bg-[#FCF9F3] px-3.5 py-1 text-[10px] font-bold tracking-[0.2em] text-[#874E2B] uppercase">
                <Layers
                  className="h-3.5 w-3.5 text-[#8C4A30]"
                  aria-hidden="true"
                />
                Loom-to-Drape Craft
              </span>
              <h2
                id="craft-atelier-heading"
                className="font-serif text-3xl font-bold tracking-tight text-[#2D2020] sm:text-4xl lg:text-5xl"
              >
                Four Centuries of{" "}
                <span className="text-[#461D28] italic">Karigar Discipline</span>
              </h2>
              <p className="text-sm leading-relaxed text-[#695B53] sm:text-base">
                Trace every heirloom saree from raw mulberry filament to
                bespoke atelier finishing—select any stage below to inspect its
                loom craft metrics.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setAutoCycle((prev) => !prev)}
              className="inline-flex min-h-[44px] w-fit cursor-pointer items-center gap-2 border border-[#E7DED2] bg-[#FCF9F3] px-4 py-2.5 text-[11px] font-bold tracking-[0.16em] text-[#461D28] uppercase transition-colors hover:border-[#461D28] hover:bg-[#461D28] hover:text-[#F8EDDA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#461D28]"
            >
              <Compass className="h-3.5 w-3.5 text-[#8C4A30]" aria-hidden="true" />
              <span>{autoCycle && !shouldReduceMotion ? "Auto-Tour On" : "Manual Inspect"}</span>
            </button>
          </motion.div>

          <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-12 lg:gap-10">
            {/* Left: Clickable 4-Stage Atelier Timeline (compact horizontal pill row on <lg, vertical list on lg+) */}
            <div
              role="tablist"
              aria-label="Loom to Drape Craft Stages"
              className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:col-span-6 lg:flex-col lg:justify-between lg:gap-3 lg:overflow-visible lg:pb-0"
            >
              {CRAFT_STAGES.map((stage, idx) => {
                const isActive = idx === activeStageIdx;

                return (
                  <button
                    key={stage.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => handleSelectStage(idx)}
                    className={`group relative min-h-[44px] shrink-0 cursor-pointer border px-3.5 py-2.5 text-left transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#461D28] lg:w-full lg:shrink lg:p-5 ${
                      isActive
                        ? "border-[#461D28] bg-[#FCF9F3] shadow-[0_12px_28px_-18px_rgba(70,29,40,0.28)]"
                        : "border-[#E7DED2] bg-[#FCF9F3]/65 hover:border-[#8C4A30]/60 hover:bg-[#FCF9F3]"
                    }`}
                  >
                    {/* Left active wine rail */}
                    <span
                      aria-hidden="true"
                      className={`absolute inset-y-0 left-0 hidden w-1 transition-colors duration-300 lg:block ${
                        isActive ? "bg-[#461D28]" : "bg-transparent group-hover:bg-[#8C4A30]/40"
                      }`}
                    />

                    <div className="flex items-center gap-2.5 lg:items-start lg:gap-4">
                      <span
                        className={`inline-flex h-7 w-7 shrink-0 items-center justify-center border text-[11px] font-bold tracking-[0.12em] transition-colors lg:h-9 lg:w-9 lg:text-xs lg:tracking-[0.14em] ${
                          isActive
                            ? "border-[#461D28] bg-[#461D28] text-[#F8EDDA]"
                            : "border-[#E7DED2] bg-[#F3EADD] text-[#874E2B]"
                        }`}
                      >
                        {stage.step}
                      </span>

                      <div className="min-w-0 flex-1 lg:space-y-1.5">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <h3
                            className={`whitespace-nowrap font-serif text-sm font-bold lg:whitespace-normal lg:text-xl ${
                              isActive ? "text-[#461D28]" : "text-[#2D2020]"
                            }`}
                          >
                            {stage.title}
                          </h3>
                          <span className="hidden text-[10px] font-bold tracking-[0.16em] text-[#874E2B] uppercase lg:inline">
                            {stage.subtitle}
                          </span>
                        </div>
                        <p className="hidden text-xs leading-relaxed text-[#695B53] sm:text-sm lg:block">
                          {stage.description}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Right: Animated Visual Crossfade & Weave Metrics */}
            <div className="lg:col-span-6">
              <div className="relative flex aspect-[4/3] min-h-[340px] w-full flex-col justify-end overflow-hidden border border-[#E7DED2] bg-[#31121B] lg:aspect-[4/5] lg:h-full lg:min-h-[460px]">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeStage.id}
                    initial={shouldReduceMotion ? false : { opacity: 0, scale: 1.03 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={shouldReduceMotion ? undefined : { opacity: 0, scale: 0.99 }}
                    transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute inset-0"
                  >
                    <Image
                      src={activeStage.image}
                      alt={`${activeStage.title} — ${activeStage.subtitle}`}
                      fill
                      sizes="(max-width: 1024px) 100vw, 50vw"
                      className="object-cover object-center"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-[#31121B] via-[#31121B]/45 to-[#31121B]/20"
                    />
                  </motion.div>
                </AnimatePresence>

                {/* Bottom Stage Details & Weave Metrics */}
                <div className="relative z-10 space-y-3 p-4 sm:space-y-5 sm:p-6 lg:p-7">
                  <div>
                    <p className="text-[10px] font-bold tracking-[0.18em] text-[#F3D3AD] uppercase sm:text-[11px] sm:tracking-[0.2em]">
                      {activeStage.subtitle}
                    </p>
                    <h3 className="mt-1 font-serif text-xl font-bold text-[#FCF9F3] sm:text-2xl lg:text-3xl">
                      {activeStage.title}
                    </h3>
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#F6E9DD]/90 lg:hidden">
                      {activeStage.description}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-2 border-t border-[#F3D3AD]/25 pt-3 sm:grid-cols-3 sm:gap-3 sm:pt-4">
                    {activeStage.metrics.map((metric) => (
                      <div
                        key={metric.label}
                        className="border border-[#F3D3AD]/25 bg-[#31121B]/75 px-3 py-2 backdrop-blur-sm sm:px-3.5 sm:py-2.5"
                      >
                        <p className="text-[10px] font-bold tracking-[0.14em] text-[#F3D3AD] uppercase sm:tracking-[0.16em]">
                          {metric.label}
                        </p>
                        <p className="mt-0.5 text-xs font-semibold text-[#F8EDDA] sm:text-sm">
                          {metric.value}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
          </div>
        ) : null}

        {/* Part 2: Sleek 3-Card Occasion Split (Shown only when turned ON in Admin) */}
        {isOccasionVisible ? (
          <div>
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.12 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between"
          >
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-[0.2em] text-[#874E2B] uppercase">
                <Sparkles className="h-3.5 w-3.5 text-[#8C4A30]" aria-hidden="true" />
                Curated by Occasion
              </span>
              <h3 className="font-serif text-2xl font-bold tracking-tight text-[#2D2020] sm:text-3xl lg:text-4xl">
                Draped for{" "}
                <span className="text-[#461D28] italic">Milestone Moments</span>
              </h3>
            </div>

            <Link
              href="/collections"
              className="group inline-flex min-h-[44px] w-fit items-center gap-2 border border-[#461D28] bg-[#461D28] px-5 py-2.5 text-[11px] font-bold tracking-[0.18em] text-[#F8EDDA] uppercase transition-colors hover:border-[#682D3D] hover:bg-[#682D3D] hover:text-white"
            >
              <span>Browse Full Archive</span>
              <ArrowRight
                className="h-3.5 w-3.5 text-[#F3D3AD] transition-transform duration-300 group-hover:translate-x-1"
                aria-hidden="true"
              />
            </Link>
          </motion.div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3 lg:gap-7">
            {occasionCards.map((occasion, idx) => (
              <motion.div
                key={occasion.id}
                initial={shouldReduceMotion ? false : { opacity: 0, y: 22 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.12 }}
                transition={{
                  duration: 0.5,
                  delay: shouldReduceMotion ? 0 : idx * 0.08,
                  ease: [0.22, 1, 0.36, 1],
                }}
              >
                <Link
                  href={occasion.href}
                  className="group flex h-full flex-col overflow-hidden border border-[#E7DED2] bg-[#FCF9F3] transition-all duration-300 hover:-translate-y-1 hover:border-[#8C4A30] hover:shadow-[0_22px_44px_-22px_rgba(70,29,40,0.26)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#461D28] focus-visible:ring-offset-2"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#E7DED2]">
                    <Image
                      src={occasion.image}
                      alt={`${occasion.title} — ${occasion.tag}`}
                      fill
                      sizes="(max-width: 768px) 100vw, 33vw"
                      className="object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-[#31121B]/70 via-transparent to-transparent"
                    />
                    <span className="absolute top-4 left-4 border border-[#F3D3AD]/45 bg-[#31121B]/85 px-3 py-1 text-[10px] font-bold tracking-[0.18em] text-[#F3D3AD] uppercase backdrop-blur-sm">
                      {occasion.tag}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col justify-between gap-4 p-6">
                    <div className="space-y-2">
                      <h4 className="font-serif text-2xl font-bold text-[#2D2020] transition-colors group-hover:text-[#461D28]">
                        {occasion.title}
                      </h4>
                      <p className="text-xs leading-relaxed text-[#695B53] sm:text-sm">
                        {occasion.description}
                      </p>
                    </div>

                    <div className="flex min-h-11 items-center justify-between border-t border-[#E7DED2] pt-3 text-[11px] font-bold tracking-[0.18em] text-[#461D28] uppercase transition-colors group-hover:text-[#8C4A30]">
                      <span>{occasion.ctaLabel}</span>
                      <span className="inline-flex h-7 w-7 items-center justify-center border border-[#E7DED2] bg-[#F3EADD] text-[#461D28] transition-colors group-hover:border-[#461D28] group-hover:bg-[#461D28] group-hover:text-[#F8EDDA]">
                        <ArrowRight
                          className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5"
                          aria-hidden="true"
                        />
                      </span>
                    </div>
                  </div>
                </Link>
              </motion.div>
            ))}
          </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
