"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import { ArrowRight, ChevronDown, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  gsap,
  prefersReducedMotion,
  registerGsapPlugins,
} from "@/lib/motion/gsap";
import { useSeasonalTheme } from "@/themes/ThemeEngineProvider";
import { useStorefrontConfig } from "@/components/storefront/StorefrontConfigProvider";
import { safeClientHref, safeClientMediaSrc } from "@/lib/security/client-url";
import type { SiteSettings } from "@/types/database";

const FALLBACK_HERO_IMAGE =
  "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1800&q=85";

export interface HeroRevealProps {
  settings: SiteSettings;
  collectionsHref?: string;
  bridalHref?: string;
}

const HERO_CONTAINER_VARIANTS: Variants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.11,
      delayChildren: 0.05,
    },
  },
};

const HERO_ITEM_VARIANTS: Variants = {
  hidden: { opacity: 0, y: 26, scale: 0.97 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.72,
      ease: [0.22, 1, 0.36, 1],
    },
  },
};

function renderHighlightedHeadline(headline: string) {
  const parts = headline.split(/(\b(?:Gold|Heritage)\b)/gi);
  return parts.map((part, index) => {
    if (/^(?:gold|heritage)$/i.test(part)) {
      return (
        <span
          key={`${part}-${index}`}
          className="text-[#F3D3AD] italic drop-shadow-[0_2px_16px_rgba(49,18,27,0.65)]"
        >
          {part}
        </span>
      );
    }
    return <span key={`${part}-${index}`}>{part}</span>;
  });
}

