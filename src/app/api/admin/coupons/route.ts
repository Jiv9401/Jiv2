import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getDemoStoreMutable } from "@/lib/data/store";
import {
  AdminCouponCreateSchema,
  formatZodError,
} from "@/lib/security/validation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { formatSupabaseMutationError } from "@/lib/supabase/errors";
import { requireRole } from "@/lib/supabase/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { Coupon } from "@/types/database";

export async function POST(request: NextRequest) {
  try {
    await requireRole(["admin", "merchandiser"]);

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload." },
        { status: 400 }
      );
    }

    const parsed = AdminCouponCreateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: formatZodError(parsed.error) },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const code = data.code; // already trimmed & uppercased by AdminCouponCreateSchema
    const discountType = data.discount_type;
    const discountValue = Math.round(data.discount_value);
    if (discountValue <= 0) {
      return NextResponse.json(
        { error: "discount_value must be greater than 0." },
        { status: 400 }
      );
    }
    if (discountType === "percent" && discountValue > 100) {
      return NextResponse.json(
        { error: "Percentage discount cannot exceed 100%." },
        { status: 400 }
      );
    }

    const minOrderInr = Math.max(0, Math.round(data.min_order_inr));
    const maxDiscountInr =
      data.max_discount_inr !== null &&
      data.max_discount_inr !== undefined &&
      data.max_discount_inr !== ""
        ? Math.max(0, Math.round(data.max_discount_inr))
        : null;
    const usageLimit =
      data.usage_limit !== null &&
      data.usage_limit !== undefined &&
      data.usage_limit !== ""
        ? Math.max(1, Math.round(data.usage_limit))
        : null;
    const isActive = data.is_active;

    let expiresAt: string | null = null;
    if (
      typeof data.expires_at === "string" &&
      data.expires_at.trim().length > 0
    ) {
      const parsedMs = Date.parse(data.expires_at.trim());
      if (!Number.isFinite(parsedMs)) {
        return NextResponse.json(
          { error: "Invalid expires_at timestamp." },
          { status: 400 }
        );
      }
      expiresAt = new Date(parsedMs).toISOString();
    }

    const description =
      data.description && data.description.length > 0
        ? data.description
        : discountType === "percent"
          ? `${discountValue}% privilege on orders above ₹${minOrderInr.toLocaleString("en-IN")}`
          : `₹${discountValue.toLocaleString("en-IN")} off on orders above ₹${minOrderInr.toLocaleString("en-IN")}`;

    if (isSupabaseConfigured()) {
      const admin = createSupabaseAdminClient();
      if (!admin) {
        return NextResponse.json(
          { error: "Storage service is not configured." },
          { status: 500 }
        );
      }

      const { data: existing, error: existingErr } = await admin
        .from("coupons")
        .select("id")
        .eq("code", code)
        .maybeSingle();

      if (existingErr) {
        console.error("[admin/coupons] Lookup error:", existingErr);
        return NextResponse.json(
          { error: "Failed to check coupon code." },
          { status: 500 }
        );
      }

      if (existing) {
        return NextResponse.json(
          { error: `Coupon code "${code}" already exists.` },
          { status: 409 }
        );
      }

      const { data: coupon, error } = await admin
        .from("coupons")
        .insert({
          code,
          description,
          discount_type: discountType,
          discount_value: discountValue,
          min_order_inr: minOrderInr,
          max_discount_inr: maxDiscountInr,
          usage_limit: usageLimit,
          used_count: 0,
          is_active: isActive,
          expires_at: expiresAt,
        })
        .select("*")
        .single();

      if (error) {
        if (error.code === "23505") {
          return NextResponse.json(
            { error: `Coupon code "${code}" already exists.` },
            { status: 409 }
          );
        }
        console.error("[admin/coupons] Insert error:", error);
        return NextResponse.json(
          {
            error: formatSupabaseMutationError(
              error,
              "Failed to create coupon."
            ),
          },
          { status: 500 }
        );
      }

      return NextResponse.json({ coupon }, { status: 201 });
    }

    const demoStore = getDemoStoreMutable();
    if (demoStore.coupons.some((c) => c.code.toUpperCase() === code)) {
      return NextResponse.json(
        { error: `Coupon code "${code}" already exists.` },
        { status: 409 }
      );
    }

    const coupon: Coupon = {
      id: `cpn-${randomUUID().slice(0, 8)}`,
      code,
      description,
      discount_type: discountType,
      discount_value: discountValue,
      min_order_inr: minOrderInr,
      max_discount_inr: maxDiscountInr,
      usage_limit: usageLimit,
      used_count: 0,
      is_active: isActive,
      expires_at: expiresAt,
    };

    demoStore.coupons.unshift(coupon);
    return NextResponse.json({ coupon }, { status: 201 });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED_STAFF_ACCESS") {
      return NextResponse.json(
        { error: "Unauthorized staff access." },
        { status: 401 }
      );
    }
    if (err instanceof Error && err.message === "FORBIDDEN_ROLE") {
      return NextResponse.json(
        { error: "Forbidden: insufficient role permissions." },
        { status: 403 }
      );
    }
    console.error("[admin/coupons] Unexpected error:", err);
    return NextResponse.json(
      { error: "Failed to create coupon." },
      { status: 500 }
    );
  }
}
