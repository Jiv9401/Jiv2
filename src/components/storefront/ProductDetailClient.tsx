"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Award,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Heart,
  RefreshCw,
  Scissors,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Truck,
  Zap,
} from "lucide-react";
import type {
  Product,
  ProductVariant,
  Review,
  SiteSettings,
} from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { useStore } from "@/components/storefront/StoreProvider";
import { useStorefrontConfig } from "@/components/storefront/StorefrontConfigProvider";
import { MagneticButton } from "@/components/storefront/MagneticButton";
import { SareeDrapeCard } from "@/components/storefront/SareeDrapeCard";
import {
  buildFallbackVariant,
  getDiscountPercent,
} from "@/lib/storefront/product-helpers";
import { safeClientMediaSrc, safeSlugSegment } from "@/lib/security/client-url";
import { trackStorefrontEvent } from "@/lib/analytics/client-tracker";
import { cn, formatINR } from "@/lib/utils";

export interface ProductDetailClientProps {
  product: Product;
  relatedProducts: Product[];
  reviews: Review[];
  settings: SiteSettings;
}

type DetailTabId = "provenance" | "care" | "exchange" | "reviews";

interface GallerySlide {
  url: string;
  label: string;
}

const FALLBACK_DRAPE_IMAGE =
  "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1100&q=85";

function buildVariantGallery(variant: ProductVariant): GallerySlide[] {
  const slides: GallerySlide[] = [];
  const seen = new Set<string>();

  const pushUnique = (url: string | null | undefined, label: string) => {
    const safeUrl = safeClientMediaSrc(url, "");
    if (!safeUrl || seen.has(safeUrl)) return;
    seen.add(safeUrl);
    slides.push({ url: safeUrl, label });
  };

  pushUnique(variant.primary_image, "Front Drape");
  pushUnique(variant.secondary_image, "Pallu & Pleats");
  (variant.detail_images ?? []).forEach((img, idx) => {
    pushUnique(img, `Weave Detail ${idx + 1}`);
  });

  if (slides.length === 0) {
    slides.push({ url: FALLBACK_DRAPE_IMAGE, label: "Heritage Drape" });
  }

  return slides;
}

function formatReviewDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return "";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(parsed);
}

