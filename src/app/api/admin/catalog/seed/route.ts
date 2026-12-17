import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import {
  SEED_COLLECTIONS,
  SEED_COUPONS,
  SEED_PRODUCTS,
} from "@/data/seed";
import { recordAdminActivity } from "@/lib/data/store";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/supabase/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { formatSupabaseMutationError } from "@/lib/supabase/errors";

export async function POST() {
  try {
    const session = await requireRole(["admin", "merchandiser"]);

    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "Supabase is not configured." },
        { status: 503 }
      );
    }

    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json(
        { error: "SUPABASE_SERVICE_ROLE_KEY is not configured." },
        { status: 503 }
      );
    }

    // 1. Upsert Collections by slug and resolve their Postgres UUIDs
    const collectionRows = SEED_COLLECTIONS.map((col) => ({
      slug: col.slug,
      name: col.name,
      subtitle: col.subtitle,
      description: col.description,
      hero_image: col.hero_image,
      display_order: col.display_order,
      is_featured: col.is_featured,
    }));

    const { data: savedCollections, error: colError } = await admin
      .from("collections")
      .upsert(collectionRows, { onConflict: "slug" })
      .select("id, slug");

    if (colError || !savedCollections) {
      return NextResponse.json(
        {
          error: formatSupabaseMutationError(
            colError,
            "Failed to seed collections."
          ),
        },
        { status: 500 }
      );
    }

    const colIdBySlug = new Map<string, string>(
      savedCollections.map((c) => [c.slug as string, c.id as string])
    );

    // 2. Upsert Products & Variants by slug / sku
    let productsCount = 0;
    for (const product of SEED_PRODUCTS) {
      const targetColSlug = product.collection_slug || "bridal";
      const collectionId =
        colIdBySlug.get(targetColSlug) ?? savedCollections[0]?.id;

      if (!collectionId) continue;

      const { data: upsertedProduct, error: prodError } = await admin
        .from("products")
        .upsert(
          {
            slug: product.slug,
            title: product.title,
            subtitle: product.subtitle,
            description: product.description,
            collection_id: collectionId,
            fabric: product.fabric,
            weave_origin: product.weave_origin,
            zari_grade: product.zari_grade,
            length_meters: product.length_meters,
            blouse_included: product.blouse_included,
            blouse_length_meters: product.blouse_length_meters,
            care_instructions: product.care_instructions,
            hsn_code: product.hsn_code,
            gst_rate_percent: product.gst_rate_percent,
            base_price_inr: product.base_price_inr,
            compare_at_price_inr: product.compare_at_price_inr,
            is_featured: product.is_featured,
            is_bridal_couture: product.is_bridal_couture,
            is_active: product.is_active,
            rating_avg: product.rating_avg,
            review_count: product.review_count,
            fabric_stories: product.fabric_stories ?? [],
          },
          { onConflict: "slug" }
        )
        .select("id")
        .single();

      if (prodError || !upsertedProduct) {
        return NextResponse.json(
          {
            error: formatSupabaseMutationError(
              prodError,
              `Failed to upsert saree "${product.title}".`
            ),
          },
          { status: 500 }
        );
      }

      const variantRows = product.variants.map((variant) => ({
        product_id: upsertedProduct.id,
        sku: variant.sku,
        color_name: variant.color_name,
        color_hex: variant.color_hex,
        price_inr: variant.price_inr,
        compare_at_price_inr: variant.compare_at_price_inr,
        cogs_inr: variant.cogs_inr ?? Math.round(variant.price_inr * 0.52),
        stock_qty: variant.stock_qty,
        primary_image: variant.primary_image,
        secondary_image: variant.secondary_image,
        detail_images: variant.detail_images ?? [],
        preview_video_url: variant.preview_video_url,
        is_default: variant.is_default,
      }));

      const { error: varError } = await admin
        .from("product_variants")
        .upsert(variantRows, { onConflict: "sku" });

      if (varError) {
        return NextResponse.json(
          {
            error: formatSupabaseMutationError(
              varError,
              `Failed to upsert variants for "${product.title}".`
            ),
          },
          { status: 500 }
        );
      }

      productsCount += 1;
    }

    // 3. Upsert Coupons by code
    const couponRows = SEED_COUPONS.map((cpn) => ({
      code: cpn.code,
      description: cpn.description,
      discount_type: cpn.discount_type,
      discount_value: cpn.discount_value,
      min_order_inr: cpn.min_order_inr,
      max_discount_inr: cpn.max_discount_inr,
      usage_limit: cpn.usage_limit,
      used_count: cpn.used_count,
      is_active: cpn.is_active,
      expires_at: cpn.expires_at,
    }));

    await admin.from("coupons").upsert(couponRows, { onConflict: "code" });

    await recordAdminActivity({
      actor_email: session.email ?? "admin@jivfashion.in",
      action: "seeded_catalog",
      section: "Catalog & Inventory",
      detail: `Populated ${savedCollections.length} collections, ${productsCount} heritage sarees, and ${couponRows.length} coupons into live database.`,
    });

    revalidateTag("collections", { expire: 0 });
    revalidateTag("products", { expire: 0 });
    revalidatePath("/", "layout");
    revalidatePath("/");
    revalidatePath("/collections");
    revalidatePath("/collections/[slug]", "page");
    revalidatePath("/sarees/[slug]", "page");

    return NextResponse.json({
      collectionsCount: savedCollections.length,
      productsCount,
      couponsCount: couponRows.length,
    });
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
    console.error("[admin/catalog/seed] Unexpected error:", err);
    return NextResponse.json(
      { error: "Failed to import default heritage catalog." },
      { status: 500 }
    );
  }
}
