import { NextRequest, NextResponse } from "next/server";
import { getDemoStoreMutable, recordAdminActivity } from "@/lib/data/store";
import { isValidProductOrCollectionId, isValidUuid } from "@/lib/security/sanitize";
import {
  AdminCouponPatchSchema,
  formatZodError,
} from "@/lib/security/validation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/supabase/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { Coupon } from "@/types/database";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireRole(["admin", "merchandiser"]);
    const { id } = await context.params;

    if (!isValidProductOrCollectionId(id)) {
      return NextResponse.json(
        { error: "Invalid coupon identifier." },
        { status: 400 }
      );
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload." },
        { status: 400 }
      );
    }

    const parsed = AdminCouponPatchSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: formatZodError(parsed.error) },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const patch: Partial<Coupon> = {};

    if (data.is_active !== undefined) {
      patch.is_active = data.is_active;
    }
    if (data.description !== undefined) {
      patch.description = data.description;
    }
    if (data.discount_type !== undefined) {
      patch.discount_type = data.discount_type;
    }
    if (data.discount_value !== undefined) {
      const val = Math.round(data.discount_value);
      if (val <= 0) {
        return NextResponse.json(
          { error: "discount_value must be greater than 0." },
          { status: 400 }
        );
      }
      patch.discount_value = val;
    }
    if (data.min_order_inr !== undefined) {
      patch.min_order_inr = Math.max(0, Math.round(data.min_order_inr));
    }
    if (data.max_discount_inr !== undefined) {
      patch.max_discount_inr =
        data.max_discount_inr === null || data.max_discount_inr === ""
          ? null
          : Math.max(0, Math.round(data.max_discount_inr));
    }
    if (data.usage_limit !== undefined) {
      patch.usage_limit =
        data.usage_limit === null || data.usage_limit === ""
          ? null
          : Math.max(1, Math.round(data.usage_limit));
    }
    if (data.expires_at !== undefined) {
      if (data.expires_at === null || data.expires_at === "") {
        patch.expires_at = null;
      } else {
        const parsedMs = Date.parse(data.expires_at.trim());
        if (!Number.isFinite(parsedMs)) {
          return NextResponse.json(
            { error: "Invalid expires_at timestamp." },
            { status: 400 }
          );
        }
        patch.expires_at = new Date(parsedMs).toISOString();
      }
    }

    if (Object.keys(patch).length === 0) {
      return NextResponse.json(
        { error: "No valid coupon fields provided." },
        { status: 400 }
      );
    }

    if (isSupabaseConfigured()) {
      const admin = createSupabaseAdminClient();
      if (!admin) {
        return NextResponse.json(
          { error: "Storage service is not configured." },
          { status: 500 }
        );
      }

      const { data: existing, error: fetchErr } = await admin
        .from("coupons")
        .select("*")
        .eq("id", id)
        .maybeSingle();

      if (fetchErr) {
        console.error("[admin/coupons/id] Fetch error:", fetchErr);
        return NextResponse.json(
          { error: "Failed to load coupon." },
          { status: 500 }
        );
      }
      if (!existing) {
        return NextResponse.json(
          { error: "Coupon not found." },
          { status: 404 }
        );
      }

      const existingCoupon = existing as Coupon;
      const effectiveType = patch.discount_type ?? existingCoupon.discount_type;
      const effectiveValue =
        patch.discount_value ?? existingCoupon.discount_value;

      if (effectiveType === "percent" && effectiveValue > 100) {
        return NextResponse.json(
          { error: "Percentage discount cannot exceed 100%." },
          { status: 400 }
        );
      }

      const { data: coupon, error } = await admin
        .from("coupons")
        .update(patch)
        .eq("id", id)
        .select("*")
        .maybeSingle();

      if (error) {
        console.error("[admin/coupons/id] Update error:", error);
        return NextResponse.json(
          { error: "Failed to update coupon." },
          { status: 500 }
        );
      }
      if (!coupon) {
        return NextResponse.json(
          { error: "Coupon not found." },
          { status: 404 }
        );
      }

      return NextResponse.json({ coupon });
    }

    const demoStore = getDemoStoreMutable();
    const coupon = demoStore.coupons.find((c) => c.id === id);
    if (!coupon) {
      return NextResponse.json(
        { error: "Coupon not found." },
        { status: 404 }
      );
    }

    const effectiveType = patch.discount_type ?? coupon.discount_type;
    const effectiveValue = patch.discount_value ?? coupon.discount_value;

    if (effectiveType === "percent" && effectiveValue > 100) {
      return NextResponse.json(
        { error: "Percentage discount cannot exceed 100%." },
        { status: 400 }
      );
    }

    Object.assign(coupon, patch);
    return NextResponse.json({ coupon });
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
    console.error("[admin/coupons/id] Unexpected error:", err);
    return NextResponse.json(
      { error: "Failed to update coupon." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRole(["admin", "merchandiser"]);
    const { id } = await context.params;

    if (!isValidProductOrCollectionId(id)) {
      return NextResponse.json(
        { error: "Invalid coupon identifier." },
        { status: 400 }
      );
    }

    if (!isSupabaseConfigured()) {
      const store = getDemoStoreMutable();
      const idx = store.coupons.findIndex((c) => c.id === id);
      if (idx === -1) {
        return NextResponse.json({ error: "Coupon not found." }, { status: 404 });
      }
      const [removed] = store.coupons.splice(idx, 1);
      await recordAdminActivity({
        actor_email: session.email ?? "admin",
        action: "coupon_deleted",
        section: "coupons",
        detail: `Deleted coupon ${removed.code}.`,
      });
      return NextResponse.json({ deleted: true, id });
    }

    if (!isValidUuid(id)) {
      return NextResponse.json(
        { error: "Invalid coupon UUID." },
        { status: 400 }
      );
    }

    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json(
        { error: "Supabase admin client is not configured." },
        { status: 500 }
      );
    }

    const { data: existing, error: fetchError } = await admin
      .from("coupons")
      .select("id, code")
      .eq("id", id)
      .maybeSingle();

    if (fetchError) {
      return NextResponse.json(
        { error: fetchError.message || "Failed to look up coupon." },
        { status: 500 }
      );
    }
    if (!existing) {
      return NextResponse.json({ error: "Coupon not found." }, { status: 404 });
    }

    const { error: deleteError } = await admin
      .from("coupons")
      .delete()
      .eq("id", id);

    if (deleteError) {
      return NextResponse.json(
        { error: deleteError.message || "Failed to delete coupon." },
        { status: 500 }
      );
    }

    await recordAdminActivity({
      actor_email: session.email ?? "admin",
      action: "coupon_deleted",
      section: "coupons",
      detail: `Deleted coupon ${existing.code}.`,
    });

    return NextResponse.json({ deleted: true, id });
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
    console.error("[admin/coupons/id] Delete error:", err);
    return NextResponse.json(
      { error: "Failed to delete coupon." },
      { status: 500 }
    );
  }
}
