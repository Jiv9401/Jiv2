"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowUpRight,
  Check,
  Heart,
  Scissors,
  ShoppingBag,
  Sparkles,
  X,
} from "lucide-react";
import type { Product, ProductVariant } from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MagneticButton } from "@/components/storefront/MagneticButton";
import { RouteChangeObserver } from "@/components/storefront/RouteChangeObserver";
import {
  DEFAULT_FALL_PICO_FEE_INR,
  useStore,
} from "@/components/storefront/StoreProvider";
import {
  buildFallbackVariant,
  getDiscountPercent,
} from "@/lib/storefront/product-helpers";
import { safeClientMediaSrc, safeSlugSegment } from "@/lib/security/client-url";
import { trackStorefrontEvent } from "@/lib/analytics/client-tracker";
import { cn, formatINR } from "@/lib/utils";

const FALLBACK_DRAPE_IMAGE =
  "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1100&q=85";

export function GlobalQuickViewModal() {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const {
    quickViewProduct,
    quickViewVariantId,
    closeQuickView,
    isWishlisted,
    toggleWishlist,
    addItem,
  } = useStore();

  useEffect(() => {
    if (!quickViewProduct) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeQuickView();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [quickViewProduct, closeQuickView]);

  return (
    <>
      <RouteChangeObserver onRouteChange={closeQuickView} />

      <AnimatePresence>
        {quickViewProduct ? (
          <GlobalQuickViewBody
            key={`${quickViewProduct.id}-${quickViewVariantId ?? "default"}`}
            product={quickViewProduct}
            initialVariantId={quickViewVariantId ?? undefined}
            wishlisted={isWishlisted(quickViewProduct.id)}
            prefersReducedMotion={prefersReducedMotion}
            onClose={closeQuickView}
            onToggleWishlist={() => toggleWishlist(quickViewProduct.id)}
            onAddToBag={(variant, fallPicoAdded) => {
              addItem({
                product: quickViewProduct,
                variant,
                quantity: 1,
                fallPicoAdded,
              });
              closeQuickView();
            }}
          />
        ) : null}
      </AnimatePresence>
    </>
  );
}

function GlobalQuickViewBody({
  product,
  initialVariantId,
  wishlisted,
  prefersReducedMotion,
  onClose,
  onToggleWishlist,
  onAddToBag,
}: {
  product: Product;
  initialVariantId?: string;
  wishlisted: boolean;
  prefersReducedMotion: boolean;
  onClose: () => void;
  onToggleWishlist: () => void;
  onAddToBag: (variant: ProductVariant, fallPicoAdded: boolean) => void;
}) {
  const defaultVariant =
    product.variants.find((v) => v.id === initialVariantId) ??
    product.variants.find((v) => v.is_default) ??
    product.variants[0] ??
    buildFallbackVariant(product);

  const [selectedVariantId, setSelectedVariantId] = useState<string>(
    defaultVariant.id
  );
  const activeVariant =
    product.variants.find((v) => v.id === selectedVariantId) ?? defaultVariant;

  const [showSecondary, setShowSecondary] = useState(false);
  const [fallPicoAdded, setFallPicoAdded] = useState(false);

  useEffect(() => {
    trackStorefrontEvent({
      eventType: "product_view",
      productId: product.id,
      collectionSlug: product.collection_slug ?? null,
    });
  }, [product.id, product.collection_slug]);

  const activeImage = showSecondary
    ? safeClientMediaSrc(
        activeVariant.secondary_image,
        safeClientMediaSrc(activeVariant.primary_image, FALLBACK_DRAPE_IMAGE)
      )
    : safeClientMediaSrc(activeVariant.primary_image, FALLBACK_DRAPE_IMAGE);

  const discountPercent = getDiscountPercent(
    activeVariant.price_inr,
    activeVariant.compare_at_price_inr
  );

  const isOutOfStock = activeVariant.stock_qty <= 0;
  const totalWithOptionsInr =
    activeVariant.price_inr + (fallPicoAdded ? DEFAULT_FALL_PICO_FEE_INR : 0);

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby="global-quick-view-title"
      initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: prefersReducedMotion ? 0 : 0.22 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#31121B]/60 p-3 backdrop-blur-xs sm:p-4"
      onClick={onClose}
    >
      <motion.div
        initial={
          prefersReducedMotion
            ? { opacity: 1 }
            : { opacity: 0, y: 16, scale: 0.98 }
        }
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={
          prefersReducedMotion
            ? { opacity: 0 }
            : { opacity: 0, y: 12, scale: 0.98 }
        }
        transition={{
          duration: prefersReducedMotion ? 0 : 0.28,
          ease: [0.22, 1, 0.36, 1],
        }}
        onClick={(e) => e.stopPropagation()}
        className="relative flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden border border-[#E7DED2] bg-[#FCF9F3] text-[#2D2020] shadow-2xl"
      >
        {/* Pinned Header Bar */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#E7DED2] bg-[#FCF9F3] px-4 py-2 sm:px-6 sm:py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <Badge
              variant="subtle"
              className="shrink-0 border-[#E7DED2] bg-[#F9EEE1] text-[#461D28]"
            >
              {product.collection_name ?? "Heritage Collection"}
            </Badge>
            {product.weave_origin?.trim() ? (
              <span className="truncate text-[11px] font-semibold tracking-[0.14em] uppercase text-[#695B53]">
                {product.weave_origin}
              </span>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick view"
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center border border-[#E7DED2] bg-white text-[#2D2020] transition-colors hover:border-[#461D28] hover:text-[#461D28] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874E2B] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content Grid */}
        <div
          data-lenis-prevent
          className="grid min-h-0 flex-1 overflow-y-auto md:grid-cols-2"
        >
          {/* Left Image Frame */}
          <div className="relative aspect-[4/3] w-full bg-[#F3EADD]/60 sm:aspect-[3/4] md:aspect-auto md:min-h-[460px]">
            <Image
              key={`${activeVariant.id}-${showSecondary ? "secondary" : "primary"}`}
              src={activeImage}
              alt={`${product.title} — ${activeVariant.color_name}`}
              fill
              sizes="(max-width: 768px) 100vw, 460px"
              className="object-cover object-top"
            />

            <div className="pointer-events-none absolute left-3 top-3 flex flex-col items-start gap-1.5 sm:left-4 sm:top-4">
              {discountPercent ? (
                <Badge className="border border-[#F3D3AD]/65 bg-gradient-to-r from-[#461D28] via-[#31121B] to-[#461D28] font-bold tracking-[0.14em] text-[#F3D3AD] shadow-md">
                  {discountPercent}% OFF
                </Badge>
              ) : null}
              {product.is_bridal_couture ? (
                <Badge
                  variant="heritage"
                  className="border-[#F3D3AD]/50 bg-[#461D28] font-bold text-[#F8EDDA] shadow-sm"
                >
                  <Sparkles className="h-3 w-3 text-[#F3D3AD]" aria-hidden="true" />
                  Bridal Couture
                </Badge>
              ) : null}
            </div>

            {activeVariant.secondary_image &&
            activeVariant.secondary_image !== activeVariant.primary_image ? (
              <div className="absolute bottom-3 left-3 flex gap-2 sm:bottom-4 sm:left-4">
                <button
                  type="button"
                  onClick={() => setShowSecondary(false)}
                  className={cn(
                    "inline-flex min-h-10 items-center border px-3 text-[10px] font-bold tracking-[0.16em] uppercase backdrop-blur-sm transition-colors cursor-pointer",
                    !showSecondary
                      ? "border-[#461D28] bg-[#461D28] text-[#F8EDDA]"
                      : "border-[#E7DED2] bg-[#FCF9F3]/90 text-[#2D2020] hover:border-[#874E2B]"
                  )}
                >
                  Front Drape
                </button>
                <button
                  type="button"
                  onClick={() => setShowSecondary(true)}
                  className={cn(
                    "inline-flex min-h-10 items-center border px-3 text-[10px] font-bold tracking-[0.16em] uppercase backdrop-blur-sm transition-colors cursor-pointer",
                    showSecondary
                      ? "border-[#461D28] bg-[#461D28] text-[#F8EDDA]"
                      : "border-[#E7DED2] bg-[#FCF9F3]/90 text-[#2D2020] hover:border-[#874E2B]"
                  )}
                >
                  Pallu Detail
                </button>
              </div>
            ) : null}
          </div>

          {/* Right Editorial & Purchase Controls */}
          <div className="flex flex-col justify-between gap-4 p-4 sm:gap-5 sm:p-6 md:p-8">
            <div className="space-y-3 sm:space-y-4">
              <div>
                <h3
                  id="global-quick-view-title"
                  className="font-serif text-xl font-semibold leading-tight text-[#2D2020] sm:text-3xl"
                >
                  {product.title}
                </h3>
              </div>

              {product.variants.length > 0 ? (
                <div className="space-y-2 border border-[#E7DED2] bg-white p-3">
                  <p className="text-[11px] font-semibold text-[#695B53]">
                    <span className="font-bold tracking-[0.14em] text-[#2D2020] uppercase">
                      Colour:{" "}
                    </span>
                    <span className="text-[#461D28]">
                      {activeVariant.color_name}
                    </span>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {product.variants.map((variant) => {
                      const selected = variant.id === activeVariant.id;
                      return (
                        <button
                          key={variant.id}
                          type="button"
                          onClick={() => {
                            setSelectedVariantId(variant.id);
                            setShowSecondary(false);
                          }}
                          className={cn(
                            "inline-flex min-h-9 items-center gap-1.5 border px-2.5 py-1 text-xs cursor-pointer transition-colors",
                            selected
                              ? "border-[#461D28] bg-[#F3EADD] font-bold text-[#461D28]"
                              : "border-[#E7DED2] bg-[#FCF9F3] text-[#2D2020] hover:border-[#874E2B]"
                          )}
                        >
                          <span
                            className="h-3.5 w-3.5 rounded-full border border-black/25"
                            style={{ backgroundColor: variant.color_hex }}
                          />
                          <span>{variant.color_name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <div className="flex flex-wrap items-baseline gap-3 border-y border-[#E7DED2] py-2.5 sm:py-3">
                <span className="text-xl font-bold text-[#461D28] tabular-nums">
                  {formatINR(totalWithOptionsInr)}
                </span>
                {activeVariant.compare_at_price_inr &&
                activeVariant.compare_at_price_inr > activeVariant.price_inr ? (
                  <span className="text-sm text-[#695B53]/70 line-through tabular-nums">
                    {formatINR(activeVariant.compare_at_price_inr)}
                  </span>
                ) : null}
                <span className="ml-auto text-[11px] text-[#695B53]">
                  Incl. {product.gst_rate_percent}% GST • HSN {product.hsn_code}
                </span>
              </div>

              {/* Fall & Pico Finishing Toggle */}
              <button
                type="button"
                onClick={() => setFallPicoAdded((prev) => !prev)}
                aria-pressed={fallPicoAdded}
                className={cn(
                  "flex min-h-11 w-full items-center justify-between border px-3.5 py-2.5 text-left transition-colors cursor-pointer",
                  fallPicoAdded
                    ? "border-[#461D28] bg-[#F9EEE1]"
                    : "border-[#E7DED2] bg-[#F4EDE2]/65 hover:border-[#874E2B]"
                )}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={cn(
                      "flex h-5 w-5 items-center justify-center border",
                      fallPicoAdded
                        ? "border-[#461D28] bg-[#461D28] text-[#F8EDDA]"
                        : "border-[#AA8D83] bg-white text-transparent"
                    )}
                  >
                    <Check className="h-3 w-3" aria-hidden="true" />
                  </span>
                  <div>
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-[#2D2020]">
                      <Scissors
                        className="h-3.5 w-3.5 text-[#874E2B]"
                        aria-hidden="true"
                      />
                      Add Hand-Stitched Fall & Pico
                    </span>
                    <span className="block text-[11px] text-[#695B53]">
                      Pre-finished with pure cotton fall & hand-rolled edges
                    </span>
                  </div>
                </div>
                <span className="shrink-0 font-mono text-xs font-bold text-[#461D28] tabular-nums">
                  +{formatINR(DEFAULT_FALL_PICO_FEE_INR)}
                </span>
              </button>

              {/* Quick Weave Metadata */}
              <dl className="grid grid-cols-2 gap-3 border border-[#E7DED2] bg-[#F4EDE2]/60 p-3 text-xs">
                <div>
                  <dt className="text-[10px] tracking-[0.14em] uppercase text-[#695B53]">
                    Fabric & Zari
                  </dt>
                  <dd className="mt-0.5 font-medium text-[#2D2020]">
                    {product.fabric}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] tracking-[0.14em] uppercase text-[#695B53]">
                    Availability
                  </dt>
                  <dd className="mt-0.5 font-semibold text-[#461D28]">
                    {isOutOfStock
                      ? "Sold Out"
                      : `${activeVariant.stock_qty} Loom Piece${
                          activeVariant.stock_qty === 1 ? "" : "s"
                        } Ready`}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Primary Actions */}
            <div className="space-y-2 pt-1 sm:space-y-2.5">
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <MagneticButton
                  type="button"
                  variant="primary"
                  size="xl"
                  disabled={isOutOfStock}
                  onClick={() => onAddToBag(activeVariant, fallPicoAdded)}
                  className="h-14 flex-1 text-sm font-bold"
                >
                  <ShoppingBag className="h-5 w-5" aria-hidden="true" />
                  <span>{isOutOfStock ? "Sold Out" : "Add to Bag"}</span>
                </MagneticButton>

                <Button
                  type="button"
                  variant="outline"
                  size="xl"
                  onClick={onToggleWishlist}
                  aria-pressed={wishlisted}
                  className={cn(
                    "h-14 shrink-0 text-sm",
                    wishlisted && "border-[#461D28] bg-[#F9EEE1] text-[#461D28]"
                  )}
                >
                  <Heart
                    className={cn(
                      "h-5 w-5",
                      wishlisted ? "fill-[#461D28] text-[#461D28]" : ""
                    )}
                    aria-hidden="true"
                  />
                  <span>{wishlisted ? "Saved" : "Wishlist"}</span>
                </Button>
              </div>

              <Link
                href={`/sarees/${safeSlugSegment(product.slug)}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={onClose}
                className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 border border-[#E7DED2] bg-[#F3EADD]/60 py-2.5 text-[11px] font-bold tracking-[0.16em] uppercase text-[#461D28] transition-colors hover:border-[#461D28] hover:bg-[#F3EADD]"
              >
                <span>View Full Details</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
