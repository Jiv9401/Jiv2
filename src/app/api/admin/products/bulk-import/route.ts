import { randomUUID } from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";
import { NextRequest, NextResponse, connection } from "next/server";
import { SEED_COLLECTIONS } from "@/data/seed";
import {
  getCollections,
  getDemoStoreMutable,
  recordAdminActivity,
} from "@/lib/data/store";
import {
  escapeCsvFormulaCell,
  sanitizeSafeUrl,
} from "@/lib/security/sanitize";
import {
  AdminBulkImportSchema,
  formatZodError,
} from "@/lib/security/validation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/supabase/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { Collection, Product, ProductVariant } from "@/types/database";

const MAX_BULK_IMPORT_ROWS = 500;

const CSV_HEADERS = [
  "Title",
  "Subtitle",
  "Slug",
  "CollectionSlug",
  "Fabric",
  "WeaveOrigin",
  "ZariGrade",
  "HSN",
  "GSTRate",
  "SKU",
  "ColorName",
  "ColorHex",
  "PriceINR",
  "CompareAtINR",
  "COGSINR",
  "StockQty",
  "PrimaryImageURL",
  "SecondaryImageURL",
] as const;

const SAMPLE_ROWS = [
  [
    "Kashi Gold Tissue Banarasi",
    "Handwoven Pure Katan Silk & Real Zari",
    "kashi-gold-tissue-banarasi",
    "banarasi",
    "Pure Katan Silk Tissue",
    "Varanasi, India",
    "2G Tested Heritage Zari",
    "5007",
    "5",
    "JIV-BNR-101-SLV",
    "Antique Champagne",
    "#C8A97E",
    "48500",
    "54000",
    "26500",
    "6",
    "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1100&q=85",
    "https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=1100&q=85",
  ],
  [
    "Kashi Gold Tissue Banarasi",
    "Handwoven Pure Katan Silk & Real Zari",
    "kashi-gold-tissue-banarasi",
    "banarasi",
    "Pure Katan Silk Tissue",
    "Varanasi, India",
    "2G Tested Heritage Zari",
    "5007",
    "5",
    "JIV-BNR-101-MRN",
    "Sindoor Maroon",
    "#5E1924",
    "48500",
    "54000",
    "26500",
    "4",
    "https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=1100&q=85",
    "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1100&q=85",
  ],
];

const FALLBACK_SAREE_IMAGE =
  "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1100&q=85";

function isPrivateOrLocalHostname(hostname: string): boolean {
  const h = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !h ||
    h === "localhost" ||
    h.endsWith(".localhost") ||
    h.endsWith(".local") ||
    h.endsWith(".internal") ||
    h === "::1" ||
    h === "::" ||
    h.startsWith("fe80:") ||
    h.startsWith("fc") ||
    h.startsWith("fd")
  ) {
    return true;
  }

  const ipv4Candidate = h.startsWith("::ffff:") ? h.slice(7) : h;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ipv4Candidate)) {
    const parts = ipv4Candidate.split(".").map(Number);
    const [a, b] = parts;
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return true;
    }
  }

  if (/^(0x[0-9a-f]+|\d+)$/i.test(h)) {
    return true;
  }

  return false;
}

