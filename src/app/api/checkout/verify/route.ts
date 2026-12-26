import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { verifyCheckoutOrderAccess } from "@/lib/auth/customer-session";
import { getDemoStoreMutable } from "@/lib/data/store";
import {
  decrementDemoStockAndCoupon,
  decrementSupabaseStockAndCoupon,
  recordDemoPurchaseAnalytics,
} from "@/lib/payments/fulfill-order";
import { ensureOrderInvoiceRecord } from "@/lib/invoicing/order-invoice";
import { verifyRazorpayPaymentSignature } from "@/lib/payments/razorpay";
import {
  formatZodError,
  VerifyCheckoutBodySchema,
} from "@/lib/security/validation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { AccountingLedgerEntry, Order } from "@/types/database";

function buildOrderLedgerRows(
  order: Order,
  nowIso: string,
  paymentMode: "razorpay" | "upi_direct" = "razorpay"
): Omit<AccountingLedgerEntry, "id" | "created_at">[] {
  const entryDate = nowIso.slice(0, 10);
  const state = order.shipping_address?.state?.trim() || "India";
  const isMH =
    state.toLowerCase() === "maharashtra" || state.toLowerCase() === "mh";
  const totalGst =
    (order.cgst_inr ?? 0) + (order.sgst_inr ?? 0) + (order.igst_inr ?? 0);

  const items = order.items ?? [];
  const itemSummary =
    items.length > 0
      ? items
          .map((item) =>
            item.quantity > 1 ? `${item.title} ×${item.quantity}` : item.title
          )
          .join(", ")
          .slice(0, 120)
      : "Couture Drape";

  const skuSummary =
    items.length > 0
      ? items.map((item) => item.sku).join(", ").slice(0, 120)
      : order.order_number;

  const totalCogs = items.reduce(
    (sum, item) => sum + Math.round((item.unit_cogs_inr ?? 0) * item.quantity),
    0
  );

  const isUpiDirect =
    paymentMode === "upi_direct" || order.payment_method === "upi_prepaid";

  // Razorpay MDR applies only to Razorpay gateway transactions; direct UPI P2P/QR carries ₹0 MDR
  const baseMdr = isUpiDirect ? 0 : Math.round(order.total_inr * 0.02);
  const mdrGst = isUpiDirect ? 0 : Math.round(baseMdr * 0.18);
  const totalGatewayFee = baseMdr + mdrGst;

  const rows: Omit<AccountingLedgerEntry, "id" | "created_at">[] = [
    {
      entry_date: entryDate,
      order_id: order.id,
      order_number: order.order_number,
      entry_type: "sale_revenue",
      category: isMH
        ? "Retail Sales (Intrastate MH)"
        : `Retail Sales (Interstate ${state})`,
      description: `Order ${order.order_number} — ${itemSummary}`,
      credit_inr: order.total_inr,
      debit_inr: 0,
      gst_component_inr: totalGst,
      payment_mode: isUpiDirect ? "upi" : "razorpay",
      reconciled: false,
    },
    {
      entry_date: entryDate,
      order_id: order.id,
      order_number: order.order_number,
      entry_type: "cogs_inventory",
      category: "Cost of Goods Sold",
      description: `Handloom weave cost — ${skuSummary}`,
      credit_inr: 0,
      debit_inr: totalCogs,
      gst_component_inr: 0,
      payment_mode: "internal",
      reconciled: false,
    },
  ];

  if (!isUpiDirect && totalGatewayFee > 0) {
    rows.splice(1, 0, {
      entry_date: entryDate,
      order_id: order.id,
      order_number: order.order_number,
      entry_type: "payment_gateway_fee",
      category: "Razorpay MDR (2% + GST)",
      description: `Gateway settlement fee on ${order.order_number}`,
      credit_inr: 0,
      debit_inr: totalGatewayFee,
      gst_component_inr: mdrGst,
      payment_mode: "razorpay",
      reconciled: false,
    });
  }

  return rows;
}

