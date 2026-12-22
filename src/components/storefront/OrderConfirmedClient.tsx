"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  MessageCircle,
  PackageCheck,
  Printer,
  ShieldCheck,
  Sparkles,
  Star,
  Truck,
} from "lucide-react";
import { PrintableOrderBillModal } from "@/components/invoicing/PrintableOrderBillModal";
import {
  getOrderInvoiceNumber,
  type PrintableOrderBillData,
} from "@/lib/invoicing/order-bill";
import { safeClientHref, safeClientMediaSrc } from "@/lib/security/client-url";
import { formatINR } from "@/lib/utils";

interface SnapshotItem {
  productId: string;
  variantId: string;
  title: string;
  colorName: string;
  sku: string;
  quantity: number;
  unitPriceInr: number;
  customizationFeeInr: number;
  imageUrl: string;
}

export interface ConfirmedOrderSnapshot {
  orderId: string;
  orderNumber: string;
  paymentId: string;
  paymentMethod?: "razorpay" | "upi_prepaid" | "cod";
  codWhatsappConfirm?: boolean;
  customerName: string;
  customerEmail: string;
  city?: string;
  state?: string;
  shippingSummary: string;
  verifyHint?: string;
  breakdown: {
    subtotalInr: number;
    customizationTotalInr: number;
    discountInr: number;
    appliedCouponCode: string | null;
    shippingFeeInr: number;
    taxableValueInr: number;
    cgstInr: number;
    sgstInr: number;
    igstInr: number;
    totalInr: number;
    isIntrastate: boolean;
    shippingState: string;
  };
  items: SnapshotItem[];
}

interface TrackedOrderResponse {
  orderNumber: string;
  invoiceNumber?: string;
  orderStatus: string;
  paymentStatus: string;
  paymentMethod?: string;
  razorpayPaymentId?: string | null;
  customerName: string;
  city: string;
  state: string;
  pincode?: string;
  shippingLine1?: string;
  subtotalInr?: number;
  customizationTotalInr?: number;
  discountInr?: number;
  couponCode?: string | null;
  shippingFeeInr?: number;
  taxableValueInr?: number;
  cgstInr?: number;
  sgstInr?: number;
  igstInr?: number;
  totalInr: number;
  createdAt: string;
  items: Array<{
    id: string;
    productId: string;
    variantId: string;
    title: string;
    colorName: string;
    sku: string;
    quantity: number;
    unitPriceInr: number;
    customizationFeeInr?: number;
    fallPicoAdded?: boolean;
    blouseStitchingAdded?: boolean;
    lineTotalInr: number;
    imageUrl: string;
  }>;
  shipment: {
    provider?: string | null;
    courierName?: string | null;
    awbCode?: string | null;
    trackingUrl?: string | null;
    statusLabel?: string;
    estimatedDelivery?: string | null;
  } | null;
  shippingPartner?: {
    provider: string;
    label: string;
    trackingUrl: string;
    hasAwb?: boolean;
  } | null;
}

const FALLBACK_IMAGE =
  "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=600&q=80";