export function HeroReveal({
  settings,
  collectionsHref = "/collections",
  bridalHref = "/collections",
}: HeroRevealProps) {
  const router = useRouter();
  const shouldReduceMotion = useReducedMotion();
  const { activePlugin } = useSeasonalTheme();
  const { config } = useStorefrontConfig();
  const HeroOrnament = activePlugin.HeroOrnament;

  const rootRef = useRef<HTMLElement | null>(null);
  const mediaRef = useRef<HTMLDivElement | null>(null);
  const accentBarRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    registerGsapPlugins();
    if (!rootRef.current) return;

    const ctx = gsap.context(() => {
      const mm = gsap.matchMedia();

      mm.add("(prefers-reduced-motion: no-preference)", () => {
        if (accentBarRef.current) {
          gsap.fromTo(
            accentBarRef.current,
            { scaleX: 0, opacity: 0 },
            {
              scaleX: 1,
              opacity: 1,
              duration: 0.95,
              delay: 0.25,
              ease: "power3.out",
              transformOrigin: "left center",
            }
          );
        }

        if (mediaRef.current) {
          gsap.fromTo(
            mediaRef.current,
            { yPercent: -4, scale: 1.08 },
            {
              yPercent: 10,
              scale: 1.13,
              ease: "none",
              scrollTrigger: {
                trigger: rootRef.current,
                start: "top top",
                end: "bottom top",
                scrub: true,
              },
            }
          );
        }
      });
    }, rootRef);

    return () => ctx.revert();
  }, []);

  const handleNavigate = (href: string) => {
    if (/^#[A-Za-z0-9_-]+$/.test(href)) {
      const target = document.querySelector(href);
      if (target) {
        target.scrollIntoView({
          behavior: prefersReducedMotion() ? "auto" : "smooth",
        });
        return;
      }
    }
    router.push(safeClientHref(href, "/collections"));
  };

  const handleScrollDown = () => {
    if (!rootRef.current) return;
    const nextSection = rootRef.current.nextElementSibling;
    if (nextSection instanceof HTMLElement) {
      nextSection.scrollIntoView({
        behavior: prefersReducedMotion() ? "auto" : "smooth",
      });
      return;
    }

    window.scrollTo({
      top: rootRef.current.offsetHeight,
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });
  };

  const heroImageSrc = safeClientMediaSrc(
    config.loaded && config.hero_media_url
      ? config.hero_media_url
      : settings.hero_media_url,
    FALLBACK_HERO_IMAGE
  );
  const heroHeadline =
    (config.loaded && config.hero_headline
      ? config.hero_headline
      : settings.hero_headline) || "Woven in Gold. Draped in Heritage.";
  const heroSubheadline =
    (config.loaded && config.hero_subheadline
      ? config.hero_subheadline
      : settings.hero_subheadline) ||
    "Heirloom Katan Banarasi, Temple Kanjeevaram & Hand-Painted Organza couture crafted by fifth-generation master karigars.";

  return (
    <section
      ref={rootRef}
      aria-label="JIV FASHION Editorial Hero"
      className="relative flex min-h-[82svh] w-full flex-col justify-end overflow-hidden bg-[#31121B] text-[#FCF9F3] sm:min-h-[88svh] lg:min-h-[90svh]"
    >
      {/* Full-bleed Parallax Hero Media */}
      <div
        ref={mediaRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 will-change-transform"
      >
        <Image
          src={heroImageSrc}
          alt={heroHeadline}
          fill
          preload
          sizes="100vw"
          className="object-cover object-[center_22%] select-none"
        />
      </div>

      {/* Deep Wine Heritage Gradient Scrims & Seasonal Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#31121B]/95 via-[#461D28]/78 to-[#31121B]/30"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#31121B]/92 via-[#31121B]/22 to-[#31121B]/45"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 22% 72%, var(--seasonal-glow), transparent 58%)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-4 border border-[#F3D3AD]/20 sm:inset-6"
      />

      {/* Foreground Editorial Content */}
      <div className="relative z-10 mx-auto w-full max-w-7xl px-6 pt-16 pb-20 sm:px-10 sm:py-24 lg:px-12 lg:pb-32">
        <motion.div
          variants={HERO_CONTAINER_VARIANTS}
          initial={shouldReduceMotion ? false : "hidden"}
          animate="visible"
          className="max-w-3xl space-y-6 sm:space-y-7"
        >
          {/* Eyebrow & Seasonal Theme Ornament */}
          <motion.div
            variants={HERO_ITEM_VARIANTS}
            className="flex flex-wrap items-center gap-3"
          >
            <span className="inline-flex items-center gap-2 whitespace-nowrap border border-[#F3D3AD]/45 bg-[#31121B]/80 px-3 py-1.5 text-[10px] font-bold tracking-[0.14em] text-[#F3D3AD] uppercase backdrop-blur-md sm:px-4 sm:text-[11px] sm:tracking-[0.2em]">
              <span className="h-2 w-2 rounded-full bg-[#F3D3AD]" />
              Varanasi • Kanchipuram • Atelier
            </span>
            {HeroOrnament ? <HeroOrnament /> : null}
          </motion.div>

          {/* Editorial Bold Display Headline */}
          <motion.h1
            variants={HERO_ITEM_VARIANTS}
            className="font-serif text-4xl font-bold leading-[1.04] tracking-[-0.02em] text-[#FCF9F3] sm:text-6xl lg:text-7xl xl:text-[5.25rem]"
          >
            {renderHighlightedHeadline(heroHeadline)}
          </motion.h1>

          {/* Expanding Champagne-Ivory Accent Bar */}
          <div
            ref={accentBarRef}
            aria-hidden="true"
            className="h-[2.5px] w-28 bg-gradient-to-r from-[#F3D3AD] via-[#DDB985] to-[#F3D3AD]/15"
          />

          {/* Heritage Subheadline */}
          <motion.p
            variants={HERO_ITEM_VARIANTS}
            className="max-w-xl font-sans text-sm font-normal leading-relaxed text-[#F6E9DD]/90 sm:text-base md:text-lg"
          >
            {heroSubheadline}
          </motion.p>

          {/* Ivory Primary & Deep Wine Secondary CTAs */}
          <motion.div
            variants={HERO_ITEM_VARIANTS}
            className="flex flex-col gap-3 pt-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4"
          >
            <Button
              type="button"
              variant="gold"
              size="lg"
              className="jiv-shimmer-btn group min-h-[44px] w-full border border-[#F8EDDA] bg-[#F8EDDA] px-8 font-bold text-[#31121B] shadow-[0_14px_34px_-12px_rgba(49,18,27,0.65)] hover:border-white hover:bg-white hover:text-[#461D28] sm:w-auto"
              onClick={() => handleNavigate(collectionsHref)}
            >
              <span>Explore Collections</span>
              <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
            </Button>

            {(() => {
              const primaryCollection =
                config.loaded && (config.collections?.length ?? 0) > 0
                  ? config.collections[0]
                  : null;
              const secondaryHref = primaryCollection
                ? `/collections/${primaryCollection.slug}`
                : bridalHref;
              const secondaryLabel = primaryCollection
                ? primaryCollection.name
                : "Signature Weaves";
              return (
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  className="jiv-shimmer-btn min-h-[44px] w-full border-[#F3D3AD]/55 bg-[#461D28]/65 px-8 font-bold text-[#F8EDDA] backdrop-blur-md hover:border-[#F8EDDA] hover:bg-[#682D3D] hover:text-white sm:w-auto"
                  onClick={() => handleNavigate(secondaryHref)}
                >
                  <Sparkles className="h-4 w-4 text-[#F3D3AD]" />
                  <span>{secondaryLabel}</span>
                </Button>
              );
            })()}
          </motion.div>
        </motion.div>
      </div>

      {/* Clearly Bouncing Scroll-Down Indicator */}
      <button
        type="button"
        onClick={handleScrollDown}
        aria-label="Scroll down to explore saree collections"
        className="group absolute bottom-5 left-1/2 z-10 hidden -translate-x-1/2 cursor-pointer flex-col items-center gap-2 text-[#F3D3AD] transition-colors hover:text-[#F8EDDA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F3D3AD] focus-visible:ring-offset-2 focus-visible:ring-offset-[#31121B] sm:bottom-7 sm:flex [@media(max-height:600px)]:hidden"
      >
        <span className="text-[10px] font-bold tracking-[0.28em] text-[#F3D3AD] uppercase">
          Scroll
        </span>
        <motion.span
          animate={shouldReduceMotion ? undefined : { y: [0, 7, 0] }}
          transition={
            shouldReduceMotion
              ? undefined
              : {
                  duration: 1.35,
                  repeat: Infinity,
                  ease: "easeInOut",
                }
          }
          className="flex h-8 w-8 items-center justify-center rounded-full border border-[#F3D3AD]/60 bg-[#31121B]/80 text-[#F3D3AD] backdrop-blur-sm transition-colors group-hover:border-[#F8EDDA] group-hover:bg-[#F8EDDA] group-hover:text-[#31121B]"
          aria-hidden="true"
        >
          <ChevronDown className="h-4 w-4 stroke-[2.5]" />
        </motion.span>
      </button>
    </section>
  );
}
