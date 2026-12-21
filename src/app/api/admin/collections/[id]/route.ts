import { revalidatePath, revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDemoStoreMutable, recordAdminActivity } from "@/lib/data/store";
import {
  isValidProductOrCollectionId,
  sanitizePlainText,
  sanitizeSafeUrl,
} from "@/lib/security/sanitize";
import { formatZodError } from "@/lib/security/validation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/supabase/auth";
import { isDemoModeAllowed, isSupabaseConfigured } from "@/lib/supabase/config";
import { formatSupabaseMutationError } from "@/lib/supabase/errors";

const CollectionPatchSchema = z
  .object({
    name: z
      .string()
      .transform((val) => sanitizePlainText(val, 80))
      .refine((val) => val.length >= 2, "Collection name is required.")
      .optional(),
    slug: z
      .string()
      .trim()
      .max(100)
      .regex(/^[a-z0-9-]+$/, "Slug must use lowercase letters, numbers, and hyphens.")
      .optional(),
    subtitle: z
      .string()
      .transform((val) => sanitizePlainText(val, 160))
      .optional(),
    description: z
      .string()
      .transform((val) => sanitizePlainText(val, 600))
      .optional(),
    hero_image: z.string().trim().max(2048).optional(),
    display_order: z.number().int().min(0).max(100).optional(),
    is_featured: z.boolean().optional(),
  })
  .strict();