export function OrderConfirmedClient({
  whatsappBusinessPhone = "+91 98200 11223",
  defaultPartnerLabel = "Shipmozo",
  defaultPartnerPortalUrl = "https://app.shipmozo.com/track-order",
}: {
  whatsappBusinessPhone?: string;
  defaultPartnerLabel?: string;
  defaultPartnerPortalUrl?: string;
}) {
  const searchParams = useSearchParams();
  const prefersReducedMotion = Boolean(useReducedMotion());

  const orderParam = (searchParams.get("order") ?? "").trim().toUpperCase();
  const verifyParam = (searchParams.get("verify") ?? "").trim();

  const [snapshot, setSnapshot] = React.useState<ConfirmedOrderSnapshot | null>(
    null
  );
  const [liveOrder, setLiveOrder] = React.useState<TrackedOrderResponse | null>(
    null
  );
  const [isLoadingOrder, setIsLoadingOrder] = React.useState(false);
  const [billModalOpen, setBillModalOpen] = React.useState(false);

  // Review state per productId
  const [selectedProductId, setSelectedProductId] = React.useState<string>("");
  const [rating, setRating] = React.useState<number>(5);
  const [reviewTitle, setReviewTitle] = React.useState<string>("");
  const [reviewComment, setReviewComment] = React.useState<string>("");
  const [reviewerName, setReviewerName] = React.useState<string>("");
  const [reviewerCity, setReviewerCity] = React.useState<string>("");
  const [isSubmittingReview, setIsSubmittingReview] = React.useState(false);
  const [reviewError, setReviewError] = React.useState<string | null>(null);
  const [submittedProducts, setSubmittedProducts] = React.useState<
    Record<string, { title: string; rating: number }>
  >({});

  React.useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      try {
        const raw = window.sessionStorage.getItem("jiv_last_confirmed_order");
        if (raw) {
          const parsed = JSON.parse(raw) as ConfirmedOrderSnapshot;
          if (!orderParam || parsed.orderNumber.toUpperCase() === orderParam) {
            setSnapshot(parsed);
            setReviewerName((prev) => prev || parsed.customerName || "");
            setReviewerCity((prev) => prev || parsed.city || "");
            if (parsed.items[0]?.productId) {
              setSelectedProductId((prev) => prev || parsed.items[0].productId);
            }
          }
        }
      } catch {
        // Ignore storage parse failure
      }
    });
    return () => {
      cancelled = true;
    };
  }, [orderParam]);

  React.useEffect(() => {
    if (!orderParam) return;
    let active = true;
    const fetchOrderDetails = async () => {
      setIsLoadingOrder(true);
      try {
        const qs = new URLSearchParams({ orderNumber: orderParam });
        if (verifyParam) {
          qs.set("verify", verifyParam);
        }
        const res = await fetch(`/api/shipping/track?${qs.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as TrackedOrderResponse;
        if (!active) return;
        setLiveOrder(data);
        setReviewerName((prev) => prev || data.customerName || "");
        setReviewerCity((prev) => prev || data.city || "");
        if (data.items[0]?.productId) {
          setSelectedProductId((prev) => prev || data.items[0].productId);
        }
      } catch {
        // Snapshot still covers fresh post-checkout views
      } finally {
        if (active) setIsLoadingOrder(false);
      }
    };
    void fetchOrderDetails();
    return () => {
      active = false;
    };
  }, [orderParam, verifyParam]);

  const effectiveOrderNumber =
    snapshot?.orderNumber || liveOrder?.orderNumber || orderParam;
  const effectiveVerify = verifyParam || snapshot?.verifyHint || "";
  const trackOrderHref = effectiveOrderNumber
    ? effectiveVerify
      ? `/track-order?order=${encodeURIComponent(
          effectiveOrderNumber
        )}&verify=${encodeURIComponent(effectiveVerify)}`
      : `/track-order?order=${encodeURIComponent(effectiveOrderNumber)}`
    : "/track-order";

  const displayItems = React.useMemo(() => {
    if (snapshot?.items && snapshot.items.length > 0) {
      return snapshot.items.map((item) => ({
        productId: item.productId,
        title: item.title,
        colorName: item.colorName,
        sku: item.sku,
        quantity: item.quantity,
        lineTotalInr:
          (item.unitPriceInr + item.customizationFeeInr) * item.quantity,
        imageUrl: item.imageUrl,
      }));
    }
    return (liveOrder?.items ?? []).map((item) => ({
      productId: item.productId,
      title: item.title,
      colorName: item.colorName,
      sku: item.sku,
      quantity: item.quantity,
      lineTotalInr: item.lineTotalInr,
      imageUrl: item.imageUrl,
    }));
  }, [snapshot, liveOrder]);

  const uniqueReviewProducts = React.useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ productId: string; title: string; colorName: string }> =
      [];
    for (const item of displayItems) {
      if (!item.productId || seen.has(item.productId)) continue;
      seen.add(item.productId);
      list.push({
        productId: item.productId,
        title: item.title,
        colorName: item.colorName,
      });
    }
    return list;
  }, [displayItems]);

  const totalInr =
    snapshot?.breakdown.totalInr ?? liveOrder?.totalInr ?? 0;

  const printableBillData = React.useMemo<PrintableOrderBillData | null>(() => {
    if (!effectiveOrderNumber || (!snapshot && !liveOrder)) return null;
    const snap = snapshot;
    const live = liveOrder;
    const subtotalInr =
      snap?.breakdown.subtotalInr ?? live?.subtotalInr ?? totalInr;
    const customizationTotalInr =
      snap?.breakdown.customizationTotalInr ?? live?.customizationTotalInr ?? 0;
    const discountInr =
      snap?.breakdown.discountInr ?? live?.discountInr ?? 0;
    const shippingFeeInr =
      snap?.breakdown.shippingFeeInr ?? live?.shippingFeeInr ?? 0;
    const computedGst = Math.round((totalInr * 5) / 105);
    const cgstInr = snap?.breakdown.cgstInr ?? live?.cgstInr ?? 0;
    const sgstInr = snap?.breakdown.sgstInr ?? live?.sgstInr ?? 0;
    const igstInr =
      snap?.breakdown.igstInr ??
      live?.igstInr ??
      (cgstInr + sgstInr === 0 ? computedGst : 0);
    const taxableValueInr =
      snap?.breakdown.taxableValueInr ??
      live?.taxableValueInr ??
      Math.max(0, totalInr - cgstInr - sgstInr - igstInr);

    const shippingState =
      snap?.breakdown.shippingState ||
      snap?.state ||
      live?.state ||
      "India";
    const fallbackAddr = [
      live?.shippingLine1,
      live?.city || snap?.city,
      shippingState,
      live?.pincode ? `- ${live.pincode}` : "",
    ]
      .filter(Boolean)
      .join(", ");

    return {
      invoiceNumber:
        live?.invoiceNumber || getOrderInvoiceNumber(effectiveOrderNumber),
      orderNumber: effectiveOrderNumber,
      issuedAt: live?.createdAt || new Date().toISOString(),
      orderStatus: live?.orderStatus || "confirmed",
      paymentStatus:
        live?.paymentStatus ||
        (snap?.paymentMethod === "cod" ? "pending" : "captured"),
      paymentMethod: snap?.paymentMethod || live?.paymentMethod,
      paymentRef: snap?.paymentId || live?.razorpayPaymentId || null,
      customerName: snap?.customerName || live?.customerName || "Valued Patron",
      customerEmail: snap?.customerEmail || "",
      shippingAddressText:
        snap?.shippingSummary || fallbackAddr || "India",
      shippingState,
      items:
        snap?.items && snap.items.length > 0
          ? snap.items.map((item) => ({
              title: item.title,
              colorName: item.colorName,
              sku: item.sku,
              quantity: item.quantity,
              unitPriceInr: item.unitPriceInr,
              customizationFeeInr: item.customizationFeeInr,
              lineTotalInr:
                (item.unitPriceInr + item.customizationFeeInr) * item.quantity,
            }))
          : (live?.items ?? []).map((item) => ({
              title: item.title,
              colorName: item.colorName,
              sku: item.sku,
              quantity: item.quantity,
              unitPriceInr: item.unitPriceInr,
              customizationFeeInr: item.customizationFeeInr ?? 0,
              fallPicoAdded: item.fallPicoAdded,
              blouseStitchingAdded: item.blouseStitchingAdded,
              lineTotalInr: item.lineTotalInr,
            })),
      subtotalInr,
      customizationTotalInr,
      discountInr,
      couponCode: snap?.breakdown.appliedCouponCode ?? live?.couponCode ?? null,
      shippingFeeInr,
      taxableValueInr,
      cgstInr,
      sgstInr,
      igstInr,
      totalInr,
    };
  }, [effectiveOrderNumber, snapshot, liveOrder, totalInr]);

  const handleSubmitReview = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setReviewError(null);

    if (!effectiveOrderNumber || !selectedProductId) {
      setReviewError("Please select a saree from your order to review.");
      return;
    }

    setIsSubmittingReview(true);
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderNumber: effectiveOrderNumber,
          ...(effectiveVerify ? { verify: effectiveVerify } : {}),
          productId: selectedProductId,
          rating,
          title: reviewTitle.trim(),
          comment: reviewComment.trim(),
          userName: reviewerName.trim(),
          city: reviewerCity.trim(),
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        review?: { title: string; rating: number };
      };
      if (!res.ok) {
        throw new Error(data.error ?? "Unable to submit review right now.");
      }
      setSubmittedProducts((prev) => ({
        ...prev,
        [selectedProductId]: {
          title: reviewTitle.trim(),
          rating,
        },
      }));
      setReviewTitle("");
      setReviewComment("");
    } catch (err) {
      setReviewError(
        err instanceof Error
          ? err.message
          : "Unable to submit your review. Please retry."
      );
    } finally {
      setIsSubmittingReview(false);
    }
  };

  if (!effectiveOrderNumber && !isLoadingOrder) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6">
        <div className="border border-[#E7DED2] bg-white p-8 sm:p-12">
          <p className="text-[11px] font-bold tracking-[0.22em] text-[#874E2B] uppercase">
            JIV FASHION Concierge
          </p>
          <h1 className="mt-2 font-serif text-3xl font-semibold text-[#2D2020]">
            Ready to Track an Order?
          </h1>
          <p className="mt-3 text-sm text-[#695B53]">
            Enter your order number on our parcel tracking page to view courier
            dispatch status or submit a saree review.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/track-order"
              className="jiv-shimmer-btn inline-flex min-h-11 items-center gap-2 bg-[#461D28] px-6 py-3 text-xs font-bold tracking-[0.16em] uppercase text-[#F8EDDA]"
            >
              <PackageCheck className="h-4 w-4" aria-hidden="true" />
              Track Order
            </Link>
            <Link
              href="/collections"
              className="inline-flex min-h-11 items-center border border-[#461D28] bg-[#FCF9F3] px-6 py-3 text-xs font-bold tracking-[0.16em] uppercase text-[#461D28]"
            >
              Browse Collections
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const normalizedWaPhone = whatsappBusinessPhone.replace(/\D/g, "");
  const waTarget =
    normalizedWaPhone.length === 10
      ? `91${normalizedWaPhone}`
      : normalizedWaPhone || "919820011223";

  const alreadyReviewedSelected = Boolean(
    selectedProductId && submittedProducts[selectedProductId]
  );

  return (
    <div className="w-full bg-[#FCF9F3] text-[#2D2020]">
      {/* Animated ORDER CONFIRMED Banner */}
      <section className="relative overflow-hidden border-b border-[#E7DED2] bg-[#31121B] px-4 py-12 text-[#FCF9F3] sm:px-6 sm:py-16">
        {/* Subtle Heritage Radial Glow */}
        <motion.div
          aria-hidden="true"
          initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.7 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-none absolute left-1/2 top-1/2 h-96 w-96 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(243,211,173,0.16)_0%,rgba(49,18,27,0)_70%)]"
        />

        <div className="relative mx-auto max-w-4xl text-center">
          {/* Animated Seal Checkmark */}
          <div className="relative mx-auto flex h-24 w-24 items-center justify-center">
            {!prefersReducedMotion ? (
              <motion.span
                aria-hidden="true"
                initial={{ scale: 0.85, opacity: 0.75 }}
                animate={{ scale: 1.55, opacity: 0 }}
                transition={{
                  duration: 1.6,
                  repeat: 2,
                  ease: "easeOut",
                }}
                className="absolute inset-0 rounded-full border border-[#F3D3AD]/60"
              />
            ) : null}
            <motion.div
              initial={prefersReducedMotion ? false : { scale: 0.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{
                type: "spring",
                stiffness: 260,
                damping: 20,
              }}
              className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-[#F3D3AD] bg-[#461D28] shadow-[0_12px_36px_rgba(0,0,0,0.35)]"
            >
              <svg
                viewBox="0 0 36 36"
                className="h-10 w-10 text-[#F3D3AD]"
                fill="none"
                aria-hidden="true"
              >
                <motion.path
                  d="M8 18.5L14.5 25L28 11.5"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={prefersReducedMotion ? { pathLength: 1 } : { pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.6, delay: 0.15, ease: "easeOut" }}
                />
              </svg>
            </motion.div>
          </div>

          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.2 }}
          >
            <p className="mt-5 inline-flex items-center gap-2 rounded-full border border-[#F3D3AD]/45 bg-[#461D28]/90 px-4 py-1 text-[11px] font-bold tracking-[0.26em] text-[#F3D3AD] uppercase">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              ORDER CONFIRMED
            </p>
            <h1 className="mt-3 font-serif text-3xl font-semibold tracking-tight sm:text-5xl">
              Thank You, {snapshot?.customerName || liveOrder?.customerName || "Patron"}
            </h1>
            <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-[#E7DED2]">
              Order{" "}
              <span className="font-mono font-bold text-[#F3D3AD]">
                {effectiveOrderNumber}
              </span>{" "}
              {snapshot?.paymentMethod === "cod"
                ? "is confirmed for Cash on Delivery and queued for atelier quality inspection."
                : "is confirmed and our weavers have scheduled your Silk Mark inspection and insured dispatch."}
            </p>
          </motion.div>

          {/* Direct Tracking & Action Bar (Main link = Shipping Partner) */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.35 }}
            className="mt-7 flex flex-wrap items-center justify-center gap-3"
          >
            <a
              href={safeClientHref(
                liveOrder?.shipment?.trackingUrl ||
                  liveOrder?.shippingPartner?.trackingUrl ||
                  defaultPartnerPortalUrl,
                "https://app.shipmozo.com/track-order"
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="jiv-shimmer-btn inline-flex min-h-11 items-center gap-2 bg-[#F8EDDA] px-6 py-3 text-xs font-bold tracking-[0.16em] uppercase text-[#461D28] transition-colors hover:bg-[#F3D3AD]"
            >
              <Truck className="h-4 w-4" aria-hidden="true" />
              Track via {liveOrder?.shippingPartner?.label || defaultPartnerLabel}
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>

            <Link
              href={trackOrderHref}
              className="inline-flex min-h-11 items-center gap-2 border border-[#F3D3AD]/60 bg-[#461D28] px-5 py-3 text-xs font-bold tracking-[0.15em] uppercase text-[#F8EDDA] transition-colors hover:bg-[#5E2836]"
            >
              <PackageCheck className="h-4 w-4" aria-hidden="true" />
              Order &amp; Manifest View
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>

            {printableBillData ? (
              <button
                type="button"
                onClick={() => setBillModalOpen(true)}
                className="inline-flex min-h-11 cursor-pointer items-center gap-2 border border-[#F3D3AD] bg-white px-5 py-3 text-xs font-bold tracking-[0.15em] uppercase text-[#461D28] transition-colors hover:bg-[#F3EADD]"
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                Print / Download GST Bill
              </button>
            ) : null}

            {snapshot?.paymentMethod === "cod" && snapshot?.codWhatsappConfirm ? (
              <a
                href={safeClientHref(
                  `https://wa.me/${waTarget}?text=${encodeURIComponent(
                    `Namaste JIV FASHION! I confirm my Cash on Delivery order ${effectiveOrderNumber} (${formatINR(
                      totalInr
                    )}).`
                  )}`,
                  "https://wa.me/"
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-2 border border-[#F3D3AD]/50 bg-transparent px-5 py-3 text-xs font-bold tracking-[0.15em] uppercase text-[#F3D3AD] transition-colors hover:bg-[#461D28]"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                Confirm on WhatsApp
              </a>
            ) : null}
          </motion.div>
        </div>
      </section>

      {/* Main Content: Summary + Tracking Card + Customer Review Form */}
      <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column: Purchased Sarees + Invoice / Dispatch Details */}
          <div className="space-y-6 lg:col-span-7">
            <div className="border border-[#E7DED2] bg-white p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7DED2] pb-3.5">
                <div>
                  <h2 className="font-serif text-xl font-semibold text-[#461D28]">
                    Confirmed Couture Parcels
                  </h2>
                  <p className="text-xs text-[#695B53]">
                    Silk Mark certified &amp; insured heirloom packaging
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="border border-[#E7DED2] bg-[#F3EADD] px-3 py-1 font-mono text-xs font-bold text-[#461D28]">
                    {effectiveOrderNumber}
                  </span>
                  {printableBillData ? (
                    <button
                      type="button"
                      onClick={() => setBillModalOpen(true)}
                      className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 border border-[#461D28] bg-white px-3 py-1 text-[11px] font-bold tracking-[0.12em] uppercase text-[#461D28] hover:bg-[#F3EADD]"
                    >
                      <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                      Print Bill
                    </button>
                  ) : null}
                </div>
              </div>

              {displayItems.length > 0 ? (
                <ul className="divide-y divide-[#E7DED2]">
                  {displayItems.map((item, idx) => (
                    <li
                      key={`${item.productId}-${item.sku}-${idx}`}
                      className="flex gap-4 py-4"
                    >
                      <div className="relative h-24 w-18 shrink-0 overflow-hidden border border-[#E7DED2] bg-[#F3EADD]">
                        <Image
                          src={safeClientMediaSrc(item.imageUrl, FALLBACK_IMAGE)}
                          alt={item.title}
                          fill
                          sizes="72px"
                          className="object-cover object-top"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-serif text-base font-semibold text-[#2D2020]">
                          {item.title}
                        </p>
                        <p className="mt-0.5 text-xs text-[#695B53]">
                          Shade: {item.colorName} &middot; SKU {item.sku} &middot; Qty{" "}
                          {item.quantity}
                        </p>
                        <p className="mt-2 text-sm font-bold text-[#461D28] tabular-nums">
                          {formatINR(item.lineTotalInr)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="py-6 text-sm text-[#695B53]">
                  Your order details are saved with JIV FASHION Atelier. Open{" "}
                  <Link href={trackOrderHref} className="font-semibold text-[#461D28] underline">
                    Track Your Order
                  </Link>{" "}
                  to view parcel milestones.
                </p>
              )}

              {snapshot?.shippingSummary ? (
                <div className="mt-4 border-t border-[#E7DED2] pt-4 text-sm">
                  <p className="text-[11px] font-bold tracking-[0.14em] text-[#695B53] uppercase">
                    Dispatch Destination
                  </p>
                  <p className="mt-1 text-[#2D2020]">{snapshot.shippingSummary}</p>
                  <p className="mt-2 text-[11px] font-bold tracking-[0.14em] text-[#695B53] uppercase">
                    Payment Reference
                  </p>
                  <p className="mt-0.5 font-mono text-xs text-[#461D28]">
                    {snapshot.paymentId}
                  </p>
                </div>
              ) : null}

              {totalInr > 0 ? (
                <div className="mt-4 flex items-baseline justify-between border-t border-[#E7DED2] pt-4">
                  <span className="font-serif text-base font-semibold text-[#2D2020]">
                    {snapshot?.paymentMethod === "cod"
                      ? "Total Payable on Delivery"
                      : "Order Total"}
                  </span>
                  <span className="text-xl font-bold text-[#461D28] tabular-nums">
                    {formatINR(totalInr)}
                  </span>
                </div>
              ) : null}
            </div>

            {/* External Parcel Tracking Status Box */}
            <div className="border border-[#E7DED2] bg-[#F3EADD]/65 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center border border-[#E7DED2] bg-white text-[#461D28]">
                    <PackageCheck className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="font-serif text-lg font-semibold text-[#461D28]">
                      Shipping Partner Dispatch ({liveOrder?.shippingPartner?.label || defaultPartnerLabel})
                    </h3>
                    <p className="text-xs text-[#695B53]">
                      {liveOrder?.shipment?.courierName
                        ? `${liveOrder.shipment.courierName}${
                            liveOrder.shipment.awbCode
                              ? ` · AWB ${liveOrder.shipment.awbCode}`
                              : ""
                          } (${liveOrder.shipment.statusLabel ?? "Scheduled"})`
                        : `Tracking managed directly by ${
                            liveOrder?.shippingPartner?.label || defaultPartnerLabel
                          } — AWB activates upon courier pickup.`}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={safeClientHref(
                      liveOrder?.shipment?.trackingUrl ||
                        liveOrder?.shippingPartner?.trackingUrl ||
                        defaultPartnerPortalUrl,
                      "https://app.shipmozo.com/track-order"
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-10 items-center gap-2 bg-[#461D28] px-4 py-2 text-xs font-bold tracking-[0.14em] uppercase text-[#F8EDDA] transition-colors hover:bg-[#31121B]"
                  >
                    Open {liveOrder?.shippingPartner?.label || defaultPartnerLabel} Link
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                  <Link
                    href={trackOrderHref}
                    className="inline-flex min-h-10 items-center gap-1.5 border border-[#461D28] bg-white px-3.5 py-2 text-xs font-bold tracking-[0.12em] uppercase text-[#461D28] transition-colors hover:bg-[#F3EADD]"
                  >
                    Track Details
                  </Link>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Interactive Customer Review Card */}
          <div className="lg:col-span-5">
            <div className="border border-[#E7DED2] bg-white p-5 sm:p-6">
              <div className="border-b border-[#E7DED2] pb-3.5">
                <p className="text-[11px] font-bold tracking-[0.18em] text-[#874E2B] uppercase">
                  Verified Patron Feedback
                </p>
                <h2 className="mt-1 font-serif text-xl font-semibold text-[#461D28]">
                  Share Your Shopping &amp; Saree Review
                </h2>
                <p className="mt-1 text-xs text-[#695B53]">
                  Your verified review helps fellow patrons choose their heirloom weave.
                </p>
              </div>

              {alreadyReviewedSelected ? (
                <div className="mt-5 border border-emerald-200 bg-emerald-50/70 p-5 text-center">
                  <CheckCircle2
                    className="mx-auto h-9 w-9 text-emerald-700"
                    aria-hidden="true"
                  />
                  <h3 className="mt-2 font-serif text-lg font-semibold text-emerald-950">
                    Thank You for Your Review!
                  </h3>
                  <p className="mt-1 text-xs text-emerald-900">
                    Your {submittedProducts[selectedProductId].rating}-star
                    verified review has been published on the saree page.
                  </p>
                  {uniqueReviewProducts.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => {
                        const next = uniqueReviewProducts.find(
                          (p) => !submittedProducts[p.productId]
                        );
                        if (next) setSelectedProductId(next.productId);
                      }}
                      className="mt-4 inline-flex min-h-9 items-center border border-[#461D28] px-4 py-1.5 text-xs font-bold uppercase text-[#461D28]"
                    >
                      Review Another Saree
                    </button>
                  ) : null}
                </div>
              ) : (
                <form onSubmit={handleSubmitReview} className="mt-5 space-y-4">
                  {uniqueReviewProducts.length > 1 ? (
                    <div>
                      <label
                        htmlFor="review-product-select"
                        className="block text-[11px] font-bold tracking-[0.14em] text-[#695B53] uppercase"
                      >
                        Select Saree
                      </label>
                      <select
                        id="review-product-select"
                        value={selectedProductId}
                        onChange={(e) => setSelectedProductId(e.target.value)}
                        className="mt-1.5 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 py-2.5 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                      >
                        {uniqueReviewProducts.map((item) => (
                          <option key={item.productId} value={item.productId}>
                            {item.title} ({item.colorName})
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}

                  <div>
                    <span className="block text-[11px] font-bold tracking-[0.14em] text-[#695B53] uppercase">
                      Your Rating
                    </span>
                    <div
                      className="mt-2 flex items-center gap-1.5"
                      role="radiogroup"
                      aria-label="Star Rating"
                    >
                      {[1, 2, 3, 4, 5].map((starValue) => {
                        const active = starValue <= rating;
                        return (
                          <button
                            key={starValue}
                            type="button"
                            onClick={() => setRating(starValue)}
                            aria-label={`${starValue} star${starValue > 1 ? "s" : ""}`}
                            className="inline-flex h-10 w-10 items-center justify-center border border-[#E7DED2] bg-[#FCF9F3] transition-colors hover:border-[#874E2B]"
                          >
                            <Star
                              className={`h-5 w-5 ${
                                active
                                  ? "fill-[#874E2B] text-[#874E2B]"
                                  : "text-[#CBBBA8]"
                              }`}
                            />
                          </button>
                        );
                      })}
                      <span className="ml-2 text-xs font-semibold text-[#461D28]">
                        {rating}/5 Stars
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="reviewer-name"
                        className="block text-[11px] font-bold tracking-[0.14em] text-[#695B53] uppercase"
                      >
                        Your Name
                      </label>
                      <input
                        id="reviewer-name"
                        type="text"
                        required
                        maxLength={80}
                        value={reviewerName}
                        onChange={(e) => setReviewerName(e.target.value)}
                        placeholder="e.g. Ananya Deshmukh"
                        className="mt-1.5 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 py-2.5 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="reviewer-city"
                        className="block text-[11px] font-bold tracking-[0.14em] text-[#695B53] uppercase"
                      >
                        City
                      </label>
                      <input
                        id="reviewer-city"
                        type="text"
                        required
                        maxLength={80}
                        value={reviewerCity}
                        onChange={(e) => setReviewerCity(e.target.value)}
                        placeholder="e.g. Mumbai"
                        className="mt-1.5 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 py-2.5 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="review-title"
                      className="block text-[11px] font-bold tracking-[0.14em] text-[#695B53] uppercase"
                    >
                      Review Headline
                    </label>
                    <input
                      id="review-title"
                      type="text"
                      required
                      maxLength={120}
                      value={reviewTitle}
                      onChange={(e) => setReviewTitle(e.target.value)}
                      placeholder="Smooth checkout & heirloom silk drape"
                      className="mt-1.5 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 py-2.5 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="review-comment"
                      className="block text-[11px] font-bold tracking-[0.14em] text-[#695B53] uppercase"
                    >
                      Your Experience
                    </label>
                    <textarea
                      id="review-comment"
                      rows={3}
                      required
                      maxLength={1000}
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder="Share your thoughts on weave finish, ordering experience, or occasion styling..."
                      className="mt-1.5 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 py-2.5 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                    />
                  </div>

                  {reviewError ? (
                    <div
                      role="alert"
                      className="flex items-start gap-2 border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-900"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{reviewError}</span>
                    </div>
                  ) : null}

                  <button
                    type="submit"
                    disabled={isSubmittingReview || !selectedProductId}
                    className="jiv-shimmer-btn inline-flex min-h-11 w-full items-center justify-center gap-2 bg-[#461D28] px-5 py-3 text-xs font-bold tracking-[0.16em] uppercase text-[#F8EDDA] transition-colors hover:bg-[#31121B] disabled:opacity-50"
                  >
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    {isSubmittingReview
                      ? "Publishing Review..."
                      : "Submit Verified Review"}
                  </button>
                </form>
              )}

              <div className="mt-5 border-t border-[#E7DED2] pt-4">
                <Link
                  href="/collections"
                  className="inline-flex min-h-10 w-full items-center justify-center gap-2 border border-[#461D28] bg-[#FCF9F3] px-4 py-2 text-xs font-bold tracking-[0.15em] uppercase text-[#461D28] transition-colors hover:bg-[#F3EADD]"
                >
                  Continue Exploring Collections
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <PrintableOrderBillModal
        bill={billModalOpen ? printableBillData : null}
        onClose={() => setBillModalOpen(false)}
      />
    </div>
  );
}
