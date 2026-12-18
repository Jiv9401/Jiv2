import { randomUUID } from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import {
  getDemoStoreMutable,
  recordAdminActivity,
  resolveOrSeedSupabaseCollectionId,
} from "@/lib/data/store";
import {
  AdminProductCreateSchema,
  formatZodError,
} from "@/lib/security/validation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { formatSupabaseMutationError } from "@/lib/supabase/errors";
import { requireRole } from "@/lib/supabase/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { FabricDetailStory, Product, ProductVariant } from "@/types/database";

interface ValidatedVariantInput {
  sku?: string;
  color_name?: string;
  color_hex?: string;
  price_inr?: number;
  compare_at_price_inr?: number | "" | null;
  cogs_inr?: number;
  stock_qty?: number;
  primary_image?: string;
  secondary_image?: string;
  detail_images?: string[];
  preview_video_url?: string | null;
  is_default?: boolean;
}

const DEFAULT_SAREE_IMAGE =
  "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1100&q=85";

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function toNullablePositiveInt(val: number | "" | null | undefined): number | null {
  if (val === null || val === undefined || val === "") return null;
  const n = Math.round(val);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function normalizeVariantsInput(
  rawVariants: ValidatedVariantInput[] | undefined,
  basePriceInr: number
): Omit<ProductVariant, "id" | "product_id">[] {
  const sourceList: ValidatedVariantInput[] =
    rawVariants && rawVariants.length > 0 ? rawVariants : [{}];

  let hasDefault = false;
  const normalized = sourceList.map((v, index) => {
    const isDef = Boolean(v.is_default);
    if (isDef) hasDefault = true;

    const primaryImage =
      v.primary_image && v.primary_image.trim()
        ? v.primary_image.trim()
        : DEFAULT_SAREE_IMAGE;
    const secondaryImage =
      v.secondary_image && v.secondary_image.trim()
        ? v.secondary_image.trim()
        : primaryImage;

    const skuRaw = v.sku ? v.sku.trim().toUpperCase() : "";
    const sku =
      skuRaw ||
      `JIV-${Date.now().toString(36).toUpperCase().slice(-5)}-${index + 1}`;

    return {
      sku,
      color_name:
        v.color_name && v.color_name.trim()
          ? v.color_name.trim()
          : "Signature Shade",
      color_hex:
        v.color_hex && v.color_hex.trim() ? v.color_hex.trim() : "#461D28",
      price_inr: Math.max(
        0,
        Math.round(v.price_inr !== undefined ? v.price_inr : basePriceInr)
      ),
      compare_at_price_inr: toNullablePositiveInt(v.compare_at_price_inr),
      cogs_inr: Math.max(0, Math.round(v.cogs_inr ?? 0)),
      stock_qty: Math.max(0, Math.round(v.stock_qty ?? 5)),
      primary_image: primaryImage,
      secondary_image: secondaryImage,
      detail_images: Array.isArray(v.detail_images)
        ? v.detail_images.filter((img) => img.trim().length > 0)
        : [],
      preview_video_url:
        v.preview_video_url && v.preview_video_url.trim()
          ? v.preview_video_url.trim()
          : null,
      is_default: isDef,
    };
  });

  if (!hasDefault && normalized.length > 0) {
    normalized[0].is_default = true;
  }

  return normalized;
}

function revalidateProductCaches(slug?: string) {
  revalidateTag("products", { expire: 0 });
  if (slug) {
    revalidateTag(`product-${slug}`, { expire: 0 });
  }
  revalidatePath("/", "layout");
  revalidatePath("/");
  revalidatePath("/collections");
  revalidatePath("/collections/[slug]", "page");
  revalidatePath("/sarees/[slug]", "page");
}

export async function POST(request: NextRequest) {
  try {
    const session = await requireRole(["admin", "merchandiser"]);

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload." },
        { status: 400 }
      );
    }

    const parsed = AdminProductCreateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: formatZodError(parsed.error) },
        { status: 400 }
      );
    }

    const body = parsed.data;
    const title = body.title;
    const basePriceInr = Math.round(body.base_price_inr);
    if (basePriceInr <= 0) {
      return NextResponse.json(
        { error: "base_price_inr must be greater than 0." },
        { status: 400 }
      );
    }

    const rawCollectionId = body.collection_id;
    const rawSlug =
      body.slug && body.slug.trim() ? slugify(body.slug) : slugify(title);
    const baseSlug = rawSlug || `saree-${Date.now().toString(36)}`;

    const variantsPayload = normalizeVariantsInput(body.variants, basePriceInr);
    const fabricStories: FabricDetailStory[] = body.fabric_stories ?? [];
    const nowIso = new Date().toISOString();

    if (isSupabaseConfigured()) {
      const admin = createSupabaseAdminClient();
      if (!admin) {
        return NextResponse.json(
          { error: "Storage service is not configured." },
          { status: 500 }
        );
      }

      const resolvedCol = await resolveOrSeedSupabaseCollectionId(
        admin,
        rawCollectionId,
        body.collection_slug
      );

      if (resolvedCol.errorMessage) {
        console.error(
          "[admin/products] Collection lookup error:",
          resolvedCol.errorMessage
        );
        return NextResponse.json(
          { error: resolvedCol.errorMessage },
          { status: 500 }
        );
      }
      if (!resolvedCol.collectionId) {
        return NextResponse.json(
          { error: "Invalid collection_id: collection not found." },
          { status: 400 }
        );
      }
      if (resolvedCol.seeded) {
        revalidateTag("collections", { expire: 0 });
      }
      const collectionId = resolvedCol.collectionId;

      const { data: existingSlug, error: slugErr } = await admin
        .from("products")
        .select("id")
        .eq("slug", baseSlug)
        .maybeSingle();

      if (slugErr) {
        console.error("[admin/products] Slug lookup error:", slugErr);
        return NextResponse.json(
          { error: "Failed to verify product slug." },
          { status: 500 }
        );
      }

      const slug = existingSlug
        ? `${baseSlug}-${Date.now().toString(36).slice(-4)}`
        : baseSlug;

      const { data: insertedProduct, error: productError } = await admin
        .from("products")
        .insert({
          slug,
          title,
          subtitle: body.subtitle ?? "",
          description: body.description ?? "",
          collection_id: collectionId,
          fabric:
            body.fabric && body.fabric.trim()
              ? body.fabric.trim()
              : "Pure Handloom Silk",
          weave_origin:
            body.weave_origin && body.weave_origin.trim()
              ? body.weave_origin.trim()
              : "Varanasi, India",
          zari_grade:
            body.zari_grade && body.zari_grade.trim()
              ? body.zari_grade.trim()
              : "Tested Heritage Zari",
          length_meters: body.length_meters ?? 5.5,
          blouse_included: body.blouse_included ?? true,
          blouse_length_meters: body.blouse_length_meters ?? 0.9,
          care_instructions:
            body.care_instructions && body.care_instructions.trim()
              ? body.care_instructions.trim()
              : "Dry Clean Only. Store wrapped in breathable muslin.",
          hsn_code:
            body.hsn_code && body.hsn_code.trim() ? body.hsn_code.trim() : "5007",
          gst_rate_percent: Math.max(0, Math.round(body.gst_rate_percent ?? 5)),
          base_price_inr: basePriceInr,
          compare_at_price_inr: toNullablePositiveInt(body.compare_at_price_inr),
          is_featured: Boolean(body.is_featured),
          is_bridal_couture: Boolean(body.is_bridal_couture),
          is_active: body.is_active ?? true,
          rating_avg: 5.0,
          review_count: 0,
          fabric_stories: fabricStories,
        })
        .select("id")
        .single();

      if (productError || !insertedProduct) {
        console.error("[admin/products] Product insert error:", productError);
        return NextResponse.json(
          {
            error: formatSupabaseMutationError(
              productError,
              "Failed to create product."
            ),
          },
          { status: 500 }
        );
      }

      const { error: variantsError } = await admin
        .from("product_variants")
        .insert(
          variantsPayload.map((variant) => ({
            ...variant,
            product_id: insertedProduct.id,
          }))
        );

      if (variantsError) {
        await admin.from("products").delete().eq("id", insertedProduct.id);
        if (variantsError.code === "23505") {
          return NextResponse.json(
            { error: "One or more variant SKUs already exist." },
            { status: 409 }
          );
        }
        console.error("[admin/products] Variant insert error:", variantsError);
        return NextResponse.json(
          {
            error: formatSupabaseMutationError(
              variantsError,
              "Failed to create product variants."
            ),
          },
          { status: 500 }
        );
      }

      const { data: fullProduct, error: fetchError } = await admin
        .from("products")
        .select("*, variants:product_variants(*), collection:collections(slug, name)")
        .eq("id", insertedProduct.id)
        .single();

      if (fetchError || !fullProduct) {
        console.error("[admin/products] Reload error:", fetchError);
        return NextResponse.json(
          { error: "Failed to load created product." },
          { status: 500 }
        );
      }

      const col = (fullProduct as Record<string, unknown>).collection as {
        slug?: string;
        name?: string;
      } | null;

      const product: Product = {
        ...(fullProduct as unknown as Product),
        collection_slug: col?.slug,
        collection_name: col?.name,
      };

      await recordAdminActivity({
        actor_email: session.email ?? "admin@jivfashion.in",
        action: "created_product",
        section: "Catalog & Inventory",
        detail: `Added saree "${product.title}" (${product.variants.length} variant${product.variants.length === 1 ? "" : "s"}).`,
      });

      revalidateProductCaches(product.slug);
      return NextResponse.json({ product }, { status: 201 });
    }

    // Demo Store mode
    const demoStore = getDemoStoreMutable();
    const matchedCol = demoStore.collections.find((c) => c.id === rawCollectionId);
    if (!matchedCol) {
      return NextResponse.json(
        { error: "Invalid collection_id: collection not found." },
        { status: 400 }
      );
    }

    const existingSkus = new Set(
      demoStore.products.flatMap((p) => p.variants.map((v) => v.sku.toUpperCase()))
    );
    const batchSkus = new Set<string>();
    for (const v of variantsPayload) {
      const upperSku = v.sku.toUpperCase();
      if (existingSkus.has(upperSku) || batchSkus.has(upperSku)) {
        return NextResponse.json(
          { error: `Variant SKU "${upperSku}" already exists.` },
          { status: 409 }
        );
      }
      batchSkus.add(upperSku);
    }

    const slugTaken = demoStore.products.some((p) => p.slug === baseSlug);
    const slug = slugTaken
      ? `${baseSlug}-${Date.now().toString(36).slice(-4)}`
      : baseSlug;

    const productId = `prod-${randomUUID().slice(0, 8)}`;

    const newProduct: Product = {
      id: productId,
      slug,
      title,
      subtitle: body.subtitle ?? "",
      description: body.description ?? "",
      collection_id: rawCollectionId,
      collection_slug: matchedCol.slug,
      collection_name: matchedCol.name,
      fabric:
        body.fabric && body.fabric.trim()
          ? body.fabric.trim()
          : "Pure Handloom Silk",
      weave_origin:
        body.weave_origin && body.weave_origin.trim()
          ? body.weave_origin.trim()
          : "Varanasi, India",
      zari_grade:
        body.zari_grade && body.zari_grade.trim()
          ? body.zari_grade.trim()
          : "Tested Heritage Zari",
      length_meters: body.length_meters ?? 5.5,
      blouse_included: body.blouse_included ?? true,
      blouse_length_meters: body.blouse_length_meters ?? 0.9,
      care_instructions:
        body.care_instructions && body.care_instructions.trim()
          ? body.care_instructions.trim()
          : "Dry Clean Only. Store wrapped in breathable muslin.",
      hsn_code:
        body.hsn_code && body.hsn_code.trim() ? body.hsn_code.trim() : "5007",
      gst_rate_percent: Math.max(0, Math.round(body.gst_rate_percent ?? 5)),
      base_price_inr: basePriceInr,
      compare_at_price_inr: toNullablePositiveInt(body.compare_at_price_inr),
      is_featured: Boolean(body.is_featured),
      is_bridal_couture: Boolean(body.is_bridal_couture),
      is_active: body.is_active ?? true,
      rating_avg: 5.0,
      review_count: 0,
      fabric_stories: fabricStories,
      variants: variantsPayload.map((variant) => ({
        ...variant,
        id: `var-${randomUUID().slice(0, 8)}`,
        product_id: productId,
      })),
      created_at: nowIso,
      updated_at: nowIso,
    };

    demoStore.products.unshift(newProduct);
    await recordAdminActivity({
      actor_email: session.email ?? "admin@jivfashion.in",
      action: "created_product",
      section: "Catalog & Inventory",
      detail: `Added saree "${newProduct.title}" (${newProduct.variants.length} variant${newProduct.variants.length === 1 ? "" : "s"}).`,
    });
    revalidateProductCaches(newProduct.slug);

    return NextResponse.json({ product: newProduct }, { status: 201 });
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
    console.error("[admin/products] Unexpected error:", err);
    return NextResponse.json(
      { error: "Failed to create product." },
      { status: 500 }
    );
  }
}
