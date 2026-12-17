"use client";

import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Check,
  Heart,
  MessageCircle,
  Minus,
  Plus,
  Scissors,
  ShoppingBag,
  Sparkles,
  Tag,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import {
  DEFAULT_BLOUSE_STITCHING_FEE_INR,
  DEFAULT_FALL_PICO_FEE_INR,
  useStore,
} from "@/components/storefront/StoreProvider";
import { RouteChangeObserver } from "@/components/storefront/RouteChangeObserver";
import {
  safeClientHref,
  safeClientMediaSrc,
  safeSlugSegment,
} from "@/lib/security/client-url";
import { cn, formatINR } from "@/lib/utils";

const FALLBACK_DRAPE_IMAGE =
  "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=800&q=80";

const FREE_SHIPPING_THRESHOLD_INR = 15000;

interface PromoPreviewRule {
  code: string;
  label: string;
  description: string;
  minOrderInr: number;
  calculateDiscount: (orderTotalInr: number) => number;
}

const PROMO_PREVIEW_RULES: Record<string, PromoPreviewRule> = {
  JIVHERITAGE10: {
    code: "JIVHERITAGE10",
    label: "10% Heritage Privilege",
    description: "10% off up to ₹8,000 on orders ₹20,000+",
    minOrderInr: 20000,
    calculateDiscount: (total) =>
      Math.min(8000, Math.round((total * 10) / 100)),
  },
  BRIDAL5000: {
    code: "BRIDAL5000",
    label: "₹5,000 Bridal Trousseau",
    description: "Flat ₹5,000 off on orders ₹50,000+",
    minOrderInr: 50000,
    calculateDiscount: () => 5000,
  },
};

