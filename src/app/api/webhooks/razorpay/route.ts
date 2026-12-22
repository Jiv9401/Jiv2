import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getDemoStoreMutable } from "@/lib/data/store";
import { ensureOrderInvoiceRecord } from "@/lib/invoicing/order-invoice";
import { verifyRazorpayWebhookSignature } from "@/lib/payments/razorpay";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isDemoModeAllowed, isSupabaseConfigured } from "@/lib/supabase/config";
import type { AccountingLedgerEntry, AnalyticsEvent, Order } from "@/types/database";

interface RazorpayWebhookPayload {
  event?: string;
  payload?: {
    payment?: {
      entity?: {
        id?: string;
        order_id?: string;
        amount?: number;
        status?: string;
      };
    };
    refund?: {
      entity?: {
        id?: string;
        payment_id?: string;
        amount?: number;
        status?: string;
      };
    };
  };
}

function buildSaleLedgerRows(
  order: Order,
  nowIso: string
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
      ? items.map((i) => i.title).join(", ").slice(0, 120)
      : "Couture Drape";
  const skuSummary =
    items.length > 0
      ? items.map((i) => i.sku).join(", ").slice(0, 120)
      : order.order_number;

  const totalCogs = items.reduce(
    (sum, item) => sum + Math.round((item.unit_cogs_inr ?? 0) * item.quantity),
    0
  );

  const baseMdr = Math.round(order.total_inr * 0.02);
  const mdrGst = Math.round(baseMdr * 0.18);

  return [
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
      payment_mode: "razorpay",
      reconciled: true,
    },
    {
      entry_date: entryDate,
      order_id: order.id,
      order_number: order.order_number,
      entry_type: "payment_gateway_fee",
      category: "Razorpay MDR (2% + GST)",
      description: `Gateway settlement fee on ${order.order_number}`,
      credit_inr: 0,
      debit_inr: baseMdr + mdrGst,
      gst_component_inr: mdrGst,
      payment_mode: "razorpay",
      reconciled: true,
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
      reconciled: true,
    },
  ];
}

function buildRefundLedgerRow(
  order: Order,
  refundAmountInr: number,
  refundId: string | undefined,
  nowIso: string
): Omit<AccountingLedgerEntry, "id" | "created_at"> {
  const totalOrderGst =
    (order.cgst_inr ?? 0) + (order.sgst_inr ?? 0) + (order.igst_inr ?? 0);
  const ratio =
    order.total_inr > 0
      ? Math.min(1, refundAmountInr / order.total_inr)
      : 1;

  return {
    entry_date: nowIso.slice(0, 10),
    order_id: order.id,
    order_number: order.order_number,
    entry_type: "refund_outflow",
    category: "Customer Refund (Razorpay)",
    description: `Refund processed for ${order.order_number}${
      refundId ? ` (${refundId})` : ""
    }`,
    credit_inr: 0,
    debit_inr: refundAmountInr,
    gst_component_inr: Math.round(totalOrderGst * ratio),
    payment_mode: "razorpay",
    reconciled: true,
  };
}

