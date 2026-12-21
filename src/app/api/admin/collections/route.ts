import { revalidatePath, revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCollections, getDemoStoreMutable, recordAdminActivity } from "@/lib/data/store";
import { sanitizePlainText, sanitizeSafeUrl } from "@/lib/security/sanitize";
import { formatZodError } from "@/lib/security/validation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/supabase/auth";
import { isDemoModeAllowed, isSupabaseConfigured } from "@/lib/supabase/config";
import { formatSupabaseMutationError } from "@/lib/supabase/errors";

const CreateCollectionSchema = z
  .object({
    name: z
      .string()
      .transform((val) => sanitizePlainText(val, 80))
      .refine((val) => val.length >= 2, "Collection name is required."),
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
    hero_image: z
      .string()
      .trim()
      .max(2048)
      .optional(),
    display_order: z.number().int().min(0).max(100).optional(),
    is_featured: z.boolean().optional(),
  })
  .strict();

function slugifyName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export async function GET() {
  try {
    await requireRole(["admin", "merchandiser", "accountant"]);
    const collections = await getCollections();
    return NextResponse.json({ collections });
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
    return NextResponse.json(
      { error: "Failed to load collections." },
      { status: 500 }
    );
  }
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

    const parsed = CreateCollectionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: formatZodError(parsed.error) },
        { status: 400 }
      );
    }

    const slug = parsed.data.slug || slugifyName(parsed.data.name);
    if (!slug) {
      return NextResponse.json(
        { error: "Could not derive a valid URL slug for collection." },
        { status: 400 }
      );
    }

    const safeHero =
      (parsed.data.hero_image
        ? sanitizeSafeUrl(parsed.data.hero_image, {
            allowRelative: true,
            allowHttpInDev: false,
          })
        : null) ||
      "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1400&q=85";

    if (!isSupabaseConfigured()) {
      if (!isDemoModeAllowed()) {
        return NextResponse.json(
          { error: "Supabase is not configured." },
          { status: 503 }
        );
      }
      const demoStore = getDemoStoreMutable();
      if (demoStore.collections.some((c) => c.slug.toLowerCase() === slug)) {
        return NextResponse.json(
          { error: `A collection with slug "${slug}" already exists.` },
          { status: 409 }
        );
      }
      const created = {
        id: `col-${slug}`,
        slug,
        name: parsed.data.name,
        subtitle: parsed.data.subtitle ?? "",
        description: parsed.data.description ?? "",
        hero_image: safeHero,
        display_order: parsed.data.display_order ?? demoStore.collections.length + 1,
        is_featured: parsed.data.is_featured ?? true,
        created_at: new Date().toISOString(),
      };
      demoStore.collections.push(created);
      revalidateTag("collections", { expire: 0 });
      revalidatePath("/", "layout");
      revalidatePath("/");
      revalidatePath("/collections");
      revalidatePath("/collections/[slug]", "page");
      return NextResponse.json({ collection: created }, { status: 201 });
    }

    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json(
        { error: "SUPABASE_SERVICE_ROLE_KEY is not configured." },
        { status: 503 }
      );
    }

    const { data, error } = await admin
      .from("collections")
      .insert({
        slug,
        name: parsed.data.name,
        subtitle: parsed.data.subtitle ?? "",
        description: parsed.data.description ?? "",
        hero_image: safeHero,
        display_order: parsed.data.display_order ?? 10,
        is_featured: parsed.data.is_featured ?? true,
      })
      .select("*")
      .single();

    if (error || !data) {
      if (error?.code === "23505") {
        return NextResponse.json(
          { error: `A collection with slug "${slug}" already exists.` },
          { status: 409 }
        );
      }
      return NextResponse.json(
        {
          error: formatSupabaseMutationError(
            error,
            "Failed to create collection."
          ),
        },
        { status: 500 }
      );
    }

    await recordAdminActivity({
      actor_email: session.email ?? "admin@jivfashion.in",
      action: "created_collection",
      section: "Catalog & Inventory",
      detail: `Created collection "${parsed.data.name}" (/${slug}).`,
    });

    revalidateTag("collections", { expire: 0 });
    revalidatePath("/", "layout");
    revalidatePath("/");
    revalidatePath("/collections");
    revalidatePath("/collections/[slug]", "page");

    return NextResponse.json({ collection: data }, { status: 201 });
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
    console.error("[admin/collections] Unexpected error:", err);
    return NextResponse.json(
      { error: "Failed to create collection." },
      { status: 500 }
    );
  }
}
