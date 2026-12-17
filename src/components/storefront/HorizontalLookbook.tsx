"use client";

import { useEffect, useMemo, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, Sparkles } from "lucide-react";
import type { Collection } from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { gsap, registerGsapPlugins } from "@/lib/motion/gsap";
import { safeClientMediaSrc, safeSlugSegment } from "@/lib/security/client-url";

const FALLBACK_COLLECTION_IMAGE =
  "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1000&q=85";

export interface HorizontalLookbookProps {
  collections: Collection[];
}

export function HorizontalLookbook({ collections }: HorizontalLookbookProps) {
  const shouldReduceMotion = useReducedMotion();
  const rootRef = useRef<HTMLElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);

  const orderedCollections = useMemo(
    () =>
      [...collections].sort((a, b) => a.display_order - b.display_order),
    [collections]
  );

  const collectionSignature = useMemo(
    () => orderedCollections.map((col) => col.id).join("|"),
    [orderedCollections]
  );

  useEffect(() => {
    if (orderedCollections.length === 0) return;

    registerGsapPlugins();

    const rootEl = rootRef.current;
    const pinEl = pinRef.current;
    const viewportEl = viewportRef.current;
    const trackEl = trackRef.current;
    const progressEl = progressRef.current;

    if (!rootEl || !pinEl || !viewportEl || !trackEl) return;

    const ctx = gsap.context(() => {
      const mm = gsap.matchMedia();

      mm.add(
        "(min-width: 1024px) and (prefers-reduced-motion: no-preference)",
        () => {
          const getScrollDistance = () =>
            Math.max(0, trackEl.scrollWidth - viewportEl.clientWidth);

          if (getScrollDistance() <= 0) return;

          // Switch from native touch snap-scroll to clipped horizontal track while pinned
          gsap.set(viewportEl, {
            overflowX: "clip",
            scrollSnapType: "none",
            scrollLeft: 0,
          });

          if (progressEl) {
            gsap.set(progressEl, { scaleX: 0, transformOrigin: "left center" });
          }

          const tween = gsap.to(trackEl, {
            x: () => -getScrollDistance(),
            ease: "none",
            scrollTrigger: {
              trigger: pinEl,
              pin: true,
              pinSpacing: true,
              scrub: 0.85,
              start: "top top",
              end: () => `+=${Math.max(getScrollDistance(), 1)}`,
              invalidateOnRefresh: true,
              anticipatePin: 1,
              onUpdate: (self) => {
                if (progressEl) {
                  gsap.set(progressEl, { scaleX: self.progress });
                }
              },
            },
          });

          return () => {
            tween.scrollTrigger?.kill();
            tween.kill();
          };
        }
      );
    }, rootRef);

    return () => {
      ctx.revert();
    };
  }, [orderedCollections.length, collectionSignature]);

  const scrollTrackBy = (direction: -1 | 1) => {
    const viewportEl = viewportRef.current;
    if (!viewportEl) return;
    const step = Math.max(300, Math.round(viewportEl.clientWidth * 0.72));
    viewportEl.scrollBy({
      left: direction * step,
      behavior: "smooth",
    });
  };

  if (orderedCollections.length === 0) {
    return null;
  }

  return (
    <section
      ref={rootRef}
      aria-labelledby="horizontal-lookbook-heading"
      className="relative border-y border-[#E7DED2] bg-[#FCF9F3] text-[#2D2020]"
    >
      {/* Subtle heritage radial glow tied to warm cream/copper */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-56 opacity-70"
        style={{
          background:
            "radial-gradient(ellipse 65% 100% at 50% 0%, rgba(135, 78, 43, 0.1), transparent 72%)",
        }}
      />

      <div
        ref={pinRef}
        className="relative mx-auto w-full py-10 sm:py-16 lg:flex lg:min-h-screen lg:flex-col lg:justify-center lg:pt-24 lg:pb-12"
      >
        {/* Editorial Header */}
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, y: 22 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.12 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="mb-8 flex flex-col gap-5 px-6 sm:px-10 lg:mb-10 lg:px-14 md:flex-row md:items-end md:justify-between"
        >
          <div className="max-w-2xl space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <Badge
                variant="subtle"
                className="border-[#E7DED2] bg-[#F3EADD] font-bold text-[#461D28]"
              >
                <Sparkles
                  className="h-3 w-3 text-[#8C4A30]"
                  aria-hidden="true"
                />
                Curated Lookbook
              </Badge>
              <span className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#874E2B]">
                {String(orderedCollections.length).padStart(2, "0")} Signature
                Edits
              </span>
            </div>
            <h2
              id="horizontal-lookbook-heading"
              className="font-serif text-3xl font-bold tracking-tight text-[#2D2020] sm:text-4xl lg:text-5xl"
            >
              Heirloom <span className="text-[#461D28]">Looms</span> Across{" "}
              <span className="text-[#8C4A30] italic">India</span>
            </h2>
            <p className="text-sm leading-relaxed text-[#695B53] sm:text-base">
              Journey from Varanasi pit-looms to Kanchipuram temple corridors —
              each signature collection is woven in limited batches for bridal
              trousseaus and milestone soirées.
            </p>
          </div>

          {/* Controls: scroll cue on pinned desktop, arrow controls on mobile / reduced motion */}
          <div className="flex shrink-0 items-center justify-between gap-4 md:justify-end">
            <Link
              href="/collections"
              className="group hidden min-h-11 items-center gap-2 border border-[#461D28] bg-[#461D28] px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.18em] text-[#F8EDDA] transition-colors hover:border-[#682D3D] hover:bg-[#682D3D] hover:text-white sm:inline-flex"
            >
              <span>All Collections</span>
              <ArrowRight
                className="h-3.5 w-3.5 text-[#F3D3AD] transition-transform duration-300 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>

            <p className="hidden text-[11px] font-bold uppercase tracking-[0.22em] text-[#874E2B] lg:block [@media(prefers-reduced-motion:reduce)]:hidden!">
              Scroll to traverse edits
            </p>

            <div className="flex items-center gap-2 lg:hidden [@media(prefers-reduced-motion:reduce)]:flex!">
              <button
                type="button"
                onClick={() => scrollTrackBy(-1)}
                aria-label="Previous collection"
                className="inline-flex h-11 w-11 cursor-pointer items-center justify-center border border-[#E7DED2] bg-[#F3EADD] text-[#461D28] transition-colors hover:border-[#461D28] hover:bg-[#461D28] hover:text-[#F8EDDA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#461D28]"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollTrackBy(1)}
                aria-label="Next collection"
                className="inline-flex h-11 w-11 cursor-pointer items-center justify-center border border-[#E7DED2] bg-[#F3EADD] text-[#461D28] transition-colors hover:border-[#461D28] hover:bg-[#461D28] hover:text-[#F8EDDA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#461D28]"
              >
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </motion.div>

        {/* Horizontal Viewport: native touch snap-x on mobile/reduced-motion; GSAP-controlled on desktop */}
        <div
          ref={viewportRef}
          className="relative w-full overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <div
            ref={trackRef}
            className="flex w-max items-stretch gap-5 px-6 pb-2 will-change-transform sm:gap-7 sm:px-10 lg:gap-8 lg:px-14"
          >
            {orderedCollections.map((col, idx) => {
              const indexLabel = String(idx + 1).padStart(2, "0");

              return (
                <article
                  key={col.id}
                  className="snap-start w-[80vw] max-w-[330px] shrink-0 sm:w-[350px] sm:max-w-none lg:w-[370px] xl:w-[410px]"
                >
                  <Link
                    href={`/collections/${safeSlugSegment(col.slug)}`}
                    className="group relative flex h-full flex-col overflow-hidden border border-[#E7DED2] bg-white transition-all duration-300 hover:-translate-y-1 hover:border-[#8C4A30] hover:shadow-[0_22px_44px_-20px_rgba(70,29,40,0.24)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#461D28] focus-visible:ring-offset-2"
                  >
                      {/* Top wine/copper highlight accent on hover */}
                      <div
                        aria-hidden="true"
                        className="absolute inset-x-0 top-0 z-20 h-[3px] bg-gradient-to-r from-[#461D28] via-[#8C4A30] to-[#461D28] opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                      />

                      {/* Editorial Portrait Image */}
                      <div className="relative h-[280px] w-full overflow-hidden bg-[#F3EADD] sm:h-[320px] lg:h-[290px] xl:h-[340px]">
                        <Image
                          src={safeClientMediaSrc(
                            col.hero_image,
                            FALLBACK_COLLECTION_IMAGE
                          )}
                          alt={`${col.name} — ${col.subtitle}`}
                          fill
                          sizes="(max-width: 640px) 80vw, (max-width: 1024px) 350px, 410px"
                          className="object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105"
                        />
                        <div
                          aria-hidden="true"
                          className="absolute inset-0 bg-gradient-to-t from-[#31121B]/78 via-transparent to-[#31121B]/12"
                        />

                        <div className="absolute top-4 left-4 flex items-center gap-2">
                          <span className="border border-[#F3D3AD]/45 bg-[#31121B]/90 px-2.5 py-1 text-[10px] font-bold tracking-[0.22em] text-[#F8EDDA] uppercase backdrop-blur-sm">
                            {indexLabel}
                          </span>
                          {col.is_featured ? (
                            <span className="border border-[#F3D3AD]/45 bg-[#461D28]/90 px-2.5 py-1 text-[10px] font-bold tracking-[0.2em] text-[#F3D3AD] uppercase backdrop-blur-sm">
                              Signature Edit
                            </span>
                          ) : null}
                        </div>
                      </div>

                      {/* Card Details */}
                      <div className="flex flex-1 flex-col justify-between gap-4 p-5 sm:p-6">
                        <div className="space-y-2">
                          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#874E2B]">
                            {col.subtitle}
                          </p>
                          <h3 className="font-serif text-2xl font-bold leading-tight text-[#2D2020] transition-colors group-hover:text-[#461D28] sm:text-[1.7rem]">
                            {col.name}
                          </h3>
                        </div>

                        <div className="flex min-h-11 items-center justify-between border-t border-[#E7DED2] pt-3 text-[11px] font-bold uppercase tracking-[0.2em] text-[#461D28] transition-colors group-hover:text-[#8C4A30]">
                          <span>Explore Collection</span>
                          <span className="inline-flex h-7 w-7 items-center justify-center border border-[#E7DED2] bg-[#F3EADD] text-[#461D28] transition-colors group-hover:border-[#461D28] group-hover:bg-[#461D28] group-hover:text-[#F8EDDA]">
                            <ArrowRight
                              className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5"
                              aria-hidden="true"
                            />
                          </span>
                        </div>
                      </div>
                    </Link>
                </article>
              );
            })}
          </div>
        </div>

        {/* Desktop GSAP Scroll Progress Bar */}
        <div className="mt-7 hidden px-14 lg:block [@media(prefers-reduced-motion:reduce)]:hidden!">
          <div className="mb-2 flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.22em] text-[#695B53]">
            <span>01 / {orderedCollections[0]?.name}</span>
            <span>
              {String(orderedCollections.length).padStart(2, "0")} /{" "}
              {orderedCollections[orderedCollections.length - 1]?.name}
            </span>
          </div>
          <div className="h-[3px] w-full overflow-hidden bg-[#E7DED2]">
            <div
              ref={progressRef}
              className="h-full w-full origin-left scale-x-0 bg-gradient-to-r from-[#461D28] via-[#874E2B] to-[#8C4A30]"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
