import { createClient } from "@supabase/supabase-js";
import { cacheLife, cacheTag } from "next/cache";
import {
  SEED_COLLECTIONS,
  SEED_PRODUCTS,
  SEED_REVIEWS,
  SEED_SITE_SETTINGS,
  withSiteSettingsDefaults,
} from "@/data/seed";
import { getDemoStoreMutable } from "@/lib/data/store";
import {
  getSupabasePublicEnv,
  isSupabaseConfigured,
} from "@/lib/supabase/config";
import type { Collection, Product, Review, SiteSettings } from "@/types/database";

const PUBLIC_PRODUCT_SELECT =
  "*, variants:product_variants(id, product_id, sku, color_name, color_hex, price_inr, compare_at_price_inr, stock_qty, primary_image, secondary_image, detail_images, preview_video_url, is_default), collection:collections(slug, name)" as const;

/**
 * Creates a stateless, cookie-free anon Supabase client so public catalog reads
 * can execute inside `"use cache"` scopes under Next.js `cacheComponents`.
 */
function createPublicSupabaseClient() {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const { url, anonKey } = getSupabasePublicEnv();
  return createClient(url, anonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

function sanitizePublicProduct(product: Product): Product {
  return {
    ...product,
    variants: (product.variants ?? []).map((variant) => {
      const publicVariant = { ...variant };
      delete publicVariant.cogs_inr;
      return publicVariant;
    }),
  };
}

function mapSupabaseProductRow(row: Record<string, unknown>): Product {
  const col = row.collection as { slug?: string; name?: string } | null;
  return sanitizePublicProduct({
    ...(row as unknown as Product),
    collection_slug: col?.slug,
    collection_name: col?.name,
  });
}

function getSeedCollectionsSorted(): Collection[] {
  return [...SEED_COLLECTIONS].sort(
    (a, b) => a.display_order - b.display_order
  );
}

function getSeedProductsFiltered(options?: {
  collectionSlug?: string;
  featuredOnly?: boolean;
}): Product[] {
  return SEED_PRODUCTS.filter((product) => {
    if (!product.is_active) return false;
    if (
      options?.collectionSlug &&
      product.collection_slug !== options.collectionSlug
    ) {
      return false;
    }
    if (options?.featuredOnly && !product.is_featured) {
      return false;
    }
    return true;
  }).map(sanitizePublicProduct);
}

export async function getPublicSiteSettings(): Promise<SiteSettings> {
  "use cache";
  cacheLife("minutes");
  cacheTag("site-settings");

  const supabase = createPublicSupabaseClient();
  if (!supabase) {
    return withSiteSettingsDefaults(getDemoStoreMutable().siteSettings);
  }

  const { data, error } = await supabase
    .from("site_settings")
    .select("*")
    .eq("id", "global")
    .maybeSingle();

  if (error || !data) {
    if (error) {
      console.warn(
        "[public-catalog] site_settings read fallback:",
        error.code,
        error.message
      );
    }
    return withSiteSettingsDefaults(SEED_SITE_SETTINGS);
  }

  return withSiteSettingsDefaults(data as Partial<SiteSettings>);
}

export async function getPublicCollections(): Promise<Collection[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("collections");

  const supabase = createPublicSupabaseClient();
  if (!supabase) {
    return getSeedCollectionsSorted();
  }

  const { data, error } = await supabase
    .from("collections")
    .select("*")
    .order("display_order", { ascending: true });

  if (error || !data) {
    return getSeedCollectionsSorted();
  }

  return data as Collection[];
}

export async function getPublicProducts(options?: {
  collectionSlug?: string;
  featuredOnly?: boolean;
}): Promise<Product[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("products");

  const supabase = createPublicSupabaseClient();
  if (!supabase) {
    return getSeedProductsFiltered(options);
  }

  let query = supabase
    .from("products")
    .select(PUBLIC_PRODUCT_SELECT)
    .eq("is_active", true)
    .order("created_at", { ascending: false });

  if (options?.featuredOnly) {
    query = query.eq("is_featured", true);
  }

  const { data, error } = await query;

  if (error || !data) {
    return getSeedProductsFiltered(options);
  }

  const mapped = (data as Record<string, unknown>[]).map(mapSupabaseProductRow);

  if (options?.collectionSlug) {
    return mapped.filter((p) => p.collection_slug === options.collectionSlug);
  }

  return mapped;
}

export async function getPublicProductBySlug(
  slug: string
): Promise<Product | null> {
  "use cache";
  cacheLife("hours");
  cacheTag("products", `product-${slug}`);

  const findSeedProduct = () => {
    const found =
      SEED_PRODUCTS.find((p) => p.slug === slug && p.is_active) ?? null;
    return found ? sanitizePublicProduct(found) : null;
  };

  const supabase = createPublicSupabaseClient();
  if (!supabase) {
    return findSeedProduct();
  }

  const { data, error } = await supabase
    .from("products")
    .select(PUBLIC_PRODUCT_SELECT)
    .eq("slug", slug)
    .eq("is_active", true)
    .maybeSingle();

  if (error) {
    return findSeedProduct();
  }

  return data
    ? mapSupabaseProductRow(data as Record<string, unknown>)
    : null;
}

export async function getPublicProductReviews(
  productId: string
): Promise<Review[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("reviews", `reviews-${productId}`);

  const getSeedReviews = () =>
    SEED_REVIEWS.filter((review) => review.product_id === productId);

  const supabase = createPublicSupabaseClient();
  if (!supabase) {
    return getSeedReviews();
  }

  const { data, error } = await supabase
    .from("reviews")
    .select(
      "id, product_id, user_name, city, rating, title, comment, verified_purchase, created_at"
    )
    .eq("product_id", productId)
    .order("created_at", { ascending: false });

  if (error || !data) {
    return getSeedReviews();
  }

  return data as Review[];
}
