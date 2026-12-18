"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  Eye,
  Heart,
  Sparkles,
  ArrowUpRight,
  ShoppingBag,
} from "lucide-react";
import type { Product, ProductVariant } from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { useStore } from "@/components/storefront/StoreProvider";
import {
  buildFallbackVariant,
  getDiscountPercent,
} from "@/lib/storefront/product-helpers";
import { safeClientMediaSrc, safeSlugSegment } from "@/lib/security/client-url";
import { cn, formatINR } from "@/lib/utils";

export interface SareeDrapeCardProps {
  product: Product;
  initialVariantId?: string;
  isWishlisted?: boolean;
  onToggleWishlist?: (product: Product, variant: ProductVariant) => void;
  onQuickView?: (product: Product, variant: ProductVariant) => void;
  onAddToBag?: (product: Product, variant: ProductVariant) => void;
  priority?: boolean;
  compact?: boolean;
  className?: string;
}

const FALLBACK_DRAPE_IMAGE =
  "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1100&q=85";

export function SareeDrapeCard({
  product,
  initialVariantId,
  isWishlisted,
  onToggleWishlist,
  onQuickView,
  onAddToBag,
  priority = false,
  compact = false,
  className,
}: SareeDrapeCardProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const store = useStore();
  const videoRef = React.useRef<HTMLVideoElement | null>(null);

  const activeVariant =
    product.variants.find((v) => v.id === initialVariantId) ??
    product.variants.find((v) => v.is_default) ??
    product.variants[0] ??
    buildFallbackVariant(product);

  const [isHovered, setIsHovered] = React.useState(false);

  const wishlisted = isWishlisted ?? store.isWishlisted(product.id);
  const pdpHref = `/sarees/${safeSlugSegment(product.slug)}`;
  const collectionHref = `/collections/${safeSlugSegment(product.collection_slug ?? "bridal")}`;

  const primaryImage = safeClientMediaSrc(
    activeVariant.primary_image,
    FALLBACK_DRAPE_IMAGE
  );
  const secondaryImage = safeClientMediaSrc(
    activeVariant.secondary_image,
    primaryImage
  );
  const safePreviewVideoUrl = safeClientMediaSrc(
    activeVariant.preview_video_url,
    ""
  );
  const hasSecondaryDrape = secondaryImage !== primaryImage;
  const hasPreviewVideo = Boolean(safePreviewVideoUrl);

  const discountPercent = getDiscountPercent(
    activeVariant.price_inr,
    activeVariant.compare_at_price_inr
  );

  const isOutOfStock = activeVariant.stock_qty <= 0;
  const isLowStock =
    activeVariant.stock_qty > 0 && activeVariant.stock_qty <= 3;

  const handleMouseEnter = () => {
    setIsHovered(true);
    if (hasPreviewVideo && !prefersReducedMotion && videoRef.current) {
      videoRef.current.currentTime = 0;
      void videoRef.current.play().catch(() => {});
    }
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
    if (videoRef.current) {
      videoRef.current.pause();
    }
  };

  const handleWishlistClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (onToggleWishlist) {
      onToggleWishlist(product, activeVariant);
      return;
    }
    store.toggleWishlist(product.id);
  };

  const handleQuickViewClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (onQuickView) {
      onQuickView(product, activeVariant);
      return;
    }
    store.openQuickView(product, activeVariant);
  };

  const handleAddToBagClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (isOutOfStock) return;
    if (onAddToBag) {
      onAddToBag(product, activeVariant);
      return;
    }
    store.addItem({ product, variant: activeVariant });
  };

  return (
    <motion.article
      whileHover={prefersReducedMotion ? undefined : { y: -4 }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        "group relative flex h-full min-w-0 flex-col border border-[#E7DED2] bg-white transition-all duration-300 hover:border-[#874E2B]/65 hover:shadow-[0_20px_44px_-22px_rgba(70,29,40,0.28)]",
        className
      )}
    >
      {/* Visual Drape Frame */}
      <div
        className="relative aspect-[3/4] w-full overflow-hidden bg-[#F3EADD]/60"
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        <Link
          href={pdpHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Explore ${product.title} in ${activeVariant.color_name}`}
          className="relative block h-full w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874E2B] focus-visible:ring-inset"
        >
          {/* Primary Drape Image */}
          <Image
            key={`${activeVariant.id}-primary`}
            src={primaryImage}
            alt={`${product.title} — ${activeVariant.color_name}`}
            fill
            loading={priority ? "eager" : "lazy"}
            sizes={
              compact
                ? "(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                : "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            }
            className={cn(
              "object-cover object-top",
              !prefersReducedMotion &&
                "transition-transform duration-700 ease-out group-hover:scale-105"
            )}
          />

          {/* Secondary Drape Crossfade or Silent Muted Video Preview */}
          {hasPreviewVideo && !prefersReducedMotion ? (
            <video
              ref={videoRef}
              key={`${activeVariant.id}-video`}
              src={safePreviewVideoUrl}
              muted
              loop
              playsInline
              preload="metadata"
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ease-out",
                isHovered ? "opacity-100" : "opacity-0"
              )}
            />
          ) : hasSecondaryDrape ? (
            <Image
              key={`${activeVariant.id}-secondary`}
              src={secondaryImage}
              alt={`${product.title} secondary drape — ${activeVariant.color_name}`}
              fill
              sizes={
                compact
                  ? "(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                  : "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
              }
              className={cn(
                "object-cover object-top opacity-0 group-hover:opacity-100",
                prefersReducedMotion
                  ? "transition-none"
                  : "transition-all duration-700 ease-out group-hover:scale-105"
              )}
            />
          ) : null}

          {/* Editorial Bottom Vignette */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/55 via-black/20 to-transparent"
          />
        </Link>

        {/* Top-Left Priority Badge (max 1 on image, max 2 per card) */}
        <div
          className={cn(
            "pointer-events-none absolute z-10 flex flex-col items-start gap-1",
            compact ? "left-2 top-2 sm:left-2.5 sm:top-2.5" : "left-2.5 top-2.5 sm:left-3 sm:top-3"
          )}
        >
          {isOutOfStock ? (
            <Badge
              variant="subtle"
              className="whitespace-nowrap border-transparent bg-[#2D2020] px-2 py-0.5 text-[9px] font-bold text-[#FCF9F3] sm:px-2.5 sm:py-1 sm:text-[10px]"
            >
              Sold Out
            </Badge>
          ) : discountPercent ? (
            <Badge className="whitespace-nowrap border border-[#F3D3AD]/65 bg-gradient-to-r from-[#461D28] via-[#31121B] to-[#461D28] px-2 py-0.5 text-[9px] font-bold tracking-[0.14em] text-[#F3D3AD] shadow-md sm:px-2.5 sm:py-1 sm:text-[10px]">
              {discountPercent}% OFF
            </Badge>
          ) : product.is_bridal_couture ? (
            <Badge
              variant="heritage"
              className="whitespace-nowrap border-[#F3D3AD]/50 bg-[#461D28] px-2 py-0.5 text-[9px] font-bold text-[#F8EDDA] shadow-sm sm:px-2.5 sm:py-1 sm:text-[10px]"
            >
              <Sparkles className="h-3 w-3 shrink-0 text-[#F3D3AD]" aria-hidden="true" />
              Bridal Couture
            </Badge>
          ) : isLowStock ? (
            <Badge
              variant="subtle"
              className="whitespace-nowrap border-[#E7DED2] bg-[#FCF9F3]/95 px-2 py-0.5 text-[9px] font-bold text-[#461D28] shadow-sm sm:px-2.5 sm:py-1 sm:text-[10px]"
            >
              Only {activeVariant.stock_qty} Left
            </Badge>
          ) : null}
        </div>

        {/* Mobile (<md): Compact Corner Wishlist & Quick-View Icon Buttons */}
        <div className="absolute right-2 top-2 z-10 flex flex-col gap-1.5 md:hidden">
          <motion.button
            type="button"
            onClick={handleWishlistClick}
            aria-label={
              wishlisted
                ? `Remove ${product.title} from wishlist`
                : `Add ${product.title} to wishlist`
            }
            aria-pressed={wishlisted}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.9 }}
            className="inline-flex h-10 w-10 items-center justify-center border border-[#E7DED2] bg-[#FCF9F3]/95 backdrop-blur-sm transition-colors hover:border-[#461D28] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874E2B] cursor-pointer"
          >
            <Heart
              className={cn(
                "h-4 w-4 transition-colors",
                wishlisted ? "fill-[#461D28] text-[#461D28]" : "text-[#2D2020]"
              )}
              aria-hidden="true"
            />
          </motion.button>

          <button
            type="button"
            onClick={handleQuickViewClick}
            aria-label={`Quick view ${product.title}`}
            className="inline-flex h-10 w-10 items-center justify-center border border-[#E7DED2] bg-[#FCF9F3]/95 text-[#2D2020] backdrop-blur-sm transition-colors hover:border-[#461D28] hover:bg-[#461D28] hover:text-[#FCF9F3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874E2B] cursor-pointer"
          >
            <Eye className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Desktop (md+): Quick-View / Wishlist / View Saree Hover Bar */}
        <div
          className={cn(
            "absolute z-10 hidden items-center gap-1.5 transition-all duration-300 md:flex",
            compact ? "inset-x-2 bottom-2" : "inset-x-2.5 bottom-2.5",
            "md:translate-y-2 md:opacity-0 md:group-hover:translate-y-0 md:group-hover:opacity-100 md:group-focus-within:translate-y-0 md:group-focus-within:opacity-100"
          )}
        >
          <button
            type="button"
            onClick={handleQuickViewClick}
            className={cn(
              "inline-flex h-10 flex-1 items-center justify-center gap-1.5 border border-[#E7DED2] bg-[#FCF9F3]/95 font-bold tracking-[0.14em] uppercase text-[#2D2020] backdrop-blur-sm transition-colors cursor-pointer",
              "hover:border-[#461D28] hover:bg-[#461D28] hover:text-[#FCF9F3]",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874E2B]",
              compact ? "px-2 text-[9px]" : "px-2.5 text-[10px]"
            )}
          >
            <Eye className={compact ? "h-3 w-3 shrink-0" : "h-3.5 w-3.5 shrink-0"} />
            <span className="whitespace-nowrap">Quick View</span>
          </button>

          <motion.button
            type="button"
            onClick={handleWishlistClick}
            aria-label={
              wishlisted
                ? `Remove ${product.title} from wishlist`
                : `Add ${product.title} to wishlist`
            }
            aria-pressed={wishlisted}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.88 }}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center border border-[#E7DED2] bg-[#FCF9F3]/95 backdrop-blur-sm transition-colors cursor-pointer hover:border-[#461D28] hover:bg-[#FCF9F3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874E2B]"
          >
            <Heart
              className={cn(
                "h-4 w-4 transition-colors",
                wishlisted
                  ? "fill-[#461D28] text-[#461D28]"
                  : "text-[#2D2020]"
              )}
            />
          </motion.button>

          <Link
            href={pdpHref}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`View ${product.title} saree details`}
            className={cn(
              "inline-flex h-10 flex-1 items-center justify-center gap-1 border border-[#461D28] bg-[#461D28] font-bold tracking-[0.14em] uppercase text-[#F8EDDA] transition-colors",
              "hover:border-[#682D3D] hover:bg-[#682D3D] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874E2B]",
              compact ? "px-2 text-[9px]" : "px-2.5 text-[10px]"
            )}
          >
            <span className="whitespace-nowrap">View Saree</span>
            <ArrowUpRight className={compact ? "h-3 w-3 shrink-0" : "h-3.5 w-3.5 shrink-0"} />
          </Link>
        </div>
      </div>

      {/* Card Body */}
      <div
        className={cn(
          "flex flex-1 flex-col justify-between",
          compact ? "gap-2.5 p-3 sm:p-4" : "gap-3 p-3 sm:gap-4 sm:p-5"
        )}
      >
        <div className={compact ? "space-y-2" : "space-y-2 sm:space-y-2.5"}>
          {/* Crisp Non-Truncating Collection Badge + Origin Text (max 2 badges per card) */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Link
              href={collectionHref}
              className="inline-flex max-w-full items-center truncate whitespace-nowrap border border-[#E7DED2] bg-[#F9EEE1] px-2 py-0.5 text-[9px] font-bold tracking-[0.14em] uppercase text-[#461D28] transition-colors hover:border-[#461D28] hover:bg-[#461D28] hover:text-[#FCF9F3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874E2B] sm:px-2.5 sm:text-[10px]"
            >
              {product.collection_name ?? "Heritage Weave"}
            </Link>
            {product.weave_origin ? (
              <span className="truncate text-[10px] font-semibold tracking-[0.08em] uppercase text-[#695B53]">
                {product.weave_origin}
              </span>
            ) : null}
          </div>

          {/* Title */}
          <div>
            <Link
              href={pdpHref}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(
                "group/title inline-flex items-start gap-1 font-serif font-semibold leading-snug text-[#2D2020] transition-colors hover:text-[#461D28] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874E2B]",
                compact ? "text-sm sm:text-base md:text-lg" : "text-base sm:text-xl"
              )}
            >
              <span className="line-clamp-2">{product.title}</span>
              <ArrowUpRight className="mt-1 h-3.5 w-3.5 shrink-0 opacity-0 transition-opacity group-hover/title:opacity-100" />
            </Link>
          </div>
        </div>

        {/* Price Footer */}
        <div
          className={cn(
            "border-t border-[#E7DED2]",
            compact ? "pt-2.5" : "pt-3 sm:pt-3.5"
          )}
        >
          <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="text-sm font-bold text-[#461D28] tabular-nums sm:text-base">
                {formatINR(activeVariant.price_inr)}
              </span>
              {activeVariant.compare_at_price_inr &&
              activeVariant.compare_at_price_inr > activeVariant.price_inr ? (
                <span className="text-[11px] text-[#695B53]/75 line-through tabular-nums sm:text-xs">
                  {formatINR(activeVariant.compare_at_price_inr)}
                </span>
              ) : null}
            </div>
            <button
              type="button"
              disabled={isOutOfStock}
              onClick={handleAddToBagClick}
              aria-label={
                isOutOfStock
                  ? `${product.title} is sold out`
                  : `Add ${product.title} in ${activeVariant.color_name} to bag`
              }
              className={cn(
                "inline-flex min-h-10 w-full shrink-0 items-center justify-center gap-1.5 border px-3 py-2 text-[10px] font-bold tracking-[0.14em] uppercase transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874E2B] sm:w-auto",
                isOutOfStock
                  ? "cursor-not-allowed border-[#E7DED2] bg-[#F3EADD] text-[#695B53]"
                  : "cursor-pointer border-[#461D28] bg-[#461D28] text-[#F8EDDA] hover:border-[#682D3D] hover:bg-[#682D3D] hover:text-white"
              )}
            >
              <ShoppingBag className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{isOutOfStock ? "Sold Out" : "Add to Bag"}</span>
            </button>
          </div>
        </div>
      </div>
    </motion.article>
  );
}
