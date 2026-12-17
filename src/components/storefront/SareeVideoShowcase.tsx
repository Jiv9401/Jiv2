"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Film, Pause, Play } from "lucide-react";
import {
  safeClientHref,
  safeClientMediaSrc,
  safeSlugSegment,
} from "@/lib/security/client-url";
import type { SareeReelConfig } from "@/types/database";

const FALLBACK_REEL_POSTER =
  "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1000&q=85";

export interface SareeMotionReel {
  id: string;
  title: string;
  subtitle: string;
  origin: string;
  drapeNote: string;
  href: string;
  posterImage: string;
  videoUrl?: string | null;
  durationLabel: string;
}

export interface SareeVideoShowcaseProps {
  reels?: Array<SareeMotionReel | SareeReelConfig>;
}

function isStoreReelConfig(
  reel: SareeMotionReel | SareeReelConfig
): reel is SareeReelConfig {
  return "collectionSlug" in reel;
}

function normalizeShowcaseReels(
  reels?: Array<SareeMotionReel | SareeReelConfig>
): SareeMotionReel[] {
  if (!reels || reels.length === 0) return DEFAULT_REELS;
  const normalized: SareeMotionReel[] = [];
  for (const reel of reels) {
    if (isStoreReelConfig(reel)) {
      if (reel.enabled === false) continue;
      normalized.push({
        id: reel.id,
        title: reel.title,
        subtitle: reel.subtitle || "Atelier Motion Reel",
        origin: reel.subtitle || "Handwoven Mulberry Silk",
        drapeNote:
          "Handwoven heirloom silk drape curated from our master looms.",
        href: reel.collectionSlug
          ? `/collections/${safeSlugSegment(reel.collectionSlug)}`
          : "/collections",
        posterImage: safeClientMediaSrc(reel.imageUrl, FALLBACK_REEL_POSTER),
        videoUrl: safeClientMediaSrc(reel.videoUrl, "") || null,
        durationLabel: reel.durationLabel || "0:18",
      });
    } else {
      normalized.push({
        ...reel,
        href: safeClientHref(reel.href, "/collections"),
        posterImage: safeClientMediaSrc(reel.posterImage, FALLBACK_REEL_POSTER),
        videoUrl: safeClientMediaSrc(reel.videoUrl, "") || null,
      });
    }
  }
  return normalized.length > 0 ? normalized : DEFAULT_REELS;
}

const DEFAULT_REELS: SareeMotionReel[] = [
  {
    id: "reel-bridal-katan",
    title: "Bridal Katan Drape",
    subtitle: "Varanasi Pit-Loom",
    origin: "2G Antique Zari • 5.5m",
    drapeNote:
      "Crisp two-ply mulberry pleats that fall cleanly from shoulder pallu to floor-sweeping border.",
    href: "/collections/bridal",
    posterImage:
      "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1000&q=85",
    videoUrl: null,
    durationLabel: "0:18",
  },
  {
    id: "reel-temple-fall",
    title: "Temple Border Fall",
    subtitle: "Kanchipuram Korvai",
    origin: "Three-Shuttle Silk • 6.4m",
    drapeNote:
      "Hand-interlocked temple gopuram borders lending architectural poise to every bridal step.",
    href: "/collections/kanjeevaram",
    posterImage:
      "https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=1000&q=85",
    videoUrl: null,
    durationLabel: "0:22",
  },
  {
    id: "reel-mulberry-organza",
    title: "Mulberry Organza Movement",
    subtitle: "Featherweight Couture",
    origin: "Hand-Scalloped Silk • 5.5m",
    drapeNote:
      "Translucent silk organza that catches daylight breezes with delicate hand-painted botanicals.",
    href: "/collections/organza",
    posterImage:
      "https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=1000&q=85",
    videoUrl: null,
    durationLabel: "0:16",
  },
  {
    id: "reel-evening-tissue",
    title: "Evening Tissue Sheen",
    subtitle: "Chanderi & Varanasi",
    origin: "Molten Zari Tissue • 5.5m",
    drapeNote:
      "Liquid metallic silk weft engineered to reflect warm candlelight across evening receptions.",
    href: "/collections/party-wear",
    posterImage:
      "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1000&q=85",
    videoUrl: null,
    durationLabel: "0:20",
  },
];

