"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Check,
  Clock,
  Copy,
  ExternalLink,
  MapPin,
  Package,
  PackageCheck,
  Printer,
  Search,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { PrintableOrderBillModal } from "@/components/invoicing/PrintableOrderBillModal";
import {
  getOrderInvoiceNumber,
  isOrderBillReady,
  type PrintableOrderBillData,
} from "@/lib/invoicing/order-bill";
import { safeClientHref, safeClientMediaSrc } from "@/lib/security/client-url";
import { useStorefrontConfig } from "@/components/storefront/StorefrontConfigProvider";
import { cn, formatINR } from "@/lib/utils";

interface TrackingEvent {
  timestamp: string;
  status: string;
  location: string;
  description: string;
}

interface SanitizedOrderItem {
  id: string;
  title: string;
  colorName?: string;
  color_name?: string;
  sku: string;
  quantity: number;
  unitPriceInr?: number;
  unit_price_inr?: number;
  fallPicoAdded?: boolean;
  fall_pico_added?: boolean;
  blouseStitchingAdded?: boolean;
  blouse_stitching_added?: boolean;
  customizationFeeInr?: number;
  customization_fee_inr?: number;
  lineTotalInr?: number;
  line_total_inr?: number;
  imageUrl?: string;
  image_url?: string;
}

interface TrackShipmentPayload {
  provider?: string;
  awbCode?: string | null;
  awb_code?: string | null;
  courierName?: string | null;
  courier_name?: string | null;
  trackingUrl?: string | null;
  tracking_url?: string | null;
  status?: string | null;
  currentStatus?: string | null;
  statusLabel?: string | null;
  estimatedDelivery?: string | null;
  estimated_delivery?: string | null;
  updatedAt?: string | null;
  updated_at?: string | null;
  events?: TrackingEvent[];
}

interface TrackOrderResponse {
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
  items: SanitizedOrderItem[];
  shipment: TrackShipmentPayload | null;
  tracking?: {
    provider?: string;
    awbCode?: string;
    courierName?: string;
    currentStatus?: string;
    statusLabel?: string;
    estimatedDelivery?: string | null;
    trackingUrl?: string;
    events?: TrackingEvent[];
  } | null;
  shippingPartner?: {
    provider: string;
    label: string;
    trackingUrl: string;
    hasAwb?: boolean;
  } | null;
  error?: string;
}

const FALLBACK_DRAPE_IMAGE =
  "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=800&q=80";

const SAMPLE_ORDERS = [
  {
    orderNumber: "JIV-2026-1001",
    label: "JIV-2026-1001 (In Transit)",
    verify: "4556",
  },
  {
    orderNumber: "JIV-2026-1002",
    label: "JIV-2026-1002 (Delivered)",
    verify: "7889",
  },
  {
    orderNumber: "JIV-2026-1003",
    label: "JIV-2026-1003 (Confirmed)",
    verify: "3456",
  },
];

const STEPPER_STAGES = [
  { key: "confirmed", label: "Confirmed" },
  { key: "packed", label: "Packed" },
  { key: "shipped", label: "Shipped" },
  { key: "out_for_delivery", label: "Out for Delivery" },
  { key: "delivered", label: "Delivered" },
] as const;

function resolveStepperIndex(
  orderStatus: string,
  shipmentStatus?: string | null
): number {
  const oStatus = orderStatus.toLowerCase();
  const sStatus = (shipmentStatus ?? "").toLowerCase();

  if (oStatus === "delivered" || sStatus === "delivered") return 4;
  if (sStatus === "out_for_delivery") return 3;
  if (oStatus === "shipped" || sStatus === "in_transit") return 2;
  if (
    oStatus === "packed" ||
    sStatus === "manifested" ||
    sStatus === "label_pending"
  ) {
    return 1;
  }
  if (oStatus === "confirmed" || oStatus === "paid") return 0;
  return 0;
}

