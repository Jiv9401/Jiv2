import { randomUUID } from "node:crypto";
import { getDemoStoreMutable } from "@/lib/data/store";
import {
  getOrderInvoiceNumber,
  isOrderBillReady,
} from "@/lib/invoicing/order-bill";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isDemoModeAllowed, isSupabaseConfigured } from "@/lib/supabase/config";
import type {
  ManualInvoice,
  ManualInvoiceItem,
  Order,
} from "@/types/database";

function buildOrderManualInvoicePayload(
  order: Order,
  triggerStatus: string
): Omit<ManualInvoice, "id" | "created_at"> {
  const invoiceNumber = getOrderInvoiceNumber(order.order_number);
  const items: ManualInvoiceItem[] = (order.items ?? []).map((item) => {
    const labelParts = [
      item.title,
      item.color_name ? `(${item.color_name})` : "",
      item.fall_pico_added ? "+ Fall & Pico" : "",
      item.blouse_stitching_added ? "+ Blouse Stitch" : "",
    ].filter(Boolean);

    return {
      title: labelParts.join(" ").slice(0, 180),
      sku: item.sku || order.order_number,
      qty: Math.max(1, item.quantity),
      unit_price_inr: Math.max(
        1,
        Math.round((item.unit_price_inr ?? 0) + (item.customization_fee_inr ?? 0))
      ),
      gst_rate_percent: item.gst_rate_percent ?? 5,
    };
  });

  if (items.length === 0) {
    items.push({
      title: `JIV FASHION Saree Order ${order.order_number}`,
      sku: order.order_number,
      qty: 1,
      unit_price_inr: Math.max(1, order.total_inr),
      gst_rate_percent: 5,
    });
  }

  const subtotalInr =
    (order.subtotal_inr ?? 0) + (order.customization_total_inr ?? 0);
  const gstTotalInr =
    (order.cgst_inr ?? 0) + (order.sgst_inr ?? 0) + (order.igst_inr ?? 0);
  const paymentNote =
    order.payment_method === "cod"
      ? "Cash on Delivery (COD)"
      : order.payment_method === "upi_prepaid"
        ? order.razorpay_payment_id
          ? `Direct UPI (${order.razorpay_payment_id})`
          : "Direct UPI Prepaid"
        : order.razorpay_payment_id
          ? `Prepaid Razorpay (${order.razorpay_payment_id})`
          : "Prepaid Online";

  return {
    invoice_number: invoiceNumber,
    doc_type: "invoice",
    customer_name: order.customer_name || "Valued Patron",
    customer_phone: order.customer_phone || "",
    customer_email: order.customer_email || "",
    shipping_state: order.shipping_address?.state?.trim() || "Maharashtra",
    items,
    subtotal_inr: Math.max(order.total_inr, subtotalInr),
    discount_inr: Math.max(0, order.discount_inr ?? 0),
    gst_total_inr: Math.max(0, gstTotalInr),
    total_inr: Math.max(0, order.total_inr),
    status: order.payment_status === "captured" ? "paid" : "sent",
    notes: `Auto-generated on order ${triggerStatus.toUpperCase()} • Order ${order.order_number} • ${paymentNote}`,
  };
}

/**
 * Ensures an official GST Tax Invoice record exists inside `manual_invoices`
 * (Company Records) whenever an order reaches confirmed or packed status.
 * Completely idempotent: never creates duplicate bills for the same order.
 */
export async function ensureOrderInvoiceRecord(params: {
  order: Order;
  triggerStatus: string;
  adminClient?: NonNullable<ReturnType<typeof createSupabaseAdminClient>>;
}): Promise<{ invoice: ManualInvoice | null; created: boolean }> {
  const { order, triggerStatus, adminClient } = params;
  if (!isOrderBillReady(triggerStatus) && !isOrderBillReady(order.order_status)) {
    return { invoice: null, created: false };
  }

  const payload = buildOrderManualInvoicePayload(order, triggerStatus);

  if (isSupabaseConfigured()) {
    const admin = adminClient ?? createSupabaseAdminClient();
    if (!admin) return { invoice: null, created: false };

    try {
      const { data: existing } = await admin
        .from("manual_invoices")
        .select("*")
        .eq("invoice_number", payload.invoice_number)
        .maybeSingle();

      if (existing) {
        const existingInv = existing as ManualInvoice;
        if (payload.status === "paid" && existingInv.status !== "paid") {
          const { data: updated } = await admin
            .from("manual_invoices")
            .update({ status: "paid", notes: payload.notes })
            .eq("id", existingInv.id)
            .select("*")
            .maybeSingle();
          return {
            invoice: (updated as ManualInvoice | null) ?? existingInv,
            created: false,
          };
        }
        return { invoice: existingInv, created: false };
      }

      const { data: inserted, error } = await admin
        .from("manual_invoices")
        .insert(payload)
        .select("*")
        .single();

      if (error) {
        console.warn(
          "[invoicing] Unable to persist auto-generated order invoice:",
          error.message
        );
        return { invoice: null, created: false };
      }

      return { invoice: inserted as ManualInvoice, created: true };
    } catch (err) {
      console.warn("[invoicing] Auto-invoice safeguard error:", err);
      return { invoice: null, created: false };
    }
  }

  if (!isDemoModeAllowed()) {
    return { invoice: null, created: false };
  }

  const demoStore = getDemoStoreMutable();
  const existing = demoStore.manualInvoices.find(
    (inv) =>
      inv.invoice_number.toUpperCase() === payload.invoice_number.toUpperCase()
  );
  if (existing) {
    if (payload.status === "paid" && existing.status !== "paid") {
      existing.status = "paid";
      existing.notes = payload.notes;
    }
    return { invoice: existing, created: false };
  }

  const createdInv: ManualInvoice = {
    ...payload,
    id: `inv-${randomUUID().slice(0, 8)}`,
    created_at: new Date().toISOString(),
  };
  demoStore.manualInvoices.unshift(createdInv);
  return { invoice: createdInv, created: true };
}
