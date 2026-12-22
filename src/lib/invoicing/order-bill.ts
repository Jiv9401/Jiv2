import type { Order } from "@/types/database";

export interface OrderBillItem {
  title: string;
  colorName?: string;
  sku: string;
  quantity: number;
  unitPriceInr: number;
  customizationFeeInr?: number;
  fallPicoAdded?: boolean;
  blouseStitchingAdded?: boolean;
  gstRatePercent?: number;
  lineTotalInr: number;
}

export interface PrintableOrderBillData {
  invoiceNumber: string;
  orderNumber: string;
  issuedAt: string;
  orderStatus: string;
  paymentStatus: string;
  paymentMethod?: string;
  paymentRef?: string | null;
  customerName: string;
  customerPhone?: string;
  customerEmail?: string;
  shippingAddressText: string;
  shippingState: string;
  items: OrderBillItem[];
  subtotalInr: number;
  customizationTotalInr: number;
  discountInr: number;
  couponCode?: string | null;
  shippingFeeInr: number;
  taxableValueInr: number;
  cgstInr: number;
  sgstInr: number;
  igstInr: number;
  totalInr: number;
}

/**
 * Deterministically maps an order number (e.g. JIV-2026-1001) to an official
 * GST invoice number (e.g. JIV-INV-2026-1001) shared across Customer Bills & Company Records.
 */
export function getOrderInvoiceNumber(orderNumber: string): string {
  const cleaned = orderNumber.trim().toUpperCase();
  if (!cleaned) {
    return `JIV-INV-${new Date().getFullYear()}`;
  }
  if (cleaned.startsWith("JIV-INV-")) {
    return cleaned;
  }
  const suffix = cleaned.replace(/^JIV-/, "");
  return `JIV-INV-${suffix}`;
}

export function isOrderBillReady(orderStatus: string): boolean {
  const normalized = orderStatus.trim().toLowerCase();
  return (
    normalized === "paid" ||
    normalized === "confirmed" ||
    normalized === "packed" ||
    normalized === "shipped" ||
    normalized === "delivered"
  );
}

export function orderToPrintableBill(order: Order): PrintableOrderBillData {
  const addr = order.shipping_address;
  const addrParts = [
    addr?.line1,
    addr?.line2,
    addr?.city,
    addr?.state,
    addr?.pincode ? `- ${addr.pincode}` : "",
  ]
    .map((p) => (typeof p === "string" ? p.trim() : ""))
    .filter(Boolean);

  return {
    invoiceNumber: getOrderInvoiceNumber(order.order_number),
    orderNumber: order.order_number,
    issuedAt: order.created_at,
    orderStatus: order.order_status,
    paymentStatus: order.payment_status,
    paymentMethod: order.payment_method,
    paymentRef: order.razorpay_payment_id,
    customerName: order.customer_name || addr?.full_name || "Valued Patron",
    customerPhone: order.customer_phone || addr?.phone || "",
    customerEmail: order.customer_email || addr?.email || "",
    shippingAddressText: addrParts.join(", ") || "India",
    shippingState: addr?.state || "India",
    items: (order.items ?? []).map((item) => ({
      title: item.title,
      colorName: item.color_name,
      sku: item.sku,
      quantity: item.quantity,
      unitPriceInr: item.unit_price_inr,
      customizationFeeInr: item.customization_fee_inr,
      fallPicoAdded: item.fall_pico_added,
      blouseStitchingAdded: item.blouse_stitching_added,
      gstRatePercent: item.gst_rate_percent ?? 5,
      lineTotalInr: item.line_total_inr,
    })),
    subtotalInr: order.subtotal_inr,
    customizationTotalInr: order.customization_total_inr ?? 0,
    discountInr: order.discount_inr ?? 0,
    couponCode: order.coupon_code,
    shippingFeeInr: order.shipping_fee_inr ?? 0,
    taxableValueInr: order.taxable_value_inr,
    cgstInr: order.cgst_inr ?? 0,
    sgstInr: order.sgst_inr ?? 0,
    igstInr: order.igst_inr ?? 0,
    totalInr: order.total_inr,
  };
}
