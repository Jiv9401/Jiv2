import { randomBytes, randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  createCheckoutOrderCookie,
  extractPhoneLast10,
  getCustomerSessionFromCookies,
} from "@/lib/auth/customer-session";
import { mergeStoreConfigDefaults } from "@/data/seed";
import {
  getBlockedNumbers,
  getDemoStoreMutable,
  getSiteSettings,
} from "@/lib/data/store";
import { ensureOrderInvoiceRecord } from "@/lib/invoicing/order-invoice";
import {
  decrementDemoStockAndCoupon,
  decrementSupabaseStockAndCoupon,
  recordDemoPurchaseAnalytics,
} from "@/lib/payments/fulfill-order";
import {
  calculateOrderTotals,
  type CheckoutLineInput,
} from "@/lib/payments/pricing";
import {
  createRazorpayOrder,
  getRazorpayPublicKey,
  isRazorpayConfigured,
} from "@/lib/payments/razorpay";
import { isValidUuid } from "@/lib/security/sanitize";
import {
  CreateOrderBodySchema,
  formatZodError,
} from "@/lib/security/validation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Order, OrderItem, ShippingAddress } from "@/types/database";

function generateOrderNumber(): string {
  const year = new Date().getFullYear();
  const timePart = Date.now().toString().slice(-4);
  const randPart = randomBytes(1).toString("hex").toUpperCase();
  return `JIV-${year}-${timePart}${randPart}`;
}

