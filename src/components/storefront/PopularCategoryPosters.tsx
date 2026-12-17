"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { safeClientHref, safeClientMediaSrc } from "@/lib/security/client-url";
import {
  HeritageLoomOrnament,
  SilkThreadDivider,
} from "@/components/storefront/MotionAccents";
import type { PopularCategoryPosterConfig } from "@/types/database";

const FALLBACK_POSTER_IMAGE =
  "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=900&q=85";

export interface PopularCategoryPostersProps {
  posters: PopularCategoryPosterConfig[];
}

export function PopularCategoryPosters({
  posters: initialPosters,
}: PopularCategoryPostersProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [livePosters, setLivePosters] = React.useState<
    PopularCategoryPosterConfig[] | null
  >(null);

  React.useEffect(() => {
    let active = true;
    void fetch("/api/storefront/config", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((cfg: { popular_categories?: PopularCategoryPosterConfig[] } | null) => {
        if (!active || !Array.isArray(cfg?.popular_categories)) return;
        setLivePosters(cfg.popular_categories);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const activePosters = [...(livePosters ?? initialPosters)]
    .filter((poster) => poster.enabled)
    .sort((a, b) => a.order - b.order);

  if (activePosters.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Popular Saree Categories"
      className="relative overflow-hidden border-b border-[#E7DED2] bg-[#FCF9F3] py-8 sm:py-12"
    >
      <HeritageLoomOrnament
        size={84}
        className="absolute -right-4 top-3 text-[#874E2B]/15 sm:right-6"
      />
      <div className="relative mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <div className="mb-6 text-center sm:mb-8">
          <p className="text-[10px] font-bold tracking-[0.26em] text-[#874E2B] uppercase sm:text-[11px]">
            Curated Heritage Edit
          </p>
          <h2 className="mt-1.5 font-serif text-2xl font-semibold tracking-tight text-[#461D28] sm:text-3xl md:text-4xl">
            Popular Categories
          </h2>
          <SilkThreadDivider className="mt-2" />
        </div>

        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-6 lg:gap-4">
          {activePosters.map((poster, index) => {
            const safeHref = safeClientHref(poster.href, "/collections");
            const safeImg = safeClientMediaSrc(
              poster.imageUrl,
              FALLBACK_POSTER_IMAGE
            );
            const isExternal = safeHref.startsWith("http");

            return (
              <motion.li
                key={poster.id}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{
                  duration: 0.45,
                  delay: prefersReducedMotion ? 0 : index * 0.05,
                  ease: [0.22, 1, 0.36, 1],
                }}
              >
                <Link
                  href={safeHref}
                  target={isExternal ? "_blank" : undefined}
                  rel={isExternal ? "noopener noreferrer" : undefined}
                  aria-label={`Explore ${poster.title}`}
                  className="group relative block aspect-[5/7] overflow-hidden border border-[#874E2B]/55 p-1.5 shadow-[0_14px_30px_-20px_rgba(49,18,27,0.4)] transition-all duration-300 hover:-translate-y-1 hover:border-[#461D28] hover:shadow-[0_22px_40px_-20px_rgba(70,29,40,0.45)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#461D28]"
                  style={{ backgroundColor: poster.frameTint || "#F3EADD" }}
                >
                  {/* Heritage Inner Arch Frame (Lajree-inspired poster framing in JIV wine & copper) */}
                  <div className="relative h-full w-full overflow-hidden rounded-t-[44px] border border-[#874E2B]/40 bg-[#31121B]">
                    <Image
                      src={safeImg}
                      alt={poster.title}
                      fill
                      sizes="(max-width: 640px) 48vw, (max-width: 1024px) 32vw, 16vw"
                      className="object-cover object-top transition-transform duration-700 ease-out group-hover:scale-105"
                    />

                    {/* Deep Heritage Vignette for Crisp Poster Typography */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-[#1F0910]/95 via-[#31121B]/65 to-transparent"
                    />

                    {/* Bottom-Centered Poster Title */}
                    <div className="absolute inset-x-0 bottom-0 px-2 pb-3.5 pt-6 text-center sm:px-3 sm:pb-4">
                      <span className="block font-serif text-sm font-semibold tracking-[0.14em] text-[#F8EDDA] uppercase drop-shadow-sm sm:text-base">
                        {poster.title}
                      </span>
                      {poster.subtitle ? (
                        <span className="mt-0.5 block truncate text-[9px] font-medium tracking-[0.18em] text-[#F3D3AD]/90 uppercase">
                          {poster.subtitle}
                        </span>
                      ) : null}
                      <span
                        aria-hidden="true"
                        className="mx-auto mt-2 block h-[1.5px] w-8 bg-[#F3D3AD]/80 transition-all duration-300 group-hover:w-14"
                      />
                    </div>
                  </div>
                </Link>
              </motion.li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