export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const signatureHeader = request.headers.get("x-razorpay-signature") ?? "";

  if (!verifyRazorpayWebhookSignature(rawBody, signatureHeader)) {
    return NextResponse.json(
      { error: "Invalid Razorpay webhook signature." },
      { status: 400 }
    );
  }

  let webhook: RazorpayWebhookPayload;
  try {
    webhook = JSON.parse(rawBody) as RazorpayWebhookPayload;
  } catch {
    return NextResponse.json(
      { error: "Malformed JSON webhook body." },
      { status: 400 }
    );
  }

  const event = webhook.event ?? "";
  const paymentEntity = webhook.payload?.payment?.entity;
  const refundEntity = webhook.payload?.refund?.entity;
  const nowIso = new Date().toISOString();

  if (
    event !== "payment.captured" &&
    event !== "payment.failed" &&
    event !== "refund.processed"
  ) {
    return NextResponse.json({ received: true, ignored: event || "unknown" });
  }

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json(
        { error: "Supabase admin client not configured." },
        { status: 500 }
      );
    }

    let order: Order | null = null;
    if (paymentEntity?.order_id) {
      const { data } = await admin
        .from("orders")
        .select("*, items:order_items(*)")
        .eq("razorpay_order_id", paymentEntity.order_id)
        .maybeSingle();
      order = (data as Order | null) ?? null;
    }

    if (!order && (refundEntity?.payment_id || paymentEntity?.id)) {
      const payId = refundEntity?.payment_id ?? paymentEntity?.id ?? "";
      const { data } = await admin
        .from("orders")
        .select("*, items:order_items(*)")
        .eq("razorpay_payment_id", payId)
        .maybeSingle();
      order = (data as Order | null) ?? null;
    }

    if (!order) {
      return NextResponse.json({
        received: true,
        event,
        ignored: "order_not_found",
      });
    }

    if (event === "payment.captured") {
      if (order.payment_status === "refunded") {
        return NextResponse.json({
          received: true,
          event,
          orderId: order.id,
          idempotent: true,
        });
      }

      if (
        order.payment_status !== "captured" ||
        order.order_status === "pending" ||
        order.order_status === "paid"
      ) {
        const nextStatus =
          order.order_status === "pending" || order.order_status === "paid"
            ? "confirmed"
            : order.order_status;

        await admin
          .from("orders")
          .update({
            payment_status: "captured",
            order_status: nextStatus,
            razorpay_payment_id:
              paymentEntity?.id ?? order.razorpay_payment_id,
          })
          .eq("id", order.id);
      }

      const { data: existingLedger } = await admin
        .from("accounting_ledger")
        .select("id")
        .eq("order_id", order.id)
        .eq("entry_type", "sale_revenue")
        .limit(1);

      if (!existingLedger || existingLedger.length === 0) {
        for (const item of order.items ?? []) {
          if (!item.variant_id) continue;
          const { data: decremented, error: rpcError } = await admin.rpc(
            "decrement_variant_stock",
            {
              p_variant_id: item.variant_id,
              p_qty: item.quantity,
            }
          );

          if (rpcError || decremented === false) {
            const { data: variantRow } = await admin
              .from("product_variants")
              .select("stock_qty")
              .eq("id", item.variant_id)
              .maybeSingle();

            if (variantRow && typeof variantRow.stock_qty === "number") {
              await admin
                .from("product_variants")
                .update({
                  stock_qty: Math.max(0, variantRow.stock_qty - item.quantity),
                })
                .eq("id", item.variant_id);
            }
          }
        }

        const entries = buildSaleLedgerRows(order, nowIso);
        await admin.from("accounting_ledger").insert(entries);

        await admin.from("analytics_events").insert({
          event_type: "purchase",
          product_id: order.items?.[0]?.product_id ?? null,
          collection_slug: null,
          session_id: `sess_${order.order_number}`,
          revenue_inr: order.total_inr,
          metadata: {
            order_number: order.order_number,
            source: "razorpay_webhook",
          },
        });
      } else {
        await admin
          .from("accounting_ledger")
          .update({ reconciled: true })
          .eq("order_id", order.id)
          .in("entry_type", ["sale_revenue", "payment_gateway_fee"]);
      }

      const finalStatus =
        order.order_status === "pending" || order.order_status === "paid"
          ? "confirmed"
          : order.order_status;
      await ensureOrderInvoiceRecord({
        order: {
          ...order,
          payment_status: "captured",
          order_status: finalStatus,
          razorpay_payment_id: paymentEntity?.id ?? order.razorpay_payment_id,
        },
        triggerStatus: finalStatus,
        adminClient: admin,
      });

      return NextResponse.json({ received: true, event, orderId: order.id });
    }

    if (event === "payment.failed") {
      if (order.payment_status === "pending") {
        await admin
          .from("orders")
          .update({
            payment_status: "failed",
            razorpay_payment_id:
              paymentEntity?.id ?? order.razorpay_payment_id,
          })
          .eq("id", order.id);
      }

      const finalStatus =
        order.order_status === "pending" || order.order_status === "paid"
          ? "confirmed"
          : order.order_status;
      await ensureOrderInvoiceRecord({
        order: {
          ...order,
          payment_status: "captured",
          order_status: finalStatus,
          razorpay_payment_id: paymentEntity?.id ?? order.razorpay_payment_id,
        },
        triggerStatus: finalStatus,
        adminClient: admin,
      });

      return NextResponse.json({ received: true, event, orderId: order.id });
    }

    if (event === "refund.processed") {
      const orderTotalPaise = Math.round(order.total_inr * 100);
      const refundPaise =
        typeof refundEntity?.amount === "number" &&
        Number.isFinite(refundEntity.amount) &&
        refundEntity.amount > 0
          ? Math.round(refundEntity.amount)
          : orderTotalPaise;
      const refundAmountInr = Math.round(refundPaise / 100);
      const isFullRefund = refundPaise >= orderTotalPaise;

      if (
        isFullRefund &&
        (order.payment_status !== "refunded" ||
          order.order_status !== "refunded")
      ) {
        await admin
          .from("orders")
          .update({
            payment_status: "refunded",
            order_status: "refunded",
          })
          .eq("id", order.id);
      }

      const { data: existingRefundLedger } = await admin
        .from("accounting_ledger")
        .select("id, description")
        .eq("order_id", order.id)
        .eq("entry_type", "refund_outflow");

      const alreadyRecorded = (existingRefundLedger ?? []).some((row) =>
        refundEntity?.id
          ? String(row.description ?? "").includes(refundEntity.id)
          : true
      );

      if (!alreadyRecorded) {
        const refundRow = buildRefundLedgerRow(
          order,
          refundAmountInr,
          refundEntity?.id,
          nowIso
        );
        await admin.from("accounting_ledger").insert(refundRow);
      }

      const finalStatus =
        order.order_status === "pending" || order.order_status === "paid"
          ? "confirmed"
          : order.order_status;
      await ensureOrderInvoiceRecord({
        order: {
          ...order,
          payment_status: "captured",
          order_status: finalStatus,
          razorpay_payment_id: paymentEntity?.id ?? order.razorpay_payment_id,
        },
        triggerStatus: finalStatus,
        adminClient: admin,
      });

      return NextResponse.json({ received: true, event, orderId: order.id });
    }
  }

  if (!isDemoModeAllowed()) {
    return NextResponse.json(
      { error: "Store database is not configured." },
      { status: 503 }
    );
  }

  // Demo Store mode
  const demoStore = getDemoStoreMutable();
  const order = demoStore.orders.find(
    (o) =>
      (paymentEntity?.order_id &&
        o.razorpay_order_id === paymentEntity.order_id) ||
      ((refundEntity?.payment_id || paymentEntity?.id) &&
        o.razorpay_payment_id ===
          (refundEntity?.payment_id ?? paymentEntity?.id))
  );

  if (!order) {
    return NextResponse.json({
      received: true,
      event,
      ignored: "order_not_found",
    });
  }

  if (event === "payment.captured") {
    if (order.payment_status === "refunded") {
      return NextResponse.json({
        received: true,
        event,
        orderId: order.id,
        idempotent: true,
      });
    }

    if (
      order.payment_status !== "captured" ||
      order.order_status === "pending" ||
      order.order_status === "paid"
    ) {
      order.payment_status = "captured";
      if (order.order_status === "pending" || order.order_status === "paid") {
        order.order_status = "confirmed";
      }
      if (paymentEntity?.id) {
        order.razorpay_payment_id = paymentEntity.id;
      }
      order.updated_at = nowIso;
    }

    const hasRevenueLedger = demoStore.ledger.some(
      (entry) =>
        entry.order_id === order.id && entry.entry_type === "sale_revenue"
    );

    if (!hasRevenueLedger) {
      for (const item of order.items) {
        const product = demoStore.products.find(
          (p) => p.id === item.product_id
        );
        const variant = product?.variants.find((v) => v.id === item.variant_id);
        if (variant) {
          variant.stock_qty = Math.max(0, variant.stock_qty - item.quantity);
        }
      }

      const entries: AccountingLedgerEntry[] = buildSaleLedgerRows(
        order,
        nowIso
      ).map((row) => ({
        ...row,
        id: randomUUID(),
        created_at: nowIso,
      }));
      demoStore.ledger.unshift(...entries);

      const analyticsEvent: AnalyticsEvent = {
        id: randomUUID(),
        event_type: "purchase",
        product_id: order.items[0]?.product_id ?? null,
        collection_slug: null,
        session_id: `sess_${order.order_number}`,
        revenue_inr: order.total_inr,
        metadata: {
          order_number: order.order_number,
          source: "razorpay_webhook",
        },
        created_at: nowIso,
      };
      demoStore.analytics.unshift(analyticsEvent);
    } else {
      for (const entry of demoStore.ledger) {
        if (
          entry.order_id === order.id &&
          (entry.entry_type === "sale_revenue" ||
            entry.entry_type === "payment_gateway_fee")
        ) {
          entry.reconciled = true;
        }
      }
    }

    return NextResponse.json({ received: true, event, orderId: order.id });
  }

  if (event === "payment.failed") {
    if (order.payment_status === "pending") {
      order.payment_status = "failed";
      if (paymentEntity?.id) {
        order.razorpay_payment_id = paymentEntity.id;
      }
      order.updated_at = nowIso;
    }
    return NextResponse.json({ received: true, event, orderId: order.id });
  }

  if (event === "refund.processed") {
    const orderTotalPaise = Math.round(order.total_inr * 100);
    const refundPaise =
      typeof refundEntity?.amount === "number" &&
      Number.isFinite(refundEntity.amount) &&
      refundEntity.amount > 0
        ? Math.round(refundEntity.amount)
        : orderTotalPaise;
    const refundAmountInr = Math.round(refundPaise / 100);
    const isFullRefund = refundPaise >= orderTotalPaise;

    if (isFullRefund) {
      order.payment_status = "refunded";
      order.order_status = "refunded";
      order.updated_at = nowIso;
    }

    const alreadyRecorded = demoStore.ledger.some(
      (entry) =>
        entry.order_id === order.id &&
        entry.entry_type === "refund_outflow" &&
        (refundEntity?.id ? entry.description.includes(refundEntity.id) : true)
    );

    if (!alreadyRecorded) {
      demoStore.ledger.unshift({
        ...buildRefundLedgerRow(order, refundAmountInr, refundEntity?.id, nowIso),
        id: randomUUID(),
        created_at: nowIso,
      });
    }

    return NextResponse.json({ received: true, event, orderId: order.id });
  }

  return NextResponse.json({ received: true, event });
}