export function CartDrawer() {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const {
    items,
    bagCount,
    subtotalInr,
    customizationTotalInr,
    totalInr,
    isBagOpen,
    closeBag,
    removeItem,
    updateQuantity,
    toggleItemCustomization,
    clearBag,
    wishlistCount,
    appliedCouponCode,
    setAppliedCouponCode,
  } = useStore();

  const [promoInput, setPromoInput] = useState("");
  const [promoFeedback, setPromoFeedback] = useState<string | null>(null);
  const [whatsappConfig, setWhatsappConfig] = useState<{
    enabled: boolean;
    businessPhone: string;
  }>({
    enabled: true,
    businessPhone: "+91 98200 11223",
  });

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const res = await fetch("/api/storefront/config", {
          cache: "no-store",
        });
        if (!res.ok || !active) return;
        const cfg = (await res.json()) as {
          whatsapp?: {
            order_on_whatsapp_enabled?: boolean;
            business_phone?: string;
          };
        };
        if (!active || !cfg.whatsapp) return;
        setWhatsappConfig({
          enabled: cfg.whatsapp.order_on_whatsapp_enabled ?? true,
          businessPhone: cfg.whatsapp.business_phone?.trim() || "+91 98200 11223",
        });
      } catch {
        // Keep defaults when config endpoint is unreachable
      }
    })();
    return () => {
      active = false;
    };
  }, [isBagOpen]);

  const handleClose = useCallback(() => {
    closeBag();
  }, [closeBag]);

  useEffect(() => {
    if (!isBagOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        handleClose();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isBagOpen, handleClose]);

  const activeRule = appliedCouponCode
    ? PROMO_PREVIEW_RULES[appliedCouponCode] ?? null
    : null;

  const couponEligible = Boolean(
    activeRule && totalInr >= activeRule.minOrderInr
  );
  const discountInr =
    activeRule && couponEligible
      ? Math.min(totalInr, activeRule.calculateDiscount(totalInr))
      : 0;

  const estimatedPayableInr = Math.max(0, totalInr - discountInr);
  const freeShippingRemainingInr = Math.max(
    0,
    FREE_SHIPPING_THRESHOLD_INR - totalInr
  );
  const freeShippingProgressPercent = Math.min(
    100,
    Math.round((totalInr / FREE_SHIPPING_THRESHOLD_INR) * 100)
  );
  const qualifiesForFreeShipping = totalInr >= FREE_SHIPPING_THRESHOLD_INR;

  const applyPromoCode = (rawCode: string) => {
    const normalized = rawCode.trim().toUpperCase();
    if (!normalized) {
      setPromoFeedback("Enter a privilege code such as JIVHERITAGE10 or BRIDAL5000.");
      return;
    }

    const rule = PROMO_PREVIEW_RULES[normalized];
    if (!rule) {
      setPromoFeedback(
        `"${normalized}" is not active. Try JIVHERITAGE10 or BRIDAL5000.`
      );
      return;
    }

    setAppliedCouponCode(rule.code);
    setPromoInput(rule.code);
    if (totalInr < rule.minOrderInr) {
      setPromoFeedback(
        `${rule.code} saved — add ${formatINR(
          rule.minOrderInr - totalInr
        )} more to unlock ${rule.label}.`
      );
    } else {
      setPromoFeedback(
        `${rule.code} applied — saving ${formatINR(
          rule.calculateDiscount(totalInr)
        )}.`
      );
    }
  };

  const handlePromoSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    applyPromoCode(promoInput);
  };

  const handleRemovePromo = () => {
    setAppliedCouponCode(null);
    setPromoInput("");
    setPromoFeedback(null);
  };

  const whatsappDigits = whatsappConfig.businessPhone.replace(/\D/g, "");
  const whatsappTargetDigits =
    whatsappDigits.length === 10 ? `91${whatsappDigits}` : whatsappDigits || "919820011223";
  const whatsappOrderUrl = safeClientHref(
    `https://wa.me/${whatsappTargetDigits}?text=${encodeURIComponent(
      [
        "Namaste JIV FASHION Concierge, I would like to order these sarees:",
        ...items.map((item, idx) => {
          const extras = [
            item.fallPicoAdded ? "Fall & Pico" : null,
            item.blouseStitchingAdded ? "Blouse Stitch" : null,
          ]
            .filter(Boolean)
            .join(", ");
          return `${idx + 1}. ${item.title} (${item.colorName} | SKU: ${item.sku}) × ${item.quantity}${extras ? ` [${extras}]` : ""} — ${formatINR((item.unitPriceInr + item.customizationFeeInr) * item.quantity)}`;
        }),
        appliedCouponCode && discountInr > 0
          ? `Privilege Code: ${appliedCouponCode} (-${formatINR(discountInr)})`
          : null,
        `Estimated Total: ${formatINR(estimatedPayableInr)}`,
      ]
        .filter(Boolean)
        .join("\n")
    )}`,
    "https://wa.me/"
  );

  return (
    <>
      <RouteChangeObserver onRouteChange={handleClose} />

      <AnimatePresence>
        {isBagOpen ? (
          <div
            className="fixed inset-0 z-50 flex justify-end"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cart-drawer-title"
          >
            {/* Backdrop */}
            <motion.div
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.24 }}
              onClick={handleClose}
              aria-hidden="true"
              className="fixed inset-0 bg-[#31121B]/55 backdrop-blur-xs"
            />

            {/* Slide-Over Panel */}
            <motion.aside
              initial={
                prefersReducedMotion ? { x: 0 } : { x: "100%" }
              }
              animate={{ x: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { x: "100%" }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { duration: 0.34, ease: [0.22, 1, 0.36, 1] }
              }
              onClick={(e) => e.stopPropagation()}
              className="relative z-10 flex h-dvh w-full max-w-md flex-col border-l border-[#E7DED2] bg-[#FCF9F3] text-[#2D2020] shadow-2xl"
            >
              {/* Drawer Header */}
              <div className="flex shrink-0 items-center justify-between border-b border-[#E7DED2] bg-[#FCF9F3] px-4 py-2.5 sm:px-5 sm:py-4">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center border border-[#E7DED2] bg-[#F3EADD] text-[#461D28] sm:h-9 sm:w-9">
                    <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <h2
                      id="cart-drawer-title"
                      className="font-serif text-lg font-semibold text-[#461D28] sm:text-xl"
                    >
                      Shopping Bag
                    </h2>
                    <p className="text-[10px] font-medium tracking-[0.12em] uppercase text-[#695B53] sm:text-[11px]">
                      {bagCount === 0
                        ? "No drapes selected"
                        : `${bagCount} ${bagCount === 1 ? "drape" : "drapes"} curated`}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2">
                  {items.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        clearBag();
                        setPromoFeedback(null);
                      }}
                      className="inline-flex min-h-10 items-center px-2.5 text-[10px] font-semibold tracking-[0.14em] uppercase text-[#695B53] transition-colors hover:text-[#461D28] cursor-pointer"
                    >
                      Clear
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={handleClose}
                    aria-label="Close shopping bag"
                    className="inline-flex min-h-10 min-w-10 items-center justify-center border border-[#E7DED2] bg-white text-[#2D2020] transition-colors hover:border-[#461D28] hover:text-[#461D28] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874E2B] cursor-pointer"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Free Insured Shipping Progress Bar */}
              <div className="shrink-0 border-b border-[#E7DED2] bg-[#F3EADD]/80 px-4 py-2 sm:px-5 sm:py-3">
                <div className="flex items-center gap-2 text-[11px] sm:text-xs">
                  <Truck
                    className={cn(
                      "h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4",
                      qualifiesForFreeShipping
                        ? "text-[#461D28]"
                        : "text-[#874E2B]"
                    )}
                    aria-hidden="true"
                  />
                  {qualifiesForFreeShipping ? (
                    <p className="font-semibold text-[#461D28]">
                      Complimentary Insured Pan-India Delivery unlocked
                    </p>
                  ) : (
                    <p className="text-[#2D2020]">
                      Add{" "}
                      <span className="font-bold text-[#461D28] tabular-nums">
                        {formatINR(freeShippingRemainingInr)}
                      </span>{" "}
                      for complimentary insured delivery (₹15,000+)
                    </p>
                  )}
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden bg-[#E7DED2] sm:mt-2">
                  <div
                    className={cn(
                      "h-full transition-all duration-500 ease-out",
                      qualifiesForFreeShipping
                        ? "bg-[#461D28]"
                        : "bg-[#874E2B]"
                    )}
                    style={{ width: `${freeShippingProgressPercent}%` }}
                  />
                </div>
              </div>

              {/* Scrollable Bag Content */}
              <div
                data-lenis-prevent
                className="min-h-0 flex-1 overflow-y-auto px-4 py-3 sm:px-5 sm:py-4"
              >
                {items.length === 0 ? (
                  <div className="flex h-full min-h-[240px] flex-col items-center justify-center text-center sm:min-h-[320px]">
                    <div className="flex h-16 w-16 items-center justify-center border border-[#E7DED2] bg-[#F3EADD] text-[#461D28]">
                      <ShoppingBag className="h-7 w-7" aria-hidden="true" />
                    </div>
                    <h3 className="mt-5 font-serif text-2xl font-medium text-[#2D2020]">
                      Your Trousseau Bag is Empty
                    </h3>
                    <p className="mt-2 max-w-xs text-xs leading-relaxed text-[#695B53]">
                      Discover handwoven Banarasi Katan, Kanjeevaram Korvai, and
                      sheer mulberry Organza drapes from our master looms.
                    </p>
                    <div className="mt-6 flex w-full max-w-xs flex-col gap-2.5">
                      <Link
                        href="/collections"
                        onClick={handleClose}
                        className="inline-flex h-11 items-center justify-center gap-2 jiv-shimmer-btn bg-[#461D28] px-6 text-xs font-bold tracking-[0.18em] uppercase text-[#F8EDDA] transition-colors hover:bg-[#31121B]"
                      >
                        Explore Collections
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                      {wishlistCount > 0 ? (
                        <Link
                          href="/wishlist"
                          onClick={handleClose}
                          className="inline-flex h-10 items-center justify-center gap-2 border border-[#AA8D83] bg-transparent px-5 text-xs font-semibold tracking-[0.14em] uppercase text-[#461D28] transition-colors hover:bg-[#F3EADD]"
                        >
                          <Heart className="h-3.5 w-3.5" aria-hidden="true" />
                          View Saved Wishlist ({wishlistCount})
                        </Link>
                      ) : null}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <ul className="space-y-3.5">
                      {items.map((item) => {
                        const fallPicoFee =
                          item.fallPicoFeeInr ?? DEFAULT_FALL_PICO_FEE_INR;
                        const blouseFee =
                          item.blouseStitchingFeeInr ??
                          DEFAULT_BLOUSE_STITCHING_FEE_INR;
                        const lineTotal =
                          (item.unitPriceInr + item.customizationFeeInr) *
                          item.quantity;
                        const atMaxStock =
                          typeof item.maxStockQty === "number" &&
                          item.maxStockQty > 0 &&
                          item.quantity >= item.maxStockQty;

                        return (
                          <li
                            key={item.id}
                            className="border border-[#E7DED2] bg-white p-3.5 shadow-[0_6px_20px_-14px_rgba(49,18,27,0.2)]"
                          >
                            <div className="flex gap-3.5">
                              {/* Thumbnail */}
                              <Link
                                href={`/sarees/${safeSlugSegment(item.slug)}`}
                                onClick={handleClose}
                                className="relative h-28 w-20 shrink-0 overflow-hidden border border-[#E7DED2] bg-[#F3EADD]"
                              >
                                <Image
                                  src={safeClientMediaSrc(
                                    item.imageUrl,
                                    FALLBACK_DRAPE_IMAGE
                                  )}
                                  alt={`${item.title} — ${item.colorName}`}
                                  fill
                                  sizes="80px"
                                  className="object-cover object-top"
                                />
                              </Link>

                              {/* Details */}
                              <div className="flex min-w-0 flex-1 flex-col justify-between">
                                <div>
                                  <div className="flex items-start justify-between gap-2">
                                    <Link
                                      href={`/sarees/${safeSlugSegment(item.slug)}`}
                                      onClick={handleClose}
                                      className="font-serif text-base font-semibold leading-snug text-[#2D2020] transition-colors hover:text-[#461D28]"
                                    >
                                      {item.title}
                                    </Link>
                                    <button
                                      type="button"
                                      onClick={() => removeItem(item.id)}
                                      aria-label={`Remove ${item.title} from bag`}
                                      className="-mr-2 -mt-2 inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center text-[#695B53] transition-colors hover:text-[#461D28] cursor-pointer"
                                    >
                                      <Trash2
                                        className="h-4 w-4"
                                        aria-hidden="true"
                                      />
                                    </button>
                                  </div>

                                  {/* Color Swatch & SKU */}
                                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#695B53]">
                                    <span className="inline-flex items-center gap-1.5 font-medium text-[#2D2020]">
                                      <span
                                        className="h-3 w-3 rounded-full border border-black/20"
                                        style={{
                                          backgroundColor: item.colorHex,
                                        }}
                                        aria-hidden="true"
                                      />
                                      {item.colorName}
                                    </span>
                                    <span aria-hidden="true">•</span>
                                    <span className="font-mono text-[10px] uppercase">
                                      {item.sku}
                                    </span>
                                  </div>
                                </div>

                                {/* Quantity Stepper + Line Price */}
                                <div className="mt-3 flex items-center justify-between gap-2">
                                  <div className="inline-flex items-center border border-[#E7DED2] bg-[#FCF9F3]">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateQuantity(
                                          item.id,
                                          item.quantity - 1
                                        )
                                      }
                                      aria-label={`Decrease quantity for ${item.title}`}
                                      className="flex min-h-10 min-w-10 items-center justify-center text-[#2D2020] transition-colors hover:bg-[#F3EADD] hover:text-[#461D28] cursor-pointer"
                                    >
                                      <Minus
                                        className="h-3.5 w-3.5"
                                        aria-hidden="true"
                                      />
                                    </button>
                                    <span className="min-w-7 px-1 text-center text-xs font-bold text-[#2D2020] tabular-nums">
                                      {item.quantity}
                                    </span>
                                    <button
                                      type="button"
                                      disabled={atMaxStock}
                                      onClick={() =>
                                        updateQuantity(
                                          item.id,
                                          item.quantity + 1
                                        )
                                      }
                                      aria-label={`Increase quantity for ${item.title}`}
                                      className="flex min-h-10 min-w-10 items-center justify-center text-[#2D2020] transition-colors hover:bg-[#F3EADD] hover:text-[#461D28] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                                    >
                                      <Plus
                                        className="h-3.5 w-3.5"
                                        aria-hidden="true"
                                      />
                                    </button>
                                  </div>

                                  <div className="text-right">
                                    <p className="text-sm font-bold text-[#461D28] tabular-nums">
                                      {formatINR(lineTotal)}
                                    </p>
                                    {item.customizationFeeInr > 0 ? (
                                      <p className="text-[10px] text-[#874E2B] tabular-nums">
                                        Incl.{" "}
                                        {formatINR(
                                          item.customizationFeeInr *
                                            item.quantity
                                        )}{" "}
                                        tailoring
                                      </p>
                                    ) : null}
                                  </div>
                                </div>
                              </div>
                            </div>

                            {/* Atelier Tailoring Toggles */}
                            <div className="mt-3 grid grid-cols-1 gap-2 border-t border-[#E7DED2] pt-2.5 min-[380px]:grid-cols-2">
                              <button
                                type="button"
                                onClick={() =>
                                  toggleItemCustomization(item.id, "fallPico")
                                }
                                aria-pressed={item.fallPicoAdded}
                                className={cn(
                                  "flex min-h-10 items-center justify-between gap-1.5 border px-2.5 py-2 text-left text-[11px] transition-colors cursor-pointer",
                                  item.fallPicoAdded
                                    ? "border-[#461D28] bg-[#F9EEE1] font-semibold text-[#461D28]"
                                    : "border-[#E7DED2] bg-[#FCF9F3] text-[#695B53] hover:border-[#874E2B]"
                                )}
                              >
                                <span className="flex items-center gap-1 truncate">
                                  <Scissors
                                    className="h-3 w-3 shrink-0 text-[#874E2B]"
                                    aria-hidden="true"
                                  />
                                  <span className="truncate">Fall & Pico</span>
                                </span>
                                <span className="shrink-0 font-mono text-[10px] tabular-nums">
                                  +{formatINR(fallPicoFee)}
                                </span>
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  toggleItemCustomization(
                                    item.id,
                                    "blouseStitching"
                                  )
                                }
                                aria-pressed={item.blouseStitchingAdded}
                                className={cn(
                                  "flex min-h-10 items-center justify-between gap-1.5 border px-2.5 py-2 text-left text-[11px] transition-colors cursor-pointer",
                                  item.blouseStitchingAdded
                                    ? "border-[#461D28] bg-[#F9EEE1] font-semibold text-[#461D28]"
                                    : "border-[#E7DED2] bg-[#FCF9F3] text-[#695B53] hover:border-[#874E2B]"
                                )}
                              >
                                <span className="flex items-center gap-1 truncate">
                                  <Sparkles
                                    className="h-3 w-3 shrink-0 text-[#874E2B]"
                                    aria-hidden="true"
                                  />
                                  <span className="truncate">Blouse Stitch</span>
                                </span>
                                <span className="shrink-0 font-mono text-[10px] tabular-nums">
                                  +{formatINR(blouseFee)}
                                </span>
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>

                    {/* Privilege Promo Code Preview */}
                    <div className="border border-[#E7DED2] bg-[#F4EDE2]/80 p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-[0.16em] uppercase text-[#461D28]">
                          <Tag
                            className="h-3.5 w-3.5 text-[#874E2B]"
                            aria-hidden="true"
                          />
                          Atelier Privilege Code
                        </span>
                        {appliedCouponCode ? (
                          <button
                            type="button"
                            onClick={handleRemovePromo}
                            className="inline-flex min-h-10 items-center px-2 text-[10px] font-semibold tracking-[0.12em] uppercase text-[#8C4A30] underline underline-offset-2 hover:text-[#461D28] cursor-pointer"
                          >
                            Remove
                          </button>
                        ) : null}
                      </div>

                      <form
                        onSubmit={handlePromoSubmit}
                        className="mt-2.5 flex gap-2"
                      >
                        <input
                          type="text"
                          maxLength={40}
                          value={promoInput}
                          onChange={(e) =>
                            setPromoInput(e.target.value.toUpperCase())
                          }
                          placeholder={
                            appliedCouponCode ?? "Enter JIVHERITAGE10"
                          }
                          aria-label="Enter privilege promo code"
                          className="h-10 min-w-0 flex-1 border border-[#E7DED2] bg-[#FCF9F3] px-3 font-mono text-xs uppercase text-[#2D2020] placeholder:text-[#695B53]/70 focus:border-[#461D28] focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="min-h-10 shrink-0 bg-[#461D28] px-4 text-[10px] font-bold tracking-[0.16em] uppercase text-[#F8EDDA] transition-colors hover:bg-[#31121B] cursor-pointer"
                        >
                          Apply
                        </button>
                      </form>

                      {/* Preview Chips */}
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {Object.values(PROMO_PREVIEW_RULES).map((rule) => {
                          const isSelected = appliedCouponCode === rule.code;
                          return (
                            <button
                              key={rule.code}
                              type="button"
                              onClick={() => applyPromoCode(rule.code)}
                              title={rule.description}
                              className={cn(
                                "inline-flex min-h-10 items-center gap-1 border px-3 text-[10px] font-semibold tracking-[0.08em] uppercase transition-colors cursor-pointer",
                                isSelected
                                  ? "border-[#461D28] bg-[#461D28] text-[#F3D3AD]"
                                  : "border-[#E7DED2] bg-[#FCF9F3] text-[#461D28] hover:border-[#874E2B]"
                              )}
                            >
                              {isSelected ? (
                                <Check className="h-3 w-3" aria-hidden="true" />
                              ) : null}
                              <span>{rule.code}</span>
                            </button>
                          );
                        })}
                      </div>

                      {promoFeedback ? (
                        <p className="mt-2 text-[11px] leading-snug text-[#461D28]">
                          {promoFeedback}
                        </p>
                      ) : activeRule ? (
                        <p className="mt-2 text-[11px] leading-snug text-[#461D28]">
                          {couponEligible
                            ? `${activeRule.code} active — saving ${formatINR(
                                discountInr
                              )} on this trousseau.`
                            : `${activeRule.code} saved — add ${formatINR(
                                activeRule.minOrderInr - totalInr
                              )} more to unlock (${activeRule.description}).`}
                        </p>
                      ) : (
                        <p className="mt-2 text-[11px] text-[#695B53]">
                          Preview codes: <span className="font-mono font-semibold text-[#461D28]">JIVHERITAGE10</span> (10% off ₹20k+) or{" "}
                          <span className="font-mono font-semibold text-[#461D28]">BRIDAL5000</span> (₹5,000 off ₹50k+).
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Sticky Drawer Footer */}
              {items.length > 0 ? (
                <div className="shrink-0 border-t border-[#E7DED2] bg-[#FCF9F3] px-4 py-2.5 shadow-[0_-12px_30px_-20px_rgba(49,18,27,0.25)] sm:px-5 sm:py-4">
                  <dl className="space-y-1 text-xs sm:space-y-1.5">
                    <div className="flex items-center justify-between text-[#695B53]">
                      <dt>Sarees Subtotal</dt>
                      <dd className="font-medium text-[#2D2020] tabular-nums">
                        {formatINR(subtotalInr)}
                      </dd>
                    </div>
                    {customizationTotalInr > 0 ? (
                      <div className="flex items-center justify-between text-[#695B53]">
                        <dt>Atelier Tailoring (Fall & Pico / Blouse)</dt>
                        <dd className="font-medium text-[#2D2020] tabular-nums">
                          +{formatINR(customizationTotalInr)}
                        </dd>
                      </div>
                    ) : null}
                    {discountInr > 0 ? (
                      <div className="flex items-center justify-between text-[#8C4A30]">
                        <dt>Privilege Discount ({appliedCouponCode})</dt>
                        <dd className="font-semibold tabular-nums">
                          -{formatINR(discountInr)}
                        </dd>
                      </div>
                    ) : null}
                    <div className="hidden items-center justify-between text-[#695B53] sm:flex">
                      <dt>Insured Dispatch</dt>
                      <dd className="font-medium text-[#461D28]">
                        {qualifiesForFreeShipping
                          ? "Complimentary"
                          : "Calculated at checkout"}
                      </dd>
                    </div>
                    <div className="flex items-baseline justify-between border-t border-[#E7DED2] pt-1.5 text-sm sm:pt-2.5">
                      <dt className="font-serif text-base font-semibold text-[#2D2020]">
                        Estimated Total
                      </dt>
                      <dd className="text-base font-bold text-[#461D28] tabular-nums sm:text-lg">
                        {formatINR(estimatedPayableInr)}
                      </dd>
                    </div>
                  </dl>

                  <p className="mt-0.5 text-[10px] text-[#695B53] sm:mt-1">
                    Prices inclusive of applicable Indian GST (HSN 5007).
                  </p>

                  <div className="mt-2.5 flex flex-col gap-2 sm:mt-3">
                    <Link
                      href="/checkout"
                      onClick={handleClose}
                      className="jiv-shimmer-btn inline-flex min-h-11 w-full items-center justify-center gap-2 border border-[#31121B] bg-[#461D28] px-8 py-3 text-xs font-bold tracking-[0.16em] uppercase text-[#F8EDDA] shadow-md shadow-[#31121B]/20 transition-all duration-300 hover:bg-[#682D3D]"
                    >
                      <span>Proceed to Checkout</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>

                    {whatsappConfig.enabled ? (
                      <a
                        href={whatsappOrderUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-11 w-full items-center justify-center gap-2 border border-[#874E2B] bg-[#F3EADD] px-6 py-2.5 text-xs font-bold tracking-[0.14em] uppercase text-[#461D28] transition-colors hover:bg-[#E7DED2]"
                      >
                        <MessageCircle className="h-4 w-4 text-[#874E2B]" aria-hidden="true" />
                        <span>Order on WhatsApp</span>
                      </a>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </motion.aside>
          </div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