function validateStrictBulkImageUrl(raw: string): string | null {
  const safe = sanitizeSafeUrl(raw, {
    allowRelative: true,
    allowHttpInDev: false,
  });
  if (!safe) return null;
  if (safe.startsWith("/")) return safe;

  try {
    const parsed = new URL(safe);
    if (isPrivateOrLocalHostname(parsed.hostname)) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function getRowField(
  row: Record<string, string | number>,
  targetKey: string
): string {
  if (row[targetKey] !== undefined && row[targetKey] !== null) {
    return String(row[targetKey]).trim();
  }
  const lower = targetKey.toLowerCase();
  for (const [key, val] of Object.entries(row)) {
    if (key.trim().toLowerCase() === lower && val !== undefined && val !== null) {
      return String(val).trim();
    }
  }
  return "";
}

function buildImageLookup(imageZipUrls?: Record<string, string>): {
  lookup: Map<string, string>;
  invalidKey?: string;
} {
  const lookup = new Map<string, string>();
  if (!imageZipUrls || typeof imageZipUrls !== "object") {
    return { lookup };
  }

  for (const [rawKey, rawUrl] of Object.entries(imageZipUrls)) {
    if (typeof rawUrl !== "string" || !rawUrl.trim()) continue;
    const validUrl = validateStrictBulkImageUrl(rawUrl);
    if (!validUrl) {
      return { lookup, invalidKey: rawKey };
    }
    const keyLower = rawKey.trim().toLowerCase();
    lookup.set(keyLower, validUrl);
    const baseName = keyLower.split(/[\\/]/).pop();
    if (baseName) {
      lookup.set(baseName, validUrl);
      const withoutExt = baseName.replace(/\.[^.]+$/, "");
      if (withoutExt) lookup.set(withoutExt, validUrl);
    }
  }
  return { lookup };
}

function resolveImageUrl(
  rawUrl: string,
  sku: string,
  imageLookup: Map<string, string>,
  fallback: string
): { url: string | null; invalid: boolean } {
  if (rawUrl) {
    const looksLikeUrlOrPath =
      rawUrl.includes(":") ||
      rawUrl.startsWith("/") ||
      rawUrl.startsWith("\\");
    if (looksLikeUrlOrPath) {
      const valid = validateStrictBulkImageUrl(rawUrl);
      if (!valid) {
        return { url: null, invalid: true };
      }
      return { url: valid, invalid: false };
    }

    const lower = rawUrl.toLowerCase();
    const baseName = lower.split(/[\\/]/).pop() ?? lower;
    const mapped = imageLookup.get(lower) ?? imageLookup.get(baseName);
    if (mapped) return { url: mapped, invalid: false };
  }

  if (sku) {
    const skuLower = sku.toLowerCase();
    const matched =
      imageLookup.get(skuLower) ??
      imageLookup.get(`${skuLower}.jpg`) ??
      imageLookup.get(`${skuLower}.jpeg`) ??
      imageLookup.get(`${skuLower}.png`) ??
      imageLookup.get(`${skuLower}.webp`);
    if (matched) return { url: matched, invalid: false };
  }

  return { url: fallback, invalid: false };
}

function parsePositiveInt(raw: string, fallback = 0): number {
  if (!raw) return fallback;
  const cleaned = raw.replace(/[₹,\s]/g, "");
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : fallback;
}

export async function GET() {
  await connection();
  try {
    await requireRole(["admin", "merchandiser"]);

    const csvLines = [
      CSV_HEADERS.map(escapeCsvFormulaCell).join(","),
      ...SAMPLE_ROWS.map((row) => row.map(escapeCsvFormulaCell).join(",")),
    ];
    const csvContent = csvLines.join("\r\n");

    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition":
          'attachment; filename="jiv-sarees-bulk-import-template.csv"',
        "Cache-Control": "no-store",
      },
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
    console.error("[admin/products/bulk-import] GET error:", err);
    return NextResponse.json(
      { error: "Failed to generate CSV template." },
      { status: 500 }
    );
  }
}

interface ParsedGroup {
  slug: string;
  title: string;
  subtitle: string;
  collectionId: string;
  collectionSlug?: string;
  collectionName?: string;
  fabric: string;
  weaveOrigin: string;
  zariGrade: string;
  hsnCode: string;
  gstRatePercent: number;
  basePriceInr: number;
  compareAtPriceInr: number | null;
  variants: Array<Omit<ProductVariant, "id" | "product_id">>;
  rowCount: number;
}

function resolveUniqueSkus(
  variants: Array<Omit<ProductVariant, "id" | "product_id">>,
  existingSkus: Set<string>
): Array<Omit<ProductVariant, "id" | "product_id">> {
  return variants.map((v) => {
    let finalSku = v.sku.toUpperCase();
    while (existingSkus.has(finalSku)) {
      finalSku = `${v.sku.toUpperCase()}-${randomUUID().slice(0, 4).toUpperCase()}`;
    }
    existingSkus.add(finalSku);
    return {
      ...v,
      sku: finalSku,
    };
  });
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

    const parsed = AdminBulkImportSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: formatZodError(parsed.error) },
        { status: 400 }
      );
    }

    const { rows, imageZipUrls } = parsed.data;
    if (rows.length > MAX_BULK_IMPORT_ROWS) {
      return NextResponse.json(
        {
          error: `Maximum ${MAX_BULK_IMPORT_ROWS} rows may be imported in a single batch.`,
        },
        { status: 400 }
      );
    }

    const { lookup: imageLookup, invalidKey } = buildImageLookup(imageZipUrls);
    if (invalidKey) {
      return NextResponse.json(
        {
          error: `Invalid image URL for "${invalidKey}": must be a public https:// or / relative URL.`,
        },
        { status: 400 }
      );
    }

    let collections = await getCollections();
    if (collections.length === 0 && isSupabaseConfigured()) {
      const admin = createSupabaseAdminClient();
      if (admin) {
        const { data: seededCols } = await admin
          .from("collections")
          .upsert(
            SEED_COLLECTIONS.map((c) => ({
              slug: c.slug,
              name: c.name,
              subtitle: c.subtitle,
              description: c.description,
              hero_image: c.hero_image,
              display_order: c.display_order,
              is_featured: c.is_featured,
            })),
            { onConflict: "slug" }
          )
          .select("*");
        if (seededCols && seededCols.length > 0) {
          collections = seededCols as Collection[];
          revalidateTag("collections", { expire: 0 });
        }
      }
    }
    const fallbackCollection = collections[0];
    if (!fallbackCollection) {
      return NextResponse.json(
        { error: "No collections exist to attach imported products." },
        { status: 400 }
      );
    }

    const errors: Array<{ row: number; message: string }> = [];
    const groups = new Map<string, ParsedGroup>();

    rows.forEach((row, idx) => {
      const rowNum = idx + 1;

      const title = getRowField(row, "Title");
      if (!title) {
        errors.push({ row: rowNum, message: "Title is required." });
        return;
      }

      const priceInr = parsePositiveInt(getRowField(row, "PriceINR"), 0);
      if (priceInr <= 0 || priceInr > 50_000_000) {
        errors.push({
          row: rowNum,
          message: "PriceINR must be a positive number.",
        });
        return;
      }

      const rawSlug = getRowField(row, "Slug");
      const slug = slugify(rawSlug || title) || `saree-${Date.now()}-${rowNum}`;

      const colSlugRaw = getRowField(row, "CollectionSlug").toLowerCase();
      let matchedCol = fallbackCollection;
      if (colSlugRaw) {
        const foundCol = collections.find(
          (c) =>
            c.slug.toLowerCase() === colSlugRaw ||
            c.name.toLowerCase() === colSlugRaw
        );
        if (!foundCol) {
          errors.push({
            row: rowNum,
            message: `Unknown CollectionSlug "${colSlugRaw}".`,
          });
          return;
        }
        matchedCol = foundCol;
      }

      const compareRaw = parsePositiveInt(getRowField(row, "CompareAtINR"), 0);
      const compareAtPriceInr = compareRaw > priceInr ? compareRaw : null;
      const cogsInr = parsePositiveInt(getRowField(row, "COGSINR"), 0);
      const stockQty = Math.min(
        100_000,
        parsePositiveInt(getRowField(row, "StockQty"), 5)
      );
      const gstRate = Math.min(
        28,
        parsePositiveInt(getRowField(row, "GSTRate"), 5)
      );

      const rawColorHex = getRowField(row, "ColorHex");
      const colorHex = /^#[0-9a-fA-F]{3,8}$/.test(rawColorHex)
        ? rawColorHex
        : "#461D28";

      const rawHsn = getRowField(row, "HSN");
      const hsnCode = /^[0-9A-Za-z-]{1,16}$/.test(rawHsn) ? rawHsn : "5007";

      const skuRaw = getRowField(row, "SKU").toUpperCase();
      const sku =
        skuRaw ||
        `JIV-${slug.slice(0, 4).toUpperCase()}-${Date.now().toString(36).toUpperCase().slice(-4)}-${rowNum}`;

      const primaryRes = resolveImageUrl(
        getRowField(row, "PrimaryImageURL"),
        sku,
        imageLookup,
        FALLBACK_SAREE_IMAGE
      );
      if (primaryRes.invalid || !primaryRes.url) {
        errors.push({
          row: rowNum,
          message:
            "PrimaryImageURL must be a public https:// or / relative URL.",
        });
        return;
      }

      const secondaryRes = resolveImageUrl(
        getRowField(row, "SecondaryImageURL"),
        `${sku}-2`,
        imageLookup,
        primaryRes.url
      );
      if (secondaryRes.invalid || !secondaryRes.url) {
        errors.push({
          row: rowNum,
          message:
            "SecondaryImageURL must be a public https:// or / relative URL.",
        });
        return;
      }

      const variant: Omit<ProductVariant, "id" | "product_id"> = {
        sku,
        color_name: getRowField(row, "ColorName") || "Signature Shade",
        color_hex: colorHex,
        price_inr: priceInr,
        compare_at_price_inr: compareAtPriceInr,
        cogs_inr: cogsInr,
        stock_qty: stockQty,
        primary_image: primaryRes.url,
        secondary_image: secondaryRes.url,
        detail_images: [],
        preview_video_url: null,
        is_default: false,
      };

      const existingGroup = groups.get(slug);
      if (existingGroup) {
        existingGroup.variants.push(variant);
        existingGroup.rowCount += 1;
      } else {
        variant.is_default = true;
        groups.set(slug, {
          slug,
          title,
          subtitle: getRowField(row, "Subtitle"),
          collectionId: matchedCol.id,
          collectionSlug: matchedCol.slug,
          collectionName: matchedCol.name,
          fabric: getRowField(row, "Fabric") || "Pure Handloom Silk",
          weaveOrigin: getRowField(row, "WeaveOrigin") || "Varanasi, India",
          zariGrade: getRowField(row, "ZariGrade") || "Tested Heritage Zari",
          hsnCode,
          gstRatePercent: gstRate,
          basePriceInr: priceInr,
          compareAtPriceInr,
          variants: [variant],
          rowCount: 1,
        });
      }
    });

    if (groups.size === 0) {
      return NextResponse.json({ importedCount: 0, errors }, { status: 400 });
    }

    let importedCount = 0;
    const nowIso = new Date().toISOString();

    if (isSupabaseConfigured()) {
      const admin = createSupabaseAdminClient();
      if (!admin) {
        return NextResponse.json(
          { error: "Storage service is not configured." },
          { status: 500 }
        );
      }

      const { data: existingVariantRows, error: skuFetchErr } = await admin
        .from("product_variants")
        .select("sku");

      if (skuFetchErr) {
        console.error(
          "[admin/products/bulk-import] Existing SKU fetch error:",
          skuFetchErr
        );
        return NextResponse.json(
          { error: "Failed to verify existing product SKUs." },
          { status: 500 }
        );
      }

      const existingSkus = new Set(
        (existingVariantRows ?? []).map((row) =>
          String((row as { sku?: unknown }).sku ?? "").toUpperCase()
        )
      );

      for (const group of groups.values()) {
        const { data: existingSlug, error: slugErr } = await admin
          .from("products")
          .select("id")
          .eq("slug", group.slug)
          .maybeSingle();

        if (slugErr) {
          console.error("[admin/products/bulk-import] Slug lookup error:", slugErr);
          errors.push({
            row: 0,
            message: `Failed to verify slug for "${group.title}".`,
          });
          continue;
        }

        const finalSlug = existingSlug
          ? `${group.slug}-${Date.now().toString(36).slice(-4)}`
          : group.slug;

        const { data: insertedProduct, error: prodErr } = await admin
          .from("products")
          .insert({
            slug: finalSlug,
            title: group.title,
            subtitle: group.subtitle,
            description: group.subtitle
              ? `${group.title} — ${group.subtitle}. Handcrafted in ${group.weaveOrigin}.`
              : `${group.title} handcrafted in ${group.weaveOrigin}.`,
            collection_id: group.collectionId,
            fabric: group.fabric,
            weave_origin: group.weaveOrigin,
            zari_grade: group.zariGrade,
            length_meters: 5.5,
            blouse_included: true,
            blouse_length_meters: 0.9,
            care_instructions:
              "Dry Clean Only. Store wrapped in breathable muslin.",
            hsn_code: group.hsnCode,
            gst_rate_percent: group.gstRatePercent,
            base_price_inr: group.basePriceInr,
            compare_at_price_inr: group.compareAtPriceInr,
            is_featured: false,
            is_bridal_couture: group.collectionSlug === "bridal",
            is_active: true,
            rating_avg: 5.0,
            review_count: 0,
            fabric_stories: [],
          })
          .select("id")
          .single();

        if (prodErr || !insertedProduct) {
          console.error("[admin/products/bulk-import] Product insert error:", prodErr);
          errors.push({
            row: 0,
            message: `Failed to import "${group.title}".`,
          });
          continue;
        }

        const resolvedVariants = resolveUniqueSkus(group.variants, existingSkus);
        const { error: varErr } = await admin.from("product_variants").insert(
          resolvedVariants.map((v) => ({
            ...v,
            product_id: insertedProduct.id,
          }))
        );

        if (varErr) {
          await admin.from("products").delete().eq("id", insertedProduct.id);
          console.error("[admin/products/bulk-import] Variant insert error:", varErr);
          errors.push({
            row: 0,
            message: `Failed to import variants for "${group.title}".`,
          });
          continue;
        }

        importedCount += group.rowCount;
      }
    } else {
      const demoStore = getDemoStoreMutable();
      const existingSkus = new Set(
        demoStore.products.flatMap((p) =>
          p.variants.map((v) => v.sku.toUpperCase())
        )
      );

      for (const group of groups.values()) {
        const slugTaken = demoStore.products.some((p) => p.slug === group.slug);
        const finalSlug = slugTaken
          ? `${group.slug}-${Date.now().toString(36).slice(-4)}`
          : group.slug;
        const productId = `prod-${randomUUID().slice(0, 8)}`;

        const resolvedVariants = resolveUniqueSkus(group.variants, existingSkus);
        const newProduct: Product = {
          id: productId,
          slug: finalSlug,
          title: group.title,
          subtitle: group.subtitle,
          description: group.subtitle
            ? `${group.title} — ${group.subtitle}. Handcrafted in ${group.weaveOrigin}.`
            : `${group.title} handcrafted in ${group.weaveOrigin}.`,
          collection_id: group.collectionId,
          collection_slug: group.collectionSlug,
          collection_name: group.collectionName,
          fabric: group.fabric,
          weave_origin: group.weaveOrigin,
          zari_grade: group.zariGrade,
          length_meters: 5.5,
          blouse_included: true,
          blouse_length_meters: 0.9,
          care_instructions:
            "Dry Clean Only. Store wrapped in breathable muslin.",
          hsn_code: group.hsnCode,
          gst_rate_percent: group.gstRatePercent,
          base_price_inr: group.basePriceInr,
          compare_at_price_inr: group.compareAtPriceInr,
          is_featured: false,
          is_bridal_couture: group.collectionSlug === "bridal",
          is_active: true,
          rating_avg: 5.0,
          review_count: 0,
          fabric_stories: [],
          variants: resolvedVariants.map((v, vIdx) => ({
            ...v,
            id: `var-${randomUUID().slice(0, 8)}-${vIdx}`,
            product_id: productId,
          })),
          created_at: nowIso,
          updated_at: nowIso,
        };

        demoStore.products.unshift(newProduct);
        importedCount += group.rowCount;
      }
    }

    await recordAdminActivity({
      actor_email: session.email ?? "admin@jivfashion.in",
      action: "bulk_imported_products",
      section: "Catalog & Inventory",
      detail: `Bulk imported ${importedCount} SKU row${importedCount === 1 ? "" : "s"} (${errors.length} error${errors.length === 1 ? "" : "s"}).`,
    });

    revalidateTag("products", { expire: 0 });
    revalidatePath("/", "layout");
    revalidatePath("/");
    revalidatePath("/collections");
    revalidatePath("/collections/[slug]", "page");
    revalidatePath("/sarees/[slug]", "page");

    return NextResponse.json({ importedCount, errors });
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
    console.error("[admin/products/bulk-import] Unexpected error:", err);
    return NextResponse.json(
      { error: "Failed to bulk import products." },
      { status: 500 }
    );
  }
}