function formatIndianDate(isoDate?: string | null): string {
  if (!isoDate) return "To be scheduled";
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatEventTimestamp(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function TrackOrderClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlOrder = searchParams.get("order")?.trim().slice(0, 40) ?? "";
  const urlVerify = searchParams.get("verify")?.trim().slice(0, 120) ?? "";
  const urlAwb = searchParams.get("awb")?.trim().slice(0, 60) ?? "";

  const { config } = useStorefrontConfig();
  const supportEmail =
    (config.loaded ? config.store_profile?.support_email?.trim() : "") ||
    (config.loaded ? config.exchange_policy?.support_email?.trim() : "") ||
    "concierge@jivfashion.com";

  const [queryInput, setQueryInput] = useState(urlOrder);
  const [verifyInput, setVerifyInput] = useState(urlVerify);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<TrackOrderResponse | null>(null);
  const [copiedAwb, setCopiedAwb] = useState(false);
  const [billModalOpen, setBillModalOpen] = useState(false);
  const skipUrlEffectOrderRef = useRef<string | null>(null);

  const fetchOrderTracking = useCallback(
    async (orderNumber: string, verifyValue?: string) => {
      const cleaned = orderNumber.trim().toUpperCase().slice(0, 40);
      const cleanedVerify = (verifyValue ?? "").trim().slice(0, 120);
      if (!cleaned) {
        setErrorMsg("Enter your JIV FASHION order number (e.g. JIV-2026-1001).");
        return;
      }

      setLoading(true);
      setErrorMsg(null);
      try {
        const params = new URLSearchParams({ orderNumber: cleaned });
        if (cleanedVerify) {
          params.set("verify", cleanedVerify);
        }
        const res = await fetch(`/api/shipping/track?${params.toString()}`);
        const data = (await res.json()) as TrackOrderResponse;
        if (!res.ok) {
          setResult(null);
          setErrorMsg(
            data.error ??
              `Unable to locate order "${cleaned}". Check your order number and Phone Last 4 Digits or Email.`
          );
          return;
        }
        setResult(data);
      } catch {
        setResult(null);
        setErrorMsg("Unable to fetch live tracking details. Please try again.");
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!urlOrder) return;
    const cleaned = urlOrder.toUpperCase();
    if (skipUrlEffectOrderRef.current === cleaned) {
      skipUrlEffectOrderRef.current = null;
      return;
    }
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      setQueryInput(cleaned);
      if (urlVerify) {
        setVerifyInput(urlVerify);
      }
      void fetchOrderTracking(cleaned, urlVerify);
    });
    return () => {
      active = false;
    };
  }, [urlOrder, urlVerify, fetchOrderTracking]);

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleaned = queryInput.trim().toUpperCase().slice(0, 40);
    const cleanedVerify = verifyInput.trim().slice(0, 120);
    if (!cleaned) {
      setErrorMsg("Enter your order number to check live parcel status.");
      return;
    }
    skipUrlEffectOrderRef.current = cleaned;
    router.replace(`/track-order?order=${encodeURIComponent(cleaned)}`);
    void fetchOrderTracking(cleaned, cleanedVerify);
  };

  const handleSelectSample = (sample: (typeof SAMPLE_ORDERS)[number]) => {
    skipUrlEffectOrderRef.current = sample.orderNumber;
    setQueryInput(sample.orderNumber);
    setVerifyInput(sample.verify);
    router.replace(
      `/track-order?order=${encodeURIComponent(sample.orderNumber)}`
    );
    void fetchOrderTracking(sample.orderNumber, sample.verify);
  };

  const handleCopyAwb = async (awb: string) => {
    try {
      await navigator.clipboard.writeText(awb);
      setCopiedAwb(true);
      setTimeout(() => setCopiedAwb(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const shipment = result?.shipment;
  const tracking = result?.tracking;
  const shippingPartner = result?.shippingPartner;
  const partnerLabel = shippingPartner?.label || "Shipmozo";
  const courierName =
    tracking?.courierName ??
    shipment?.courierName ??
    shipment?.courier_name ??
    `${partnerLabel} Insured Express`;
  const awbCode =
    tracking?.awbCode ?? shipment?.awbCode ?? shipment?.awb_code ?? null;
  const rawTrackingUrl =
    tracking?.trackingUrl ??
    shipment?.trackingUrl ??
    shipment?.tracking_url ??
    shippingPartner?.trackingUrl ??
    null;
  const trackingUrl = safeClientHref(rawTrackingUrl, "");
  const estimatedDelivery =
    tracking?.estimatedDelivery ??
    shipment?.estimatedDelivery ??
    shipment?.estimated_delivery ??
    null;
  const shipmentStatus =
    tracking?.currentStatus ??
    shipment?.currentStatus ??
    shipment?.status ??
    null;
  const events: TrackingEvent[] =
    tracking?.events ?? shipment?.events ?? [];

  const isExceptionState =
    result &&
    (["cancelled", "refunded"].includes(result.orderStatus.toLowerCase()) ||
      shipmentStatus?.toLowerCase() === "rto");

  const activeStageIndex = result
    ? resolveStepperIndex(result.orderStatus, shipmentStatus)
    : 0;

  return (
    <div className="w-full bg-[#FCF9F3] text-[#2D2020]">
      {/* Editorial Header */}
      <section className="border-b border-[#5B323D] bg-[#31121B] text-[#FCF9F3]">
        <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
          <div className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.24em] text-[#F8EDDA]/85 uppercase">
            <Truck className="h-4 w-4 text-[#874E2B]" aria-hidden="true" />
            <span>Insured Pan-India Dispatch</span>
          </div>
          <h1 className="mt-2 font-serif text-3xl font-semibold text-[#FCF9F3] sm:text-4xl">
            Track Your Heirloom Order
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#F3EADD]/85">
            Enter your JIV FASHION order number to view Silk Mark atelier
            preparation, courier AWB milestones, and live parcel checkpoints.
          </p>

          {/* Search Form */}
          <form
            onSubmit={handleSearchSubmit}
            className="mt-6 flex flex-col gap-2.5 sm:flex-row"
          >
            <div className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#695B53]"
                aria-hidden="true"
              />
              <input
                type="text"
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value.toUpperCase())}
                maxLength={40}
                placeholder="Order Number (e.g. JIV-2026-1001)"
                aria-label="Order Number"
                className="min-h-12 w-full border border-[#E7DED2] bg-[#FCF9F3] pl-10 pr-4 font-mono text-sm uppercase text-[#2D2020] placeholder:text-[#695B53]/70 focus:border-[#874E2B] focus:outline-none"
              />
            </div>
            <div className="relative min-w-0 sm:w-64">
              <ShieldCheck
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#695B53]"
                aria-hidden="true"
              />
              <input
                type="text"
                value={verifyInput}
                onChange={(e) => setVerifyInput(e.target.value)}
                maxLength={120}
                placeholder="Phone Last 4 Digits or Email"
                aria-label="Phone Last 4 Digits or Email"
                className="min-h-12 w-full border border-[#E7DED2] bg-[#FCF9F3] pl-10 pr-4 text-sm text-[#2D2020] placeholder:text-[#695B53]/70 focus:border-[#874E2B] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="jiv-shimmer-btn inline-flex min-h-12 shrink-0 items-center justify-center gap-2 border border-[#E7DED2]/30 bg-[#F8EDDA] px-6 text-xs font-bold tracking-[0.18em] text-[#31121B] uppercase transition-colors hover:bg-white disabled:opacity-60 cursor-pointer"
            >
              <span>{loading ? "Locating..." : "Track Order"}</span>
            </button>
          </form>

          <p className="mt-2 text-[11px] text-[#F3EADD]/75">
            Verify ownership using the last 4 digits of your order phone or email
            (optional if signed in to your JIV FASHION account).
          </p>

          {/* Sample Order Chips */}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium tracking-[0.12em] text-[#F3EADD]/75 uppercase">
              Sample Orders:
            </span>
            {SAMPLE_ORDERS.map((sample) => {
              const isSelected =
                result?.orderNumber.toUpperCase() === sample.orderNumber;
              return (
                <button
                  key={sample.orderNumber}
                  type="button"
                  onClick={() => handleSelectSample(sample)}
                  className={cn(
                    "inline-flex min-h-11 items-center border px-3 text-[11px] font-semibold tracking-[0.06em] transition-colors cursor-pointer",
                    isSelected
                      ? "border-[#F8EDDA] bg-[#682D3D] text-[#FCF9F3] shadow-sm"
                      : "border-[#5B323D] bg-[#461D28] text-[#F8EDDA] hover:border-[#F8EDDA]/60"
                  )}
                >
                  {sample.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main Content Area */}
      <section className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        {urlAwb && !result ? (
          <div className="mb-5 flex items-start gap-3 border border-[#E7DED2] bg-white px-4 py-3 text-xs text-[#2D2020]">
            <Truck className="mt-0.5 h-4 w-4 shrink-0 text-[#874E2B]" aria-hidden="true" />
            <p>
              Tracking link references AWB{" "}
              <span className="font-mono font-semibold text-[#461D28]">
                {urlAwb}
              </span>
              . Enter your Order Number and Phone Last 4 Digits or Email above
              to verify ownership and load live parcel status.
            </p>
          </div>
        ) : null}
        {errorMsg ? (
          <div
            role="alert"
            className="flex items-start gap-3 border border-[#8C4A30] bg-[#F3EADD] px-4 py-4 text-sm text-[#31121B]"
          >
            <AlertCircle
              className="mt-0.5 h-5 w-5 shrink-0 text-[#8C4A30]"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">Order Lookup Notice</p>
              <p className="mt-0.5 text-xs text-[#2D2020]">{errorMsg}</p>
            </div>
          </div>
        ) : null}

        {!result && !loading && !errorMsg ? (
          <div className="border border-[#E7DED2] bg-white px-6 py-12 text-center sm:px-10">
            <div className="mx-auto flex h-14 w-14 items-center justify-center border border-[#E7DED2] bg-[#F3EADD] text-[#461D28]">
              <Package className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="mt-4 font-serif text-2xl font-semibold text-[#2D2020]">
              Enter Your Order Number Above
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-[#695B53]">
              Try one of the sample order numbers above (
              <span className="font-mono font-semibold text-[#461D28]">
                JIV-2026-1001
              </span>
              ,{" "}
              <span className="font-mono font-semibold text-[#461D28]">
                JIV-2026-1002
              </span>
              , or{" "}
              <span className="font-mono font-semibold text-[#461D28]">
                JIV-2026-1003
              </span>
              ) to preview live parcel milestones and courier tracking.
            </p>
          </div>
        ) : null}

        {result ? (
          <div className="space-y-6">
            {/* Order Summary Banner */}
            <div className="border border-[#E7DED2] bg-white p-5 sm:p-6">
              <div className="flex flex-col gap-4 border-b border-[#E7DED2] pb-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold tracking-[0.18em] text-[#874E2B] uppercase">
                    Order Reference
                  </p>
                  <h2 className="mt-1 font-serif text-2xl font-semibold text-[#461D28] [overflow-wrap:anywhere]">
                    {result.orderNumber}
                  </h2>
                  <p className="mt-1 text-xs text-[#695B53]">
                    Placed on {formatIndianDate(result.createdAt)} • Patron:{" "}
                    <span className="font-medium text-[#2D2020]">
                      {result.customerName}
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="border border-[#E7DED2] bg-[#F3EADD] px-3 py-1.5 text-[11px] font-bold tracking-[0.12em] text-[#461D28] uppercase">
                    {result.orderStatus.replace(/_/g, " ")}
                  </span>
                  <span className="border border-[#E7DED2] bg-[#FCF9F3] px-3 py-1.5 text-sm font-bold text-[#461D28] tabular-nums">
                    {formatINR(result.totalInr)}
                  </span>
                  {isOrderBillReady(result.orderStatus) ? (
                    <button
                      type="button"
                      onClick={() => setBillModalOpen(true)}
                      className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 border border-[#461D28] bg-[#461D28] px-3.5 py-1.5 text-[11px] font-bold tracking-[0.12em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B]"
                    >
                      <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Print GST Bill</span>
                    </button>
                  ) : null}
                </div>
              </div>

              {/* Status Stepper */}
              {isExceptionState ? (
                <div className="mt-5 flex items-start gap-2.5 border border-[#8C4A30] bg-[#F3EADD] px-4 py-3 text-sm text-[#31121B]">
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#8C4A30]"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-semibold uppercase tracking-[0.08em] text-xs">
                      Status: {shipmentStatus === "rto" ? "Return to Origin" : result.orderStatus}
                    </p>
                    <p className="mt-0.5 text-xs text-[#2D2020]">
                      Contact our concierge at {supportEmail} for
                      dedicated assistance with this order.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="mt-6">
                  {/* Desktop / Tablet Horizontal Stepper */}
                  <ol className="hidden grid-cols-5 gap-2 sm:grid">
                    {STEPPER_STAGES.map((stage, idx) => {
                      const isDone = idx <= activeStageIndex;
                      const isCurrent = idx === activeStageIndex;
                      return (
                        <li key={stage.key} className="relative flex flex-col items-center text-center">
                          {idx > 0 ? (
                            <span
                              aria-hidden="true"
                              className={cn(
                                "absolute right-1/2 top-4 h-0.5 w-full -translate-y-1/2",
                                idx <= activeStageIndex
                                  ? "bg-[#461D28]"
                                  : "bg-[#E7DED2]"
                              )}
                            />
                          ) : null}
                          <span
                            className={cn(
                              "relative z-10 flex h-8 w-8 items-center justify-center border text-xs font-bold transition-colors",
                              isDone
                                ? "border-[#461D28] bg-[#461D28] text-[#F8EDDA]"
                                : "border-[#E7DED2] bg-[#FCF9F3] text-[#695B53]"
                            )}
                          >
                            {isDone ? (
                              <Check className="h-4 w-4" aria-hidden="true" />
                            ) : (
                              idx + 1
                            )}
                          </span>
                          <span
                            className={cn(
                              "mt-2 text-xs font-semibold",
                              isCurrent
                                ? "text-[#461D28]"
                                : isDone
                                  ? "text-[#2D2020]"
                                  : "text-[#695B53]"
                            )}
                          >
                            {stage.label}
                          </span>
                        </li>
                      );
                    })}
                  </ol>

                  {/* Mobile Vertical Stepper (375px safe) */}
                  <ol className="space-y-3 sm:hidden">
                    {STEPPER_STAGES.map((stage, idx) => {
                      const isDone = idx <= activeStageIndex;
                      const isCurrent = idx === activeStageIndex;
                      return (
                        <li key={stage.key} className="flex items-center gap-3">
                          <span
                            className={cn(
                              "flex h-8 w-8 shrink-0 items-center justify-center border text-xs font-bold",
                              isDone
                                ? "border-[#461D28] bg-[#461D28] text-[#F8EDDA]"
                                : "border-[#E7DED2] bg-[#FCF9F3] text-[#695B53]"
                            )}
                          >
                            {isDone ? (
                              <Check className="h-4 w-4" aria-hidden="true" />
                            ) : (
                              idx + 1
                            )}
                          </span>
                          <div className="min-w-0 flex-1 border-b border-[#E7DED2]/60 pb-2">
                            <p
                              className={cn(
                                "text-sm font-semibold",
                                isCurrent
                                  ? "text-[#461D28]"
                                  : isDone
                                    ? "text-[#2D2020]"
                                    : "text-[#695B53]"
                              )}
                            >
                              {stage.label}
                            </p>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              )}
            </div>

            {/* Courier & AWB Details + Live Redirect Button */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="space-y-6 lg:col-span-7">
                <div className="border border-[#E7DED2] bg-white p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E7DED2] pb-4">
                    <div>
                      <h3 className="font-serif text-xl font-semibold text-[#461D28]">
                        Shipping Partner Tracking ({partnerLabel})
                      </h3>
                      <p className="mt-0.5 text-xs text-[#695B53]">
                        Controlled by {partnerLabel} &middot; Destination:{" "}
                        {result.city}, {result.state}
                      </p>
                    </div>
                    {trackingUrl ? (
                      <a
                        href={trackingUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="jiv-shimmer-btn inline-flex min-h-11 items-center gap-2 bg-[#461D28] px-4 py-2.5 text-[11px] font-bold tracking-[0.14em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B]"
                      >
                        <span>Track on {partnerLabel}</span>
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    ) : null}
                  </div>

                  <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div className="border border-[#E7DED2] bg-[#FCF9F3] p-3.5">
                      <dt className="text-[10px] font-semibold tracking-[0.16em] text-[#695B53] uppercase">
                        Shipping Partner
                      </dt>
                      <dd className="mt-1 text-sm font-semibold text-[#2D2020]">
                        {shipment ? courierName : `${partnerLabel} (Assigned)`}
                      </dd>
                    </div>

                    <div className="border border-[#E7DED2] bg-[#FCF9F3] p-3.5">
                      <dt className="text-[10px] font-semibold tracking-[0.16em] text-[#695B53] uppercase">
                        AWB Tracking Code
                      </dt>
                      <dd className="mt-1 flex items-center justify-between gap-1">
                        <span className="font-mono text-xs font-bold text-[#461D28] [overflow-wrap:anywhere]">
                          {awbCode ?? "Pending AWB"}
                        </span>
                        {awbCode ? (
                          <button
                            type="button"
                            onClick={() => void handleCopyAwb(awbCode)}
                            aria-label="Copy AWB code"
                            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center text-[#695B53] hover:text-[#461D28] cursor-pointer"
                          >
                            {copiedAwb ? (
                              <Check className="h-3.5 w-3.5 text-[#874E2B]" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        ) : null}
                      </dd>
                    </div>

                    <div className="border border-[#E7DED2] bg-[#FCF9F3] p-3.5">
                      <dt className="text-[10px] font-semibold tracking-[0.16em] text-[#695B53] uppercase">
                        Estimated Delivery
                      </dt>
                      <dd className="mt-1 text-sm font-semibold text-[#2D2020]">
                        {shipment
                          ? formatIndianDate(estimatedDelivery)
                          : "3–5 Business Days"}
                      </dd>
                    </div>
                  </dl>
                </div>

                {/* Checkpoint Timeline */}
                <div className="border border-[#E7DED2] bg-white p-5 sm:p-6">
                  <div className="flex items-center gap-2">
                    <Clock
                      className="h-4 w-4 text-[#874E2B]"
                      aria-hidden="true"
                    />
                    <h3 className="font-serif text-xl font-semibold text-[#461D28]">
                      Checkpoint Timeline
                    </h3>
                  </div>

                  {events.length > 0 ? (
                    <ol className="mt-5 space-y-5 border-l-2 border-[#E7DED2] pl-5">
                      {events.map((evt, index) => (
                        <li
                          key={`${evt.timestamp}-${index}`}
                          className="relative"
                        >
                          <span
                            aria-hidden="true"
                            className={cn(
                              "absolute -left-[27px] top-1 h-3 w-3 rounded-full border-2",
                              index === 0
                                ? "border-[#461D28] bg-[#461D28]"
                                : "border-[#874E2B] bg-[#FCF9F3]"
                            )}
                          />
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <p className="text-sm font-bold text-[#461D28]">
                              {evt.status}
                            </p>
                            <span className="font-mono text-[11px] text-[#695B53]">
                              {formatEventTimestamp(evt.timestamp)}
                            </span>
                          </div>
                          <p className="mt-0.5 flex items-center gap-1 text-xs font-medium text-[#874E2B]">
                            <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>{evt.location}</span>
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-[#695B53]">
                            {evt.description}
                          </p>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <div className="mt-4 border border-[#E7DED2] bg-[#FCF9F3] p-4">
                      <div className="flex items-start gap-2.5">
                        <PackageCheck
                          className="mt-0.5 h-4 w-4 shrink-0 text-[#874E2B]"
                          aria-hidden="true"
                        />
                        <div>
                          <p className="text-sm font-semibold text-[#461D28]">
                            Order Confirmed at JIV Mumbai Atelier
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-[#695B53]">
                            Your handloom sarees are undergoing final zari &
                            Silk Mark quality inspection and bespoke tailoring
                            before AWB assignment.
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Itemized Drapes */}
              <div className="space-y-4 lg:col-span-5">
                <div className="border border-[#E7DED2] bg-white p-5 sm:p-6">
                  <h3 className="font-serif text-xl font-semibold text-[#461D28]">
                    Itemized Drapes ({result.items.length})
                  </h3>
                  <ul className="mt-4 divide-y divide-[#E7DED2]">
                    {result.items.map((item) => {
                      const imageUrl = safeClientMediaSrc(
                        item.imageUrl ?? item.image_url,
                        FALLBACK_DRAPE_IMAGE
                      );
                      const colorName =
                        item.colorName ?? item.color_name ?? "Atelier Shade";
                      const fallPico = Boolean(
                        item.fallPicoAdded ?? item.fall_pico_added
                      );
                      const blouse = Boolean(
                        item.blouseStitchingAdded ??
                          item.blouse_stitching_added
                      );
                      const lineTotal =
                        item.lineTotalInr ?? item.line_total_inr ?? 0;

                      return (
                        <li
                          key={item.id}
                          className="flex gap-3 py-4 first:pt-0 last:pb-0"
                        >
                          <div className="relative h-24 w-18 shrink-0 overflow-hidden border border-[#E7DED2] bg-[#F3EADD]">
                            <Image
                              src={imageUrl}
                              alt={`${item.title} — ${colorName}`}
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
                              {colorName} • Qty {item.quantity}
                            </p>
                            <p className="mt-0.5 font-mono text-[10px] uppercase text-[#695B53] [overflow-wrap:anywhere]">
                              {item.sku}
                            </p>
                            {(fallPico || blouse) && (
                              <div className="mt-1.5 flex flex-wrap gap-1.5">
                                {fallPico ? (
                                  <span className="border border-[#E7DED2] bg-[#F3EADD] px-2 py-0.5 text-[10px] font-semibold text-[#461D28]">
                                    Fall & Pico
                                  </span>
                                ) : null}
                                {blouse ? (
                                  <span className="border border-[#E7DED2] bg-[#F3EADD] px-2 py-0.5 text-[10px] font-semibold text-[#461D28]">
                                    Blouse Stitch
                                  </span>
                                ) : null}
                              </div>
                            )}
                            <p className="mt-2 text-sm font-bold text-[#461D28] tabular-nums">
                              {formatINR(lineTotal)}
                            </p>
                          </div>
                        </li>
                      );
                    })}
                  </ul>

                  <div className="mt-5 border-t border-[#E7DED2] pt-4 text-xs text-[#695B53]">
                    <div className="flex items-start gap-2">
                      <ShieldCheck
                        className="mt-0.5 h-4 w-4 shrink-0 text-[#874E2B]"
                        aria-hidden="true"
                      />
                      <span>
                        Need delivery rescheduling or bridal concierge help?{" "}
                        <Link
                          href="/exchange-and-returns"
                          className="font-semibold text-[#461D28] underline underline-offset-4 hover:text-[#874E2B]"
                        >
                          View Atelier Care & Returns
                        </Link>
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </section>

      <PrintableOrderBillModal
        bill={
          billModalOpen && result
            ? ({
                invoiceNumber:
                  result.invoiceNumber ||
                  getOrderInvoiceNumber(result.orderNumber),
                orderNumber: result.orderNumber,
                issuedAt: result.createdAt,
                orderStatus: result.orderStatus,
                paymentStatus: result.paymentStatus,
                paymentMethod: result.paymentMethod,
                paymentRef: result.razorpayPaymentId ?? null,
                customerName: result.customerName,
                shippingAddressText: [
                  result.shippingLine1,
                  result.city,
                  result.state,
                  result.pincode ? `- ${result.pincode}` : "",
                ]
                  .filter(Boolean)
                  .join(", "),
                shippingState: result.state || "India",
                items: result.items.map((item) => ({
                  title: item.title,
                  colorName: item.colorName ?? item.color_name,
                  sku: item.sku,
                  quantity: item.quantity,
                  unitPriceInr: item.unitPriceInr ?? item.unit_price_inr ?? 0,
                  customizationFeeInr:
                    item.customizationFeeInr ?? item.customization_fee_inr ?? 0,
                  fallPicoAdded: item.fallPicoAdded ?? item.fall_pico_added,
                  blouseStitchingAdded:
                    item.blouseStitchingAdded ?? item.blouse_stitching_added,
                  lineTotalInr: item.lineTotalInr ?? item.line_total_inr ?? 0,
                })),
                subtotalInr: result.subtotalInr ?? result.totalInr,
                customizationTotalInr: result.customizationTotalInr ?? 0,
                discountInr: result.discountInr ?? 0,
                couponCode: result.couponCode ?? null,
                shippingFeeInr: result.shippingFeeInr ?? 0,
                taxableValueInr:
                  result.taxableValueInr ??
                  Math.max(
                    0,
                    result.totalInr -
                      (result.cgstInr ?? 0) -
                      (result.sgstInr ?? 0) -
                      (result.igstInr ?? 0)
                  ),
                cgstInr: result.cgstInr ?? 0,
                sgstInr: result.sgstInr ?? 0,
                igstInr: result.igstInr ?? 0,
                totalInr: result.totalInr,
              } satisfies PrintableOrderBillData)
            : null
        }
        onClose={() => setBillModalOpen(false)}
      />
    </div>
  );
}
