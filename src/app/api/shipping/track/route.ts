import { NextRequest, NextResponse } from "next/server";
import {
  extractPhoneLast10,
  getCustomerSessionFromCookies,
  verifyCheckoutOrderAccess,
} from "@/lib/auth/customer-session";
import { getOrderByNumber, getSiteSettings } from "@/lib/data/store";
import { getOrderInvoiceNumber } from "@/lib/invoicing/order-bill";
import {
  formatZodError,
  TrackOrderQuerySchema,
} from "@/lib/security/validation";
import {
  getCourierAdapter,
  getShipmentStatusLabel,
  type CourierProviderName,
  type TrackingResult,
} from "@/lib/shipping";
import {
  getShippingPartnerLabel,
  normalizePartnerProvider,
  resolvePartnerTrackingUrl,
} from "@/lib/shipping/partner-links";
import { getCurrentUserContext, isStaffRole } from "@/lib/supabase/auth";
import type { Shipment } from "@/types/database";

function resolveShipmentRecord(
  raw: Shipment | Shipment[] | null | undefined
): Shipment | null {
  if (!raw) return null;
  if (Array.isArray(raw)) {
    return raw[0] ?? null;
  }
  return raw;
}

function toCourierProvider(
  provider: Shipment["provider"]
): CourierProviderName | undefined {
  if (
    provider === "shiprocket" ||
    provider === "shipmozo" ||
    provider === "delhivery" ||
    provider === "bluedart"
  ) {
    return provider;
  }
  return undefined;
}