const REEL_DURATION_MS = 5500;
const TICK_INTERVAL_MS = 50;

function ReelVideoMedia({
  reel,
  isActive,
  isPlaying,
  shouldReduceMotion,
}: {
  reel: SareeMotionReel;
  isActive: boolean;
  isPlaying: boolean;
  shouldReduceMotion: boolean | null;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    if (isActive && isPlaying && !shouldReduceMotion) {
      void videoEl.play().catch(() => {
        // Autoplay may be blocked by browser policy; poster fallback remains visible.
      });
    } else {
      videoEl.pause();
    }
  }, [isActive, isPlaying, shouldReduceMotion]);

  const safeVideoSrc = safeClientMediaSrc(reel.videoUrl, "");
  const safePosterSrc = safeClientMediaSrc(reel.posterImage, FALLBACK_REEL_POSTER);

  if (safeVideoSrc) {
    return (
      <video
        ref={videoRef}
        src={safeVideoSrc}
        poster={safePosterSrc}
        muted
        loop
        playsInline
        preload="metadata"
        className="h-full w-full object-cover object-center"
      />
    );
  }

  const animateMotion =
    !shouldReduceMotion && isActive && isPlaying
      ? {
          scale: [1.02, 1.11, 1.05],
          x: ["0%", "-1.8%", "1.2%"],
          y: ["0%", "-1.4%", "0.8%"],
        }
      : {
          scale: isActive ? 1.04 : 1,
          x: "0%",
          y: "0%",
        };

  return (
    <motion.div
      className="relative h-full w-full will-change-transform"
      animate={animateMotion}
      transition={
        !shouldReduceMotion && isActive && isPlaying
          ? {
              duration: 5.5,
              ease: "easeInOut",
              repeat: Infinity,
              repeatType: "mirror",
            }
          : { duration: 0.45, ease: [0.22, 1, 0.36, 1] }
      }
    >
      <Image
        src={safePosterSrc}
        alt={`${reel.title} — ${reel.subtitle}`}
        fill
        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
        className="object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105"
      />
    </motion.div>
  );
}

