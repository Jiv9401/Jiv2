import { revalidatePath, revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { recordAdminActivity, updateSiteSettings } from "@/lib/data/store";
import {
  AdminSettingsPatchSchema,
  formatZodError,
} from "@/lib/security/validation";
import { DatabaseSetupError } from "@/lib/supabase/errors";
import { requireRole } from "@/lib/supabase/auth";
import type {
  ExchangeReturnPolicy,
  SiteSettings,
  StoreConfig,
} from "@/types/database";

export async function PATCH(request: NextRequest) {
  try {
    const session = await requireRole(["admin"]);

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload." },
        { status: 400 }
      );
    }

    const parsed = AdminSettingsPatchSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: formatZodError(parsed.error) },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const patch: Partial<SiteSettings> = {};

    if (data.active_theme_id !== undefined) {
      patch.active_theme_id = data.active_theme_id;
    }
    if (data.announcement_text !== undefined) {
      patch.announcement_text = data.announcement_text;
    }
    if (data.hero_headline !== undefined) {
      patch.hero_headline = data.hero_headline;
    }
    if (data.hero_subheadline !== undefined) {
      patch.hero_subheadline = data.hero_subheadline;
    }
    if (data.hero_media_url !== undefined) {
      patch.hero_media_url = data.hero_media_url;
    }
    if (data.free_shipping_threshold_inr !== undefined) {
      patch.free_shipping_threshold_inr = Math.round(
        data.free_shipping_threshold_inr
      );
    }
    if (data.fall_pico_fee_inr !== undefined) {
      patch.fall_pico_fee_inr = Math.round(data.fall_pico_fee_inr);
    }
    if (data.blouse_stitching_fee_inr !== undefined) {
      patch.blouse_stitching_fee_inr = Math.round(data.blouse_stitching_fee_inr);
    }
    if (data.exchange_policy !== undefined) {
      patch.exchange_policy = data.exchange_policy as ExchangeReturnPolicy;
    }
    if (data.store_config !== undefined) {
      patch.store_config = data.store_config as StoreConfig;
    }

    if (Object.keys(patch).length === 0) {
      return NextResponse.json(
        { error: "No valid settings fields provided." },
        { status: 400 }
      );
    }

    const settings = await updateSiteSettings(patch);

    const updatedKeys = Object.keys(patch);
    const storeConfigKeys =
      patch.store_config && typeof patch.store_config === "object"
        ? Object.keys(patch.store_config)
        : [];
    const detailSummary = [
      ...updatedKeys.filter((k) => k !== "store_config"),
      ...storeConfigKeys.map((k) => `store_config.${k}`),
    ].join(", ");

    await recordAdminActivity({
      actor_email: session.email ?? "admin@jivfashion.in",
      action: "updated_settings",
      section: "Store & Theme Settings",
      detail: `Updated settings (${detailSummary || "configuration"}).`,
    });

    revalidateTag("site-settings", { expire: 0 });
    revalidatePath("/", "layout");
    revalidatePath("/");
    revalidatePath("/collections");
    revalidatePath("/collections/[slug]", "page");
    revalidatePath("/sarees/[slug]", "page");
    revalidatePath("/exchange-and-returns");
    revalidatePath("/track-order");
    revalidatePath("/checkout");
    revalidatePath("/account");
    revalidatePath("/wishlist");

    return NextResponse.json({ settings });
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
    if (err instanceof DatabaseSetupError) {
      return NextResponse.json(
        {
          error: err.message,
          code: err.code,
          requiresGrantMigration: err.requiresGrantMigration,
        },
        { status: err.code === "42501" ? 403 : 503 }
      );
    }
    console.error("[admin/settings] Unexpected error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error && err.message
            ? err.message
            : "Failed to update site settings.",
      },
      { status: 500 }
    );
  }
}
