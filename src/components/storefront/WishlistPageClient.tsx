"use client";

import * as React from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Heart, ShoppingBag, Sparkles, Trash2 } from "lucide-react";
import type { Product } from "@/types/database";
import { useStore } from "@/components/storefront/StoreProvider";
import { SareeDrapeCard } from "@/components/storefront/SareeDrapeCard";

export interface WishlistPageClientProps {
  products: Product[];
}

export function WishlistPageClient({ products }: WishlistPageClientProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const { wishlistIds, wishlistCount, toggleWishlist, openBag, bagCount } =
    useStore();

  const wishlistedProducts = React.useMemo(() => {
    const activeById = new Map<string, Product>();
    for (const product of products) {
      if (product.is_active) {
        activeById.set(product.id, product);
      }
    }

    const ordered: Product[] = [];
    for (const id of wishlistIds) {
      const match = activeById.get(id);
      if (match) ordered.push(match);
    }
    return ordered;
  }, [products, wishlistIds]);

  const handleClearWishlist = () => {
    for (const product of wishlistedProducts) {
      toggleWishlist(product.id);
    }
  };

  return (
    <div className="w-full bg-[#FCF9F3] text-[#2D2020]">
      {/* Editorial Wine Header Banner */}
      <section className="relative overflow-hidden border-b border-[#5B323D] bg-[#31121B] text-[#FCF9F3]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(243,211,173,0.14),transparent_55%)]"
        />
        <div className="relative mx-auto flex max-w-7xl flex-col gap-6 px-6 py-10 sm:py-14 md:flex-row md:items-end md:justify-between md:px-10 md:py-16">
          <div className="max-w-2xl space-y-3">
            <div className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.26em] text-[#F3D3AD] uppercase">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Private Trousseau Edit</span>
            </div>
            <h1 className="font-serif text-4xl font-semibold tracking-tight text-[#FCF9F3] sm:text-5xl">
              Your Saved Heirloom Drapes
            </h1>
            <p className="text-sm leading-relaxed text-[#E9D9CF]">
              Curate your personal shortlist of handwoven Banarasi, Temple
              Kanjeevaram, and hand-painted organza sarees for upcoming
              ceremonies and bespoke atelier consultations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="border border-[#5B323D] bg-[#461D28]/90 px-4 py-2.5 text-xs">
              <span className="text-[10px] font-semibold tracking-[0.2em] text-[#F3D3AD] uppercase">
                Saved Archive
              </span>
              <p className="mt-0.5 font-serif text-lg font-semibold text-[#FCF9F3]">
                {wishlistCount}{" "}
                {wishlistCount === 1 ? "Saree" : "Sarees"}
              </p>
            </div>
            {bagCount > 0 ? (
              <button
                type="button"
                onClick={openBag}
                className="inline-flex h-11 items-center gap-2 border border-[#F3D3AD]/45 bg-[#F8EDDA] px-5 text-xs font-bold tracking-[0.18em] text-[#31121B] uppercase transition-colors hover:bg-white hover:text-[#461D28] cursor-pointer"
              >
                <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                View Bag ({bagCount})
              </button>
            ) : null}
          </div>
        </div>
      </section>

      {/* Main Wishlist Content */}
      <section className="mx-auto max-w-7xl px-6 py-10 sm:py-14 md:px-10 md:py-16">
        {wishlistedProducts.length > 0 ? (
          <>
            <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-[#E7DED2] pb-5">
              <p className="text-xs font-medium tracking-[0.12em] text-[#695B53] uppercase">
                Showing{" "}
                <strong className="font-bold text-[#2D2020]">
                  {wishlistedProducts.length}
                </strong>{" "}
                saved {wishlistedProducts.length === 1 ? "drape" : "drapes"}
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/collections"
                  className="inline-flex min-h-10 items-center gap-1.5 border border-[#E7DED2] bg-white px-4 py-2 text-[11px] font-bold tracking-[0.16em] text-[#461D28] uppercase transition-colors hover:border-[#461D28] hover:bg-[#F3EADD]"
                >
                  Explore More Weaves
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
                <button
                  type="button"
                  onClick={handleClearWishlist}
                  className="inline-flex min-h-10 items-center gap-1.5 border border-[#E7DED2] bg-[#FCF9F3] px-4 py-2 text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase transition-colors hover:border-[#8C4A30] hover:text-[#461D28] cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Clear Saved
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              <AnimatePresence mode="popLayout">
                {wishlistedProducts.map((product, idx) => (
                  <motion.div
                    key={product.id}
                    layout={!prefersReducedMotion}
                    initial={
                      prefersReducedMotion
                        ? { opacity: 1 }
                        : { opacity: 0, y: 14 }
                    }
                    animate={{ opacity: 1, y: 0 }}
                    exit={
                      prefersReducedMotion
                        ? { opacity: 0 }
                        : { opacity: 0, scale: 0.96 }
                    }
                    transition={{
                      duration: prefersReducedMotion ? 0 : 0.28,
                      delay: prefersReducedMotion ? 0 : Math.min(idx * 0.04, 0.24),
                    }}
                    className="h-full"
                  >
                    <SareeDrapeCard product={product} priority={idx < 3} />
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </>
        ) : (
          <motion.div
            initial={
              prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }
            }
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.32 }}
            className="mx-auto max-w-2xl border border-[#E7DED2] bg-white px-6 py-10 text-center shadow-[0_24px_60px_-34px_rgba(70,29,40,0.18)] sm:px-12 sm:py-16"
          >
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-[#E7DED2] bg-[#F3EADD] text-[#8C4A30]">
              <Heart className="h-7 w-7" aria-hidden="true" />
            </div>

            <p className="mt-6 text-[11px] font-semibold tracking-[0.26em] text-[#874E2B] uppercase">
              Nothing Saved Yet
            </p>
            <h2 className="mt-2 font-serif text-3xl font-semibold text-[#2D2020] sm:text-4xl">
              Your Atelier Wishlist is Empty
            </h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[#695B53]">
              Tap the heart icon on any handloom saree to preserve shades, compare
              zari finishes, and revisit your trousseau favorites anytime.
            </p>

            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                href="/collections"
                className="inline-flex h-12 items-center justify-center gap-2 bg-[#461D28] px-8 text-xs font-bold tracking-[0.2em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#682D3D] hover:text-white"
              >
                Explore All Collections
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/collections/bridal"
                className="inline-flex h-12 items-center justify-center border border-[#AA8D83] bg-[#FCF9F3] px-6 text-xs font-bold tracking-[0.18em] text-[#461D28] uppercase transition-colors hover:bg-[#F3EADD]"
              >
                Bridal Trousseau
              </Link>
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-2 border-t border-[#E7DED2] pt-6 text-[11px] text-[#695B53]">
              <Link
                href="/collections/banarasi"
                className="inline-flex min-h-10 items-center border border-[#E7DED2] bg-[#F9EEE1] px-3 py-1 font-semibold tracking-[0.14em] text-[#461D28] uppercase transition-colors hover:border-[#461D28]"
              >
                Kadhua Banarasi
              </Link>
              <Link
                href="/collections/kanjeevaram"
                className="inline-flex min-h-10 items-center border border-[#E7DED2] bg-[#F9EEE1] px-3 py-1 font-semibold tracking-[0.14em] text-[#461D28] uppercase transition-colors hover:border-[#461D28]"
              >
                Temple Kanjeevaram
              </Link>
              <Link
                href="/collections/organza"
                className="inline-flex min-h-10 items-center border border-[#E7DED2] bg-[#F9EEE1] px-3 py-1 font-semibold tracking-[0.14em] text-[#461D28] uppercase transition-colors hover:border-[#461D28]"
              >
                Hand-Painted Organza
              </Link>
            </div>
          </motion.div>
        )}
      </section>
    </div>
  );
}
