"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import { PackageCheck, Printer, X } from "lucide-react";
import { useStorefrontConfig } from "@/components/storefront/StorefrontConfigProvider";
import type { Order } from "@/types/database";
import { formatINR } from "@/lib/utils";

export interface PrintableShippingLabelModalProps {
  order: Order | null;
  onClose: () => void;
}

export function PrintableShippingLabelModal({
  order,
  onClose,
}: PrintableShippingLabelModalProps) {
  const { config } = useStorefrontConfig();
  const profile = config.store_profile;

  useEffect(() => {
    if (!order) return;
    document.body.classList.add("jiv-printing-bill");

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.classList.remove("jiv-printing-bill");
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [order, onClose]);

  if (!order || !order.shipment?.awb_code || typeof document === "undefined") {
    return null;
  }

  const shipment = order.shipment;
  const awbCode = shipment.awb_code;
  if (!awbCode) {
    return null;
  }
  const addr = order.shipping_address;
  const isCod = order.payment_method === "cod";
  const totalQty = (order.items ?? []).reduce(
    (sum, item) => sum + Math.max(1, item.quantity),
    0
  );
  const rawLogo = profile?.logo_url?.trim();
  const logoSrc =
    !rawLogo || rawLogo === "/images/jiv-fashion-logo.jpg"
      ? "/images/jiv-fashion-logo.png"
      : rawLogo;

  const awbChars = awbCode.trim().toUpperCase().split("");

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Shipping Label AWB ${shipment.awb_code}`}
      className="jiv-print-bill-portal fixed inset-0 z-50 flex items-end justify-center bg-[#31121B]/65 p-0 backdrop-blur-xs sm:items-center sm:p-4 print:static print:block print:bg-white print:p-0"
    >
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto border border-[#461D28] bg-white p-5 text-[#1E1418] shadow-2xl sm:p-6 print:max-h-none print:overflow-visible print:border-0 print:p-0 print:shadow-none">
        {/* Screen Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7DED2] pb-4 print:hidden">
          <div>
            <p className="text-[10px] font-bold tracking-[0.2em] text-[#874E2B] uppercase">
              Dispatch Parcel Slip · {shipment.provider}
            </p>
            <h3 className="font-serif text-lg font-semibold text-[#461D28]">
              AWB Shipping Label ({shipment.awb_code})
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 border border-[#31121B] bg-[#461D28] px-4 py-2 text-xs font-bold tracking-[0.12em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B]"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Print AWB Label</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close AWB shipping label"
              className="inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center border border-[#E7DED2] bg-[#FCF9F3] text-[#461D28] hover:border-[#461D28]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Printable 4x6 / A4 Shipping Label Box */}
        <div className="mt-5 border-2 border-[#1E1418] bg-white p-4 text-xs sm:p-5 print:mt-0 print:p-4">
          {/* Header Row: Brand & Payment Mode */}
          <div className="flex items-center justify-between gap-4 border-b-2 border-[#1E1418] pb-3">
            <div className="flex items-center gap-2.5">
              <Image
                src={logoSrc}
                alt={profile?.brand_name?.trim() || "JIV FASHION"}
                width={130}
                height={48}
                unoptimized
                className="h-8 w-auto object-contain"
              />
              <div>
                <p className="text-[10px] font-bold tracking-[0.16em] text-[#695B53] uppercase">
                  Courier Partner
                </p>
                <p className="text-sm font-bold text-[#1E1418] uppercase">
                  {shipment.courier_name || shipment.provider}
                </p>
              </div>
            </div>
            <div className="border-2 border-[#1E1418] px-3 py-1.5 text-right">
              <p className="text-[10px] font-bold tracking-[0.14em] uppercase">
                {isCod ? "COD COLLECT" : "PREPAID"}
              </p>
              <p className="font-mono text-sm font-bold tabular-nums">
                {isCod ? formatINR(order.total_inr) : "₹0.00"}
              </p>
            </div>
          </div>

          {/* AWB & Visual Code Bar */}
          <div className="border-b-2 border-[#1E1418] py-3.5 text-center">
            <p className="text-[10px] font-bold tracking-[0.2em] text-[#695B53] uppercase">
              Air Waybill (AWB) Number
            </p>
            <div
              aria-hidden="true"
              className="mx-auto mt-2 flex h-10 max-w-xs items-stretch justify-center gap-[2px] px-2"
            >
              {awbChars.map((ch, idx) => {
                const code = ch.charCodeAt(0);
                const wide = code % 2 === 0;
                const medium = code % 3 === 0;
                return (
                  <span
                    key={`${ch}-${idx}`}
                    className="flex h-full items-stretch gap-[1.5px]"
                  >
                    <span
                      className={`inline-block bg-[#1E1418] ${wide ? "w-[4px]" : "w-[2px]"}`}
                    />
                    <span
                      className={`inline-block bg-white ${medium ? "w-[3px]" : "w-[1.5px]"}`}
                    />
                    <span
                      className={`inline-block bg-[#1E1418] ${medium ? "w-[2.5px]" : "w-[1px]"}`}
                    />
                  </span>
                );
              })}
            </div>
            <p className="mt-1.5 font-mono text-lg font-extrabold tracking-[0.16em] text-[#1E1418]">
              {shipment.awb_code}
            </p>
            <p className="mt-0.5 font-mono text-[11px] text-[#695B53]">
              Order: {order.order_number}
              {shipment.shipment_id ? ` · Ref: ${shipment.shipment_id}` : ""}
            </p>
          </div>

          {/* Deliver To (Consignee) */}
          <div className="border-b-2 border-[#1E1418] py-3.5">
            <p className="text-[10px] font-bold tracking-[0.18em] text-[#695B53] uppercase">
              Deliver To (Consignee)
            </p>
            <p className="mt-1 text-base font-bold text-[#1E1418]">
              {order.customer_name || addr?.full_name}
            </p>
            <p className="mt-0.5 leading-relaxed text-[#2D2020]">
              {addr?.line1}
              {addr?.line2 ? `, ${addr.line2}` : ""}
              <br />
              {addr?.city}, {addr?.state} —{" "}
              <span className="font-mono text-sm font-extrabold">
                {addr?.pincode}
              </span>
            </p>
            <p className="mt-1 font-mono text-xs font-semibold text-[#1E1418]">
              Ph: {order.customer_phone || addr?.phone}
            </p>
          </div>

          {/* Order Items & Parcel Metadata */}
          <div className="grid grid-cols-3 gap-2 border-b-2 border-[#1E1418] py-3 text-[11px]">
            <div>
              <p className="text-[10px] font-bold tracking-[0.12em] text-[#695B53] uppercase">
                Weight
              </p>
              <p className="mt-0.5 font-mono font-bold text-[#1E1418]">
                0.85 kg
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold tracking-[0.12em] text-[#695B53] uppercase">
                Dimensions
              </p>
              <p className="mt-0.5 font-mono font-bold text-[#1E1418]">
                38 × 30 × 6 cm
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold tracking-[0.12em] text-[#695B53] uppercase">
                Items / HSN
              </p>
              <p className="mt-0.5 font-mono font-bold text-[#1E1418]">
                {totalQty} pc · {profile?.hsn_code?.trim() || "5007"}
              </p>
            </div>
          </div>

          <div className="border-b-2 border-[#1E1418] py-2.5 text-[11px]">
            <p className="text-[10px] font-bold tracking-[0.12em] text-[#695B53] uppercase">
              Package Contents
            </p>
            <ul className="mt-1 space-y-0.5 text-[#2D2020]">
              {(order.items ?? []).map((item) => (
                <li key={item.id}>
                  • {item.title} ({item.color_name}) ×{item.quantity}{" "}
                  <span className="font-mono text-[10px] text-[#695B53]">
                    [{item.sku}]
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* Return / Shipper Address */}
          <div className="pt-3 text-[11px] text-[#2D2020]">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] font-bold tracking-[0.14em] text-[#695B53] uppercase">
                If Undelivered, Return To:
              </p>
              <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-[#461D28]">
                <PackageCheck className="h-3 w-3" aria-hidden="true" />
                Insured Textile Parcel
              </span>
            </div>
            <p className="mt-1 font-semibold text-[#1E1418]">
              {profile?.legal_name?.trim() ||
                profile?.brand_name?.trim() ||
                "JIV FASHION Atelier Pvt. Ltd."}
            </p>
            <p className="text-[#695B53]">
              {profile?.address_line?.trim() ||
                "Kala Ghoda Flagship, Fort, Mumbai"}
              {profile?.city_state?.trim() ? `, ${profile.city_state.trim()}` : ""}
              {profile?.pincode?.trim() ? ` - ${profile.pincode.trim()}` : ""}
              {profile?.support_phone?.trim()
                ? ` · Tel: ${profile.support_phone.trim()}`
                : ""}
            </p>
            {profile?.gstin?.trim() ? (
              <p className="mt-0.5 font-mono text-[10px] text-[#695B53]">
                GSTIN: {profile.gstin.trim()}
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