export async function POST(request: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const parsed = CreateOrderBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: formatZodError(parsed.error) },
      { status: 400 }
    );
  }

  if (!isSupabaseConfigured() && process.env.REQUIRE_LIVE_DB === "true") {
    return NextResponse.json(
      { error: "Store database is not configured." },
      { status: 503 }
    );
  }

  const {
    items,
    shippingAddress,
    couponCode,
    paymentMethod,
    analyticsAttribution,
  } = parsed.data;

  const normalizedItems: CheckoutLineInput[] = items.map((item) => ({
    productId: item.productId,
    variantId: item.variantId,
    quantity: item.quantity,
    fallPicoAdded: item.fallPicoAdded,
    blouseStitchingAdded: item.blouseStitchingAdded,
  }));

  const address: ShippingAddress = {
    full_name: shippingAddress.full_name,
    email: shippingAddress.email,
    phone: shippingAddress.phone,
    line1: shippingAddress.line1,
    ...(shippingAddress.line2 ? { line2: shippingAddress.line2 } : {}),
    city: shippingAddress.city,
    state: shippingAddress.state,
    pincode: shippingAddress.pincode,
    country: shippingAddress.country,
  };

  const customerPhoneLast10 = extractPhoneLast10(address.phone);
  if (customerPhoneLast10) {
    const blockedNumbers = await getBlockedNumbers();
    const isBlocked = blockedNumbers.some(
      (b) => extractPhoneLast10(b.phone) === customerPhoneLast10
    );
    if (isBlocked) {
      return NextResponse.json(
        {
          error:
            "Orders cannot be placed with this phone number. Please contact JIV FASHION concierge for assistance.",
        },
        { status: 403 }
      );
    }
  }

  const resolvedPaymentMethod = paymentMethod ?? "razorpay";

  let breakdown;
  try {
    breakdown = await calculateOrderTotals(
      normalizedItems,
      address.state,
      couponCode ?? null,
      resolvedPaymentMethod
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to compute order totals.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  if (breakdown.amountPaise < 100) {
    return NextResponse.json(
      {
        error:
          "Payable order total must be at least ₹1 (100 paise) after discounts.",
      },
      { status: 400 }
    );
  }

  const settings = await getSiteSettings();
  const paymentsCfg = mergeStoreConfigDefaults(settings.store_config).payments;
  const configuredUpiId = (
    paymentsCfg.upi_id || "gevariya19-7@okhdfcbank"
  ).trim();
  const configuredUpiPayeeName = (
    paymentsCfg.upi_payee_name || "Sanjay Gevariya"
  ).trim();
  const configuredUpiQrUrl = (
    paymentsCfg.upi_qr_image_url || "/images/upi-qr-sanjay-gevariya.jpg"
  ).trim();

  const isCodOrder = resolvedPaymentMethod === "cod";
  const isUpiDirectOrder =
    resolvedPaymentMethod === "upi_prepaid" && configuredUpiId.length > 0;

  const orderNumber = generateOrderNumber();
  const resolvedSessionId =
    analyticsAttribution?.sessionId?.trim() || `sess_${orderNumber}`;
  const resolvedUtmSource = analyticsAttribution?.utmSource?.trim() || "direct";
  const resolvedUtmMedium = analyticsAttribution?.utmMedium?.trim() || "none";
  const resolvedUtmCampaign = analyticsAttribution?.utmCampaign?.trim() || null;
  const resolvedClickId = analyticsAttribution?.clickId?.trim() || null;
  const resolvedReferrer = analyticsAttribution?.referrer?.trim() || null;
  const analyticsMetaBase: Record<string, string | number | boolean> = {
    order_number: orderNumber,
    item_count: items.length,
    payment_mode: isUpiDirectOrder ? "upi_direct" : resolvedPaymentMethod,
    ...(analyticsAttribution?.visitorId
      ? { visitor_id: analyticsAttribution.visitorId }
      : {}),
    ...(analyticsAttribution?.deviceType
      ? { device_type: analyticsAttribution.deviceType }
      : {}),
    ...(typeof analyticsAttribution?.isReturning === "boolean"
      ? { is_returning: analyticsAttribution.isReturning }
      : {}),
  };

  let rzpOrder: { id: string } | null = null;
  if (!isCodOrder && !isUpiDirectOrder) {
    try {
      rzpOrder = await createRazorpayOrder(breakdown.amountPaise, orderNumber, {
        order_number: orderNumber,
        customer_email: address.email,
        shipping_state: address.state,
      });
    } catch (err) {
      console.error("[create-order] Razorpay order creation failed:", err);
      return NextResponse.json(
        { error: "Unable to initiate payment order. Please try again." },
        { status: 502 }
      );
    }
  }

  const razorpayOrderIdForDb = rzpOrder?.id ?? null;
  const checkoutCookieRefId =
    rzpOrder?.id ??
    (isUpiDirectOrder ? `UPI-${orderNumber}` : `COD-${orderNumber}`);

  const nowIso = new Date().toISOString();
  const customerSession = await getCustomerSessionFromCookies().catch(
    () => null
  );
  const sessionUserId =
    customerSession?.userId && isValidUuid(customerSession.userId)
      ? customerSession.userId.trim()
      : null;

  const codConfirmationStatus = isCodOrder ? "pending" : null;
  const initialOrderStatus = isCodOrder ? "confirmed" : "pending";

  let orderId: string;
  let resolvedOrderUserId: string | null = sessionUserId;

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json(
        { error: "Supabase admin client not configured." },
        { status: 500 }
      );
    }

    let supabaseUserId: string | null = null;
    try {
      const supabase = await createSupabaseServerClient();
      if (supabase) {
        const { data } = await supabase.auth.getUser();
        supabaseUserId = data.user?.id ?? null;
      }
    } catch {
      supabaseUserId = null;
    }

    resolvedOrderUserId =
      supabaseUserId && isValidUuid(supabaseUserId)
        ? supabaseUserId.trim()
        : sessionUserId;

    const { data: insertedOrder, error: orderError } = await admin
      .from("orders")
      .insert({
        order_number: orderNumber,
        user_id: resolvedOrderUserId,
        customer_name: address.full_name,
        customer_email: address.email,
        customer_phone: address.phone,
        shipping_address: address,
        subtotal_inr: breakdown.subtotalInr,
        customization_total_inr: breakdown.customizationTotalInr,
        discount_inr: breakdown.discountInr,
        coupon_code: breakdown.appliedCouponCode,
        shipping_fee_inr: breakdown.shippingFeeInr,
        taxable_value_inr: breakdown.taxableValueInr,
        cgst_inr: breakdown.cgstInr,
        sgst_inr: breakdown.sgstInr,
        igst_inr: breakdown.igstInr,
        total_inr: breakdown.totalInr,
        razorpay_order_id: razorpayOrderIdForDb,
        razorpay_payment_id: null,
        payment_method: resolvedPaymentMethod,
        cod_confirmation_status: codConfirmationStatus,
        payment_status: "pending",
        order_status: initialOrderStatus,
      })
      .select("id")
      .single();

    if (orderError || !insertedOrder) {
      console.error("[create-order] Failed to insert order:", orderError);
      return NextResponse.json(
        { error: "Failed to create order record." },
        { status: 500 }
      );
    }

    orderId = insertedOrder.id as string;

    const itemRows = breakdown.items.map((line) => ({
      order_id: orderId,
      product_id: line.productId,
      variant_id: line.variantId,
      title: line.title,
      color_name: line.colorName,
      sku: line.sku,
      quantity: line.quantity,
      unit_price_inr: line.unitPriceInr,
      unit_cogs_inr: line.unitCogsInr,
      fall_pico_added: line.fallPicoAdded,
      blouse_stitching_added: line.blouseStitchingAdded,
      customization_fee_inr: line.customizationFeeInr,
      gst_rate_percent: line.gstRatePercent,
      line_total_inr: line.lineTotalInr,
      image_url: line.imageUrl,
    }));

    const { error: itemsError } = await admin
      .from("order_items")
      .insert(itemRows);

    if (itemsError) {
      console.error("[create-order] Failed to insert order items:", itemsError);
      await admin.from("orders").delete().eq("id", orderId);
      return NextResponse.json(
        { error: "Failed to persist order items." },
        { status: 500 }
      );
    }

    const firstDbProductId =
      breakdown.items[0]?.productId && isValidUuid(breakdown.items[0].productId)
        ? breakdown.items[0].productId
        : null;

    await admin.from("analytics_events").insert({
      event_type: "begin_checkout",
      product_id: firstDbProductId,
      collection_slug: null,
      session_id: resolvedSessionId,
      revenue_inr: breakdown.totalInr,
      utm_source: resolvedUtmSource,
      utm_medium: resolvedUtmMedium,
      utm_campaign: resolvedUtmCampaign,
      click_id: resolvedClickId,
      referrer: resolvedReferrer,
      metadata: {
        ...analyticsMetaBase,
        path: "/checkout",
      },
    });

    if (isCodOrder) {
      await decrementSupabaseStockAndCoupon(
        admin,
        breakdown.items.map((line) => ({
          productId: line.productId,
          variantId: line.variantId,
          quantity: line.quantity,
        })),
        breakdown.appliedCouponCode
      );

      await admin.from("analytics_events").insert({
        event_type: "purchase",
        product_id: firstDbProductId,
        collection_slug: null,
        session_id: resolvedSessionId,
        revenue_inr: breakdown.totalInr,
        utm_source: resolvedUtmSource,
        utm_medium: resolvedUtmMedium,
        utm_campaign: resolvedUtmCampaign,
        click_id: resolvedClickId,
        referrer: resolvedReferrer,
        metadata: {
          ...analyticsMetaBase,
          payment_mode: "cod",
        },
      });

      if (initialOrderStatus === "confirmed") {
        const codOrderRecord: Order = {
          id: orderId,
          order_number: orderNumber,
          user_id: resolvedOrderUserId,
          customer_name: address.full_name,
          customer_email: address.email,
          customer_phone: address.phone,
          shipping_address: address,
          subtotal_inr: breakdown.subtotalInr,
          customization_total_inr: breakdown.customizationTotalInr,
          discount_inr: breakdown.discountInr,
          coupon_code: breakdown.appliedCouponCode,
          shipping_fee_inr: breakdown.shippingFeeInr,
          taxable_value_inr: breakdown.taxableValueInr,
          cgst_inr: breakdown.cgstInr,
          sgst_inr: breakdown.sgstInr,
          igst_inr: breakdown.igstInr,
          total_inr: breakdown.totalInr,
          razorpay_order_id: razorpayOrderIdForDb,
          razorpay_payment_id: null,
          payment_method: resolvedPaymentMethod,
          cod_confirmation_status: codConfirmationStatus,
          payment_status: "pending",
          order_status: initialOrderStatus,
          items: itemRows.map((row, idx) => ({
            ...row,
            id: `item-${idx + 1}`,
          })),
          shipment: null,
          created_at: nowIso,
          updated_at: nowIso,
        };
        await ensureOrderInvoiceRecord({
          order: codOrderRecord,
          triggerStatus: initialOrderStatus,
          adminClient: admin,
        });
      }
    }
  } else {
    orderId = randomUUID();
    const demoItems: OrderItem[] = breakdown.items.map((line) => ({
      id: randomUUID(),
      order_id: orderId,
      product_id: line.productId,
      variant_id: line.variantId,
      title: line.title,
      color_name: line.colorName,
      sku: line.sku,
      quantity: line.quantity,
      unit_price_inr: line.unitPriceInr,
      unit_cogs_inr: line.unitCogsInr,
      fall_pico_added: line.fallPicoAdded,
      blouse_stitching_added: line.blouseStitchingAdded,
      customization_fee_inr: line.customizationFeeInr,
      gst_rate_percent: line.gstRatePercent,
      line_total_inr: line.lineTotalInr,
      image_url: line.imageUrl,
    }));

    const newOrder: Order = {
      id: orderId,
      order_number: orderNumber,
      user_id: resolvedOrderUserId,
      customer_name: address.full_name,
      customer_email: address.email,
      customer_phone: address.phone,
      shipping_address: address,
      subtotal_inr: breakdown.subtotalInr,
      customization_total_inr: breakdown.customizationTotalInr,
      discount_inr: breakdown.discountInr,
      coupon_code: breakdown.appliedCouponCode,
      shipping_fee_inr: breakdown.shippingFeeInr,
      taxable_value_inr: breakdown.taxableValueInr,
      cgst_inr: breakdown.cgstInr,
      sgst_inr: breakdown.sgstInr,
      igst_inr: breakdown.igstInr,
      total_inr: breakdown.totalInr,
      razorpay_order_id: razorpayOrderIdForDb,
      razorpay_payment_id: null,
      payment_method: resolvedPaymentMethod,
      cod_confirmation_status: codConfirmationStatus,
      payment_status: "pending",
      order_status: initialOrderStatus,
      items: demoItems,
      shipment: null,
      created_at: nowIso,
      updated_at: nowIso,
    };

    getDemoStoreMutable().orders.unshift(newOrder);

    if (isCodOrder) {
      decrementDemoStockAndCoupon(demoItems, breakdown.appliedCouponCode);
      recordDemoPurchaseAnalytics({
        orderNumber,
        firstProductId: demoItems[0]?.product_id ?? null,
        itemCount: demoItems.length,
        totalInr: breakdown.totalInr,
        paymentMode: "cod",
        nowIso,
      });
      if (initialOrderStatus === "confirmed") {
        await ensureOrderInvoiceRecord({
          order: newOrder,
          triggerStatus: initialOrderStatus,
        });
      }
    }
  }

  await createCheckoutOrderCookie({
    orderId,
    razorpayOrderId: checkoutCookieRefId,
    userId: resolvedOrderUserId,
    phoneLast10: customerPhoneLast10 || null,
  });

  const upiPayment = isUpiDirectOrder
    ? {
        upiId: configuredUpiId,
        payeeName: configuredUpiPayeeName,
        qrImageUrl: configuredUpiQrUrl,
        amountInr: breakdown.totalInr,
        upiUri: `upi://pay?pa=${encodeURIComponent(
          configuredUpiId
        )}&pn=${encodeURIComponent(
          configuredUpiPayeeName
        )}&am=${Number(breakdown.totalInr).toFixed(
          2
        )}&cu=INR&tr=${encodeURIComponent(orderNumber)}&tn=${encodeURIComponent(
          `JIV FASHION Order ${orderNumber}`
        )}`,
      }
    : null;

  // Strip private unitCogsInr from public checkout response breakdown
  const publicBreakdown = {
    ...breakdown,
    items: breakdown.items.map((line) => ({
      productId: line.productId,
      variantId: line.variantId,
      title: line.title,
      colorName: line.colorName,
      sku: line.sku,
      quantity: line.quantity,
      unitPriceInr: line.unitPriceInr,
      fallPicoAdded: line.fallPicoAdded,
      blouseStitchingAdded: line.blouseStitchingAdded,
      customizationFeeInr: line.customizationFeeInr,
      gstRatePercent: line.gstRatePercent,
      lineTotalInr: line.lineTotalInr,
      imageUrl: line.imageUrl,
      stockQty: line.stockQty,
    })),
  };

  return NextResponse.json({
    orderId,
    orderNumber,
    razorpayOrderId: razorpayOrderIdForDb ?? "",
    amountPaise: breakdown.amountPaise,
    currency: "INR" as const,
    keyId: isCodOrder || isUpiDirectOrder ? null : getRazorpayPublicKey(),
    demoMode: !isRazorpayConfigured(),
    paymentMethod: resolvedPaymentMethod,
    paymentStatus: "pending" as const,
    orderStatus: initialOrderStatus,
    upiPayment,
    breakdown: publicBreakdown,
  });
}