export function SareeVideoShowcase({ reels }: SareeVideoShowcaseProps) {
  const shouldReduceMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [progress, setProgress] = useState(0);

  const safeReels = useMemo(() => normalizeShowcaseReels(reels), [reels]);
  const motionEnabled = isPlaying && !shouldReduceMotion;

  useEffect(() => {
    if (!motionEnabled || safeReels.length <= 1) return;

    const step = (TICK_INTERVAL_MS / REEL_DURATION_MS) * 100;
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        const next = prev + step;
        if (next >= 100) {
          setActiveIndex((idx) => (idx + 1) % safeReels.length);
          return 0;
        }
        return next;
      });
    }, TICK_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [motionEnabled, safeReels.length]);

  const handleSelectReel = (idx: number) => {
    setActiveIndex(idx);
    setProgress(0);
  };

  const handleTogglePlay = () => {
    setIsPlaying((prev) => !prev);
  };

  return (
    <section
      aria-labelledby="saree-video-showcase-heading"
      className="border-b border-[#E7DED2] bg-[#FCF9F3] py-10 text-[#2D2020] sm:py-16 lg:py-20"
    >
      <div className="mx-auto max-w-7xl px-6 sm:px-10 lg:px-12">
        {/* Section Header + Interactive Playback Controls */}
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.12 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="mb-6 flex flex-col gap-5 border-b border-[#E7DED2] pb-6 sm:mb-10 sm:gap-6 sm:pb-8 lg:flex-row lg:items-end lg:justify-between"
        >
          <div className="max-w-2xl space-y-3">
            <span className="inline-flex items-center gap-2 border border-[#E7DED2] bg-[#F3EADD] px-3.5 py-1 text-[10px] font-bold tracking-[0.2em] text-[#874E2B] uppercase">
              <Film className="h-3.5 w-3.5 text-[#8C4A30]" aria-hidden="true" />
              Sarees in Motion
            </span>
            <h2
              id="saree-video-showcase-heading"
              className="font-serif text-3xl font-bold tracking-tight text-[#2D2020] sm:text-4xl lg:text-5xl"
            >
              Video &amp; Drape{" "}
              <span className="text-[#461D28] italic">Showcase</span>
            </h2>
            <p className="text-sm leading-relaxed text-[#695B53] sm:text-base">
              Observe how handwoven mulberry pleats, three-shuttle temple
              borders, and liquid tissue catch natural light and movement before
              you drape.
            </p>
          </div>

          {/* Interactive Play/Pause + Reel Selector Bar */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleTogglePlay}
              aria-pressed={isPlaying}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 border border-[#461D28] bg-[#461D28] px-4 py-2.5 text-[11px] font-bold tracking-[0.18em] text-[#F8EDDA] uppercase transition-colors hover:border-[#682D3D] hover:bg-[#682D3D] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#461D28] focus-visible:ring-offset-2"
            >
              {isPlaying ? (
                <>
                  <Pause className="h-3.5 w-3.5 text-[#F3D3AD]" aria-hidden="true" />
                  <span>Pause Reels</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 text-[#F3D3AD]" aria-hidden="true" />
                  <span>Play Reels</span>
                </>
              )}
            </button>

            <div
              role="tablist"
              aria-label="Select drape motion reel"
              className="flex items-center gap-1.5 border border-[#E7DED2] bg-[#F3EADD] p-1"
            >
              {safeReels.map((reel, idx) => {
                const selected = idx === activeIndex;
                return (
                  <button
                    key={reel.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    aria-label={`Select reel ${idx + 1}: ${reel.title}`}
                    onClick={() => handleSelectReel(idx)}
                    className={`min-h-[44px] min-w-[44px] cursor-pointer px-3 py-2 text-[11px] font-bold tracking-[0.14em] uppercase transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#461D28] ${
                      selected
                        ? "bg-[#461D28] text-[#F8EDDA]"
                        : "text-[#695B53] hover:bg-[#FCF9F3] hover:text-[#461D28]"
                    }`}
                  >
                    {String(idx + 1).padStart(2, "0")}
                  </button>
                );
              })}
            </div>
          </div>
        </motion.div>

        {/* 4 Vertical 3:4 Motion Reels — horizontal snap carousel on mobile, grid on md+ */}
        <div className="flex snap-x snap-mandatory gap-3.5 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:grid md:grid-cols-2 md:gap-5 md:overflow-visible md:pb-0 lg:grid-cols-4 lg:gap-6">
          {safeReels.map((reel, idx) => {
            const isActive = idx === activeIndex;

            return (
              <motion.article
                key={reel.id}
                initial={shouldReduceMotion ? false : { opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.12 }}
                transition={{
                  duration: 0.5,
                  delay: shouldReduceMotion ? 0 : idx * 0.08,
                  ease: [0.22, 1, 0.36, 1],
                }}
                onClick={() => handleSelectReel(idx)}
                className={`group relative flex w-[72vw] max-w-[280px] shrink-0 snap-start cursor-pointer flex-col overflow-hidden border transition-all duration-300 md:w-auto md:max-w-none ${
                  isActive
                    ? "border-[#461D28] bg-[#31121B] shadow-[0_24px_48px_-22px_rgba(49,18,27,0.45)]"
                    : "border-[#E7DED2] bg-[#31121B] hover:-translate-y-1 hover:border-[#8C4A30]"
                }`}
              >
                {/* Vertical 3:4 Motion Stage */}
                <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#31121B]">
                  <ReelVideoMedia
                    reel={reel}
                    isActive={isActive}
                    isPlaying={isPlaying}
                    shouldReduceMotion={shouldReduceMotion}
                  />

                  {/* Subtle diagonal silk light-sheen sweep on active playing reel */}
                  {isActive && motionEnabled ? (
                    <motion.div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 bg-gradient-to-r from-transparent via-[#F8EDDA]/22 to-transparent skew-x-[-18deg] will-change-transform"
                      animate={{ x: ["-40%", "340%"] }}
                      transition={{
                        duration: 3.4,
                        ease: [0.22, 1, 0.36, 1],
                        repeat: Infinity,
                        repeatDelay: 1.4,
                      }}
                    />
                  ) : null}

                  {/* Rich wine vignette scrim for crisp editorial legibility */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#31121B]/95 via-[#31121B]/35 to-[#31121B]/15"
                  />

                  {/* Single Clean Caption Badge + Play/Pause Button */}
                  <div className="absolute inset-x-4 top-4 z-10 flex items-center justify-between gap-2">
                    <span className="border border-[#F3D3AD]/45 bg-[#31121B]/80 px-3 py-1 text-[10px] font-bold tracking-[0.18em] text-[#F3D3AD] uppercase backdrop-blur-sm">
                      {reel.subtitle}
                    </span>

                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        if (isActive) {
                          handleTogglePlay();
                        } else {
                          handleSelectReel(idx);
                          setIsPlaying(true);
                        }
                      }}
                      aria-label={
                        isActive && isPlaying
                          ? `Pause ${reel.title}`
                          : `Play ${reel.title}`
                      }
                      className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center border border-[#F3D3AD]/45 bg-[#31121B]/80 text-[#F8EDDA] backdrop-blur-sm transition-colors hover:border-[#F8EDDA] hover:bg-[#461D28] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F3D3AD]"
                    >
                      {isActive && isPlaying ? (
                        <Pause className="h-4 w-4 text-[#F3D3AD]" aria-hidden="true" />
                      ) : (
                        <Play className="h-4 w-4 text-[#F3D3AD]" aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  {/* Bottom Editorial Caption + Live Progress Bar + Collection Link */}
                  <div className="absolute inset-x-0 bottom-0 z-10 space-y-3 p-5">
                    <div className="space-y-1">
                      <h3 className="font-serif text-xl font-bold leading-snug text-[#FCF9F3] sm:text-2xl">
                        {reel.title}
                      </h3>
                      <p className="text-[11px] font-medium tracking-[0.06em] text-[#F6E9DD]/80">
                        {reel.origin}
                      </p>
                    </div>

                    <p className="line-clamp-2 text-xs leading-relaxed text-[#F6E9DD]/85">
                      {reel.drapeNote}
                    </p>

                    {/* Animated Live Reel Progress Bar */}
                    <div className="space-y-2 pt-1">
                      <div className="h-[2.5px] w-full overflow-hidden bg-[#F3D3AD]/25">
                        <div
                          className="h-full bg-[#F8EDDA] transition-[width] duration-75 ease-linear"
                          style={{
                            width: isActive ? `${Math.min(progress, 100)}%` : "0%",
                          }}
                        />
                      </div>

                      <Link
                        href={reel.href}
                        onClick={(event) => event.stopPropagation()}
                        className="group/link inline-flex min-h-[44px] items-center gap-1.5 text-[11px] font-bold tracking-[0.18em] text-[#F8EDDA] uppercase transition-colors hover:text-[#F3D3AD] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F3D3AD]"
                      >
                        <span>Explore Drape</span>
                        <ArrowRight
                          className="h-3.5 w-3.5 transition-transform duration-300 group-hover/link:translate-x-1"
                          aria-hidden="true"
                        />
                      </Link>
                    </div>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
