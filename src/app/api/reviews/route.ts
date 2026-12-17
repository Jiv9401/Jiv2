import { randomUUID } from "node:crypto";
import { revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import {
  extractPhoneLast10,
  getCustomerSessionFromCookies,
  verifyCheckoutOrderAccess,
} from "@/lib/auth/customer-session";
import { getDemoStoreMutable, getOrderByNumber } from "@/lib/data/store";
import {
  CreateOrderReviewSchema,
  formatZodError,
} from "@/lib/security/validation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getCurrentUserContext, isStaffRole } from "@/lib/supabase/auth";
import {
  isPublicStoreFallbackAllowed,
  isSupabaseConfigured,
} from "@/lib/supabase/config";
import type { Review } from "@/types/database";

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

  const parsed = CreateOrderReviewSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: formatZodError(parsed.error) },
      { status: 400 }
    );
  }

  const {
    orderNumber,
    verify,
    productId,
    rating,
    title,
    comment,
    userName,
    city,
  } = parsed.data;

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
      { error: "Unable to verify ownership of this order for a review." },
      { status: 403 }
    );
  }

  const purchasedProductIds = new Set(
    (order.items ?? []).map((item) => item.product_id)
  );
  if (!purchasedProductIds.has(productId)) {
    return NextResponse.json(
      { error: "The selected saree does not belong to this order." },
      { status: 400 }
    );
  }

  const nowIso = new Date().toISOString();

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json(
        { error: "Supabase admin client not configured." },
        { status: 500 }
      );
    }

    const { data: insertedReview, error: insertError } = await admin
      .from("reviews")
      .insert({
        product_id: productId,
        user_id: order.user_id,
        user_name: userName,
        city,
        rating,
        title,
        comment,
        verified_purchase: true,
      })
      .select(
        "id, product_id, user_name, city, rating, title, comment, verified_purchase, created_at"
      )
      .single();

    if (insertError || !insertedReview) {
      console.error("[reviews] Failed to save review:", insertError);
      return NextResponse.json(
        { error: "Unable to save your review right now." },
        { status: 500 }
      );
    }

    // Recalculate rating_avg & review_count on product
    const { data: allProductReviews } = await admin
      .from("reviews")
      .select("rating")
      .eq("product_id", productId);

    if (allProductReviews && allProductReviews.length > 0) {
      const count = allProductReviews.length;
      const sum = allProductReviews.reduce(
        (acc, row) => acc + Number(row.rating ?? 0),
        0
      );
      const avg = Math.round((sum / count) * 10) / 10;
      await admin
        .from("products")
        .update({ rating_avg: avg, review_count: count })
        .eq("id", productId);
    }

    revalidateTag("reviews", { expire: 0 });
    revalidateTag(`reviews-${productId}`, { expire: 0 });
    revalidateTag("products", { expire: 0 });

    return NextResponse.json(
      { review: insertedReview as Review },
      { status: 201 }
    );
  }

  if (!isPublicStoreFallbackAllowed()) {
    return NextResponse.json(
      { error: "Store database is not configured." },
      { status: 503 }
    );
  }

  const demoStore = getDemoStoreMutable();
  const review: Review = {
    id: randomUUID(),
    product_id: productId,
    user_name: userName,
    city,
    rating,
    title,
    comment,
    verified_purchase: true,
    created_at: nowIso,
  };

  demoStore.reviews.unshift(review);

  const productReviews = demoStore.reviews.filter(
    (r) => r.product_id === productId
  );
  const product = demoStore.products.find((p) => p.id === productId);
  if (product && productReviews.length > 0) {
    const sum = productReviews.reduce((acc, r) => acc + r.rating, 0);
    product.review_count = productReviews.length;
    product.rating_avg = Math.round((sum / productReviews.length) * 10) / 10;
  }

  return NextResponse.json({ review }, { status: 201 });
}