export async function GET(request: NextRequest) {
  const rawOrderNumber =
    request.nextUrl.searchParams.get("orderNumber") ?? undefined;
  const rawVerify = request.nextUrl.searchParams.get("verify");

  const parsed = TrackOrderQuerySchema.safeParse({
    orderNumber: rawOrderNumber,
    ...(rawVerify !== null && rawVerify.trim() !== ""
      ? { verify: rawVerify }
      : {}),
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: formatZodError(parsed.error) },
      { status: 400 }
    );
  }

  const { orderNumber, verify } = parsed.data;

  const order = await getOrderByNumber(orderNumber);
  if (!order) {
    return NextResponse.json(
      { error: `No order found with number "${orderNumber}".` },
      { status: 404 }
    );
  }

  const [staffCtx, customerSession] = await Promise.all([
    getCurrentUserContext().catch(() => null),
    getCustomerSessionFromCookies().catch(() => null),
  ]);

  const isStaff = Boolean(
    staffCtx &&
      staffCtx.mode === "supabase" &&
      staffCtx.userId &&
      isStaffRole(staffCtx.role)
  );

  const orderPhoneLast10 = extractPhoneLast10(order.customer_phone);
  const isOwnerSession = Boolean(
    customerSession &&
      ((customerSession.userId &&
        order.user_id &&
        customerSession.userId === order.user_id) ||
        (orderPhoneLast10 && customerSession.last10 === orderPhoneLast10))
  );

  let isVerifiedByParam = false;
  if (verify) {
    const trimmedVerify = verify.trim();
    const orderPhoneDigits = (order.customer_phone ?? "").replace(/\D/g, "");
    const phoneLast4Match =
      /^\d{4}$/.test(trimmedVerify) &&
      orderPhoneDigits.length >= 4 &&
      orderPhoneDigits.slice(-4) === trimmedVerify;
    const emailMatch =
      Boolean(order.customer_email) &&
      trimmedVerify.toLowerCase() === order.customer_email.trim().toLowerCase();
    isVerifiedByParam = phoneLast4Match || emailMatch;
  }

  const hasCheckoutCookie = await verifyCheckoutOrderAccess({
    orderId: order.id,
    razorpayOrderId: order.razorpay_order_id ?? "",
    orderUserId: order.user_id,
    orderPhone: order.customer_phone,
  }).catch(() => false);

  if (!isStaff && !isOwnerSession && !isVerifiedByParam && !hasCheckoutCookie) {
    return NextResponse.json(
      {
        error: verify
          ? "Verification details do not match this order."
          : "Please verify the last 4 digits of your phone number or email address to track this order.",
        requiresVerification: true,
      },
      { status: 403 }
    );
  }

  const rawShipment = resolveShipmentRecord(
    order.shipment as Shipment | Shipment[] | null | undefined
  );
  const settings = await getSiteSettings().catch(() => null);
  const couriersConfig = settings?.store_config?.couriers ?? null;

  let enrichedShipment: Record<string, unknown> | null = null;

  if (rawShipment) {
    let tracking: TrackingResult | null = null;
    if (rawShipment.awb_code) {
      try {
        const adapter = getCourierAdapter(
          toCourierProvider(rawShipment.provider)
        );
        tracking = await adapter.getTracking(rawShipment.awb_code, {
          status: rawShipment.status,
          estimatedDelivery: rawShipment.estimated_delivery,
          courierName: rawShipment.courier_name,
          destinationCity: order.shipping_address?.city ?? null,
        });
      } catch {
        tracking = null;
      }
    }

    const status = tracking?.currentStatus ?? rawShipment.status;
    const awbCode = tracking?.awbCode ?? rawShipment.awb_code;
    const courierName = tracking?.courierName ?? rawShipment.courier_name;
    const trackingUrl = resolvePartnerTrackingUrl({
      provider: tracking?.provider ?? rawShipment.provider,
      couriersConfig,
      awbCode,
      orderNumber: order.order_number,
      existingTrackingUrl: tracking?.trackingUrl ?? rawShipment.tracking_url,
    });
    const estimatedDelivery =
      tracking?.estimatedDelivery ?? rawShipment.estimated_delivery;

    enrichedShipment = {
      provider: tracking?.provider ?? rawShipment.provider,
      shipmentId: rawShipment.shipment_id,
      awbCode,
      awb_code: awbCode,
      courierName,
      courier_name: courierName,
      trackingUrl,
      tracking_url: trackingUrl,
      status,
      statusLabel: tracking?.statusLabel ?? getShipmentStatusLabel(status),
      estimatedDelivery,
      estimated_delivery: estimatedDelivery,
      events: tracking?.events ?? [],
      demoMode: tracking?.demoMode ?? true,
      updatedAt: rawShipment.updated_at,
    };
  }

  const activePartnerProvider = normalizePartnerProvider(
    rawShipment?.provider && rawShipment.provider !== "manual"
      ? rawShipment.provider
      : couriersConfig?.primary_provider
  );
  const partnerTrackingUrl = resolvePartnerTrackingUrl({
    provider: activePartnerProvider,
    couriersConfig,
    awbCode: rawShipment?.awb_code ?? null,
    orderNumber: order.order_number,
    existingTrackingUrl:
      (enrichedShipment?.trackingUrl as string | null | undefined) ?? null,
  });

  // Strictly omit private COGS and street-level shipping address fields
  const sanitizedItems = (order.items ?? []).map((item) => ({
    id: item.id,
    productId: item.product_id,
    variantId: item.variant_id,
    title: item.title,
    colorName: item.color_name,
    sku: item.sku,
    quantity: item.quantity,
    unitPriceInr: item.unit_price_inr,
    fallPicoAdded: item.fall_pico_added,
    blouseStitchingAdded: item.blouse_stitching_added,
    customizationFeeInr: item.customization_fee_inr,
    lineTotalInr: item.line_total_inr,
    imageUrl: item.image_url,
  }));

  return NextResponse.json({
    orderNumber: order.order_number,
    invoiceNumber: getOrderInvoiceNumber(order.order_number),
    orderStatus: order.order_status,
    paymentStatus: order.payment_status,
    paymentMethod: order.payment_method,
    razorpayPaymentId: order.razorpay_payment_id ?? null,
    customerName: order.customer_name,
    city: order.shipping_address?.city ?? "",
    state: order.shipping_address?.state ?? "",
    pincode:
      isStaff || isOwnerSession || hasCheckoutCookie
        ? (order.shipping_address?.pincode ?? "")
        : "",
    shippingLine1:
      isStaff || isOwnerSession || hasCheckoutCookie
        ? (order.shipping_address?.line1 ?? "")
        : "",
    subtotalInr: order.subtotal_inr,
    customizationTotalInr: order.customization_total_inr ?? 0,
    discountInr: order.discount_inr ?? 0,
    couponCode: order.coupon_code ?? null,
    shippingFeeInr: order.shipping_fee_inr ?? 0,
    taxableValueInr: order.taxable_value_inr,
    cgstInr: order.cgst_inr ?? 0,
    sgstInr: order.sgst_inr ?? 0,
    igstInr: order.igst_inr ?? 0,
    totalInr: order.total_inr,
    createdAt: order.created_at,
    items: sanitizedItems,
    shipment: enrichedShipment,
    shippingPartner: {
      provider: activePartnerProvider,
      label: getShippingPartnerLabel(activePartnerProvider),
      trackingUrl: partnerTrackingUrl,
      hasAwb: Boolean(rawShipment?.awb_code),
    },
  });
}
