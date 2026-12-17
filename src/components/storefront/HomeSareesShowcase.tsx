"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Sparkles } from "lucide-react";
import type { Product } from "@/types/database";
import { SareeDrapeCard } from "@/components/storefront/SareeDrapeCard";
import {
  HeritageLoomOrnament,
  SilkThreadDivider,
} from "@/components/storefront/MotionAccents";

const MAX_HOME_SAREES = 25;

export interface HomeSareesShowcaseProps {
  products: Product[];
}

export function HomeSareesShowcase({ products }: HomeSareesShowcaseProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());

  const activeProducts = products.filter((p) => p.is_active);
  const visibleProducts = activeProducts.slice(0, MAX_HOME_SAREES);
  const totalCount = activeProducts.length;
  const hasMore = totalCount > MAX_HOME_SAREES;

  if (visibleProducts.length === 0) {
    return null;
  }

  return (
    <section
      aria-labelledby="home-sarees-heading"
      className="relative overflow-hidden border-b border-[#E7DED2] bg-[#FCF9F3] py-10 text-[#2D2020] sm:py-14"
    >
      {/* Subtle Architectural Animated Loom Figures */}
      <HeritageLoomOrnament
        size={96}
        className="absolute -left-6 top-8 text-[#874E2B]/15 sm:left-6"
      />
      <HeritageLoomOrnament
        size={88}
        className="absolute -right-6 bottom-12 text-[#461D28]/12 sm:right-8"
      />

      <div className="relative mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <div className="mb-7 flex flex-col items-center gap-3 text-center sm:mb-9">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-[0.24em] text-[#874E2B] uppercase sm:text-[11px]">
            <Sparkles className="h-3.5 w-3.5 text-[#8C4A30]" aria-hidden="true" />
            Loom Archive Selection
          </span>
          <h2
            id="home-sarees-heading"
            className="font-serif text-2xl font-bold tracking-tight text-[#461D28] sm:text-3xl md:text-4xl"
          >
            Signature Handloom Sarees
          </h2>
          <SilkThreadDivider />
        </div>

        <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 lg:gap-5">
          {visibleProducts.map((product, index) => (
            <motion.div
              key={product.id}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.08 }}
              transition={{
                duration: 0.4,
                delay: prefersReducedMotion ? 0 : Math.min((index % 4) * 0.05, 0.2),
                ease: [0.22, 1, 0.36, 1],
              }}
              className="h-full"
            >
              <SareeDrapeCard
                product={product}
                compact
                priority={index < 4}
              />
            </motion.div>
          ))}
        </div>

        {/* Take to Full Collections Footer CTA */}
        <div className="mt-9 flex flex-col items-center justify-between gap-4 border-t border-[#E7DED2] pt-7 sm:flex-row">
          <p className="text-xs font-medium text-[#695B53] sm:text-sm">
            {hasMore ? (
              <>
                Showing{" "}
                <strong className="font-bold text-[#461D28]">
                  {visibleProducts.length}
                </strong>{" "}
                of{" "}
                <strong className="font-bold text-[#461D28]">
                  {totalCount}
                </strong>{" "}
                curated sarees &mdash; explore our complete catalog in Collections.
              </>
            ) : (
              <>
                Showing all{" "}
                <strong className="font-bold text-[#461D28]">
                  {visibleProducts.length}
                </strong>{" "}
                handloom sarees &mdash; filter or browse full editions in Collections.
              </>
            )}
          </p>

          <Link
            href="/collections"
            className="jiv-shimmer-btn group inline-flex min-h-11 items-center justify-center gap-2.5 bg-[#461D28] px-7 py-3 text-xs font-bold tracking-[0.18em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B]"
          >
            <span>Explore Full Collections</span>
            <ArrowRight
              className="h-4 w-4 text-[#F3D3AD] transition-transform duration-300 group-hover:translate-x-1"
              aria-hidden="true"
            />
          </Link>
        </div>
      </div>
    </section>
  );
}
