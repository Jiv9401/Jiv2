import { randomUUID } from "node:crypto";
import { getDemoStoreMutable } from "@/lib/data/store";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { AnalyticsEvent, OrderItem } from "@/types/database";

type SupabaseAdmin = NonNullable<ReturnType<typeof createSupabaseAdminClient>>;

export interface StockAdjustmentItem {
  variantId: string;
  productId: string;
  quantity: number;
}

/**
 * Decrements variant inventory and increments coupon usage in Supabase.
 * Used when a Razorpay/UPI payment verifies or a COD order confirms at placement.
 */
export async function decrementSupabaseStockAndCoupon(
  admin: SupabaseAdmin,
  items: StockAdjustmentItem[],
  couponCode: string | null | undefined
): Promise<void> {
  for (const item of items) {
    if (!item.variantId) continue;
    const { data: decremented, error: rpcError } = await admin.rpc(
      "decrement_variant_stock",
      {
        p_variant_id: item.variantId,
        p_qty: item.quantity,
      }
    );

    if (rpcError || decremented === false) {
      const { data: variantRow } = await admin
        .from("product_variants")
        .select("stock_qty")
        .eq("id", item.variantId)
        .maybeSingle();

      if (variantRow && typeof variantRow.stock_qty === "number") {
        const nextStock = Math.max(0, variantRow.stock_qty - item.quantity);
        await admin
          .from("product_variants")
          .update({ stock_qty: nextStock })
          .eq("id", item.variantId);
      }
    }
  }

  if (couponCode) {
    const normalizedCouponCode = couponCode.trim().toUpperCase();
    const { error: couponRpcError } = await admin.rpc(
      "increment_coupon_usage",
      {
        p_code: normalizedCouponCode,
      }
    );

    if (couponRpcError) {
      const { data: couponRow } = await admin
        .from("coupons")
        .select("id, used_count")
        .eq("code", normalizedCouponCode)
        .maybeSingle();

      if (couponRow) {
        await admin
          .from("coupons")
          .update({ used_count: (couponRow.used_count ?? 0) + 1 })
          .eq("id", couponRow.id);
      }
    }
  }
}

/**
 * Decrements variant stock and increments coupon usage in the in-memory store.
 */
export function decrementDemoStockAndCoupon(
  items: Pick<OrderItem, "product_id" | "variant_id" | "quantity">[],
  couponCode: string | null | undefined
): void {
  const demoStore = getDemoStoreMutable();

  for (const item of items) {
    const product = demoStore.products.find((p) => p.id === item.product_id);
    const variant = product?.variants.find((v) => v.id === item.variant_id);
    if (variant) {
      variant.stock_qty = Math.max(0, variant.stock_qty - item.quantity);
    }
  }

  if (couponCode) {
    const coupon = demoStore.coupons.find(
      (c) => c.code.toUpperCase() === couponCode.trim().toUpperCase()
    );
    if (coupon) {
      coupon.used_count += 1;
    }
  }
}

/**
 * Records a purchase analytics event in the in-memory store.
 */
export function recordDemoPurchaseAnalytics(params: {
  orderNumber: string;
  firstProductId: string | null;
  itemCount: number;
  totalInr: number;
  paymentMode: string;
  nowIso: string;
}): void {
  const demoStore = getDemoStoreMutable();
  const firstProduct = demoStore.products.find(
    (p) => p.id === params.firstProductId
  );

  const analyticsEvent: AnalyticsEvent = {
    id: randomUUID(),
    event_type: "purchase",
    product_id: params.firstProductId,
    collection_slug: firstProduct?.collection_slug ?? null,
    session_id: `sess_${params.orderNumber}`,
    revenue_inr: params.totalInr,
    metadata: {
      order_number: params.orderNumber,
      item_count: params.itemCount,
      payment_mode: params.paymentMode,
    },
    created_at: params.nowIso,
  };
  demoStore.analytics.unshift(analyticsEvent);
}