export function ProductDetailClient({
  product,
  relatedProducts,
  reviews,
  settings,
}: ProductDetailClientProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const { addItem, toggleWishlist, isWishlisted, openBag } = useStore();
  const { config } = useStorefrontConfig();

  const defaultVariant =
    product.variants.find((v) => v.is_default) ??
    product.variants[0] ??
    buildFallbackVariant(product);

  const [selectedVariantId, setSelectedVariantId] = React.useState<string>(
    defaultVariant.id
  );
  const [activeSlideIndex, setActiveSlideIndex] = React.useState<number>(0);
  const [fallPicoAdded, setFallPicoAdded] = React.useState<boolean>(false);
  const [blouseStitchingAdded, setBlouseStitchingAdded] =
    React.useState<boolean>(false);
  const [activeTab, setActiveTab] = React.useState<DetailTabId>("provenance");
  const [addedFeedback, setAddedFeedback] = React.useState<boolean>(false);

  const pointerStartXRef = React.useRef<number | null>(null);
  const pointerStartYRef = React.useRef<number | null>(null);
  const feedbackTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null
  );

  React.useEffect(() => {
    trackStorefrontEvent({
      eventType: "product_view",
      productId: product.id,
      collectionSlug: product.collection_slug ?? null,
    });
  }, [product.id, product.collection_slug]);

  React.useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) {
        clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const activeVariant =
    product.variants.find((v) => v.id === selectedVariantId) ?? defaultVariant;

  const gallerySlides = React.useMemo(
    () => buildVariantGallery(activeVariant),
    [activeVariant]
  );

  const safeSlideIndex = Math.min(activeSlideIndex, gallerySlides.length - 1);
  const activeSlide = gallerySlides[safeSlideIndex] ?? gallerySlides[0];

  const fallPicoFee =
    (config.loaded ? config.fall_pico_fee_inr : settings.fall_pico_fee_inr) ??
    750;
  const blouseStitchingFee =
    (config.loaded
      ? config.blouse_stitching_fee_inr
      : settings.blouse_stitching_fee_inr) ?? 2800;

  const customizationFee =
    (fallPicoAdded ? fallPicoFee : 0) +
    (blouseStitchingAdded ? blouseStitchingFee : 0);

  const totalUnitPriceInr = activeVariant.price_inr + customizationFee;

  const discountPercent = getDiscountPercent(
    activeVariant.price_inr,
    activeVariant.compare_at_price_inr
  );

  const isOutOfStock = activeVariant.stock_qty <= 0;
  const isLowStock =
    activeVariant.stock_qty > 0 && activeVariant.stock_qty <= 3;

  const wishlisted = isWishlisted(product.id);
  const displayReviewCount =
    reviews.length > 0 ? reviews.length : product.review_count;

  const handleVariantSelect = (variantId: string) => {
    setSelectedVariantId(variantId);
    setActiveSlideIndex(0);
    trackStorefrontEvent({
      eventType: "swatch_switch",
      productId: product.id,
      collectionSlug: product.collection_slug ?? null,
    });
  };

  const handlePrevSlide = React.useCallback(() => {
    setActiveSlideIndex((prev) =>
      prev <= 0 ? gallerySlides.length - 1 : prev - 1
    );
  }, [gallerySlides.length]);

  const handleNextSlide = React.useCallback(() => {
    setActiveSlideIndex((prev) =>
      prev >= gallerySlides.length - 1 ? 0 : prev + 1
    );
  }, [gallerySlides.length]);

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    pointerStartXRef.current = event.clientX;
    pointerStartYRef.current = event.clientY;
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (
      pointerStartXRef.current === null ||
      pointerStartYRef.current === null
    ) {
      return;
    }

    const deltaX = event.clientX - pointerStartXRef.current;
    const deltaY = event.clientY - pointerStartYRef.current;
    pointerStartXRef.current = null;
    pointerStartYRef.current = null;

    if (gallerySlides.length <= 1) return;
    if (Math.abs(deltaX) > 40 && Math.abs(deltaX) > Math.abs(deltaY)) {
      if (deltaX < 0) {
        handleNextSlide();
      } else {
        handlePrevSlide();
      }
    }
  };

  const handlePointerCancel = () => {
    pointerStartXRef.current = null;
    pointerStartYRef.current = null;
  };

  const triggerAddedFeedback = () => {
    setAddedFeedback(true);
    if (feedbackTimerRef.current) {
      clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = setTimeout(() => {
      setAddedFeedback(false);
    }, 1800);
  };

  const handleAddToBag = () => {
    if (isOutOfStock) return;
    addItem({
      product,
      variant: activeVariant,
      quantity: 1,
      fallPicoAdded,
      blouseStitchingAdded,
      fallPicoFeeInr: fallPicoFee,
      blouseStitchingFeeInr: blouseStitchingFee,
    });
    triggerAddedFeedback();
  };

  const handleBuyNow = () => {
    if (isOutOfStock) return;
    addItem({
      product,
      variant: activeVariant,
      quantity: 1,
      fallPicoAdded,
      blouseStitchingAdded,
      fallPicoFeeInr: fallPicoFee,
      blouseStitchingFeeInr: blouseStitchingFee,
    });
    openBag();
  };

  const handleJumpToReviews = () => {
    setActiveTab("reviews");
    const el = document.getElementById("pdp-details-tabs");
    if (el) {
      el.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth" });
    }
  };

  const filteredRelated = React.useMemo(
    () => relatedProducts.filter((p) => p.id !== product.id).slice(0, 4),
    [relatedProducts, product.id]
  );

  const detailTabs: { id: DetailTabId; label: string }[] = [
    { id: "provenance", label: "Provenance & Weave Specs" },
    { id: "care", label: "Care & Muslin Storage" },
    { id: "exchange", label: "Exchange & Returns" },
    {
      id: "reviews",
      label: `Verified Reviews (${reviews.length})`,
    },
  ];

  const renderTabPanel = (tabId: DetailTabId) => {
    switch (tabId) {
      case "provenance":
        return (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <dl className="grid grid-cols-1 gap-px border border-[#E7DED2] bg-[#E7DED2] sm:grid-cols-2">
                <div className="bg-[#FCF9F3] p-4">
                  <dt className="text-[10px] font-bold tracking-[0.18em] text-[#695B53] uppercase">
                    Fabric Composition
                  </dt>
                  <dd className="mt-1.5 text-sm font-semibold text-[#2D2020]">
                    {product.fabric}
                  </dd>
                </div>
                {product.weave_origin?.trim() ? (
                  <div className="bg-[#FCF9F3] p-4">
                    <dt className="text-[10px] font-bold tracking-[0.18em] text-[#695B53] uppercase">
                      Weave Origin
                    </dt>
                    <dd className="mt-1.5 text-sm font-semibold text-[#2D2020]">
                      {product.weave_origin}
                    </dd>
                  </div>
                ) : null}
                <div className="bg-[#FCF9F3] p-4">
                  <dt className="text-[10px] font-bold tracking-[0.18em] text-[#695B53] uppercase">
                    Zari &amp; Embellishment
                  </dt>
                  <dd className="mt-1.5 text-sm font-semibold text-[#2D2020]">
                    {product.zari_grade}
                  </dd>
                </div>
                <div className="bg-[#FCF9F3] p-4">
                  <dt className="text-[10px] font-bold tracking-[0.18em] text-[#695B53] uppercase">
                    Saree Drape Length
                  </dt>
                  <dd className="mt-1.5 text-sm font-semibold text-[#2D2020]">
                    {product.length_meters} meters
                  </dd>
                </div>
                <div className="bg-[#FCF9F3] p-4">
                  <dt className="text-[10px] font-bold tracking-[0.18em] text-[#695B53] uppercase">
                    Blouse Piece
                  </dt>
                  <dd className="mt-1.5 text-sm font-semibold text-[#2D2020]">
                    {product.blouse_included
                      ? `Included (${product.blouse_length_meters} meters unstitched)`
                      : "Not included"}
                  </dd>
                </div>
                <div className="bg-[#FCF9F3] p-4">
                  <dt className="text-[10px] font-bold tracking-[0.18em] text-[#695B53] uppercase">
                    HSN &amp; GST Compliance
                  </dt>
                  <dd className="mt-1.5 text-sm font-semibold text-[#2D2020]">
                    HSN {product.hsn_code} • {product.gst_rate_percent}% GST
                    (Included)
                  </dd>
                </div>
              </dl>
            </div>

            <div className="flex flex-col justify-between border border-[#E7DED2] bg-[#F3EADD]/65 p-6 lg:col-span-5">
              <div className="space-y-3">
                <p className="inline-flex items-center gap-2 text-[10px] font-bold tracking-[0.2em] text-[#874E2B] uppercase">
                  <Award className="h-4 w-4 text-[#8C4A30]" aria-hidden="true" />
                  Loom Authentication Seal
                </p>
                <h3 className="font-serif text-2xl font-semibold text-[#461D28]">
                  Handloom Provenance &amp; Craftsmanship
                </h3>
                <p className="text-sm leading-relaxed text-[#2D2020]/85">
                  {product.description}
                </p>
              </div>
              <div className="mt-6 border-t border-[#E7DED2] pt-4 text-xs text-[#695B53]">
                Accompanied by a numbered Silk Mark India authenticity seal and
                weaver guild provenance card inside your heirloom keepsake box.
              </div>
            </div>
          </div>
        );

      case "care":
        return (
          <div className="grid gap-6 md:grid-cols-2">
            <div className="border border-[#E7DED2] bg-[#FCF9F3] p-6">
              <p className="text-[10px] font-bold tracking-[0.2em] text-[#874E2B] uppercase">
                Atelier Care Protocol
              </p>
              <h3 className="mt-2 font-serif text-2xl font-semibold text-[#461D28]">
                Preserving Silk &amp; Antique Zari
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-[#2D2020]">
                {product.care_instructions}
              </p>
              <ul className="mt-5 space-y-2.5 text-xs leading-relaxed text-[#695B53]">
                <li className="flex items-start gap-2">
                  <Check
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8C4A30]"
                    aria-hidden="true"
                  />
                  <span>
                    Air your drape in indirect shade for 30 minutes after every
                    occasion before folding.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8C4A30]"
                    aria-hidden="true"
                  />
                  <span>
                    Refold along alternating creases every 3 months so metallic
                    zari threads remain supple.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8C4A30]"
                    aria-hidden="true"
                  />
                  <span>
                    Always steam on low silk heat from the reverse side, never
                    directly onto gold or silver zari.
                  </span>
                </li>
              </ul>
            </div>

            <div className="border border-[#E7DED2] bg-[#F3EADD]/65 p-6">
              <p className="text-[10px] font-bold tracking-[0.2em] text-[#874E2B] uppercase">
                Complimentary Packaging
              </p>
              <h3 className="mt-2 font-serif text-2xl font-semibold text-[#461D28]">
                Unbleached Muslin Storage
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-[#2D2020]/85">
                Every JIV FASHION saree arrives wrapped in breathable,
                acid-free unbleached cotton muslin inside a rigid heirloom
                keepsake box—never store pure mulberry silk in plastic covers
                or synthetic garment bags that trap humidity.
              </p>
              <div className="mt-5 border border-[#E7DED2] bg-[#FCF9F3] p-4 text-xs text-[#695B53]">
                Avoid spraying perfume, attar, or hairspray directly onto silk
                or zari borders to prevent oxidation.
              </div>
            </div>
          </div>
        );

      case "exchange": {
        const policy = settings.exchange_policy;
        return (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-4 border border-[#E7DED2] bg-[#FCF9F3] p-6 lg:col-span-8">
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="border border-[#E7DED2] bg-[#F3EADD]/50 p-4">
                  <p className="text-[10px] font-bold tracking-[0.18em] text-[#874E2B] uppercase">
                    Return Window
                  </p>
                  <p className="mt-1 font-serif text-2xl font-semibold text-[#461D28]">
                    {policy.return_window_days} Days
                  </p>
                  <p className="mt-1 text-xs text-[#695B53]">
                    For unworn, uncustomized sarees with seals intact.
                  </p>
                </div>
                <div className="border border-[#E7DED2] bg-[#F3EADD]/50 p-4">
                  <p className="text-[10px] font-bold tracking-[0.18em] text-[#874E2B] uppercase">
                    Exchange Window
                  </p>
                  <p className="mt-1 font-serif text-2xl font-semibold text-[#461D28]">
                    {policy.exchange_window_days} Days
                  </p>
                  <p className="mt-1 text-xs text-[#695B53]">
                    {policy.free_exchange_note}
                  </p>
                </div>
                <div className="border border-[#E7DED2] bg-[#F3EADD]/50 p-4">
                  <p className="text-[10px] font-bold tracking-[0.18em] text-[#874E2B] uppercase">
                    Refund Timeline
                  </p>
                  <p className="mt-1 font-serif text-2xl font-semibold text-[#461D28]">
                    {policy.refund_processing_days} Business Days
                  </p>
                  <p className="mt-1 text-xs text-[#695B53]">
                    Reverse pickup:{" "}
                    {policy.reverse_pickup_fee_inr <= 0
                      ? "Complimentary"
                      : formatINR(policy.reverse_pickup_fee_inr)}
                  </p>
                </div>
              </div>

              <p className="text-xs leading-relaxed text-[#695B53]">
                Please note: Sarees customized with Fall &amp; Pico finishing
                or Custom Blouse Stitching are tailored exclusively for you and
                are final sale unless a verified craftsmanship defect is
                present.
              </p>
            </div>

            <div className="flex flex-col justify-between border border-[#E7DED2] bg-[#461D28] p-6 text-[#FCF9F3] lg:col-span-4">
              <div className="space-y-2.5">
                <p className="text-[10px] font-bold tracking-[0.2em] text-[#F3D3AD] uppercase">
                  Client Assurance
                </p>
                <h3 className="font-serif text-2xl font-medium">
                  Full Exchange &amp; Return Policy
                </h3>
                <p className="text-xs leading-relaxed text-[#F8EDDA]/85">
                  Review full eligibility terms, insured reverse pickup steps,
                  and direct concierge WhatsApp &amp; email support.
                </p>
              </div>
              <Link
                href="/exchange-and-returns"
                className="mt-6 inline-flex items-center justify-center gap-2 border border-[#F3D3AD]/60 bg-[#F8EDDA] px-5 py-3 text-[11px] font-bold tracking-[0.18em] text-[#31121B] uppercase transition-colors hover:bg-white hover:text-[#461D28]"
              >
                <span>Read Full Policy</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        );
      }

      case "reviews":
        return (
          <div className="space-y-6">
            <div className="flex flex-col justify-between gap-4 border border-[#E7DED2] bg-[#F3EADD]/60 p-6 sm:flex-row sm:items-center">
              <div className="flex items-center gap-4">
                <div className="flex h-16 w-16 flex-col items-center justify-center border border-[#E7DED2] bg-[#FCF9F3]">
                  <span className="font-serif text-2xl font-bold text-[#461D28]">
                    {product.rating_avg.toFixed(1)}
                  </span>
                  <span className="text-[10px] font-semibold text-[#695B53]">
                    out of 5
                  </span>
                </div>
                <div>
                  <div
                    className="flex items-center gap-1"
                    aria-label={`Rated ${product.rating_avg.toFixed(1)} out of 5`}
                  >
                    {Array.from({ length: 5 }).map((_, idx) => (
                      <Star
                        key={idx}
                        className={cn(
                          "h-4 w-4",
                          idx < Math.round(product.rating_avg)
                            ? "fill-[#874E2B] text-[#874E2B]"
                            : "text-[#E7DED2]"
                        )}
                        aria-hidden="true"
                      />
                    ))}
                  </div>
                  <p className="mt-1 text-sm font-semibold text-[#2D2020]">
                    {displayReviewCount} Client{" "}
                    {displayReviewCount === 1 ? "Review" : "Reviews"}
                  </p>
                  <p className="text-xs text-[#695B53]">
                    Verified patron reflections on weave, zari lustre &amp;
                    tailoring.
                  </p>
                </div>
              </div>
              <Badge
                variant="subtle"
                className="self-start border-[#E7DED2] bg-[#FCF9F3] text-[#461D28] sm:self-center"
              >
                <ShieldCheck
                  className="h-3.5 w-3.5 text-[#8C4A30]"
                  aria-hidden="true"
                />
                Verified Atelier Patrons
              </Badge>
            </div>

            {reviews.length === 0 ? (
              <div className="border border-[#E7DED2] bg-[#FCF9F3] p-8 text-center">
                <p className="font-serif text-xl font-semibold text-[#461D28]">
                  First Loom Edition
                </p>
                <p className="mx-auto mt-2 max-w-md text-sm text-[#695B53]">
                  Be among the first patrons to leave a verified reflection on
                  this heirloom weave. Rated {product.rating_avg.toFixed(1)} / 5
                  across atelier trunk previews.
                </p>
              </div>
            ) : (
              <div className="grid gap-5 md:grid-cols-2">
                {reviews.map((review) => (
                  <article
                    key={review.id}
                    className="flex flex-col justify-between border border-[#E7DED2] bg-[#FCF9F3] p-6"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1">
                          {Array.from({ length: 5 }).map((_, idx) => (
                            <Star
                              key={idx}
                              className={cn(
                                "h-3.5 w-3.5",
                                idx < review.rating
                                  ? "fill-[#874E2B] text-[#874E2B]"
                                  : "text-[#E7DED2]"
                              )}
                              aria-hidden="true"
                            />
                          ))}
                        </div>
                        {review.verified_purchase ? (
                          <span className="inline-flex items-center gap-1 border border-[#E7DED2] bg-[#F3EADD] px-2 py-0.5 text-[10px] font-bold tracking-[0.12em] text-[#461D28] uppercase">
                            <Check className="h-3 w-3 text-[#8C4A30]" />
                            Verified Purchase
                          </span>
                        ) : null}
                      </div>

                      <h4 className="font-serif text-lg font-semibold text-[#2D2020]">
                        {review.title}
                      </h4>
                      <p className="text-sm leading-relaxed text-[#2D2020]/85">
                        “{review.comment}”
                      </p>
                    </div>

                    <div className="mt-5 flex items-center justify-between border-t border-[#E7DED2] pt-3 text-xs text-[#695B53]">
                      <span className="font-semibold text-[#461D28]">
                        {review.user_name} • {review.city}
                      </span>
                      <span>{formatReviewDate(review.created_at)}</span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        );
    }
  };

  return (
    <div className="bg-[#FCF9F3] pb-32 text-[#2D2020] md:pb-0">
      {/* Breadcrumb Bar */}
      <div className="border-b border-[#E7DED2] bg-[#F3EADD]/60">
        <div className="mx-auto max-w-7xl px-4 py-1.5 sm:px-6 lg:px-8">
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold tracking-[0.16em] text-[#695B53] uppercase"
          >
            <Link
              href="/"
              className="inline-flex min-h-10 items-center transition-colors hover:text-[#461D28]"
            >
              Home
            </Link>
            <span aria-hidden="true" className="text-[#874E2B]">
              /
            </span>
            <Link
              href="/collections"
              className="inline-flex min-h-10 items-center transition-colors hover:text-[#461D28]"
            >
              Collections
            </Link>
            {product.collection_slug ? (
              <>
                <span aria-hidden="true" className="text-[#874E2B]">
                  /
                </span>
                <Link
                  href={`/collections/${safeSlugSegment(product.collection_slug)}`}
                  className="inline-flex min-h-10 items-center transition-colors hover:text-[#461D28]"
                >
                  {product.collection_name ?? product.collection_slug}
                </Link>
              </>
            ) : null}
            <span aria-hidden="true" className="text-[#874E2B]">
              /
            </span>
            <span className="inline-flex min-h-10 items-center truncate text-[#461D28]">
              {product.title}
            </span>
          </nav>
        </div>
      </div>

      {/* Main PDP Hero Section */}
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
        <div className="grid gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left Column: Swipeable Saree Gallery + Thumbnail Strip */}
          <div className="space-y-4 lg:col-span-7">
            <div
              role="region"
              aria-roledescription="carousel"
              aria-label={`${product.title} image gallery`}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "ArrowLeft") {
                  e.preventDefault();
                  handlePrevSlide();
                } else if (e.key === "ArrowRight") {
                  e.preventDefault();
                  handleNextSlide();
                }
              }}
              onPointerDown={handlePointerDown}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerCancel}
              className="group relative aspect-[3/4] w-full touch-pan-y select-none overflow-hidden border border-[#E7DED2] bg-[#F3EADD]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874E2B]"
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={`${activeVariant.id}-${activeSlide.url}`}
                  initial={
                    prefersReducedMotion ? { opacity: 1 } : { opacity: 0.45 }
                  }
                  animate={{ opacity: 1 }}
                  exit={
                    prefersReducedMotion ? { opacity: 1 } : { opacity: 0.45 }
                  }
                  transition={{ duration: prefersReducedMotion ? 0 : 0.25 }}
                  className="relative h-full w-full"
                >
                  <Image
                    src={activeSlide.url}
                    alt={`${product.title} — ${activeVariant.color_name} (${activeSlide.label})`}
                    fill
                    priority
                    sizes="(max-width: 1024px) 100vw, 58vw"
                    className="pointer-events-none object-cover object-top"
                  />
                </motion.div>
              </AnimatePresence>

              {/* Top-Left Heritage & Offer Badges */}
              <div className="pointer-events-none absolute left-3.5 top-3.5 z-10 flex flex-col items-start gap-2">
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
                    <Sparkles
                      className="h-3 w-3 text-[#F3D3AD]"
                      aria-hidden="true"
                    />
                    Bridal Couture
                  </Badge>
                ) : null}
                {isOutOfStock ? (
                  <Badge
                    variant="subtle"
                    className="border-transparent bg-[#2D2020] font-bold text-[#FCF9F3]"
                  >
                    Sold Out
                  </Badge>
                ) : isLowStock ? (
                  <Badge
                    variant="subtle"
                    className="border-[#E7DED2] bg-[#FCF9F3]/95 font-bold text-[#461D28] shadow-sm"
                  >
                    Only {activeVariant.stock_qty} Left
                  </Badge>
                ) : null}
              </div>

              {/* Prev / Next Arrows */}
              {gallerySlides.length > 1 ? (
                <>
                  <button
                    type="button"
                    onClick={handlePrevSlide}
                    aria-label="Previous saree image"
                    className="absolute left-3 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center border border-[#E7DED2] bg-[#FCF9F3]/90 text-[#2D2020] backdrop-blur-sm transition-colors hover:border-[#461D28] hover:bg-[#461D28] hover:text-[#F8EDDA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874E2B] cursor-pointer"
                  >
                    <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNextSlide}
                    aria-label="Next saree image"
                    className="absolute right-3 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center border border-[#E7DED2] bg-[#FCF9F3]/90 text-[#2D2020] backdrop-blur-sm transition-colors hover:border-[#461D28] hover:bg-[#461D28] hover:text-[#F8EDDA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874E2B] cursor-pointer"
                  >
                    <ChevronRight className="h-5 w-5" aria-hidden="true" />
                  </button>
                </>
              ) : null}

              {/* Bottom Slide Label & Counter */}
              <div className="pointer-events-none absolute inset-x-3.5 bottom-3.5 z-10 flex items-center justify-between">
                <span className="border border-[#E7DED2] bg-[#FCF9F3]/90 px-3 py-1 text-[10px] font-bold tracking-[0.16em] text-[#461D28] uppercase backdrop-blur-sm">
                  {activeSlide.label}
                </span>
                <span className="border border-[#E7DED2] bg-[#FCF9F3]/90 px-2.5 py-1 text-[10px] font-bold tracking-[0.14em] text-[#2D2020] tabular-nums backdrop-blur-sm">
                  {safeSlideIndex + 1} / {gallerySlides.length}
                </span>
              </div>
            </div>

            {/* Thumbnail Strip */}
            {gallerySlides.length > 1 ? (
              <div
                role="tablist"
                aria-label="Gallery thumbnails"
                className="flex gap-3 overflow-x-auto pb-1 [&::-webkit-scrollbar]:hidden [scrollbar-width:none]"
              >
                {gallerySlides.map((slide, idx) => {
                  const isActive = idx === safeSlideIndex;
                  return (
                    <button
                      key={`${activeVariant.id}-thumb-${slide.url}`}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      aria-label={`View ${slide.label}`}
                      onClick={() => setActiveSlideIndex(idx)}
                      className={cn(
                        "relative aspect-[3/4] w-20 shrink-0 overflow-hidden border bg-[#F3EADD] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874E2B] sm:w-24",
                        isActive
                          ? "border-[#461D28] ring-2 ring-[#461D28]/25"
                          : "border-[#E7DED2] opacity-75 hover:border-[#874E2B] hover:opacity-100"
                      )}
                    >
                      <Image
                        src={slide.url}
                        alt={`${product.title} thumbnail — ${slide.label}`}
                        fill
                        sizes="96px"
                        className="object-cover object-top"
                      />
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>

          {/* Right Column: Editorial Info, Swatches, Tailoring & Purchase CTAs */}
          <div className="lg:col-span-5">
            <div className="space-y-6 lg:sticky lg:top-24">
              {/* Collection + Origin + Rating */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {product.collection_slug ? (
                    <Link
                      href={`/collections/${safeSlugSegment(product.collection_slug)}`}
                      className="inline-flex items-center border border-[#E7DED2] bg-[#F3EADD] px-2.5 py-1 text-[10px] font-bold tracking-[0.16em] text-[#461D28] uppercase transition-colors hover:border-[#461D28] hover:bg-[#461D28] hover:text-[#FCF9F3]"
                    >
                      {product.collection_name ?? product.collection_slug}
                    </Link>
                  ) : null}
                  {product.weave_origin?.trim() ? (
                    <span className="border border-[#E7DED2] bg-[#FCF9F3] px-2.5 py-1 text-[10px] font-semibold tracking-[0.12em] text-[#695B53] uppercase">
                      {product.weave_origin}
                    </span>
                  ) : null}
                </div>

                <button
                  type="button"
                  onClick={handleJumpToReviews}
                  className="-mr-2 inline-flex min-h-11 items-center gap-1.5 px-2 text-xs font-semibold text-[#461D28] transition-colors hover:text-[#874E2B] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874E2B]"
                >
                  <Star
                    className="h-3.5 w-3.5 fill-[#874E2B] text-[#874E2B]"
                    aria-hidden="true"
                  />
                  <span className="tabular-nums">
                    {product.rating_avg.toFixed(1)}
                  </span>
                  <span className="text-[#695B53]">
                    ({displayReviewCount})
                  </span>
                </button>
              </div>

              {/* Title & Subtitle */}
              <div className="space-y-2">
                <h1 className="font-serif text-3xl font-semibold leading-tight tracking-tight text-[#2D2020] sm:text-4xl">
                  {product.title}
                </h1>
                {product.subtitle?.trim() ? (
                  <p className="text-sm font-medium text-[#695B53]">
                    {product.subtitle}
                  </p>
                ) : null}
              </div>

              {/* Live Color Swatch Selector — Immediately visible after Saree Name on Desktop & Mobile */}
              {product.variants.length > 0 ? (
                <div className="space-y-2.5 border border-[#E7DED2] bg-white p-3.5 sm:p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold tracking-[0.16em] text-[#2D2020] uppercase">
                        Colour:
                      </span>
                      <span className="font-semibold text-[#461D28]">
                        {activeVariant.color_name}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-[11px] text-[#695B53] uppercase">
                        SKU: {activeVariant.sku}
                      </span>
                      <span
                        className={cn(
                          "font-semibold",
                          isOutOfStock
                            ? "text-[#461D28]"
                            : isLowStock
                              ? "text-[#8C4A30]"
                              : "text-emerald-800"
                        )}
                      >
                        {isOutOfStock
                          ? "Sold Out"
                          : isLowStock
                            ? `Only ${activeVariant.stock_qty} Left`
                            : `In Stock (${activeVariant.stock_qty})`}
                      </span>
                    </div>
                  </div>

                  <div
                    role="radiogroup"
                    aria-label="Select saree shade"
                    className="flex flex-wrap gap-2"
                  >
                    {product.variants.map((variant) => {
                      const selected = variant.id === activeVariant.id;
                      const variantOut = variant.stock_qty <= 0;
                      const variantThumb = safeClientMediaSrc(
                        variant.primary_image,
                        ""
                      );
                      return (
                        <button
                          key={variant.id}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => handleVariantSelect(variant.id)}
                          className={cn(
                            "inline-flex min-h-11 items-center gap-2 border px-3 py-1.5 text-xs transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874E2B]",
                            selected
                              ? "border-[#461D28] bg-[#F3EADD] font-bold text-[#461D28] shadow-xs"
                              : "border-[#E7DED2] bg-[#FCF9F3] font-medium text-[#2D2020] hover:border-[#874E2B]",
                            variantOut && "opacity-65"
                          )}
                        >
                          {variantThumb ? (
                            <span className="relative h-6 w-5 shrink-0 overflow-hidden border border-[#E7DED2] bg-[#F3EADD]">
                              <Image
                                src={variantThumb}
                                alt={variant.color_name}
                                fill
                                sizes="20px"
                                className="object-cover object-top"
                              />
                            </span>
                          ) : null}
                          <span
                            className={cn(
                              "relative h-4 w-4 shrink-0 rounded-full border border-black/25",
                              selected && "ring-2 ring-[#461D28] ring-offset-1"
                            )}
                            style={{ backgroundColor: variant.color_hex }}
                          >
                            {variantOut ? (
                              <span
                                aria-hidden="true"
                                className="absolute inset-0 flex items-center justify-center"
                              >
                                <span className="h-[1.5px] w-3.5 rotate-45 bg-white" />
                              </span>
                            ) : null}
                          </span>
                          <span>{variant.color_name}</span>
                          {selected ? (
                            <Check
                              className="h-3.5 w-3.5 text-[#461D28]"
                              aria-hidden="true"
                            />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {/* Live Price & GST Strip */}
              <div className="space-y-1.5 border-y border-[#E7DED2] py-4">
                <div className="flex flex-wrap items-baseline gap-3">
                  <span className="font-serif text-3xl font-bold text-[#461D28] tabular-nums">
                    {formatINR(totalUnitPriceInr)}
                  </span>
                  {activeVariant.compare_at_price_inr &&
                  activeVariant.compare_at_price_inr >
                    activeVariant.price_inr ? (
                    <span className="text-base text-[#695B53]/75 line-through tabular-nums">
                      {formatINR(
                        activeVariant.compare_at_price_inr + customizationFee
                      )}
                    </span>
                  ) : null}
                  {discountPercent ? (
                    <Badge className="border border-[#F3D3AD]/65 bg-[#461D28] font-bold text-[#F3D3AD]">
                      {discountPercent}% OFF
                    </Badge>
                  ) : null}
                </div>

                {customizationFee > 0 ? (
                  <p className="text-xs font-medium text-[#874E2B] tabular-nums">
                    Includes {formatINR(activeVariant.price_inr)} saree +{" "}
                    {formatINR(customizationFee)} bespoke tailoring
                  </p>
                ) : null}

                <p className="text-xs text-[#695B53]">
                  Inclusive of {product.gst_rate_percent}% GST • HSN{" "}
                  {product.hsn_code} • Complimentary insured pan-India courier
                </p>
              </div>

              {/* Short Editorial Narrative */}
              <p className="text-sm leading-relaxed text-[#2D2020]/85">
                {product.description}
              </p>

              {/* Tailoring Customization Toggles */}
              <div className="space-y-3 border border-[#E7DED2] bg-[#F3EADD]/55 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-[11px] font-bold tracking-[0.18em] text-[#461D28] uppercase">
                    <Scissors
                      className="h-3.5 w-3.5 text-[#8C4A30]"
                      aria-hidden="true"
                    />
                    Atelier Tailoring Services
                  </span>
                  <span className="text-[10px] font-medium text-[#695B53]">
                    Optional bespoke finishing
                  </span>
                </div>

                {/* Fall & Pico Toggle */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={fallPicoAdded}
                  onClick={() => setFallPicoAdded((prev) => !prev)}
                  className={cn(
                    "flex w-full items-start justify-between gap-3 border p-3.5 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874E2B]",
                    fallPicoAdded
                      ? "border-[#461D28] bg-[#FCF9F3]"
                      : "border-[#E7DED2] bg-white/80 hover:border-[#874E2B]"
                  )}
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-[#2D2020]">
                        Fall &amp; Pico Finishing
                      </span>
                      <span className="border border-[#E7DED2] bg-[#F3EADD] px-2 py-0.5 text-[10px] font-bold text-[#461D28] tabular-nums">
                        +{formatINR(fallPicoFee)}
                      </span>
                    </div>
                    <p className="text-[11px] leading-snug text-[#695B53]">
                      Hand-stitched colour-matched cotton fall &amp; precision
                      rolled pico edge.
                    </p>
                  </div>
                  <span
                    aria-hidden="true"
                    className={cn(
                      "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center border transition-colors",
                      fallPicoAdded
                        ? "border-[#461D28] bg-[#461D28] text-[#F8EDDA]"
                        : "border-[#695B53]/50 bg-white"
                    )}
                  >
                    {fallPicoAdded ? <Check className="h-3.5 w-3.5" /> : null}
                  </span>
                </button>

                {/* Custom Blouse Stitching Toggle */}
                {product.blouse_included ? (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={blouseStitchingAdded}
                    onClick={() => setBlouseStitchingAdded((prev) => !prev)}
                    className={cn(
                      "flex w-full items-start justify-between gap-3 border p-3.5 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874E2B]",
                      blouseStitchingAdded
                        ? "border-[#461D28] bg-[#FCF9F3]"
                        : "border-[#E7DED2] bg-white/80 hover:border-[#874E2B]"
                    )}
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[#2D2020]">
                          Custom Blouse Stitching
                        </span>
                        <span className="border border-[#E7DED2] bg-[#F3EADD] px-2 py-0.5 text-[10px] font-bold text-[#461D28] tabular-nums">
                          +{formatINR(blouseStitchingFee)}
                        </span>
                      </div>
                      <p className="text-[11px] leading-snug text-[#695B53]">
                        Tailored from the included{" "}
                        {product.blouse_length_meters}m blouse length; our
                        atelier stylist confirms measurements post-order.
                      </p>
                    </div>
                    <span
                      aria-hidden="true"
                      className={cn(
                        "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center border transition-colors",
                        blouseStitchingAdded
                          ? "border-[#461D28] bg-[#461D28] text-[#F8EDDA]"
                          : "border-[#695B53]/50 bg-white"
                      )}
                    >
                      {blouseStitchingAdded ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : null}
                    </span>
                  </button>
                ) : null}
              </div>

              {/* Primary Action Row — Large CTAs visible on Desktop & Mobile */}
              <div className="space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <MagneticButton
                    type="button"
                    variant="primary"
                    size="xl"
                    disabled={isOutOfStock}
                    onClick={handleAddToBag}
                    className="h-14 w-full bg-[#461D28] px-6 text-sm font-bold tracking-[0.16em] text-[#F8EDDA] hover:bg-[#31121B]"
                  >
                    {addedFeedback ? (
                      <>
                        <Check className="h-5 w-5" aria-hidden="true" />
                        <span>Added to Bag</span>
                      </>
                    ) : (
                      <>
                        <ShoppingBag className="h-5 w-5" aria-hidden="true" />
                        <span>
                          {isOutOfStock ? "Sold Out" : "Add to Bag"}
                        </span>
                      </>
                    )}
                  </MagneticButton>

                  <MagneticButton
                    type="button"
                    variant="outline"
                    size="xl"
                    disabled={isOutOfStock}
                    onClick={handleBuyNow}
                    className="h-14 w-full border-2 border-[#461D28] bg-[#F8EDDA] px-6 text-sm font-bold tracking-[0.16em] text-[#461D28] hover:bg-[#461D28] hover:text-[#F8EDDA]"
                  >
                    <Zap className="h-5 w-5" aria-hidden="true" />
                    <span>Buy Now</span>
                  </MagneticButton>
                </div>

                <motion.button
                  type="button"
                  onClick={() => toggleWishlist(product.id)}
                  aria-label={
                    wishlisted
                      ? `Remove ${product.title} from wishlist`
                      : `Save ${product.title} to wishlist`
                  }
                  aria-pressed={wishlisted}
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
                  className={cn(
                    "inline-flex h-12 w-full items-center justify-center gap-2 border text-xs font-bold tracking-[0.16em] uppercase transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874E2B]",
                    wishlisted
                      ? "border-[#461D28] bg-[#F3EADD] text-[#461D28]"
                      : "border-[#E7DED2] bg-white text-[#2D2020] hover:border-[#461D28]"
                  )}
                >
                  <Heart
                    className={cn(
                      "h-4 w-4 transition-colors",
                      wishlisted
                        ? "fill-[#461D28] text-[#461D28]"
                        : "text-[#2D2020]"
                    )}
                    aria-hidden="true"
                  />
                  <span>
                    {wishlisted ? "Saved to Wishlist" : "Save to Wishlist"}
                  </span>
                </motion.button>
              </div>

              {/* Atelier Assurance Strip */}
              <div className="grid grid-cols-3 gap-2 border-t border-[#E7DED2] pt-4 text-center">
                <div className="flex flex-col items-center gap-1.5 px-1">
                  <Award
                    className="h-4 w-4 text-[#8C4A30]"
                    aria-hidden="true"
                  />
                  <span className="text-[10px] font-semibold tracking-[0.08em] text-[#2D2020]">
                    Silk Mark Certified
                  </span>
                </div>
                <div className="flex flex-col items-center gap-1.5 border-x border-[#E7DED2] px-1">
                  <Truck
                    className="h-4 w-4 text-[#8C4A30]"
                    aria-hidden="true"
                  />
                  <span className="text-[10px] font-semibold tracking-[0.08em] text-[#2D2020]">
                    Insured Dispatch
                  </span>
                </div>
                <div className="flex flex-col items-center gap-1.5 px-1">
                  <RefreshCw
                    className="h-4 w-4 text-[#8C4A30]"
                    aria-hidden="true"
                  />
                  <span className="text-[10px] font-semibold tracking-[0.08em] text-[#2D2020]">
                    {settings.exchange_policy.exchange_window_days}-Day Exchange
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Editorial Fabric Stories (when present on heirloom pieces) */}
      {product.fabric_stories && product.fabric_stories.length > 0 ? (
        <section
          aria-labelledby="fabric-stories-heading"
          className="border-t border-[#E7DED2] bg-[#F3EADD]/60 py-12 lg:py-16"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-8 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-[10px] font-bold tracking-[0.22em] text-[#874E2B] uppercase">
                  Inside the Loom
                </p>
                <h2
                  id="fabric-stories-heading"
                  className="mt-1 font-serif text-2xl font-semibold text-[#461D28] sm:text-3xl"
                >
                  Anatomy of the Weave
                </h2>
              </div>
              <span className="text-xs font-medium text-[#695B53]">
                {product.weave_origin?.trim()
                  ? `${product.weave_origin} • ${product.zari_grade}`
                  : product.zari_grade}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {product.fabric_stories.map((story) => (
                <article
                  key={story.title}
                  className="flex flex-col border border-[#E7DED2] bg-[#FCF9F3]"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#F3EADD]">
                    <Image
                      src={safeClientMediaSrc(story.image, FALLBACK_DRAPE_IMAGE)}
                      alt={story.title}
                      fill
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                      className="object-cover object-center"
                    />
                  </div>
                  <div className="flex flex-1 flex-col gap-2 p-5">
                    <p className="text-[10px] font-bold tracking-[0.18em] text-[#874E2B] uppercase">
                      {story.subtitle}
                    </p>
                    <h3 className="font-serif text-lg font-semibold text-[#461D28]">
                      {story.title}
                    </h3>
                    <p className="text-xs leading-relaxed text-[#695B53]">
                      {story.description}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* Tabbed / Accordion Provenance, Care, Exchange & Reviews */}
      <section
        id="pdp-details-tabs"
        aria-label="Saree specifications, care, exchange policy, and reviews"
        className="border-t border-[#E7DED2] bg-[#FCF9F3] py-12 lg:py-16"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          {/* Desktop Tab Navigation */}
          <div
            role="tablist"
            aria-label="Saree detail sections"
            className="hidden border-b border-[#E7DED2] md:flex md:gap-8"
          >
            {detailTabs.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "relative pb-4 text-xs font-bold tracking-[0.18em] uppercase transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874E2B]",
                    selected
                      ? "text-[#461D28]"
                      : "text-[#695B53] hover:text-[#2D2020]"
                  )}
                >
                  <span>{tab.label}</span>
                  {selected ? (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-0.5 bg-[#461D28]"
                    />
                  ) : null}
                </button>
              );
            })}
          </div>

          {/* Unified Panel / Mobile Accordion Stack */}
          <div className="divide-y divide-[#E7DED2] border-y border-[#E7DED2] md:divide-y-0 md:border-y-0 md:pt-8">
            {detailTabs.map((tab) => {
              const isOpen = activeTab === tab.id;
              return (
                <div key={tab.id}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setActiveTab(tab.id)}
                    className="flex w-full items-center justify-between py-4 text-left text-xs font-bold tracking-[0.16em] text-[#461D28] uppercase md:hidden cursor-pointer"
                  >
                    <span>{tab.label}</span>
                    <ChevronDown
                      className={cn(
                        "h-4 w-4 text-[#874E2B] transition-transform duration-200",
                        isOpen && "rotate-180"
                      )}
                      aria-hidden="true"
                    />
                  </button>

                  {isOpen ? (
                    <div className="pb-6 md:pb-0">{renderTabPanel(tab.id)}</div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Related Sarees Grid */}
      {filteredRelated.length > 0 ? (
        <section
          aria-labelledby="related-sarees-heading"
          className="border-t border-[#E7DED2] bg-[#F3EADD]/45 py-12 lg:py-16"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-[10px] font-bold tracking-[0.22em] text-[#874E2B] uppercase">
                  Curated Pairings
                </p>
                <h2
                  id="related-sarees-heading"
                  className="mt-1 font-serif text-2xl font-semibold text-[#461D28] sm:text-3xl"
                >
                  Complementary Heirloom Drapes
                </h2>
              </div>
              <Link
                href={
                  product.collection_slug
                    ? `/collections/${safeSlugSegment(product.collection_slug)}`
                    : "/collections"
                }
                className="inline-flex min-h-11 items-center gap-1.5 text-xs font-bold tracking-[0.16em] text-[#461D28] uppercase transition-colors hover:text-[#874E2B]"
              >
                <span>View Collection</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {filteredRelated.map((related) => (
                <SareeDrapeCard key={related.id} product={related} compact />
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* Mobile-First Thumb-Friendly Sticky Bottom Bar */}
      <div className="fixed bottom-0 inset-x-0 z-40 border-t border-[#E7DED2] bg-[#FCF9F3]/95 px-3 py-2.5 shadow-[0_-8px_24px_-12px_rgba(49,18,27,0.22)] backdrop-blur-md md:hidden">
        <div className="mx-auto max-w-xl space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="truncate font-semibold text-[#695B53]">
              Shade: <strong className="text-[#461D28]">{activeVariant.color_name}</strong>
              {customizationFee > 0 ? " • + Tailoring" : ""}
            </span>
            <span className="shrink-0 font-serif text-lg font-bold leading-none text-[#461D28] tabular-nums">
              {formatINR(totalUnitPriceInr)}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <MagneticButton
              type="button"
              variant="primary"
              size="lg"
              disabled={isOutOfStock}
              onClick={handleAddToBag}
              className="h-12 w-full bg-[#461D28] px-3 text-xs font-bold tracking-[0.14em] text-[#F8EDDA]"
            >
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              <span>
                {addedFeedback ? "Added" : isOutOfStock ? "Sold Out" : "Add to Bag"}
              </span>
            </MagneticButton>
            <MagneticButton
              type="button"
              variant="outline"
              size="lg"
              disabled={isOutOfStock}
              onClick={handleBuyNow}
              className="h-12 w-full border-2 border-[#461D28] bg-[#F8EDDA] px-3 text-xs font-bold tracking-[0.14em] text-[#461D28]"
            >
              <Zap className="h-4 w-4" aria-hidden="true" />
              <span>Buy Now</span>
            </MagneticButton>
          </div>
        </div>
      </div>
    </div>
  );
}
