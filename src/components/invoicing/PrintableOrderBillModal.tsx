"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import { Printer, X } from "lucide-react";
import { useStorefrontConfig } from "@/components/storefront/StorefrontConfigProvider";
import type { PrintableOrderBillData } from "@/lib/invoicing/order-bill";
import { formatINR } from "@/lib/utils";

export interface PrintableOrderBillModalProps {
  bill: PrintableOrderBillData | null;
  onClose: () => void;
  documentLabel?: string;
}

function formatBillDate(raw: string): string {
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    return raw.slice(0, 10) || "Today";
  }
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(parsed);
}

export function PrintableOrderBillModal({
  bill,
  onClose,
  documentLabel = "Tax Invoice & Order Bill",
}: PrintableOrderBillModalProps) {
  const { config } = useStorefrontConfig();
  const profile = config.store_profile;

  useEffect(() => {
    if (!bill) return;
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
  }, [bill, onClose]);

  if (!bill || typeof document === "undefined") {
    return null;
  }

  const rawLogo = profile?.logo_url?.trim();
  const logoSrc =
    !rawLogo || rawLogo === "/images/jiv-fashion-logo.jpg"
      ? "/images/jiv-fashion-logo.png"
      : rawLogo;

  const isIntrastate =
    bill.cgstInr > 0 ||
    bill.sgstInr > 0 ||
    bill.shippingState.trim().toLowerCase() === "maharashtra";

  const paymentLabel =
    bill.paymentStatus === "captured"
      ? bill.paymentMethod === "upi_prepaid"
        ? "Paid (Direct UPI)"
        : "Paid (Verified)"
      : bill.paymentMethod === "cod"
        ? "Cash on Delivery (COD)"
        : bill.paymentMethod === "upi_prepaid"
          ? "Direct UPI"
          : bill.paymentStatus;

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${documentLabel} ${bill.invoiceNumber}`}
      className="jiv-print-bill-portal fixed inset-0 z-50 flex items-end justify-center bg-[#31121B]/65 p-0 backdrop-blur-xs sm:items-center sm:p-4 print:static print:block print:bg-white print:p-0"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto border border-[#461D28] bg-white p-5 text-[#2D2020] shadow-2xl sm:p-7 print:max-h-none print:overflow-visible print:border-0 print:p-0 print:shadow-none">
        {/* Screen Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7DED2] pb-4 print:hidden">
          <div>
            <p className="text-[10px] font-bold tracking-[0.2em] text-[#874E2B] uppercase">
              JIV FASHION · Official Document
            </p>
            <h3 className="font-serif text-lg font-semibold text-[#461D28]">
              {documentLabel} ({bill.invoiceNumber})
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 border border-[#31121B] bg-[#461D28] px-4 py-2 text-xs font-bold tracking-[0.12em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B]"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Print / Save PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close bill preview"
              className="inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center border border-[#E7DED2] bg-[#FCF9F3] text-[#461D28] hover:border-[#461D28]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Printable Tax Invoice Sheet */}
        <div className="mt-5 space-y-5 border border-[#E7DED2] bg-[#FCF9F3] p-5 sm:p-6 print:mt-0 print:border-0 print:bg-white print:p-2">
          {/* Header: Brand + Invoice ID */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E7DED2] pb-4">
            <div className="space-y-1">
              <div className="mb-2">
                <Image
                  src={logoSrc}
                  alt={profile?.brand_name?.trim() || "JIV FASHION"}
                  width={180}
                  height={67}
                  unoptimized
                  className="h-10 w-auto object-contain"
                />
              </div>
              <p className="font-serif text-lg font-semibold text-[#461D28]">
                {profile?.legal_name?.trim() ||
                  profile?.brand_name?.trim() ||
                  "JIV FASHION Atelier Pvt. Ltd."}
              </p>
              <p className="text-xs text-[#695B53]">
                {profile?.address_line?.trim() ||
                  "Kala Ghoda Flagship, Fort, Mumbai & Chowk Guild, Varanasi"}
                {profile?.city_state?.trim()
                  ? ` · ${profile.city_state.trim()}`
                  : ""}
              </p>
              <p className="font-mono text-[11px] text-[#695B53]">
                {profile?.hsn_code?.trim() || "HSN 5007"}
                {profile?.gstin?.trim()
                  ? ` · GSTIN ${profile.gstin.trim()}`
                  : ""}
                {profile?.support_email?.trim()
                  ? ` · ${profile.support_email.trim()}`
                  : ""}
              </p>
              {profile?.support_phone?.trim() ? (
                <p className="text-[11px] text-[#695B53]">
                  Concierge: {profile.support_phone.trim()} · jivfashion.com
                </p>
              ) : null}
            </div>

            <div className="text-left sm:text-right">
              <span className="inline-block bg-[#461D28] px-3 py-1 text-[11px] font-bold tracking-[0.16em] text-[#F8EDDA] uppercase">
                TAX INVOICE
              </span>
              <p className="mt-2 font-mono text-sm font-bold text-[#31121B]">
                {bill.invoiceNumber}
              </p>
              <p className="text-xs text-[#695B53]">
                Order Ref: <span className="font-mono font-semibold text-[#2D2020]">{bill.orderNumber}</span>
              </p>
              <p className="text-xs text-[#695B53]">
                Issued: {formatBillDate(bill.issuedAt)}
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-[#461D28] uppercase">
                Order Status: {bill.orderStatus}
              </p>
            </div>
          </div>

          {/* Buyer & Supply Info */}
          <div className="grid grid-cols-1 gap-4 border-b border-[#E7DED2] pb-4 text-xs sm:grid-cols-2">
            <div>
              <p className="text-[10px] font-bold tracking-[0.16em] text-[#874E2B] uppercase">
                Billed &amp; Shipped To
              </p>
              <p className="mt-1 font-semibold text-[#2D2020]">
                {bill.customerName}
              </p>
              {bill.customerPhone ? (
                <p className="text-[#695B53]">{bill.customerPhone}</p>
              ) : null}
              {bill.customerEmail ? (
                <p className="text-[#695B53]">{bill.customerEmail}</p>
              ) : null}
              <p className="mt-1 text-[#695B53] [overflow-wrap:anywhere]">
                {bill.shippingAddressText}
              </p>
            </div>

            <div className="sm:text-right">
              <p className="text-[10px] font-bold tracking-[0.16em] text-[#874E2B] uppercase">
                Place of Supply &amp; Settlement
              </p>
              <p className="mt-1 font-semibold text-[#2D2020]">
                {bill.shippingState.trim().toLowerCase() === "india"
                  ? "India"
                  : `${bill.shippingState}, India`}
              </p>
              <p className="text-[#695B53]">Payment: {paymentLabel}</p>
              {bill.paymentRef ? (
                <p className="mt-0.5 font-mono text-[11px] text-[#695B53] [overflow-wrap:anywhere]">
                  Ref: {bill.paymentRef}
                </p>
              ) : null}
            </div>
          </div>

          {/* Line Items */}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-y border-[#E7DED2] bg-[#F3EADD] text-[10px] font-bold tracking-[0.14em] text-[#461D28] uppercase">
                  <th className="px-3 py-2">Saree &amp; Tailoring</th>
                  <th className="px-3 py-2 text-right">Qty</th>
                  <th className="px-3 py-2 text-right">Rate</th>
                  <th className="px-3 py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7DED2] bg-white">
                {bill.items.map((item, idx) => (
                  <tr key={`${item.sku}-${idx}`}>
                    <td className="px-3 py-2.5">
                      <p className="font-medium text-[#2D2020]">{item.title}</p>
                      <p className="font-mono text-[10px] text-[#695B53]">
                        {item.colorName ? `${item.colorName} · ` : ""}
                        SKU: {item.sku}
                        {item.fallPicoAdded ? " · + Fall & Pico" : ""}
                        {item.blouseStitchingAdded ? " · + Blouse Stitch" : ""}
                      </p>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {item.quantity}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {formatINR(
                        item.unitPriceInr + (item.customizationFeeInr ?? 0)
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                      {formatINR(item.lineTotalInr)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* GST & Summary */}
          <div className="flex flex-col items-end space-y-1.5 border-t border-[#E7DED2] pt-4 text-xs tabular-nums">
            <div className="flex w-64 justify-between">
              <span className="text-[#695B53]">Sarees Subtotal</span>
              <span>{formatINR(bill.subtotalInr)}</span>
            </div>
            {bill.customizationTotalInr > 0 ? (
              <div className="flex w-64 justify-between">
                <span className="text-[#695B53]">Atelier Tailoring</span>
                <span>+{formatINR(bill.customizationTotalInr)}</span>
              </div>
            ) : null}
            {bill.discountInr > 0 ? (
              <div className="flex w-64 justify-between text-[#874E2B]">
                <span>
                  Discount{bill.couponCode ? ` (${bill.couponCode})` : ""}
                </span>
                <span>-{formatINR(bill.discountInr)}</span>
              </div>
            ) : null}
            <div className="flex w-64 justify-between">
              <span className="text-[#695B53]">Insured Dispatch</span>
              <span className="font-medium text-[#461D28]">
                {bill.shippingFeeInr === 0
                  ? "Complimentary"
                  : formatINR(bill.shippingFeeInr)}
              </span>
            </div>
            <div className="flex w-64 justify-between border-t border-[#E7DED2]/80 pt-1.5">
              <span className="text-[#695B53]">Taxable Value</span>
              <span>{formatINR(bill.taxableValueInr)}</span>
            </div>
            {isIntrastate ? (
              <>
                <div className="flex w-64 justify-between">
                  <span className="text-[#695B53]">CGST</span>
                  <span>{formatINR(bill.cgstInr)}</span>
                </div>
                <div className="flex w-64 justify-between">
                  <span className="text-[#695B53]">SGST</span>
                  <span>{formatINR(bill.sgstInr)}</span>
                </div>
              </>
            ) : (
              <div className="flex w-64 justify-between">
                <span className="text-[#695B53]">
                  IGST ({bill.shippingState})
                </span>
                <span>{formatINR(bill.igstInr)}</span>
              </div>
            )}
            <div className="flex w-64 justify-between border-t border-[#461D28]/30 pt-2 font-serif text-base font-bold text-[#31121B]">
              <span>Grand Total (Incl. GST)</span>
              <span>{formatINR(bill.totalInr)}</span>
            </div>
          </div>

          <p className="border-t border-[#E7DED2] pt-3 text-center text-[10px] text-[#695B53]">
            This is an official computer-generated GST invoice for Customer &amp;
            Company Accounting Records · JIV FASHION ({profile?.hsn_code?.trim() || "HSN 5007"})
          </p>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
