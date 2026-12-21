import { randomUUID } from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import {
  getDemoStoreMutable,
  resolveOrSeedSupabaseCollectionId,
} from "@/lib/data/store";
import { isValidProductOrCollectionId } from "@/lib/security/sanitize";
import {
  AdminProductPatchSchema,
  formatZodError,
} from "@/lib/security/validation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/supabase/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { FabricDetailStory, Product, ProductVariant } from "@/types/database";

const DEFAULT_SAREE_IMAGE =
  "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1100&q=85";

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

function toFiniteInt(val: number | "" | null | undefined): number | undefined {
  if (val === undefined || val === null || val === "") return undefined;
  const n = Math.round(val);
  return Number.isFinite(n) ? Math.max(0, n) : undefined;
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireRole(["admin", "merchandiser"]);
    const { id } = await context.params;

    if (!isValidProductOrCollectionId(id)) {
      return NextResponse.json(
        { error: "Invalid product identifier." },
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

    const parsed = AdminProductPatchSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: formatZodError(parsed.error) },
        { status: 400 }
      );
    }

    const body = parsed.data;
    const productPatch: Record<string, unknown> = {};

    if (body.title !== undefined) {
      productPatch.title = body.title;
    }
    if (body.slug !== undefined && body.slug.trim()) {
      const normalizedSlug = body.slug
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
      if (normalizedSlug) {
        productPatch.slug = normalizedSlug;
      }
    }
    if (body.subtitle !== undefined) {
      productPatch.subtitle = body.subtitle;
    }
    if (body.description !== undefined) {
      productPatch.description = body.description;
    }
    if (body.collection_id !== undefined) {
      productPatch.collection_id = body.collection_id;
    }
    if (body.fabric !== undefined && body.fabric.trim()) {
      productPatch.fabric = body.fabric.trim();
    }
    if (body.weave_origin !== undefined) {
      productPatch.weave_origin = body.weave_origin.trim();
    }
    if (body.zari_grade !== undefined && body.zari_grade.trim()) {
      productPatch.zari_grade = body.zari_grade.trim();
    }
    if (body.length_meters !== undefined) {
      productPatch.length_meters = body.length_meters;
    }
    if (body.blouse_included !== undefined) {
      productPatch.blouse_included = body.blouse_included;
    }
    if (body.blouse_length_meters !== undefined) {
      productPatch.blouse_length_meters = body.blouse_length_meters;
    }
    if (body.care_instructions !== undefined) {
      productPatch.care_instructions = body.care_instructions;
    }
    if (body.hsn_code !== undefined && body.hsn_code.trim()) {
      productPatch.hsn_code = body.hsn_code.trim();
    }
    if (body.gst_rate_percent !== undefined) {
      productPatch.gst_rate_percent = Math.round(body.gst_rate_percent);
    }
    if (body.base_price_inr !== undefined) {
      const roundedBase = Math.round(body.base_price_inr);
      if (roundedBase <= 0) {
        return NextResponse.json(
          { error: "base_price_inr must be greater than 0." },
          { status: 400 }
        );
      }
      productPatch.base_price_inr = roundedBase;
    }
    if (body.compare_at_price_inr !== undefined) {
      if (
        body.compare_at_price_inr === null ||
        body.compare_at_price_inr === ""
      ) {
        productPatch.compare_at_price_inr = null;
      } else {
        const n = toFiniteInt(body.compare_at_price_inr);
        productPatch.compare_at_price_inr = n && n > 0 ? n : null;
      }
    }
    if (body.is_featured !== undefined) {
      productPatch.is_featured = body.is_featured;
    }
    if (body.is_bridal_couture !== undefined) {
      productPatch.is_bridal_couture = body.is_bridal_couture;
    }
    if (body.is_active !== undefined) {
      productPatch.is_active = body.is_active;
    }
    if (body.fabric_stories !== undefined) {
      productPatch.fabric_stories = body.fabric_stories as FabricDetailStory[];
    }

    const targetVariantId = body.variantId ?? body.variant_id;
    const quickStock = toFiniteInt(body.stock_qty);
    const quickPrice = toFiniteInt(body.price_inr);
    const quickCogs = toFiniteInt(body.cogs_inr);
    const hasQuickVariantEdit =
      quickStock !== undefined ||
      quickPrice !== undefined ||
      quickCogs !== undefined;
    const incomingVariants = body.variants ?? null;

    if (
      Object.keys(productPatch).length === 0 &&
      !incomingVariants &&
      !hasQuickVariantEdit
    ) {
      return NextResponse.json(
        { error: "No valid product fields provided." },
        { status: 400 }
      );
    }

    const nowIso = new Date().toISOString();

    if (isSupabaseConfigured()) {
      const admin = createSupabaseAdminClient();
      if (!admin) {
        return NextResponse.json(
          { error: "Storage service is not configured." },
          { status: 500 }
        );
      }

      const { data: existingRow, error: fetchErr } = await admin
        .from("products")
        .select("*, variants:product_variants(*)")
        .eq("id", id)
        .maybeSingle();

      if (fetchErr) {
        console.error("[admin/products/id] Fetch product error:", fetchErr);
        return NextResponse.json(
          { error: "Failed to load product." },
          { status: 500 }
        );
      }
      if (!existingRow) {
        return NextResponse.json(
          { error: "Product not found." },
          { status: 404 }
        );
      }

      const existingProduct = existingRow as unknown as Product;

      if (typeof productPatch.collection_id === "string") {
        const resolvedCol = await resolveOrSeedSupabaseCollectionId(
          admin,
          productPatch.collection_id,
          body.collection_slug,
          body.collection_name
        );
        if (resolvedCol.errorMessage) {
          console.error(
            "[admin/products/id] Collection check error:",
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
        productPatch.collection_id = resolvedCol.collectionId;
      }

      if (Object.keys(productPatch).length > 0) {
        const { error: updErr } = await admin
          .from("products")
          .update({ ...productPatch, updated_at: nowIso })
          .eq("id", id);
        if (updErr) {
          if (updErr.code === "23505") {
            return NextResponse.json(
              { error: "A product with this slug already exists." },
              { status: 409 }
            );
          }
          console.error("[admin/products/id] Product update error:", updErr);
          return NextResponse.json(
            { error: "Failed to update product." },
            { status: 500 }
          );
        }
      }

      if (incomingVariants) {
        const existingIds = new Set(
          (existingProduct.variants ?? []).map((v) => v.id)
        );
        const keptIds = new Set<string>();
        let hasDefault = incomingVariants.some((v) => Boolean(v.is_default));

        for (let idx = 0; idx < incomingVariants.length; idx += 1) {
          const v = incomingVariants[idx];
          const vId = v.id ? v.id.trim() : "";
          const isDef = Boolean(v.is_default) || (!hasDefault && idx === 0);
          if (!hasDefault && idx === 0) hasDefault = true;

          const primaryImg =
            v.primary_image && v.primary_image.trim()
              ? v.primary_image.trim()
              : DEFAULT_SAREE_IMAGE;

          const variantRow = {
            product_id: id,
            sku:
              v.sku && v.sku.trim()
                ? v.sku.trim().toUpperCase()
                : `JIV-${Date.now().toString(36).toUpperCase().slice(-5)}-${idx + 1}`,
            color_name:
              v.color_name && v.color_name.trim()
                ? v.color_name.trim()
                : "Signature Shade",
            color_hex:
              v.color_hex && v.color_hex.trim()
                ? v.color_hex.trim()
                : "#461D28",
            price_inr:
              toFiniteInt(v.price_inr) ??
              (productPatch.base_price_inr as number | undefined) ??
              existingProduct.base_price_inr,
            compare_at_price_inr:
              v.compare_at_price_inr === null || v.compare_at_price_inr === ""
                ? null
                : (toFiniteInt(v.compare_at_price_inr) ?? null),
            cogs_inr: toFiniteInt(v.cogs_inr) ?? 0,
            stock_qty: toFiniteInt(v.stock_qty) ?? 0,
            primary_image: primaryImg,
            secondary_image:
              v.secondary_image && v.secondary_image.trim()
                ? v.secondary_image.trim()
                : primaryImg,
            detail_images: Array.isArray(v.detail_images)
              ? v.detail_images.filter((img) => img.trim().length > 0)
              : [],
            preview_video_url:
              v.preview_video_url && v.preview_video_url.trim()
                ? v.preview_video_url.trim()
                : null,
            is_default: isDef,
          };

          if (vId && existingIds.has(vId)) {
            keptIds.add(vId);
            const { error: varUpdErr } = await admin
              .from("product_variants")
              .update(variantRow)
              .eq("id", vId)
              .eq("product_id", id);
            if (varUpdErr) {
              if (varUpdErr.code === "23505") {
                return NextResponse.json(
                  { error: `Variant SKU "${variantRow.sku}" already exists.` },
                  { status: 409 }
                );
              }
              console.error(
                "[admin/products/id] Variant update error:",
                varUpdErr
              );
              return NextResponse.json(
                { error: "Failed to update product variant." },
                { status: 500 }
              );
            }
          } else {
            const { error: varInsErr } = await admin
              .from("product_variants")
              .insert(variantRow);
            if (varInsErr) {
              if (varInsErr.code === "23505") {
                return NextResponse.json(
                  { error: `Variant SKU "${variantRow.sku}" already exists.` },
                  { status: 409 }
                );
              }
              console.error(
                "[admin/products/id] Variant insert error:",
                varInsErr
              );
              return NextResponse.json(
                { error: "Failed to create product variant." },
                { status: 500 }
              );
            }
          }
        }

        for (const oldId of existingIds) {
          if (!keptIds.has(oldId)) {
            const { error: varDelErr } = await admin
              .from("product_variants")
              .delete()
              .eq("id", oldId)
              .eq("product_id", id);
            if (varDelErr) {
              if (varDelErr.code === "23503") {
                return NextResponse.json(
                  {
                    error:
                      "Cannot remove a variant that is referenced by existing orders.",
                  },
                  { status: 409 }
                );
              }
              console.error(
                "[admin/products/id] Variant delete error:",
                varDelErr
              );
              return NextResponse.json(
                { error: "Failed to remove product variant." },
                { status: 500 }
              );
            }
          }
        }
      } else if (hasQuickVariantEdit) {
        const variants = existingProduct.variants ?? [];
        if (
          targetVariantId &&
          !variants.some((v) => v.id === targetVariantId)
        ) {
          return NextResponse.json(
            { error: "Target variant not found for this product." },
            { status: 404 }
          );
        }

        const variant =
          (targetVariantId
            ? variants.find((v) => v.id === targetVariantId)
            : undefined) ??
          variants.find((v) => v.is_default) ??
          variants[0];

        if (variant) {
          const variantPatch: Record<string, unknown> = {};
          if (quickStock !== undefined) variantPatch.stock_qty = quickStock;
          if (quickPrice !== undefined) variantPatch.price_inr = quickPrice;
          if (quickCogs !== undefined) variantPatch.cogs_inr = quickCogs;

          const { error: quickVarErr } = await admin
            .from("product_variants")
            .update(variantPatch)
            .eq("id", variant.id)
            .eq("product_id", id);

          if (quickVarErr) {
            console.error(
              "[admin/products/id] Quick variant update error:",
              quickVarErr
            );
            return NextResponse.json(
              { error: "Failed to update product variant." },
              { status: 500 }
            );
          }

          if (
            quickPrice !== undefined &&
            variant.is_default &&
            productPatch.base_price_inr === undefined
          ) {
            const { error: basePriceErr } = await admin
              .from("products")
              .update({ base_price_inr: quickPrice, updated_at: nowIso })
              .eq("id", id);
            if (basePriceErr) {
              console.error(
                "[admin/products/id] Base price sync error:",
                basePriceErr
              );
              return NextResponse.json(
                { error: "Failed to sync product base price." },
                { status: 500 }
              );
            }
          }
        }
      }

      const { data: updatedRow, error: reloadErr } = await admin
        .from("products")
        .select(
          "*, variants:product_variants(*), collection:collections(slug, name)"
        )
        .eq("id", id)
        .single();

      if (reloadErr || !updatedRow) {
        console.error("[admin/products/id] Reload error:", reloadErr);
        return NextResponse.json(
          { error: "Failed to reload updated product." },
          { status: 500 }
        );
      }

      const col = (updatedRow as Record<string, unknown>).collection as {
        slug?: string;
        name?: string;
      } | null;

      const product: Product = {
        ...(updatedRow as unknown as Product),
        collection_slug: col?.slug,
        collection_name: col?.name,
      };

      revalidateProductCaches(product.slug);
      return NextResponse.json({ product });
    }

    // Demo Store mode
    const demoStore = getDemoStoreMutable();
    const index = demoStore.products.findIndex((p) => p.id === id);
    if (index === -1) {
      return NextResponse.json(
        { error: "Product not found." },
        { status: 404 }
      );
    }

    const current = demoStore.products[index];
    const nextCollectionId =
      (productPatch.collection_id as string | undefined) ??
      current.collection_id;
    const matchedCol = demoStore.collections.find(
      (c) => c.id === nextCollectionId
    );
    if (!matchedCol) {
      return NextResponse.json(
        { error: "Invalid collection_id: collection not found." },
        { status: 400 }
      );
    }

    let nextVariants: ProductVariant[] = current.variants;

    if (incomingVariants) {
      let hasDefault = incomingVariants.some((v) => Boolean(v.is_default));
      nextVariants = incomingVariants.map((v, idx) => {
        const isDef = Boolean(v.is_default) || (!hasDefault && idx === 0);
        if (!hasDefault && idx === 0) hasDefault = true;

        const existingVar = v.id
          ? current.variants.find((cv) => cv.id === v.id)
          : undefined;
        const primaryImg =
          v.primary_image && v.primary_image.trim()
            ? v.primary_image.trim()
            : existingVar?.primary_image || DEFAULT_SAREE_IMAGE;

        return {
          id: existingVar?.id ?? `var-${randomUUID().slice(0, 8)}`,
          product_id: id,
          sku:
            v.sku && v.sku.trim()
              ? v.sku.trim().toUpperCase()
              : existingVar?.sku ||
                `JIV-${Date.now().toString(36).toUpperCase().slice(-5)}-${idx + 1}`,
          color_name:
            v.color_name && v.color_name.trim()
              ? v.color_name.trim()
              : existingVar?.color_name || "Signature Shade",
          color_hex:
            v.color_hex && v.color_hex.trim()
              ? v.color_hex.trim()
              : existingVar?.color_hex || "#461D28",
          price_inr:
            toFiniteInt(v.price_inr) ??
            (productPatch.base_price_inr as number | undefined) ??
            existingVar?.price_inr ??
            current.base_price_inr,
          compare_at_price_inr:
            v.compare_at_price_inr === null || v.compare_at_price_inr === ""
              ? null
              : (toFiniteInt(v.compare_at_price_inr) ??
                existingVar?.compare_at_price_inr ??
                null),
          cogs_inr: toFiniteInt(v.cogs_inr) ?? existingVar?.cogs_inr ?? 0,
          stock_qty: toFiniteInt(v.stock_qty) ?? existingVar?.stock_qty ?? 0,
          primary_image: primaryImg,
          secondary_image:
            v.secondary_image && v.secondary_image.trim()
              ? v.secondary_image.trim()
              : existingVar?.secondary_image || primaryImg,
          detail_images: Array.isArray(v.detail_images)
            ? v.detail_images.filter((img) => img.trim().length > 0)
            : existingVar?.detail_images ?? [],
          preview_video_url:
            v.preview_video_url && v.preview_video_url.trim()
              ? v.preview_video_url.trim()
              : v.preview_video_url === null
                ? null
                : existingVar?.preview_video_url ?? null,
          is_default: isDef,
        };
      });
    } else if (hasQuickVariantEdit) {
      if (
        targetVariantId &&
        !current.variants.some((v) => v.id === targetVariantId)
      ) {
        return NextResponse.json(
          { error: "Target variant not found for this product." },
          { status: 404 }
        );
      }

      const targetVar =
        (targetVariantId
          ? current.variants.find((v) => v.id === targetVariantId)
          : undefined) ??
        current.variants.find((v) => v.is_default) ??
        current.variants[0];

      if (targetVar) {
        nextVariants = current.variants.map((v) =>
          v.id === targetVar.id
            ? {
                ...v,
                stock_qty: quickStock ?? v.stock_qty,
                price_inr: quickPrice ?? v.price_inr,
                cogs_inr: quickCogs ?? v.cogs_inr,
              }
            : v
        );

        if (
          quickPrice !== undefined &&
          targetVar.is_default &&
          productPatch.base_price_inr === undefined
        ) {
          productPatch.base_price_inr = quickPrice;
        }
      }
    }

    const updated: Product = {
      ...current,
      ...(productPatch as Partial<Product>),
      collection_slug: matchedCol.slug,
      collection_name: matchedCol.name,
      variants: nextVariants,
      updated_at: nowIso,
    };

    demoStore.products[index] = updated;
    revalidateProductCaches(updated.slug);

    return NextResponse.json({ product: updated });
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
    console.error("[admin/products/id] PATCH unexpected error:", err);
    return NextResponse.json(
      { error: "Failed to update product." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireRole(["admin", "merchandiser"]);
    const { id } = await context.params;

    if (!isValidProductOrCollectionId(id)) {
      return NextResponse.json(
        { error: "Invalid product identifier." },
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
        .from("products")
        .select("id, slug")
        .eq("id", id)
        .maybeSingle();

      if (fetchErr) {
        console.error("[admin/products/id] DELETE fetch error:", fetchErr);
        return NextResponse.json(
          { error: "Failed to load product." },
          { status: 500 }
        );
      }

      if (!existing) {
        return NextResponse.json(
          { error: "Product not found." },
          { status: 404 }
        );
      }

      const archiveFallback = async () => {
        const { error: archiveErr } = await admin
          .from("products")
          .update({ is_active: false, updated_at: new Date().toISOString() })
          .eq("id", id);
        if (archiveErr) {
          console.error(
            "[admin/products/id] DELETE archive fallback error:",
            archiveErr
          );
          return NextResponse.json(
            { error: "Failed to archive product." },
            { status: 500 }
          );
        }
        revalidateProductCaches(existing.slug as string);
        return NextResponse.json({ deleted: false, archived: true, id });
      };

      const { error: varDelErr } = await admin
        .from("product_variants")
        .delete()
        .eq("product_id", id);

      if (varDelErr) {
        if (varDelErr.code === "23503") {
          return archiveFallback();
        }
        console.error(
          "[admin/products/id] DELETE variants error:",
          varDelErr
        );
        return NextResponse.json(
          { error: "Failed to delete product variants." },
          { status: 500 }
        );
      }

      const { error: deleteErr } = await admin
        .from("products")
        .delete()
        .eq("id", id);

      if (deleteErr) {
        if (deleteErr.code === "23503") {
          return archiveFallback();
        }
        console.error("[admin/products/id] DELETE product error:", deleteErr);
        return NextResponse.json(
          { error: "Failed to delete product." },
          { status: 500 }
        );
      }

      revalidateProductCaches(existing.slug as string);
      return NextResponse.json({ deleted: true, id });
    }

    const demoStore = getDemoStoreMutable();
    const index = demoStore.products.findIndex((p) => p.id === id);
    if (index === -1) {
      return NextResponse.json(
        { error: "Product not found." },
        { status: 404 }
      );
    }

    const [removed] = demoStore.products.splice(index, 1);
    revalidateProductCaches(removed.slug);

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
    console.error("[admin/products/id] DELETE unexpected error:", err);
    return NextResponse.json(
      { error: "Failed to delete product." },
      { status: 500 }
    );
  }
}