export async function POST(request: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { verified: false, error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const parsed = VerifyCheckoutBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { verified: false, error: formatZodError(parsed.error) },
      { status: 400 }
    );
  }

  if (!isSupabaseConfigured() && process.env.REQUIRE_LIVE_DB === "true") {
    return NextResponse.json(
      { verified: false, error: "Store database is not configured." },
      { status: 503 }
    );
  }

  const {
    orderId,
    paymentMode: requestedPaymentMode,
    razorpay_order_id: razorpayOrderId,
    razorpay_payment_id: rawPaymentId,
    razorpay_signature: rawSignature,
    upi_utr: rawUpiUtr,
    demoBypass: rawDemoBypass,
  } = parsed.data;

  const demoBypass = rawDemoBypass === true;
  const isUpiDirectMode = requestedPaymentMode === "upi_direct";
  const cleanedUpiUtr = rawUpiUtr?.trim().toUpperCase() ?? "";
  const effectivePaymentId = isUpiDirectMode
    ? `UPI-UTR-${cleanedUpiUtr}`
    : (rawPaymentId ?? "");
  const razorpaySignature = isUpiDirectMode ? "upi_direct" : (rawSignature ?? "");

  if (demoBypass) {
    return NextResponse.json(
      {
        verified: false,
        error: "Demo payment bypass is disabled on this live site.",
      },
      { status: 403 }
    );
  } else if (isUpiDirectMode) {
    if (!cleanedUpiUtr) {
      return NextResponse.json(
        {
          verified: false,
          error: "UPI Transaction / UTR Reference ID is required.",
        },
        { status: 400 }
      );
    }
  } else {
    if (!effectivePaymentId || !razorpaySignature) {
      return NextResponse.json(
        {
          verified: false,
          error: "razorpay_payment_id and razorpay_signature are required.",
        },
        { status: 400 }
      );
    }

    const isValid = verifyRazorpayPaymentSignature({
      razorpay_order_id: razorpayOrderId,
      razorpay_payment_id: effectivePaymentId,
      razorpay_signature: razorpaySignature,
    });

    if (!isValid) {
      return NextResponse.json(
        { verified: false, error: "Invalid Razorpay payment signature." },
        { status: 400 }
      );
    }
  }

  const nowIso = new Date().toISOString();

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json(
        { verified: false, error: "Supabase admin client not configured." },
        { status: 500 }
      );
    }

    const { data: orderData, error: fetchError } = await admin
      .from("orders")
      .select("*, items:order_items(*)")
      .eq("id", orderId)
      .maybeSingle();

    if (fetchError) {
      console.error("[checkout/verify] Order lookup failed:", fetchError);
      return NextResponse.json(
        { verified: false, error: "Unable to look up order." },
        { status: 500 }
      );
    }

    const order = orderData as Order | null;
    if (!order) {
      return NextResponse.json(
        { verified: false, error: "Order not found." },
        { status: 404 }
      );
    }

    if (isUpiDirectMode && order.payment_method !== "upi_prepaid") {
      return NextResponse.json(
        { verified: false, error: "Order was not created for UPI Direct payment." },
        { status: 400 }
      );
    }

    if (
      !isUpiDirectMode &&
      order.razorpay_order_id &&
      order.razorpay_order_id !== razorpayOrderId
    ) {
      return NextResponse.json(
        { verified: false, error: "Razorpay order ID mismatch." },
        { status: 400 }
      );
    }

    const hasAccess = await verifyCheckoutOrderAccess({
      orderId: order.id,
      razorpayOrderId: isUpiDirectMode ? "" : razorpayOrderId,
      orderUserId: order.user_id,
      orderPhone: order.customer_phone,
    });
    if (!hasAccess) {
      return NextResponse.json(
        { verified: false, error: "Unauthorized to verify this order." },
        { status: 403 }
      );
    }

    // Idempotent return if already captured & confirmed
    if (
      order.payment_status === "captured" &&
      ["confirmed", "packed", "shipped", "delivered"].includes(
        order.order_status
      )
    ) {
      return NextResponse.json({
        verified: true,
        orderNumber: order.order_number,
        orderId: order.id,
        paymentStatus: "captured",
        orderStatus: order.order_status,
      });
    }

    // Transition: pending -> paid -> confirmed
    const { data: claimedOrder, error: paidError } = await admin
      .from("orders")
      .update({
        payment_status: "captured",
        order_status: "paid",
        razorpay_payment_id: effectivePaymentId,
        razorpay_signature: demoBypass ? "demo_bypass" : razorpaySignature,
      })
      .eq("id", order.id)
      .neq("payment_status", "captured")
      .select("id")
      .maybeSingle();

    if (paidError) {
      console.error("[checkout/verify] Payment update failed:", paidError);
      return NextResponse.json(
        { verified: false, error: "Failed to update payment status." },
        { status: 500 }
      );
    }

    const { error: confirmError } = await admin
      .from("orders")
      .update({ order_status: "confirmed" })
      .eq("id", order.id)
      .in("order_status", ["pending", "paid"]);

    if (confirmError) {
      console.error("[checkout/verify] Confirm update failed:", confirmError);
      return NextResponse.json(
        { verified: false, error: "Failed to confirm order." },
        { status: 500 }
      );
    }

    // Only decrement stock and increment coupon once (when this request transitioned payment_status)
    if (claimedOrder) {
      await decrementSupabaseStockAndCoupon(
        admin,
        (order.items ?? []).map((item) => ({
          productId: item.product_id,
          variantId: item.variant_id,
          quantity: item.quantity,
        })),
        order.coupon_code
      );
    }

    // Idempotent ledger + analytics posting
    const { data: existingLedger } = await admin
      .from("accounting_ledger")
      .select("id")
      .eq("order_id", order.id)
      .eq("entry_type", "sale_revenue")
      .limit(1);

    if (!existingLedger || existingLedger.length === 0) {
      const entries = buildOrderLedgerRows(
        order,
        nowIso,
        isUpiDirectMode ? "upi_direct" : "razorpay"
      );
      await admin.from("accounting_ledger").insert(entries);

      const { data: checkoutEvt } = await admin
        .from("analytics_events")
        .select(
          "session_id, utm_source, utm_medium, utm_campaign, click_id, referrer, metadata"
        )
        .eq("event_type", "begin_checkout")
        .contains("metadata", { order_number: order.order_number })
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      const checkoutMeta =
        (checkoutEvt?.metadata as Record<string, string | number | boolean> | null) ??
        {};

      await admin.from("analytics_events").insert({
        event_type: "purchase",
        product_id: order.items?.[0]?.product_id ?? null,
        collection_slug: null,
        session_id:
          (checkoutEvt?.session_id as string | undefined) ||
          `sess_${order.order_number}`,
        revenue_inr: order.total_inr,
        utm_source: (checkoutEvt?.utm_source as string | undefined) || "direct",
        utm_medium: (checkoutEvt?.utm_medium as string | undefined) || "none",
        utm_campaign: (checkoutEvt?.utm_campaign as string | undefined) || null,
        click_id: (checkoutEvt?.click_id as string | undefined) || null,
        referrer: (checkoutEvt?.referrer as string | undefined) || null,
        metadata: {
          order_number: order.order_number,
          item_count: order.items?.length ?? 0,
          payment_mode: isUpiDirectMode ? "upi_direct" : "razorpay",
          ...(checkoutMeta.visitor_id
            ? { visitor_id: checkoutMeta.visitor_id }
            : {}),
          ...(checkoutMeta.device_type
            ? { device_type: checkoutMeta.device_type }
            : {}),
        },
      });
    }

    await ensureOrderInvoiceRecord({
      order: {
        ...order,
        payment_status: "captured",
        order_status: "confirmed",
        razorpay_payment_id: effectivePaymentId,
      },
      triggerStatus: "confirmed",
      adminClient: admin,
    });

    return NextResponse.json({
      verified: true,
      orderNumber: order.order_number,
      orderId: order.id,
      paymentStatus: "captured",
      orderStatus: "confirmed",
    });
  }

  // Demo Store mode
  const demoStore = getDemoStoreMutable();
  const order = demoStore.orders.find((o) => o.id === orderId);

  if (!order) {
    return NextResponse.json(
      { verified: false, error: "Order not found." },
      { status: 404 }
    );
  }

  if (isUpiDirectMode && order.payment_method !== "upi_prepaid") {
    return NextResponse.json(
      { verified: false, error: "Order was not created for UPI Direct payment." },
      { status: 400 }
    );
  }

  if (
    !isUpiDirectMode &&
    order.razorpay_order_id &&
    order.razorpay_order_id !== razorpayOrderId
  ) {
    return NextResponse.json(
      { verified: false, error: "Razorpay order ID mismatch." },
      { status: 400 }
    );
  }

  const hasAccess = await verifyCheckoutOrderAccess({
    orderId: order.id,
    razorpayOrderId: isUpiDirectMode ? "" : razorpayOrderId,
    orderUserId: order.user_id,
    orderPhone: order.customer_phone,
  });
  if (!hasAccess) {
    return NextResponse.json(
      { verified: false, error: "Unauthorized to verify this order." },
      { status: 403 }
    );
  }

  if (
    order.payment_status === "captured" &&
    ["confirmed", "packed", "shipped", "delivered"].includes(order.order_status)
  ) {
    return NextResponse.json({
      verified: true,
      orderNumber: order.order_number,
      orderId: order.id,
      paymentStatus: "captured",
      orderStatus: order.order_status,
    });
  }

  order.payment_status = "captured";
  order.order_status = "paid";
  order.razorpay_payment_id = effectivePaymentId;
  order.order_status = "confirmed";
  order.updated_at = nowIso;

  // Decrement stock and increment coupon usage in demoStore
  decrementDemoStockAndCoupon(order.items, order.coupon_code);

  const hasRevenueLedger = demoStore.ledger.some(
    (entry) =>
      entry.order_id === order.id && entry.entry_type === "sale_revenue"
  );

  if (!hasRevenueLedger) {
    const entries: AccountingLedgerEntry[] = buildOrderLedgerRows(
      order,
      nowIso,
      isUpiDirectMode ? "upi_direct" : "razorpay"
    ).map((row) => ({
      ...row,
      id: randomUUID(),
      created_at: nowIso,
    }));
    demoStore.ledger.unshift(...entries);

    recordDemoPurchaseAnalytics({
      orderNumber: order.order_number,
      firstProductId: order.items[0]?.product_id ?? null,
      itemCount: order.items.length,
      totalInr: order.total_inr,
      paymentMode: isUpiDirectMode ? "upi_direct" : "razorpay",
      nowIso,
    });
  }

  await ensureOrderInvoiceRecord({
    order,
    triggerStatus: "confirmed",
  });

  return NextResponse.json({
    verified: true,
    orderNumber: order.order_number,
    orderId: order.id,
    paymentStatus: "captured",
    orderStatus: "confirmed",
  });
}