function revalidateCollectionCaches(slug?: string) {
  revalidateTag("collections", { expire: 0 });
  revalidateTag("products", { expire: 0 });
  revalidatePath("/", "layout");
  revalidatePath("/");
  revalidatePath("/collections");
  revalidatePath("/collections/[slug]", "page");
  if (slug) {
    revalidatePath(`/collections/${slug}`);
  }
  revalidatePath("/sarees/[slug]", "page");
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRole(["admin", "merchandiser"]);
    const { id } = await context.params;

    if (!isValidProductOrCollectionId(id)) {
      return NextResponse.json(
        { error: "Invalid collection identifier." },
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

    const parsed = CollectionPatchSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: formatZodError(parsed.error) },
        { status: 400 }
      );
    }

    const body = parsed.data;
    const patch: Record<string, unknown> = {};
    if (body.name !== undefined) patch.name = body.name;
    if (body.slug !== undefined) patch.slug = body.slug;
    if (body.subtitle !== undefined) patch.subtitle = body.subtitle;
    if (body.description !== undefined) patch.description = body.description;
    if (body.display_order !== undefined) patch.display_order = body.display_order;
    if (body.is_featured !== undefined) patch.is_featured = body.is_featured;
    if (body.hero_image !== undefined) {
      const safeImg = sanitizeSafeUrl(body.hero_image, {
        allowRelative: true,
        allowHttpInDev: false,
      });
      if (safeImg) {
        patch.hero_image = safeImg;
      }
    }

    if (Object.keys(patch).length === 0) {
      return NextResponse.json(
        { error: "No valid collection fields provided." },
        { status: 400 }
      );
    }

    if (isSupabaseConfigured()) {
      const admin = createSupabaseAdminClient();
      if (!admin) {
        return NextResponse.json(
          { error: "SUPABASE_SERVICE_ROLE_KEY is not configured." },
          { status: 503 }
        );
      }

      const { data, error } = await admin
        .from("collections")
        .update(patch)
        .eq("id", id)
        .select("*")
        .maybeSingle();

      if (error) {
        if (error.code === "23505") {
          return NextResponse.json(
            { error: "A category with this slug already exists." },
            { status: 409 }
          );
        }
        return NextResponse.json(
          {
            error: formatSupabaseMutationError(
              error,
              "Failed to update category."
            ),
          },
          { status: 500 }
        );
      }

      if (!data) {
        return NextResponse.json(
          { error: "Category not found." },
          { status: 404 }
        );
      }

      await recordAdminActivity({
        actor_email: session.email ?? "admin@jivfashion.in",
        action: "updated_collection",
        section: "Catalog & Categories",
        detail: `Updated category "${String(data.name)}" (/${String(data.slug)}).`,
      });

      revalidateCollectionCaches(String(data.slug));
      return NextResponse.json({ collection: data });
    }

    if (!isDemoModeAllowed()) {
      return NextResponse.json(
        { error: "Supabase is not configured." },
        { status: 503 }
      );
    }

    const demoStore = getDemoStoreMutable();
    const idx = demoStore.collections.findIndex((c) => c.id === id);
    if (idx === -1) {
      return NextResponse.json(
        { error: "Category not found." },
        { status: 404 }
      );
    }
    const updated = { ...demoStore.collections[idx], ...patch };
    demoStore.collections[idx] = updated;
    revalidateCollectionCaches(updated.slug);
    return NextResponse.json({ collection: updated });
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
    console.error("[admin/collections/id] PATCH error:", err);
    return NextResponse.json(
      { error: "Failed to update category." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRole(["admin", "merchandiser"]);
    const { id } = await context.params;
    const reassignTo = request.nextUrl.searchParams.get("reassignTo")?.trim() ?? "";

    if (!isValidProductOrCollectionId(id)) {
      return NextResponse.json(
        { error: "Invalid collection identifier." },
        { status: 400 }
      );
    }

    if (reassignTo && (!isValidProductOrCollectionId(reassignTo) || reassignTo === id)) {
      return NextResponse.json(
        { error: "Invalid target category for saree reassignment." },
        { status: 400 }
      );
    }

    if (isSupabaseConfigured()) {
      const admin = createSupabaseAdminClient();
      if (!admin) {
        return NextResponse.json(
          { error: "SUPABASE_SERVICE_ROLE_KEY is not configured." },
          { status: 503 }
        );
      }

      const { data: existing, error: fetchErr } = await admin
        .from("collections")
        .select("*")
        .eq("id", id)
        .maybeSingle();

      if (fetchErr) {
        return NextResponse.json(
          {
            error: formatSupabaseMutationError(
              fetchErr,
              "Failed to inspect category."
            ),
          },
          { status: 500 }
        );
      }
      if (!existing) {
        return NextResponse.json(
          { error: "Category not found." },
          { status: 404 }
        );
      }

      const { count: productCount, error: countErr } = await admin
        .from("products")
        .select("id", { count: "exact", head: true })
        .eq("collection_id", id);

      if (countErr) {
        return NextResponse.json(
          { error: "Failed to check sarees assigned to category." },
          { status: 500 }
        );
      }

      if ((productCount ?? 0) > 0) {
        if (!reassignTo) {
          return NextResponse.json(
            {
              error: `${productCount} saree(s) belong to "${String(existing.name)}". Reassign or move them before removing this category.`,
              productCount,
            },
            { status: 409 }
          );
        }

        const { data: targetCol, error: targetErr } = await admin
          .from("collections")
          .select("id")
          .eq("id", reassignTo)
          .maybeSingle();

        if (targetErr || !targetCol) {
          return NextResponse.json(
            { error: "Target reassignment category was not found." },
            { status: 400 }
          );
        }

        const { error: moveErr } = await admin
          .from("products")
          .update({
            collection_id: reassignTo,
            updated_at: new Date().toISOString(),
          })
          .eq("collection_id", id);

        if (moveErr) {
          return NextResponse.json(
            {
              error: formatSupabaseMutationError(
                moveErr,
                "Failed to move sarees to replacement category."
              ),
            },
            { status: 500 }
          );
        }
      }

      const { error: deleteErr } = await admin
        .from("collections")
        .delete()
        .eq("id", id);

      if (deleteErr) {
        return NextResponse.json(
          {
            error: formatSupabaseMutationError(
              deleteErr,
              "Failed to delete category."
            ),
          },
          { status: 500 }
        );
      }

      await recordAdminActivity({
        actor_email: session.email ?? "admin@jivfashion.in",
        action: "deleted_collection",
        section: "Catalog & Categories",
        detail: `Removed category "${String(existing.name)}" (/${String(existing.slug)}).`,
      });

      revalidateCollectionCaches(String(existing.slug));
      return NextResponse.json({ deleted: true, id, slug: existing.slug });
    }

    if (!isDemoModeAllowed()) {
      return NextResponse.json(
        { error: "Supabase is not configured." },
        { status: 503 }
      );
    }

    const demoStore = getDemoStoreMutable();
    const idx = demoStore.collections.findIndex((c) => c.id === id);
    if (idx === -1) {
      return NextResponse.json({ error: "Category not found." }, { status: 404 });
    }
    const assignedCount = demoStore.products.filter(
      (p) => p.collection_id === id
    ).length;
    if (assignedCount > 0) {
      if (!reassignTo) {
        return NextResponse.json(
          {
            error: `${assignedCount} saree(s) belong to "${demoStore.collections[idx].name}". Reassign them before deleting.`,
          },
          { status: 409 }
        );
      }
      const target = demoStore.collections.find((c) => c.id === reassignTo);
      if (!target) {
        return NextResponse.json(
          { error: "Target reassignment category not found." },
          { status: 400 }
        );
      }
      demoStore.products = demoStore.products.map((p) =>
        p.collection_id === id
          ? {
              ...p,
              collection_id: target.id,
              collection_slug: target.slug,
              collection_name: target.name,
            }
          : p
      );
    }
    const [removed] = demoStore.collections.splice(idx, 1);
    revalidateCollectionCaches(removed.slug);
    return NextResponse.json({ deleted: true, id, slug: removed.slug });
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
    console.error("[admin/collections/id] DELETE error:", err);
    return NextResponse.json(
      { error: "Failed to delete category." },
      { status: 500 }
    );
  }
}
